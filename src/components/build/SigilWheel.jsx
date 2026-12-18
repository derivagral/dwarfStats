import React, { useState } from 'react';
import paths from '../../data/paths.generated.json';

const branches = [
  ['Call','When it fires','♛'], ['Aim','Where it goes','◎'], ['Shape','What it is','✵'],
  ['Life','What it does','✧'], ['End','How it ends','↻'], ['Gift','What it gives','♦'],
];
const words = id => id.replace(/([a-z])([A-Z])/g, '$1 $2');
const positions = [[-40,-141],[0,-164],[40,-141],[0,-201]];

export function SigilWheel({ tree, secondary }) {
  const [id, kills, answers, order] = tree;
  const [index, setIndex] = useState(0);
  const choices = new Map(answers);
  const catalog = Object.hasOwn(paths.sigils, id) && paths.sigils[id];
  const petals = branches.map(([key,label,mark]) => ({
    key, label, mark, pick: choices.get(key), options: catalog?.[key] ?? [],
    rank: order.filter(node => node === key).length,
    leaf: order.filter(node => node === key + '.leaf').length,
  }));
  const current = petals[index];
  return <div className="wheel" style={{ '--aura': secondary ? '#d7adff' : '#92dfff' }}>
    <svg viewBox="-225 -225 450 450" aria-label="Six sigil branches">
      {petals.map(({key,label,mark,pick,options,rank,leaf}, i) => {
        const rotation = i*60;
        const target = positions[options.indexOf(pick)];
        return <g key={key} transform={'rotate(' + rotation + ')'} className={pick ? 'awakened' : ''}
          role="button" tabIndex={0} aria-label={label + (pick ? ' · ' + words(pick) : '')} aria-pressed={index === i}
          onClick={() => setIndex(i)} onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIndex(i); }
          }}>
          <path className="petal" d="M0 -57 Q-116 -122 0 -221 Q116 -122 0 -57Z" />
          {target && <path className="thread" d={'M0 -59L' + target.join(' ') + (leaf ? 'L0 -201' : '')} />}
          {options.map((option,j) => {
            const lit = j === 3 ? leaf : option === pick ? rank : 0;
            return <g key={j} transform={'translate(' + positions[j].join(' ') + ') rotate(' + -rotation + ')'}>
              <title>{words(option)} · {lit} {lit === 1 ? 'rank' : 'ranks'}</title>
              <circle r={j === 3 ? 11 : 16} className={lit ? 'charged' : ''} />
              <text y="1" className={lit ? 'bright' : ''}>{lit || (j === 3 ? '✧' : mark)}</text>
            </g>;
          })}
          <g transform={'translate(0 -107) rotate(' + -rotation + ')'}>
            <text className="branch-name" y="-5">{label}</text>
            <text className="branch-pick" y="9" textLength={pick && words(pick).length > 15 ? 82 : undefined} lengthAdjust="spacingAndGlyphs" >{pick ? words(pick) : '—'}</text>
          </g>
        </g>;
      })}
      <circle r="50" className="charged" /><circle r="44" />
      <path d="M0 -37L9 -10 34 0 9 10 0 37 -9 10 -34 0 -9 -10Z" fill="var(--aura)" opacity=".25"/>
      <text y="-5" className="wheel-total">{order.length}</text><text y="15" className="branch-name">points</text>
    </svg>
    <div className="branch-detail" aria-live="polite">
      <strong>{current.label}</strong>
      <p>{current.pick ? words(current.pick) + ' · Rank ' + current.rank : 'No choice made'}</p>
      {current.options[3] && <p className="muted">{words(current.options[3])} · {current.leaf ? 'Rank ' + current.leaf : 'Unlearned'}</p>}
    </div>
    <details><summary>{BigInt(kills).toLocaleString('en')} kills · Allocation order</summary>
      <p>{order.map(node => {
        const [key, leaf] = node.split('.');
        return words((leaf ? catalog?.[key]?.[3] : choices.get(key)) || node);
      }).join(' → ') || 'No points spent'}</p>
    </details>
  </div>;
}
