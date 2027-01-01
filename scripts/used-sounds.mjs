import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

const assets = process.argv[2], used = new Set();
for (const name of readdirSync(assets, {recursive: true}).filter(name => /\.(unity|prefab|asset)$/.test(name))) {
    for (const found of readFileSync(join(assets, name), 'latin1').matchAll(/Data1: (-?\d+)\s+Data2: (-?\d+)\s+Data3: (-?\d+)\s+Data4: (-?\d+)/g)) {
        used.add(found.slice(1).join(' '));
    }
}
used.delete('0 0 0 0');
console.log([...used].sort().join('\n'));
