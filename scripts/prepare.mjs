import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, dirname, extname, join, relative} from 'node:path';
import {fixShader} from './fix-shaders.mjs';
import {writeLanguages} from './languages.mjs';
import {md4} from './md4.mjs';
import {objects} from './unity.mjs';

const [game, ripped, shaders, textures, sounds, packages, overlay, project] = process.argv.slice(2);

const LIBRARIES = {
    'UnityEngine.UI': 'com.unity.ugui',
    'Unity.TextMeshPro': 'com.unity.ugui',
    'Unity.InputSystem': 'com.unity.inputsystem',
    'Unity.InputSystem.ForUI': 'com.unity.inputsystem',
    'Unity.RenderPipelines.Core.Runtime': 'com.unity.render-pipelines.core',
    'Unity.RenderPipelines.Universal.Runtime': 'com.unity.render-pipelines.universal',
    'Unity.Cinemachine': 'com.unity.cinemachine',
};
const PORTED = ['Unity.Localization', 'FMODUnity'];
const KEPT = [
    'DemiLib', 'DOTween', 'DOTweenPro', 'Febucci.Attributes.Runtime', 'Febucci.TextAnimator.Runtime', 'Febucci.TextAnimator.TMP.Runtime',
    'IEVO.uGUIDirectedNavigation.Runtime', 'Sirenix.OdinInspector.Attributes',
];
const DEPENDENCIES = JSON.parse(readFileSync(new URL('packages.json', import.meta.url)));
const GAME_RULES = [
    [/(File\.Move\(\w+, \w+\);)/g, '$1 WebApp.SyncFiles();'],
    [/\bScreen\.resolutions\b/g, 'WebApp.Resolutions'],
    [/\bScreen\.SetResolution\([^;]*;\s*/g, ''],
    [/\bSetFullScreen\(settings\.fullscreen\);/g, 'settings.fullscreen = Screen.fullScreen;'],
    [/\bqualityLevel = 0;/g, 'qualityLevel = WebApp.IsLite() ? 2 : 0;'],
    [/(Application\.targetFrameRate = )60;/g, '$1-1;'],
    [/\b(m_QuitButton|buttonOpenLogLocation)\.onClick\.AddListener\(\(\) =>\s*\{[^}]*\}\);/g, '$1.gameObject.SetActive(value: false);'],
    [/(m_NewGameButton\.onClick\.AddListener)(?=[^}]*StartNewGame\(GameMode\.Campaign\))/g, 'WebMenu.AddCredits(rootTransform, m_NewGameButton);\n\t\tWebMenu.AddGitHub(m_ProgressButton);\n\t\t$1'],
    [/(startPosition = )transform\.position;(\s*\}\s*private void Update\(\)\s*\{\s*float num = \(unscaledTime[^}]*?)(transform\.position = new Vector3\(transform\.position\.x, y, transform\.position\.z\);)/g,
        '$1transform is RectTransform ? transform.localPosition : transform.position;$2if (transform is RectTransform) WebMenu.Bob(transform, startPosition.y, y - startPosition.y);\n\t\telse $3'],
];
const YAML = ['.unity', '.prefab', '.asset', '.mat', '.controller', '.anim', '.playable'];

const read = path => readFileSync(path, 'utf8');
const stem = path => basename(path, extname(path));
const guid = meta => read(meta).match(/^guid: (\w+)/m)[1];
const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;

function walk(folder, ...endings) {
    const found = readdirSync(folder, {recursive: true}).filter(file => !endings.length || endings.includes(extname(file)));
    return found.sort((a, b) => byText(a.replaceAll('/', '\0'), b.replaceAll('/', '\0'))).map(file => join(folder, file));
}

const files = (folder, ...endings) => walk(folder, ...endings).filter(path => statSync(path).isFile());

function rewriteYaml(assets, rewrite, ...others) {
    for (const path of files(assets, ...YAML, ...others)) {
        const text = readFileSync(path, 'latin1'), changed = text.startsWith('%YAML') ? rewrite(text) : text;
        if (changed !== text) writeFileSync(path, changed, 'latin1');
    }
}

function nameGuidsAfterPaths(assets) {
    const renamed = {};
    for (const meta of files(assets, '.meta')) renamed[guid(meta)] = createHash('md5').update(relative(assets, meta)).digest('hex');
    const rename = text => text.replace(/\bguid: (\w{32})\b/g, (all, id) => `guid: ${renamed[id] ?? id}`);
    for (const meta of files(assets, '.meta')) writeFileSync(meta, rename(readFileSync(meta, 'latin1')).replace(/^timeCreated: .*\n/m, ''), 'latin1');
    rewriteYaml(assets, rename, '.mixer', '.terrainlayer');
    rewriteYaml(join(project, 'ProjectSettings'), rename);
}

