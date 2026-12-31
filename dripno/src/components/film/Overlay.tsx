'use client';
import { COLORWAY_LIST, COLORWAYS } from '@/data/colorways';
import { PARTS } from '@/data/components';
import { scrollToId } from '@/lib/scroll';
import { useFilm, useSheet, type SceneId } from '@/lib/store';

function Panel({ id, className = '', children }: { id: SceneId; className?: string; children: React.ReactNode }) {
  const on = useFilm((s) => s.scene === id);
  return (
    <div className={`panel ${on ? 'is-on' : ''} ${className}`} inert={!on}>
      {children}
    </div>
  );
}

/** Words on glass: only what the picture cannot say, plus the controls. */
export function Overlay() {
  const { colorway, setColorway, part, setPart, assembled, setAssembled } = useFilm();
  const open = useSheet((s) => s.open);

  return (
    <div className="overlay">
      <Panel id="arrival">
        <h1 className="sr-only">DRIPNO. After hours.</h1>
        <p className="lead">Footwear and clothing, built for the streets.</p>
        <p className="hint" id="hint">Scroll to walk in</p>
      </Panel>

      <Panel id="footwear">
        <h2 className="name">Vector low-top</h2>
        <fieldset className="swatches">
          <legend className="sr-only">Colour</legend>
          {COLORWAY_LIST.map((c) => (
            <label key={c.id} title={c.name}>
              <input type="radio" name="colorway" className="sr-only" checked={colorway === c.id} onChange={() => setColorway(c.id)} />
              <span style={{ background: `linear-gradient(90deg, ${c.swatch[0]} 50%, ${c.swatch[1]} 50%)` }} />
              <span className="sr-only">{c.name}</span>
            </label>
          ))}
          <output>{COLORWAYS[colorway].name}</output>
        </fieldset>
      </Panel>

      <Panel id="construction" className="wide">
        <h2 className="sr-only">Inside the runner</h2>
        <svg className="lines" aria-hidden="true">
          {PARTS.map((p) => (
            <g key={p.id}>
              <path id={`line-${p.id}`} pathLength={1} />
              <circle id={`dot-${p.id}`} r="3.5" />
            </g>
          ))}
        </svg>
        <ul id="notes">
          {PARTS.map((p) => (
            <li key={p.id}>
              <button id={`note-${p.id}`} type="button" className={`note ${p.side}`} aria-pressed={part === p.id} onClick={() => setPart(part === p.id ? null : p.id)}>
                <strong>{p.name}</strong>
                <span>{p.note}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="controls">
          <div role="group" aria-label="Sneaker view" className="toggle">
            <button type="button" aria-pressed={!assembled} onClick={() => setAssembled(false)}>Exploded</button>
            <button type="button" aria-pressed={assembled} onClick={() => setAssembled(true)}>Assembled</button>
          </div>
          {part && <button type="button" className="text-link" onClick={() => setPart(null)}>Back to all parts</button>}
          <p className="fine">Construction is illustrative, modelled from the launch artwork.</p>
        </div>
      </Panel>

      <Panel id="apparel">
        <h2 className="sr-only">Signal Shell</h2>
        <p className="lead">Oversized hooded jacket. Dropped shoulder, full zip, red patch on the sleeve.</p>
        <button type="button" className="text-link" onClick={() => open({ kind: 'product', id: 'signal-shell' })}>See the jacket</button>
      </Panel>

      <Panel id="collection">
        <h2 className="sr-only">Shop the drop</h2>
        <button type="button" className="solid" onClick={() => scrollToId('shop')}>Shop the drop</button>
      </Panel>
    </div>
  );
}
