import React, { useMemo, useRef, useState } from 'react';
import { describeTree } from '../../models/passiveTree.js';
import '../../styles/passiveTree.css';

function amount(value, unit) {
  return value ? (value > 0 ? '+' : '') + Number(value.toFixed(3)) + unit : '';
}

function color(node) {
  if (/health|vigor|poison/.test(node.search)) return '#96d987';
  if (/fire|damage bonus|attack speed/.test(node.search)) return '#ff8968';
  if (/energy|lightning|dragon/.test(node.search)) return '#72cfff';
  if (/arcane|orbit|critical/.test(node.search)) return '#d89cff';
  return '#f6cb73';
}

const home = { x: 4000, y: 4000, span: 8200 };
function clamp(n, min, max) { return Math.max(min, Math.min(n, max)); }

export default function SkillTree({ allocations }) {
  const { nodes, paths, groups, missing } = useMemo(() => describeTree(allocations), [allocations]);
  const [view, setView] = useState(home);
  const [selected, select] = useState(null);
  const [query, search] = useState('');
  const [tag, highlight] = useState('');
  const drag = useRef(null);
  const { x, y, span } = view;
  const zoom = factor => setView({ x, y, span: clamp(span * factor, 640, home.span) });
  const term = query.trim().toLowerCase();
  const hits = useMemo(() => new Set(nodes.filter(node => tag ? node.tags.includes(tag)
    : term && node.search.includes(term))), [nodes, tag, term]);
  const focus = node => {
    select(node);
    setView({ x: node.x, y: node.y, span: Math.min(span, 1800) });
  };
  function next() {
    const list = [...hits];
    if (list.length) focus(list[(list.indexOf(selected) + 1) % list.length]);
  }
  function pan(event) {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.left, dy = event.clientY - start.top;
    if (Math.hypot(dx, dy) < 4 && !start.moved) return;
    start.moved = true;
    const scale = span / event.currentTarget.clientWidth;
    setView({ x: clamp(start.x - dx * scale, 0, 8000), y: clamp(start.y - dy * scale, 0, 8000), span });
  }
  const active = groups.flatMap(group => [...group.totals.values()]).find(row => row.tag === tag);
  return <section className="passives">
    <div>
      <div className="tree-tools">
        <input aria-label="Search skills and bonuses" type="search" placeholder="Search skills or bonuses" value={query}
          onChange={event => { search(event.target.value); highlight(''); }}
          onKeyDown={event => { if (event.key === 'Enter') next(); }} />
        <button aria-label="Zoom out" onClick={() => zoom(1.5)}>−</button>
        <button aria-label="Zoom in" onClick={() => zoom(1 / 1.5)}>+</button>
        <button onClick={() => { setView(home); select(null); search(''); highlight(''); }}>Reset</button>
      </div>
      {(term || tag) && <div className="tree-tools">
        <span>{active?.label} · {hits.size} matches</span>
        <button disabled={!hits.size} onClick={next}>Next match →</button>
      </div>}
      <svg className="tree-map" viewBox={[x-span/2, y-span/2, span, span].join(' ')}
        aria-label="Skill tree. Gold paths are learned. Drag to pan."
        onPointerDown={event => {
          drag.current = { x, y, left: event.clientX, top: event.clientY, id: event.target.dataset.node };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={pan} onPointerCancel={() => { drag.current = null; }}
        onPointerUp={() => {
          const start = drag.current;
          if (start && !start.moved && start.id != null) select(nodes[start.id]);
          drag.current = null;
        }}>
        <path d={paths[0]} stroke="#504737" strokeWidth="9" fill="none" />
        <path d={paths[1]} stroke="#efbf69" strokeWidth="14" fill="none" />
        {nodes.map(node => {
          const marked = node === selected || hits.has(node);
          const major = node.size > 50;
          const radius = major ? 48 : 22;
          return <g key={node.id} transform={'translate(' + node.x + ' ' + node.y + ')'}
            opacity={(term || tag) && !marked ? 0.34 : 1}>
            {marked && <circle r={radius + 28} fill="#62dfdd40" stroke={node === selected ? 'white' : '#60fff0'} strokeWidth="14" />}
            <circle r={radius} fill={node.active ? major ? color(node) : '#ffdc97' : '#211f1a'}
              stroke={node.active ? '#ad783b' : '#655945'} strokeWidth="9" />
            {major && node.active && <path d="M0 -29L10 -9 29 0 10 9 0 29 -10 9 -29 0 -10 -9Z" fill="#382318" />}
            <circle data-node={node.id} r={radius + 22} fill="transparent" cursor="pointer">
              <title>{node.options.map(([name]) => name).join(' / ')}{node.rank ? ' · Rank ' + node.rank : ''}</title>
            </circle>
          </g>;
        })}
      </svg>
      <div className="tree-detail" aria-live="polite">
        {selected ? <>
          <button onClick={() => focus(selected)}>Center</button>
          <small>{selected.rank ? 'Learned · Rank ' + selected.rank : selected.active ? 'Origin' : 'Unlearned'}</small>
          {selected.options.map(([name, ...effects], index) => <p key={index}>
            <strong>{name}</strong> {effects.map(([label, value, unit]) =>
              label + ' ' + amount(value * (selected.rank || 1), unit)).join(' · ')}
          </p>)}
        </> : 'Gold paths are learned. Select a node to inspect it, or drag to pan.'}
      </div>
    </div>
    <aside>
      <h2>Tree bonuses</h2>
      <p className="muted">Select a bonus to highlight its nodes.</p>
      {missing > 0 && <p>{missing} saved skills could not be mapped.</p>}
      {groups.map(group => <div key={group.name}>
        <h3>{group.name} <small>{group.count} nodes · {group.ranks} ranks</small></h3>
        {[...group.totals.values()].sort((a,b) => a.label.localeCompare(b.label)).map(row =>
          <button key={row.tag} aria-pressed={row.tag === tag}
            onClick={() => { search(''); select(null); setView(home); highlight(tag === row.tag ? '' : row.tag); }}>
            {row.label} <span>{amount(row.value, row.unit)}</span>
          </button>)}
      </div>)}
    </aside>
  </section>;
}
