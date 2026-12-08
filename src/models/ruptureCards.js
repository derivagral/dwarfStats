const RARITIES = new Map([
  ['L', 'Lord'], ['R', 'Rare'], ['C', 'Common'], ['M', 'Mark'],
]);

export function cardRarity(id) {
  return RARITIES.get(id.split('-', 1)[0]) ?? 'Card';
}

export function activeWildCard(cards, pick, resting = []) {
  if (resting.includes('L-WILD') || !pick || cardRarity(pick) !== 'Rare') return undefined;
  const held = new Map(cards);
  return held.get('L-WILD') > 0 && held.get(pick) > 0 ? pick : undefined;
}

export function describeRuptureCards(cards, pick, catalog, resting) {
  const wild = activeWildCard(cards, pick, resting);
  const order = ['Lord', 'Rare', 'Common', 'Mark', 'Card'];
  return cards.map(([id, copies]) => {
    const known = Object.hasOwn(catalog, id) ? catalog[id] : {};
    const rarity = cardRarity(id);
    const wildTarget = id === wild;
    const effectiveCopies = wildTarget ? copies * 2 : copies;
    return {
      id,
      copies,
      rarity,
      wildTarget,
      effectiveCopies,
      name: known.name ?? id,
      effect: known.effect,
      completion: known.completion,
      complete: Boolean(known.completion && effectiveCopies >= 4),
    };
  }).sort((left, right) => order.indexOf(left.rarity) - order.indexOf(right.rarity) ||
    left.name.localeCompare(right.name));
}
