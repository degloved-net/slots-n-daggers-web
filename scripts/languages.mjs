import {mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {readCatalog} from './catalog.mjs';

const read = path => readFileSync(path, 'utf8');

function scalar(text) {
    if (text.startsWith('"')) return JSON.parse(text.replace(/\\x(\w\w)/g, '\\u00$1').replace(/\\U0*(\w+)/g, (_, code) => String.fromCodePoint(parseInt(code, 16))));
    if (text.startsWith("'")) return text.slice(1, -1).replaceAll("''", "'");
    return text;
}

function entries(path, pattern) {
    return [...read(path).matchAll(pattern)].map(([, id, text]) => [id, scalar(text.trim())]);
}

function table(path, pattern) {
    const found = entries(path, pattern);
    if (found.length !== read(path).match(/^  - m_Id: /gm).length) throw Error(`${path} could not be read`);
    return new Map(found);
}

const KEYS = /^  - m_Id: (-?\d+)\n    m_Key: ?(.*)$/gm, VALUES = /^  - m_Id: (-?\d+)\n    m_Localized: ?(.*)\n    m_Metadata:/gm;

export function writeLanguages(assets) {
    const source = join(assets, 'Localization'), resources = join(assets, 'Resources'), target = join(resources, 'Languages');
    const strings = join(source, 'String Tables'), styles = join(source, 'Asset Tables');
    const keys = table(join(strings, 'ST All Shared Data.asset'), KEYS), catalog = readCatalog(join(assets, 'StreamingAssets', 'aa', 'catalog.bin'));
    const locales = readdirSync(join(source, 'Locales')).filter(name => name.endsWith('.asset')).map(name => {
        const text = read(join(source, 'Locales', name));
        return {code: text.match(/m_Code: (\S+)/)[1], order: Number(text.match(/m_SortOrder: (\d+)/)[1])};
    }).sort((a, b) => a.order - b.order);
    mkdirSync(target);
    writeFileSync(join(target, 'languages.txt'), locales.map(({code}) => `${code}\n`).join(''));
    for (const {code} of locales) {
        const texts = table(join(strings, `ST All_${code}.asset`), VALUES), lines = [];
        for (const [id, key] of keys) {
            const text = texts.get(id) || `!!!missing!!! ${key}`;
            if (text.includes('\\')) throw Error(`unexpected backslash in ${code} ${key}`);
            lines.push(`${id}\t${text.replaceAll('\n', '\\n').replaceAll('\t', '\\t')}\n`);
        }
        writeFileSync(join(target, `${code}.txt`), lines.join(''));
        const presets = [...table(join(styles, `AT All_${code}.asset`), VALUES)].filter(([, id]) => id).map(([id, preset]) => {
            const path = catalog[preset]?.find(path => path.endsWith('.prefab'));
            if (!path) throw Error(`no preset ${preset}`);
            return `${id}\t${path.split('/').at(-1).slice(0, -'.prefab'.length).trim()}\n`;
        });
        writeFileSync(join(target, `${code} styles.txt`), presets.join(''));
    }
    renameSync(join(source, 'TMPro Presets'), join(resources, 'Styles'));
    rmSync(source, {recursive: true});
    rmSync(join(assets, 'MonoBehaviour', 'Localization Settings.asset'));
    rmSync(join(assets, 'MonoBehaviour', 'Localization Settings.asset.meta'));
    console.log(`${locales.length} languages, ${keys.size} texts`);
}
