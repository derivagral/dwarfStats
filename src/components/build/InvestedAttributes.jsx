import React from 'react';
import catalog from '../../data/buildCatalog.generated.json';

const pointFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export function InvestedAttributes({ attributes }) {
  return (
    <section className="attributes-section" aria-labelledby="attributes-title">
      <h2 id="attributes-title">Invested attributes</h2>
      {attributes.length ? (
        <dl className="attribute-grid">
          {attributes.map(([tag, points], index) => (
            <div key={tag + ':' + index}>
              <dt>{Object.hasOwn(catalog.attributes, tag) ? catalog.attributes[tag][0] : tag.split('.').at(-1)}</dt>
              <dd>{pointFormat.format(points)}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="muted">No points invested.</p>}
    </section>
  );
}
