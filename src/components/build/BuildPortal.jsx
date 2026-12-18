import { lazy, Suspense } from 'react';
import { estimateMastery } from '../../models/oath.js';
import React, { useEffect, useRef, useState } from 'react';
import catalog from '../../data/buildCatalog.generated.json';
import { createBuild } from '../../models/build.js';
import { buildFromHash, buildHash } from '../../utils/buildLink.js';
import { readCurrentSave } from '../../utils/currentSave.js';
import { parseShareFromHash } from '../../utils/shareUrl.js';
import { GearCard } from './GearCard.jsx';
import { LodeRing } from './LodeRing.jsx';
import { InvestedAttributes } from './InvestedAttributes.jsx';
import { RuptureCards } from './RuptureCards.jsx';
import { OathPath } from './OathPath.jsx';
import { SigilCards } from './SigilCards.jsx';

const DRAGON_LESSONS = [
  ['Hunt', 'Hunt the Many', 'Hunt the Mighty'],
  ['Call', 'Answer the Sigil', 'Answer the Dash'],
  ['Temper', 'Fierce', 'Giving'],
];

const MAX_SAVE_SIZE = 32 * 1024 * 1024;
const SAVE_FOLDER = '%LOCALAPPDATA%\\ProjectAlpha\\Saved\\SaveGames';
const EMPTY_VIEW = { build: null, shared: false, error: '', busy: false };

const SkillTree = lazy(() => import('./SkillTree.jsx'));

function OathMastery({ xp }) {
  if (xp == null) return <p className="muted">Import a current save to see Oath Mastery.</p>;
  const mastery = estimateMastery(xp);
  const format = value => value.toLocaleString('en-US');
  if (!mastery) return <p>Stance XP {format(xp)} - Mastery not yet reached (estimated)</p>;
  return <>
    <h3>Oath Mastery {format(mastery.level)} (estimated)</h3>
    <p>{format(mastery.progress)} / {format(mastery.next)} oath XP to the next level</p>
    <progress aria-label="Oath mastery progress" value={mastery.progress} max={mastery.next} />
  </>;
}

function oathName(build) {
  return Object.hasOwn(catalog.oaths, build.oath)
    ? catalog.oaths[build.oath]
    : build.oath?.replace(/^[^-]+-/, '').replace(/-/g, ' ');
}

function identity(build) {
  const race = Object.hasOwn(catalog.races, build.race) ? catalog.races[build.race] : build.race;
  return [race, build.weapon, oathName(build)].filter(Boolean).join(' · ');
}

