import { decodeCompactBuild, encodeCompactBuild } from './compactBuild.js';

const MAX_TOKEN_LENGTH = 20000;
const MAX_BUILD_BYTES = 128 * 1024;
const HASH_PREFIX = '#build=';
const LEGACY_COMPACT_PREFIX = '2.';
const COMPACT_PREFIX = '3.';

const isString = (value) => typeof value === 'string' && value.length <= 300;
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const isList = (value, check) => Array.isArray(value) && value.length <= 64 && value.every(check);
const isRoll = (value) => Array.isArray(value) && value.length === 2 &&
  isString(value[0]) && Number.isFinite(value[1]);
const isNonnegativeRoll = (entry) => isRoll(entry) && entry[1] >= 0 && entry[1] <= Number.MAX_SAFE_INTEGER;
const isCard = (entry) => Array.isArray(entry) && entry.length === 2 &&
  isString(entry[0]) && isCount(entry[1]) && entry[1] > 0 && entry[1] <= 0x7fffffff;

function isSigil(selection) {
  if (selection === undefined) return true;
  return selection && isString(selection.id) &&
    (selection.modifier === undefined || (isString(selection.modifier) && isCount(selection.rank)));
}

function isItem(item) {
  return item && isString(item.slot) && isString(item.row) && isString(item.name) &&
    isString(item.rarity) && isCount(item.tier) && isList(item.rolls, isRoll) &&
    isList(item.anvil, isRoll) && isList(item.lucky, isString) && isList(item.sockets, isString) &&
    (item.fossilXp === undefined || isList(item.fossilXp, isNonnegativeRoll)) &&
    (item.forged === undefined || (item.forged && isString(item.forged.stat) &&
      Number.isFinite(item.forged.amount) && isCount(item.forged.level)));
}

function assertBuild(build) {
  if (build?.v !== 1 || !isString(build.name) || !isCount(build.level) || !isList(build.gear, isItem) ||
      [build.race, build.weapon, build.oath, build.wildCard].some((value) => value !== undefined && !isString(value)) ||
      (build.investedAttributes !== undefined && !isList(build.investedAttributes, isNonnegativeRoll)) ||
      (build.skillTree !== undefined && (!Array.isArray(build.skillTree) || build.skillTree.length > 2048 ||
        !build.skillTree.every(isCard) || new Set(build.skillTree.map(([key]) => key)).size !== build.skillTree.length)) ||
      (build.oathPath !== undefined && (!Array.isArray(build.oathPath) || build.oathPath.length !== 3 ||
        !isList(build.oathPath[0], isCount) || build.oathPath[0].length !== 22 ||
        !build.oathPath.slice(1).every(isString))) ||
      (build.oathXp !== undefined && !isCount(build.oathXp)) ||
      (build.greatTree !== undefined && (!Array.isArray(build.greatTree) || ![2, 3].includes(build.greatTree.length) || !build.greatTree.every(isCount))) ||
      (build.restingLords !== undefined && !isList(build.restingLords, isString)) ||
      (build.dragonling !== undefined && (!isString(build.dragonling?.brood) || !Number.isFinite(build.dragonling.scales) ||
        !isList(build.dragonling.picks, isString) || build.dragonling.picks.length !== 3)) ||
      (build.cards !== undefined && !isList(build.cards, isCard)) ||
      (build.sigilTrees !== undefined && !isList(build.sigilTrees, isSigilTree)) ||
      (build.lodeRing !== undefined && (typeof build.lodeRing?.keep !== 'boolean' ||
        !isList(build.lodeRing.ranks, (rank) => isCount(rank) && rank <= 0x7fffffff))) ||
      (build.sigils !== undefined && (!build.sigils || typeof build.sigils !== 'object' ||
        Array.isArray(build.sigils) || !isSigil(build.sigils.primary) || !isSigil(build.sigils.secondary)))) {
    throw new Error('This build link is invalid or uses an unsupported version.');
  }
}

function isSigilTree(tree) {
  if (!Array.isArray(tree) || tree.length !== 4) return false;
  const [id, kills, answers, nodes] = tree;
  return isString(id) && isString(kills) && /^\d{1,19}$/.test(kills) &&
    isList(answers, (pair) => Array.isArray(pair) && pair.length === 2 && pair.every(isString)) &&
    Array.isArray(nodes) && nodes.length <= 1024 && nodes.every(isString);
}

export async function buildHash(build) {
  assertBuild(build);
  const body = new Blob([JSON.stringify(encodeCompactBuild(build))]);
  if (body.size > MAX_BUILD_BYTES) throw new Error('This build is too large to share as a URL.');
  const compressed = body.stream().pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
  if (bytes.length > (MAX_TOKEN_LENGTH - COMPACT_PREFIX.length) * 3 / 4) {
    throw new Error('This build is too large to share as a URL.');
  }
  return HASH_PREFIX + COMPACT_PREFIX + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function buildFromHash(hash) {
  const token = hash.slice(HASH_PREFIX.length);
  const withCatalog = token.startsWith(COMPACT_PREFIX);
  const compact = withCatalog || token.startsWith(LEGACY_COMPACT_PREFIX);
  const payload = token.slice(withCatalog ? COMPACT_PREFIX.length : compact ? LEGACY_COMPACT_PREFIX.length : 0);
  if (!hash.startsWith(HASH_PREFIX) || token.length > MAX_TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(payload)) {
    throw new Error('This build link is invalid or uses an unsupported version.');
  }
  const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(compact ? 'deflate' : 'gzip')).getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let json = '';
  let length = 0;
  try {
    while (true) {
      const { done, value } = await stream.read();
      if (done) break;
      length += value.length;
      if (length > MAX_BUILD_BYTES) throw new Error('This build link is too large.');
      json += decoder.decode(value, { stream: true });
    }
  } finally {
    await stream.cancel().catch(() => {});
    stream.releaseLock();
  }
  const decoded = JSON.parse(json + decoder.decode());
  const build = compact ? decodeCompactBuild(decoded, withCatalog) : decoded;
  assertBuild(build);
  return build;
}
