import {mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [rendered, output] = process.argv.slice(2);
const RATE = 48000, QUIET = 16, LONG = 15, SPARE = 0.5;

function samples(file) {
    const data = readFileSync(file), start = data.indexOf('data') + 8;
    return new Int16Array(data.buffer.slice(data.byteOffset + start, data.byteOffset + start + (data.length - start & ~3)));
}

function wave(pcm) {
    const stereo = pcm.some((value, i) => i & 1 && Math.abs(value - pcm[i - 1]) > 2), channels = stereo ? 2 : 1;
    const data = stereo ? pcm : pcm.filter((_, i) => !(i & 1)), header = Buffer.alloc(44);
    header.write('RIFF');
    header.writeUInt32LE(36 + data.byteLength, 4);
    header.write('WAVEfmt ', 8);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(channels, 22);
    header.writeUInt32LE(RATE, 24);
    header.writeUInt32LE(RATE * 2 * channels, 28);
    header.writeUInt16LE(2 * channels, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    header.writeUInt32LE(data.byteLength, 40);
    return Buffer.concat([header, Buffer.from(data.buffer, data.byteOffset, data.byteLength)]);
}

function trimmed(pcm) {
    let end = pcm.length;
    while (end && Math.abs(pcm[end - 1]) < QUIET) end--;
    return pcm.subarray(0, end + 1 & ~1);
}

const loudness = pcm => Math.sqrt(pcm.reduce((sum, value) => sum + value * value, 0) / pcm.length);
const same = (a, b) => Math.abs(a.length - b.length) < RATE / 10 && Math.abs(loudness(a) / loudness(b) - 1) < 0.04;

let count = 0, seconds = 0;
const sounds = {};
mkdirSync(output, {recursive: true});
for (const line of readdirSync(rendered).filter(name => /^\d+\.txt$/.test(name)).flatMap(name => readFileSync(join(rendered, name), 'utf8').trim().split(/\r?\n/))) {
    if (!line) continue;
    const [path, id, file, length, size, looped, bus, ...starts] = line.split('\t'), pcm = samples(join(rendered, file)), takes = [];
    const name = path.replace('event:/', '').replaceAll('/', '-'), lap = Math.round(length * RATE / 1000) * 2, spare = length > LONG * 1000 ? SPARE * RATE * 2 : 0;
    for (const from of starts.map(start => start * 2)) {
        const take = looped === '1' ? pcm.subarray(from + lap, from + 2 * lap + spare) : trimmed(pcm.subarray(from, from + size * 2));
        if (take.length && !takes.some(old => same(old, take))) takes.push(take);
    }
    if (!takes.length) console.log(`silent: ${path}`);
    const sound = sounds[name] ??= {id, bus, looped, takes: 0, length: looped === '1' ? length / 1000 : Math.max(0, ...takes.map(take => take.length / 2 / RATE))};
    for (const take of takes) writeFileSync(join(output, `${name}~${sound.takes++}.wav`), wave(take));
    count += takes.length;
    seconds += takes.reduce((sum, take) => sum + take.length / 2 / RATE, 0);
}
const table = Object.entries(sounds).sort(([a], [b]) => a < b ? -1 : 1);
writeFileSync(join(output, 'sounds.txt'), table.map(([name, s]) => [s.id, name, s.bus, s.takes, s.looped, s.length.toFixed(3)].join('\t') + '\n').join(''));
console.log(`${table.length} sounds, ${count} recordings, ${Math.round(seconds)} seconds`);
