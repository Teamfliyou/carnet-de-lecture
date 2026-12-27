import { useState } from 'react';
import { GENRES, genreOf } from '../lib/genres.js';

export const genreVars = (id) => {
  const g = genreOf(id);
  return { '--g': g.color, '--g-pale': g.pale, '--g-ink': g.ink };
};

export function Cover({ src, title, className = '' }) {
  const [broken, setBroken] = useState('');
  if (src && broken !== src) return <img className={`cover ${className}`} src={src} alt="" loading="lazy" onError={() => setBroken(src)} />;
  return <span className={`cover none ${className}`}><span>{title}</span></span>;
}

export const Bar = ({ value }) => (
  <span className="bar" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Progression">
    <span style={{ width: `${value}%` }} />
  </span>
);

export const Stars = ({ value }) => (
  <span className="stars" role="img" aria-label={value ? `${value} sur 5` : 'Pas encore noté'}>{'★'.repeat(value) + '☆'.repeat(5 - value)}</span>
);

export const StarPicker = ({ value, onPick }) => (
  <div className="starpick" role="group" aria-label="Note sur 5">
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" aria-label={`${n} sur 5`} aria-pressed={value === n} onClick={() => onPick(n === value ? 0 : n)}>{n <= value ? '★' : '☆'}</button>
    ))}
  </div>
);

export const GenrePicker = ({ value, onPick }) => (
  <div className="chips wrap" role="group" aria-label="Genre">
    {GENRES.map((g) => (
      <button key={g.id} type="button" className="chip" style={genreVars(g.id)} aria-pressed={value === g.id} onClick={() => onPick(g.id)}>{g.label}</button>
    ))}
  </div>
);

export const num = (n) => n.toLocaleString('fr-FR');
export const place = (b) => [
  b.page || b.pages ? `Page ${b.page}${b.pages ? ` / ${b.pages}` : ''}` : '',
  b.chapter || b.chapters ? `Chapitre ${b.chapter}${b.chapters ? ` / ${b.chapters}` : ''}` : '',
].filter(Boolean).join(' · ');
