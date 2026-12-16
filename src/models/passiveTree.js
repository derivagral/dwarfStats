import catalog from '../data/passiveTree.generated.json' with { type: 'json' };

export function describeTree(allocations) {
  const ranks = new Map(allocations);
  const groups = ['Outer', 'Core'].map(name => ({ name, count: 0, ranks: 0, totals: new Map() }));
  const nodes = catalog.nodes.map(([x, y, size, ...choices], id) => {
    const key = choices.find(choice => ranks.has(choice)) ?? choices[0];
    const rank = ranks.get(key) ?? 0;
    const group = groups[key.startsWith('Outer_') ? 0 : 1];
    const options = (rank ? [key] : choices).map(choice => catalog.skills[choice]);
    const tags = [];
    if (rank) {
      group.count++;
      group.ranks += rank;
      for (const [label, value, unit] of options[0].slice(1)) {
        const tag = group.name + '/' + label + unit;
        tags.push(tag);
        const total = group.totals.get(tag) ?? { tag, label, unit, value: 0 };
        total.value += value * rank;
        group.totals.set(tag, total);
      }
    }
    const search = options.flat(2).join(' ').toLowerCase();
    return { id, x, y, size, rank, options, tags, search, active: !!rank || key === 'Start' };
  });
  const paths = ['', ''];
  for (const [from, to] of catalog.edges) {
    const a = nodes[from], b = nodes[to];
    paths[Number(a.active && b.active)] += 'M' + a.x + ' ' + a.y + 'L' + b.x + ' ' + b.y;
  }
  const missing = allocations.length - groups[0].count - groups[1].count;
  return { nodes, paths, groups, missing };
}