const dllFileId = (namespace, name) => md4(`s\0\0\0${namespace}${name}`).readInt32LE(0);

function replaceLibraries(assets) {
    const scripts = {}, replaced = new Set(), missing = new Set(), plugins = join(assets, 'Plugins');
    for (const dll of readdirSync(plugins).filter(name => extname(name) === '.dll')) {
        const library = stem(dll), id = guid(join(plugins, `${dll}.meta`));
        if (KEPT.includes(library)) continue;
        const sources = library in LIBRARIES ? join(packages, LIBRARIES[library]) : PORTED.includes(library) ? join(overlay, 'Assets', 'WebPort') : null;
        for (const source of sources ? files(sources, '.cs') : []) {
            if (!existsSync(`${source}.meta`)) continue;
            const namespaces = [...read(source).matchAll(/^\s*namespace\s+([\w.]+)/gm)].map(m => m[1]);
            for (const namespace of ['', ...namespaces]) scripts[`${id} ${dllFileId(namespace, stem(source))}`] = guid(`${source}.meta`);
        }
        replaced.add(id);
        rmSync(join(plugins, dll));
        rmSync(join(plugins, `${dll}.meta`));
    }
    let count = 0;
    rewriteYaml(assets, text => text.replace(/\{fileID: (-?\d+), guid: (\w{32}), type: 3\}/g, (all, file, library) => {
        if (!replaced.has(library)) return all;
        const script = scripts[`${library} ${file}`];
        if (!script) missing.add(`${library} ${file}`);
        count++;
        return `{fileID: 11500000, guid: ${script}, type: 3}`;
    }));
    if (missing.size) throw Error(`no package script found for ${[...missing].join(', ')}`);
    console.log(`pointed ${count} references at official packages`);
}

const shaderName = path => read(path).match(/^\s*Shader\s+"([^"]+)"/m)?.[1];

function unpackTextMeshPro(target) {
    const folder = mkdtempSync(join(tmpdir(), 'tmp-'));
    execFileSync('tar', ['--warning=no-unknown-keyword', '-xzf', join(packages, 'com.unity.ugui', 'Package Resources', 'TMP Essential Resources.unitypackage'), '-C', folder]);
    mkdirSync(target, {recursive: true});
    for (const entry of files(folder).filter(path => basename(path) === 'pathname')) {
        const name = read(entry).split('\n')[0];
        if (['.shader', '.cginc', '.hlsl'].includes(extname(name))) cpSync(join(dirname(entry), 'asset'), join(target, basename(name)));
    }
    rmSync(folder, {recursive: true});
}

function replaceShaders(assets) {
    const official = {}, bundled = {}, moved = {}, keep = {}, tmp = join(assets, 'TextMesh Pro');
    for (const name of ['render-pipelines.core', 'render-pipelines.universal', 'shadergraph']) {
        for (const path of files(join(packages, `com.unity.${name}`), '.shader')) official[shaderName(path)] = path;
    }
    unpackTextMeshPro(tmp);
    for (const path of files(tmp, '.shader')) bundled[shaderName(path)] = path;
    let extracted = 0;
    for (const placeholder of files(assets, '.shader').filter(path => !path.startsWith(`${tmp}/`))) {
        const name = shaderName(placeholder), meta = `${placeholder}.meta`;
        if (name in official) {
            moved[guid(meta)] = guid(`${official[name]}.meta`);
            rmSync(meta);
            rmSync(placeholder);
        } else if (name in bundled) {
            const used = `${bundled[name]}.meta`;
            if (existsSync(used)) {
                moved[guid(meta)] = guid(used);
                rmSync(meta);
            } else {
                renameSync(meta, used);
            }
            rmSync(placeholder);
        } else {
            let real = join(shaders, 'Assets', relative(assets, placeholder));
            if (!existsSync(real)) real = real.replace(/_\d+\.shader$/, '.shader');
            if (!existsSync(real)) throw Error(`shader was not recovered: ${name}`);
            const [, text, variants] = fixShader(read(real));
            writeFileSync(placeholder, text);
            if (Object.keys(variants).length) keep[name] = variants;
            extracted++;
        }
    }
    rewriteYaml(assets, text => text.replace(/guid: (\w{32})/g, (all, id) => `guid: ${moved[id] ?? id}`));
    const lines = Object.entries(keep).sort(([a], [b]) => byText(a, b)).flatMap(([name, passes]) =>
        Object.entries(passes).map(([where, {keywords, sets}]) => [name, where, keywords.join(' '), sets.join('|')].join('\t') + '\n'));
    writeFileSync(join(project, 'shipped-variants.txt'), lines.join(''));
    console.log(`${extracted} shaders from the game, ${Object.keys(moved).length + Object.keys(bundled).length} from unity`);
}