export default function BuildPortal() {
  const fileInput = useRef(null);
  const [selectedSection, setSection] = useState('Items');
  const cardsHeading = useRef(null);
  const revision = useRef(0);
  const [view, setView] = useState(EMPTY_VIEW);
  const [share, setShare] = useState({ url: '', message: '' });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    async function openLink() {
      const request = ++revision.current;
      const hash = window.location.hash;
      setShare({ url: '', message: '' });
      const shareType = parseShareFromHash(hash)?.type;
      if (shareType === 'character' || shareType === 'filter') {
        const url = new URL('legacy.html', window.location.href);
        url.search = window.location.search;
        url.hash = hash;
        window.location.replace(url.href);
        return;
      }
      if (!hash) {
        setView(EMPTY_VIEW);
        return;
      }
      setView({ ...EMPTY_VIEW, busy: true });
      try {
        const latest = hash === '#latest';
        let token = hash;
        if (latest) {
          const response = await fetch('./latest.txt', { cache: 'no-cache' });
          if (!response.ok) throw new Error('Snapshot unavailable');
          token = (await response.text()).trim();
        }
        const build = await buildFromHash(token);
        if (request === revision.current) setView({ ...EMPTY_VIEW, build, shared: true, latest });
      } catch {
        if (request === revision.current) {
          setView({ ...EMPTY_VIEW, error: 'This build link could not be opened. Check the full URL or open a current character save.' });
        }
      }
    }
    openLink();
    window.addEventListener('hashchange', openLink);
    return () => {
      ++revision.current;
      window.removeEventListener('hashchange', openLink);
    };
  }, []);

  async function openSave(file) {
    if (!file) return;
    const request = ++revision.current;
    setView((previous) => ({ ...previous, error: '', busy: true }));
    setShare({ url: '', message: '' });
    try {
      if (!file.name.toLowerCase().endsWith('.sav')) throw new Error('Choose a character .sav file.');
      if (file.size > MAX_SAVE_SIZE) throw new Error('This file is too large. Choose a character .sav file.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (request !== revision.current) return;
      const build = createBuild(readCurrentSave(bytes));
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setView({ ...EMPTY_VIEW, build });
    } catch (error) {
      if (request === revision.current) {
        setView((previous) => ({ ...previous, error: error.message, busy: false }));
      }
    }
  }

  async function copyBuild() {
    const request = revision.current;
    setShare({ url: '', message: 'Creating link…' });
    try {
      const hash = view.latest ? '#latest' : await buildHash(view.build);
      if (request !== revision.current) return;
      const url = new URL(hash, window.location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        if (request === revision.current) setShare({ url: '', message: 'Build link copied.' });
      } catch {
        if (request === revision.current) setShare({ url, message: 'Select and copy this build link.' });
      }
    } catch (error) {
      if (request === revision.current) setShare({ url: '', message: error.message });
    }
  }

  const { build, shared, busy, error } = view;
  const sections = ['Items', build?.skillTree?.length && 'Skill Tree', build?.oath && 'Oath', (build?.sigils || build?.sigilTrees?.length) && 'Sigils',
    build?.cards && 'Cards', build?.lodeRing && 'Lode Ring', build?.greatTree && 'Great Tree', build?.dragonling && 'Dragonling'].filter(Boolean);
  const section = sections.includes(selectedSection) ? selectedSection : 'Items';
  const chooseSave = () => fileInput.current.click();

  return (
    <div className="portal">
      <header className="portal-header">
        <div className="portal-header-inner">
          <a className="wordmark" href={window.location.pathname}>
            <span className="wordmark-icon" aria-hidden="true">◆</span>
            Dwarf Stats
          </a>
          {build && <button type="button" className="button button-secondary" disabled={busy} onClick={chooseSave}>Open a save</button>}
        </div>
      </header>
      <main className="portal-main">
        <input ref={fileInput} type="file" accept=".sav" hidden onChange={(event) => {
          openSave(event.target.files[0]);
          event.target.value = '';
        }} />
        {error && <p className="portal-error" role="alert">{error}</p>}
        {busy && <p className="portal-status" role="status">{build ? 'Opening character save…' : 'Opening build…'}</p>}
        {build ? (
          <>
            <section className="build-heading" aria-labelledby="build-title">
              <div>
                <p className="eyebrow">{shared ? 'Shared build' : 'Dwarven Realms build'}</p>
                <h1 id="build-title">{build.name || 'Unnamed character'}</h1>
                {identity(build) && <p className="build-identity">{identity(build)}</p>}
                <p className="build-meta">
                  {build.level > 0 && <span>Level {build.level}</span>}
                  <span>{build.gear.length} equipped {build.gear.length === 1 ? 'item' : 'items'}</span>
                  {build.cards?.length > 0 && <button className="section-jump" type="button" onClick={() => setSection('Cards')}>
                    {build.cards.length} cards
                  </button>}
                </p>
              </div>
              <button type="button" className="button button-primary" disabled={busy || share.message === 'Creating link…'} onClick={copyBuild}>
                {view.latest ? 'Copy latest link' : 'Copy build link'}
              </button>
            </section>
            {share.message && <p className="share-feedback" role="status">{share.message}</p>}
            {share.url && <input className="share-url" aria-label="Build URL" value={share.url} readOnly autoFocus onFocus={(event) => event.target.select()} />}
            <nav className="build-sections" aria-label="Build sections">
              {sections.map(name => <button key={name} type="button" className="button button-secondary"
                aria-pressed={section === name} onClick={() => setSection(name)}>{name}</button>)}
            </nav>
            {section === 'Skill Tree' && <Suspense fallback={<p>Loading skill tree…</p>}>
              <SkillTree allocations={build.skillTree} />
            </Suspense>}
            {section === 'Oath' && <section className="attributes-section">
              <h2>{oathName(build)}</h2>
              <p className="muted">{build.weapon}</p>
              <OathMastery xp={build.oathXp} />
              {build.oathPath && <OathPath build={build} name={oathName(build)} />}
            </section>}
            {section === 'Sigils' && <SigilCards path={build.oathPath} sigils={build.sigils} trees={build.sigilTrees} />}
            {section === 'Lode Ring' && <LodeRing ring={build.lodeRing} />}
            {section === 'Dragonling' && <section className="attributes-section">
              <h2>Dragonling</h2>
              <dl className="attribute-grid">
                <div><dt>Brood</dt><dd>{build.dragonling.brood}</dd></div>
                <div><dt>Dragonbond</dt><dd>{Math.floor(build.dragonling.scales)}</dd></div>
                {DRAGON_LESSONS.map(([label, first, second], i) => <div key={label}>
                  <dt>{label}</dt><dd>{new Map([['First', first], ['Second', second], ['Closed', 'Locked']]).get(build.dragonling.picks[i]) ?? build.dragonling.picks[i]}</dd>
                </div>)}
              </dl>
            </section>}
            {section === 'Great Tree' && <section className="attributes-section">
              <h2>Great Tree</h2>
              <dl className="attribute-grid">
                {build.greatTree[2] != null && <div><dt>Elven Capital level</dt><dd>{build.greatTree[2]}</dd></div>}
                <div><dt>Total learned ranks</dt><dd>{build.greatTree[0]}</dd></div>
                <div><dt>Digging Deeper</dt><dd>{build.greatTree[1]}</dd></div>
              </dl>
            </section>}
            {section === 'Items' && <>
            {build.investedAttributes && <InvestedAttributes attributes={build.investedAttributes} />}
            <section className="equipment-section" aria-labelledby="equipment-title">
              <h2 id="equipment-title">Equipment</h2>
              {build.gear.length ? (
                <div className="gear-grid">
                  {build.gear.map((item, index) => (
                    <GearCard key={index + ':' + item.slot} item={item} primarySigil={build.sigils?.primary} />
                  ))}
                </div>
              ) : <p className="muted">This character has no equipped items.</p>}
            </section>
            </>}
            {section === 'Cards' && <RuptureCards cards={build.cards} wildCard={build.wildCard} resting={build.restingLords} headingRef={cardsHeading} />}
          </>
        ) : (
          <section className="import-pane" aria-labelledby="portal-title">
            <p className="eyebrow">Dwarven Realms</p>
            <h1 id="portal-title">Build sharer</h1>
            <p className="import-summary">Open a character save to see equipped items, affixes, and runes. Share the build with a link.</p>
            <div className={`drop-zone${dragging ? ' is-dragging' : ''}`}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                openSave(event.dataTransfer.files[0]);
              }}>
              <span className="save-symbol" aria-hidden="true">↓</span>
              <button type="button" className="button button-primary" disabled={busy} onClick={chooseSave}>Choose character save</button>
              <span className="muted">or drop a .sav file here</span>
            </div>
            <p className="save-location">Windows save folder <code>{SAVE_FOLDER}</code></p>
            <p className="privacy-note">Saves are read in your browser. Build links include your invested attributes, gear, oath, sigils, skill trees, and learned cards.</p>
          </section>
        )}
      </main>
    </div>
  );
}
