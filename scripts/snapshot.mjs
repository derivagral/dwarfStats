import { readFile, writeFile } from 'node:fs/promises';
import { createBuild } from '../src/models/build.js';
import { readCurrentSave } from '../src/utils/currentSave.js';
import { buildFromHash, buildHash } from '../src/utils/buildLink.js';

const input = process.argv[2];
if (!input) throw new Error('Pass a character .sav path or a build URL.');

const build = /^https?:\/\//i.test(input)
  ? await buildFromHash(new URL(input).hash)
  : createBuild(readCurrentSave(await readFile(input)));
const hash = await buildHash(build);
await buildFromHash(hash);
await writeFile(new URL('../public/latest.txt', import.meta.url), hash + '\n');
console.log(`Saved level ${build.level} with ${build.gear.length} equipped items to public/latest.txt`);
