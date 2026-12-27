import { useState } from 'react';
import { GENRES } from '../lib/genres.js';
import { MONTHS, computeStats, streak } from '../lib/reading.js';
import { num } from './ui.jsx';

function Columns({ title, data, every = 1, empty }) {
  const max = Math.max(...data.map((d) => d.value));
  return (
    <section className="panel">
      <h2>{title}</h2>
      {max === 0 ? <p className="muted">{empty}</p> : (
        <div className="columns" role="img" aria-label={`${title} : ${data.filter((d) => d.value).map((d) => `${d.name} ${d.value}`).join(', ')}`}>
          {data.map((d, i) => (
            <div key={d.name} title={`${d.name} : ${num(d.value)}`}>
              <b>{d.value && (data.length <= 12 || d.value === max) ? num(d.value) : ''}</b>
              <i style={{ height: d.value ? `${Math.max(3, Math.round((d.value / max) * 110))}px` : 0 }} />
              <span>{i % every === 0 ? d.label : ''}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function Stats({ books, sessions }) {
  const now = new Date();
  const [p, setP] = useState({ mode: 'month', year: now.getFullYear(), month: now.getMonth() });
  const s = computeStats(books, sessions, p, GENRES);
  const step = (dir) => {
    if (p.mode === 'year') { setP({ ...p, year: p.year + dir }); return; }
    const d = new Date(p.year, p.month + dir, 1);
    setP({ ...p, year: d.getFullYear(), month: d.getMonth() });
  };
  const month = MONTHS[p.month];
  const plural = (n, one, many) => (n > 1 ? many : one);
  const run = streak(sessions);
  const max = Math.max(1, ...s.genres.map((g) => g.count));
  const tiles = [
    [num(s.books), plural(s.books, 'livre lu', 'livres lus')],
    [num(s.pages), plural(s.pages, 'page lue', 'pages lues')],
    [s.rating === null ? '–' : s.rating.toFixed(1).replace('.', ','), 'note moyenne'],
    [num(s.chapters), plural(s.chapters, 'chapitre lu', 'chapitres lus')],
    [num(s.days), plural(s.days, 'jour de lecture', 'jours de lecture')],
    [num(s.pagesPerDay), 'pages par jour de lecture'],
  ];
  return (
    <>
      <div className="period">
        <div className="tabs" role="group" aria-label="Période">
          <button type="button" aria-pressed={p.mode === 'month'} onClick={() => setP({ ...p, mode: 'month' })}>Mois</button>
          <button type="button" aria-pressed={p.mode === 'year'} onClick={() => setP({ ...p, mode: 'year' })}>Année</button>
        </div>
        <div className="stepper">
          <button type="button" aria-label="Période précédente" onClick={() => step(-1)}>‹</button>
          <strong>{p.mode === 'month' ? `${month[0].toUpperCase()}${month.slice(1)} ${p.year}` : p.year}</strong>
          <button type="button" aria-label="Période suivante" onClick={() => step(1)}>›</button>
        </div>
      </div>
      {run > 0 && <div className="note">{run > 1 ? `Vous lisez depuis ${run} jours d’affilée.` : 'Votre série de lecture commence : 1 jour.'}</div>}
      <div className="tiles">{tiles.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}</div>
      {p.mode === 'month' ? (
        <Columns title="Pages lues par jour" every={5} empty="Aucune page enregistrée ce mois-ci."
          data={s.buckets.map((b) => ({ name: `${b.label} ${month}`, label: b.label, value: b.pages }))} />
      ) : (
        <>
          <Columns title="Livres lus par mois" empty="Aucun livre terminé cette année."
            data={s.buckets.map((b) => ({ name: b.label, label: b.label[0].toUpperCase(), value: b.books }))} />
          <Columns title="Pages lues par mois" empty="Aucune page enregistrée cette année."
            data={s.buckets.map((b) => ({ name: b.label, label: b.label[0].toUpperCase(), value: b.pages }))} />
        </>
      )}
      <section className="panel">
        <h2>Livres lus par genre</h2>
        {s.genres.map((g) => (
          <div key={g.id} className="genre-row"><span>{g.label}</span><div><i style={{ width: `${(g.count / max) * 100}%`, background: g.color }} /></div><b>{g.count}</b></div>
        ))}
      </section>
    </>
  );
}