function textureAsset(name, kind, texture, pixels) {
    const classId = kind === 'Cubemap' ? 89 : 28, settings = texture.m_TextureSettings;
    const quoted = JSON.stringify(name).replace(/[^\0-\x7f]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const fields = ['m_MipsStripped', 'm_TextureFormat', 'm_MipCount', 'm_IsReadable', 'm_IsPreProcessed', 'm_StreamingMipmaps',
        'm_StreamingMipmapsPriority', 'm_VTOnly', 'm_AlphaIsTransparency', 'm_ImageCount', 'm_TextureDimension'];
    return `%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!${classId} &${classId}00000
${kind}:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  m_Name: ${quoted}
  m_ImageContentsHash:
    serializedVersion: 2
    Hash: 00000000000000000000000000000000
  m_ForcedFallbackFormat: 4
  m_DownscaleFallback: 0
  m_IsAlphaChannelOptional: 0
  serializedVersion: 2
  m_Width: ${texture.m_Width}
  m_Height: ${texture.m_Height}
  m_CompleteImageSize: ${texture.m_CompleteImageSize}
${fields.map(key => `  ${key}: ${texture[key] ?? 0}`).join('\n')}
  m_TextureSettings:
    serializedVersion: 2
${Object.entries(settings).map(([key, value]) => `    ${key}: ${value}`).join('\n')}
  m_LightmapFormat: ${texture.m_LightmapFormat}
  m_ColorSpace: ${texture.m_ColorSpace}
  m_PlatformBlob: 
  image data: ${pixels.length}
  _typelessdata: ${pixels.toString('hex')}
  m_StreamData:
    serializedVersion: 2
    offset: 0
    size: 0
    path: 
${kind === 'Cubemap' ? '  m_SourceTextures: []\n' : ''}`;
}

function findShipped(shipped, kind, image) {
    const own = shipped[`${kind} ${stem(image)}`] ?? [], all = [...own, ...shipped[`${kind} ${stem(image).replace(/_\d+$/, '')}`] ?? []];
    if (own.length === 1 || extname(image) !== '.png') return own;
    const header = readFileSync(image).subarray(16, 24), [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
    return [...new Set(all)].filter(texture => texture.m_Width === width && texture.m_Height === height);
}

function restoreTextures(assets) {
    const shipped = {}, restored = new Set();
    for (const texture of JSON.parse(read(join(textures, 'index.json')))) (shipped[`${texture.type} ${texture.m_Name}`] ??= []).push(texture);
    for (const image of files(assets, '.png', '.exr').filter(path => !basename(path).startsWith('Cursor '))) {
        const meta = read(`${image}.meta`), kind = meta.includes('textureShape: 2') ? 'Cubemap' : 'Texture2D';
        const found = findShipped(shipped, kind, image), asset = image.slice(0, -4) + '.asset', id = guid(`${image}.meta`);
        if (found.length !== 1) {
            console.log(`kept as an image: ${relative(assets, image)}`);
            continue;
        }
        writeFileSync(asset, textureAsset(stem(image), kind, found[0], readFileSync(join(textures, found[0].pixels))));
        writeFileSync(`${asset}.meta`, `fileFormatVersion: 2
guid: ${id}
NativeFormatImporter:
  externalObjects: {}
  mainObjectFileID: ${kind === 'Cubemap' ? 89 : 28}00000
  userData: 
  assetBundleName: 
  assetBundleVariant: 
`);
        restored.add(id);
        rmSync(image);
        rmSync(`${image}.meta`);
    }
    for (const path of files(assets, '.asset', '.mat', '.prefab', '.unity', '.anim', '.terrainlayer')) {
        const text = readFileSync(path, 'latin1');
        const fixed = text.replace(/(guid: (\w{32}),\s+type: )3/g, (all, start, id) => start + (restored.has(id) ? 2 : 3));
        if (fixed !== text) writeFileSync(path, fixed, 'latin1');
    }
    console.log(`${restored.size} textures restored`);
}

function rewriteCode(folder, rules) {
    const used = rules.map(() => 0);
    for (const path of files(folder, '.cs')) {
        const text = read(path).replace(/^﻿/, '');
        const changed = rules.reduce((code, [pattern, replacement], i) => {
            used[i] += code.match(pattern)?.length ?? 0;
            return code.replace(pattern, replacement);
        }, text);
        if (changed !== text) writeFileSync(path, changed);
    }
    rules.forEach(([pattern], i) => {
        console.log(`${String(used[i]).padStart(4)} x ${pattern.source}`);
        if (!used[i]) throw Error('that rewrite no longer matches the game code');
    });
}

function separateCaseTwins(assets) {
    const seen = new Set();
    for (const path of files(assets).filter(path => extname(path) !== '.meta')) {
        const lower = path.toLowerCase();
        if (seen.has(lower)) {
            if (path.includes('/Resources/')) throw Error(`${path} differs from another resource only by case`);
            const folder = join(dirname(path), 'CaseTwins');
            mkdirSync(folder, {recursive: true});
            renameSync(path, join(folder, basename(path)));
            renameSync(`${path}.meta`, join(folder, `${basename(path)}.meta`));
        }
        seen.add(lower);
    }
}

function restorePrefabNames(assets) {
    for (const path of files(assets, '.prefab')) {
        const objects = read(path).split(/^--- /m), root = objects.find(o => /^!u!(4|224) /.test(o) && o.includes('m_Father: {fileID: 0}'));
        const owner = root.match(/m_GameObject: \{fileID: (-?\d+)\}/)[1];
        const name = objects.find(o => o.startsWith(`!u!1 &${owner}\n`)).match(/^  m_Name: ?(.*)$/m)[1], file = stem(path);
        if (!file.startsWith(`${name}_`) || !/^\d+$/.test(file.slice(name.length + 1))) continue;
        const folder = join(dirname(path), file);
        mkdirSync(folder);
        renameSync(path, join(folder, `${name}.prefab`));
        renameSync(`${path}.meta`, join(folder, `${name}.prefab.meta`));
        console.log(`renamed ${file} back to ${name}`);
    }
}

function restoreLights(assets) {
    const script = guid(join(packages, 'com.unity.render-pipelines.universal', 'Runtime', 'UniversalAdditionalLightData.cs.meta'));
    const scene = join(assets, 'Scenes', 'Main Scene.unity'), raw = new Map(objects(readFileSync(join(game, 'level0')), [114]).map(o => [String(o.id), o.data]));
    let count = 0;
    const lights = new RegExp(`(--- !u!114 &(\\d+)\\n(?:(?!---).*\\n)*?  m_Script: \\{fileID: 11500000, guid: ${script}, type: 3\\}\\n  m_Name:.*\\n  m_EditorClassIdentifier:.*\\n)(?=---)`, 'g');
    writeFileSync(scene, readFileSync(scene, 'latin1').replace(lights, (all, start, id) => {
        const data = raw.get(id), int = at => data.readInt32LE(at), uint = at => data.readUInt32LE(at), float = at => data.readFloatLE(at);
        if (data.length !== 92 || int(72) !== 4) throw Error('the light settings are not what they used to be');
        count++;
        return `${start}  m_UsePipelineSettings: ${int(32)}
  m_AdditionalLightsShadowResolutionTier: ${int(36)}
  m_CustomShadowLayers: ${int(40)}
  m_LightCookieSize: {x: ${float(44)}, y: ${float(48)}}
  m_LightCookieOffset: {x: ${float(52)}, y: ${float(56)}}
  m_SoftShadowQuality: ${int(60)}
  m_RenderingLayersMask:
    serializedVersion: 0
    m_Bits: ${uint(64)}
  m_ShadowRenderingLayersMask:
    serializedVersion: 0
    m_Bits: ${uint(68)}
  m_Version: ${int(72)}
`;
    }), 'latin1');
    if (!count) throw Error('no lights found');
    console.log(`${count} lights restored`);
}

function readAtlas(path) {
    const text = readFileSync(path, 'latin1'), number = key => Number(text.match(new RegExp(`${key}: (\\d+)`))?.[1]);
    if (number('m_TextureFormat') !== 4) return;
    const pixels = Buffer.from(text.match(/_typelessdata: (\w+)/)[1], 'hex');
    return {width: number('m_Width'), pixels: new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.length >> 2)};
}

function stretches(sprite, atlases) {
    const atlas = atlases.get(sprite.match(/    texture: \{fileID: \d+, guid: (\w{32})/)?.[1]);
    const rect = sprite.match(/m_Rect:\s+serializedVersion: 2\s+x: (\d+)\s+y: (\d+)\s+width: (\d+)\s+height: (\d+)\n/)?.slice(1).map(Number);
    if (!atlas || !rect) return false;
    const [x, y, width, height] = rect, [left, bottom, right, top] = sprite.match(/m_Border: \{x: (\d+), y: (\d+), z: (\d+), w: (\d+)\}/).slice(1).map(Number);
    const pixel = (px, py) => atlas.pixels[(y + py) * atlas.width + x + px];
    for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
            const acrossX = px >= left && px < width - right, acrossY = py >= bottom && py < height - top;
            if (pixel(px, py) !== pixel(acrossX ? left : px, acrossY ? bottom : py)) return false;
        }
    }
    return true;
}

