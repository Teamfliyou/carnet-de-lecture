import { useState } from 'react';
import { GENRES, genreOf } from '../lib/genres.js';
import { STATUS, longDate, percent } from '../lib/reading.js';
import { Bar, Cover, Stars, genreVars, place } from './ui.jsx';

const ORDER = { reading: 0, toread: 1, done: 2 };
const TABS = [['all', 'Tous'], ['reading', 'En cours'], ['toread', 'À lire'], ['done', 'Lus']];

export default function Library({ books, onOpen, onAdd }) {
  const [status, setStatus] = useState('all');
  const [genre, setGenre] = useState('all');
  const shown = books
    .filter((b) => (status === 'all' || b.status === status) && (genre === 'all' || b.genre === genre))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  if (!books.length) {
    return (
      <div className="empty">
        <h2>Votre carnet est vide</h2>
        <p>Tapez le titre d’un livre : sa couverture, son auteur, ses pages et son résumé se remplissent tout seuls.</p>
        <button type="button" className="btn pink" onClick={onAdd}>Ajouter mon premier livre</button>
      </div>
    );
  }
  return (
    <>
      <div className="tabs" role="group" aria-label="Statut">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={status === id} onClick={() => setStatus(id)}>{label}</button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Filtrer par genre">
        {[{ id: 'all', label: 'Tous les genres', color: '#4b2162', pale: '#ffffff', ink: '#4b2162' }, ...GENRES].map((g) => (
          <button key={g.id} type="button" className="chip" aria-pressed={genre === g.id} onClick={() => setGenre(g.id)}
            style={{ '--g': g.color, '--g-pale': g.pale, '--g-ink': g.ink }}><i />{g.label}</button>
        ))}
      </div>
      {!shown.length && <div className="empty">Aucune lecture ici pour le moment.</div>}
      <div className="grid">
        {shown.map((b) => (
          <button key={b.id} type="button" className="card" style={genreVars(b.genre)} onClick={() => onOpen(b.id)}>
            <Cover src={b.cover} title={b.title} />
            <span className="info">
              <span className="title">{b.title}</span>
              <span className="muted">{b.author || 'Auteur non renseigné'}</span>
              {b.status === 'reading' && (
                <>
                  <span className="small strong">{place(b) || 'Lecture commencée'}</span>
                  <span className="barline"><Bar value={percent(b)} /><b>{percent(b)} %</b></span>
                </>
              )}
              {b.status === 'done' && <><span className="small muted">Lu le {longDate(b.date)}</span><Stars value={b.rating} /></>}
              {b.status === 'toread' && <span className="small muted">{STATUS.toread}{b.pages ? ` · ${b.pages} pages` : ''}</span>}
              <span className="tag">{genreOf(b.genre).label}</span>
              {b.status !== 'reading' && b.summary && <span className="excerpt">{b.summary}</span>}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
