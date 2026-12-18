import React, { useState } from 'react';
import paths from '../../data/paths.generated.json';
import { sigilName } from './SigilCards.jsx';
import { estimateMastery } from '../../models/oath.js';
import '../../styles/paths.css';

// Column and row within the chosen oath, followed by maximum rank.
const grid = [
  [1,1,3],[2,1,1],[3,1,3], [1,2,3],[2,2,1],[3,2,2],
  [1,3,2],[3,3,1],[4,3,3], [1,4,2],[2,4,3],[4,4,2],
  [1,5,3],[2,5,1],[3,5,2],[4,5,1], [2,6,1],
  [1,7,2],[2,7,3],[3,7,1], [2,8,1],[3,8,1],
];
const marks = ['ᚨ','✦','ᛏ','ᛉ','✺','ᛞ','ᚠ','✧','ᛟ','ᛋ','✺','ᛃ','ᛉ','✦','ᛞ','ᛇ','✷','ᚱ','✷','ᛝ','✵','ᛇ'];
const colors = ['#ff956e','#ffda85','#ca9bff','#83adff','#6fecff','#94e69a'];

function attack(id, fallback) {
  if (!id || id === 'None') return fallback;
  return id.replace(/^[^_]+_/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function OathPath({ build, name }) {
  const [selected, choose] = useState(1);
  const [ranks, q, r] = build.oathPath;
  if (!Object.hasOwn(paths.oaths, build.oath)) return null;
  const nodes = paths.oaths[build.oath];
  const mastery = estimateMastery(build.oathXp);
  const titles = nodes.map(([title], i) => {
    if (i === 1 || i === 13) return attack(i === 1 ? q : r, title);
    const sigil = i === 4 ? build.sigils?.primary : i === 16 ? build.sigils?.secondary : null;
    return sigil ? sigilName(sigil.id) : title;
  });
  const max = i => i === 6 && build.oath === 'mauls-guardian' ? 1 : grid[i][2];
  return <div className="oath-layout">
    <div className="oath-board">
      <svg viewBox="0 0 4 8" preserveAspectRatio="none" aria-hidden="true">
        <path d="M1.5 .5V7.5H3.5M.5 1.5V1H2.5V1.5" />
        <path className="lit" d="M1.5 .5V1H.5M1.5 1H2.5" />
        {[[1,4],[4,10],[13,16],[16,18],[18,20]].map(([a,b]) => ranks[b] > 0 &&
          <path key={b} className="lit" d={'M1.5 ' + (grid[a][1]-.5) + 'V' + (grid[b][1]-.5)} />)}
      </svg>
      {grid.map(([col,row], i) => <button key={i} title={titles[i]} aria-pressed={selected === i}
        aria-label={titles[i] + ' ' + ranks[i] + ' of ' + max(i)}
        className={ranks[i] ? 'learned' : ''}
        style={{ gridColumn: col, gridRow: row, '--ink': colors[i%6] }} onClick={() => choose(i)}>
        {marks[i]}<small>{ranks[i]}/{max(i)}</small>
      </button>)}
      <div className="oath-seal" title="Estimated mastery">✦<small>{mastery?.level.toLocaleString('en') ?? '—'}</small></div>
    </div>
    <div className="oath-guide">
      <p className="path-label">{name} · {ranks.filter(Boolean).length} / 22 learned</p>
      <div aria-live="polite">
        <p className="rune-mark" aria-hidden="true">{marks[selected]}</p>
        <h3>{titles[selected]}</h3>
        <p className="path-label">Rank {ranks[selected]} / {max(selected)}</p>
        <p>{max(selected) > 1 && 'Per rank · '}{nodes[selected][1] || nodes[selected][0]}</p>
      </div>
      {[[1,4,'Primary'],[13,16,'Secondary']].map(([a,s,label]) =>
        <button key={a} onClick={() => choose(a)}>
          <small>{label}</small>{ranks[a] ? titles[a] : 'Unlearned'}
          {ranks[s] > 0 && <span> → {titles[s]}</span>}
        </button>)}
      <p className="muted">Select a rune to inspect its effect. Gold borders mark learned nodes.</p>
    </div>
  </div>;
}
