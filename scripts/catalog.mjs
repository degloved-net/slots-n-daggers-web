import {readFileSync} from 'node:fs';

const LINKED = 1 << 30, WIDE = 1 << 31;

export function readCatalog(path) {
    const data = readFileSync(path), found = {};
    const uint = at => data.readUInt32LE(at);

    function text(id, separator) {
        if (id === 0xffffffff) return null;
        const at = id & 0x3fffffff;
        if (separator && id & LINKED) {
            const parts = [];
            for (let next = at; next !== 0xffffffff; next = uint(next + 4)) parts.push(text(uint(next)));
            return parts.reverse().join(separator);
        }
        return data.toString(id & WIDE ? 'utf16le' : 'latin1', at, at + uint(at - 4));
    }

    const keys = uint(8);
    for (let at = keys; at < keys + uint(keys - 4); at += 8) {
        const object = uint(uint(at) + 4), key = text(uint(object), String.fromCharCode(data.readUInt16LE(object + 4)));
        const locations = uint(at + 4);
        for (let i = locations; i < locations + uint(locations - 4); i += 4) (found[key] ??= []).push(text(uint(uint(i) + 4), '/'));
    }
    return found;
}