function stretchPlainTiles(assets) {
    const atlases = new Map(files(join(assets, 'Texture2D'), '.asset').map(path => [guid(`${path}.meta`), readAtlas(path)]));
    const plain = new Set(files(join(assets, 'Sprite'), '.asset').filter(path => stretches(read(path), atlases)).map(path => guid(`${path}.meta`)));
    let count = 0;
    for (const path of files(assets, '.unity', '.prefab')) {
        const text = readFileSync(path, 'latin1');
        const fixed = text.replace(/(  m_Sprite: \{fileID: \d+, guid: (\w{32}), type: \d\}\n(?:  m_(?:Color|FlipX|FlipY): .*\n)*  m_DrawMode: )2/g, (all, start, id) => {
            if (!plain.has(id)) return all;
            count++;
            return `${start}1`;
        });
        if (fixed !== text) writeFileSync(path, fixed, 'latin1');
    }
    console.log(`${count} plain tiled sprites drawn in one piece`);
}

function enableAudio() {
    const path = join(project, 'ProjectSettings', 'AudioManager.asset'), text = read(path);
    writeFileSync(path, text.replace('m_DisableAudio: 1', 'm_DisableAudio: 0'));
}

function shrinkCursors(assets) {
    for (const meta of files(join(assets, 'Texture2D'), '.meta').filter(path => /^Cursor (?!.* software)/.test(basename(path)))) {
        writeFileSync(meta, read(meta).replace(/maxTextureSize: \d+/g, 'maxTextureSize: 32'));
    }
}

function mergeFonts(assets) {
    const fonts = {}, same = {};
    for (const font of files(assets, '.ttf', '.otf')) {
        const hash = createHash('md5').update(readFileSync(font)).digest('hex'), meta = `${font}.meta`;
        if (hash in fonts) {
            same[guid(meta)] = fonts[hash];
            rmSync(font);
            rmSync(meta);
        } else {
            fonts[hash] = guid(meta);
        }
    }
    rewriteYaml(assets, text => text.replace(/guid: (\w{32})/g, (all, id) => `guid: ${same[id] ?? id}`));
    console.log(`${Object.keys(same).length} repeated fonts merged`);
}

function showHiddenFiles(assets) {
    for (const path of walk(assets).reverse().filter(path => basename(path).startsWith('.'))) {
        renameSync(path, join(dirname(path), `_${basename(path)}`));
    }
}

const copy = (from, to) => cpSync(from, to, {recursive: true, preserveTimestamps: true});

mkdirSync(project, {recursive: true});
for (const old of readdirSync(project).filter(name => name !== 'Library')) rmSync(join(project, old), {recursive: true});
copy(ripped, project);
const assets = join(project, 'Assets'), resources = join(assets, 'Resources');
writeLanguages(assets);
rmSync(join(assets, 'StreamingAssets'), {recursive: true});
for (const name of readdirSync(resources).filter(name => /^(FMODStudioSettings|PerformanceTestRun)/.test(name))) rmSync(join(resources, name));
showHiddenFiles(assets);
separateCaseTwins(assets);
restorePrefabNames(assets);
nameGuidsAfterPaths(assets);
mergeFonts(assets);
replaceLibraries(assets);
replaceShaders(assets);
restoreTextures(assets);
restoreLights(assets);
stretchPlainTiles(assets);
enableAudio();
shrinkCursors(assets);
rewriteCode(join(assets, 'Scripts', 'Assembly-CSharp'), GAME_RULES);
copy(overlay, project);
copy(sounds, join(resources, 'Sounds'));
cpSync(join(packages, 'zstddeclib.inc'), join(assets, 'WebPort', 'Plugins', 'WebGL', 'zstddeclib.inc'));
const manifest = join(project, 'Packages', 'manifest.json'), data = JSON.parse(read(manifest));
Object.assign(data.dependencies, DEPENDENCIES);
writeFileSync(manifest, JSON.stringify(data, null, 2) + '\n');
