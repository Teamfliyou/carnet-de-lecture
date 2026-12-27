import { useState } from 'react';
import { genreOf } from '../lib/genres.js';
import { STATUS, longDate, percent, today } from '../lib/reading.js';
import { Bar, Cover, StarPicker, genreVars, place } from './ui.jsx';

function Progress({ book, onProgress }) {
  const [page, setPage] = useState('');
  const [chapter, setChapter] = useState('');
  const [date, setDate] = useState(today());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (finish) => {
    setBusy(true);
    const err = await onProgress({ page, chapter, date, finish });
    setBusy(false);
    setError(err);
    if (!err) { setPage(''); setChapter(''); }
  };
  return (
    <form className="progress" onSubmit={(e) => { e.preventDefault(); send(false); }}>
      <h3>Où en êtes-vous ?</h3>
      {book.status === 'reading' && (
        <>
          <div className="strong">{place(book) || 'Lecture commencée'}</div>
          <div className="barline"><Bar value={percent(book)} /><b>{percent(book)} %</b></div>
        </>
      )}
      <div className="row">
        <label className="field">Page
          <input type="number" inputMode="numeric" min="0" value={page} placeholder={String(book.page)} onChange={(e) => { setPage(e.target.value); setError(''); }} />
        </label>
        <label className="field">Chapitre
          <input type="number" inputMode="numeric" min="0" value={chapter} placeholder={String(book.chapter)} onChange={(e) => { setChapter(e.target.value); setError(''); }} />
        </label>
        <label className="field date">Lu le
          <input type="date" value={date} max={today()} onChange={(e) => { setDate(e.target.value); setError(''); }} />
        </label>
      </div>
      {error && <div role="alert" className="error">{error}</div>}
      <div className="actions">
        <button type="submit" className="btn pink" disabled={busy}>Enregistrer</button>
        <button type="button" className="btn line" disabled={busy} onClick={() => send(true)}>J’ai fini ce livre</button>
      </div>
    </form>
  );
}

const step = (s) => {
  const pages = s.toPage - s.fromPage;
  return [
    s.toPage !== s.fromPage ? `page ${s.fromPage} → ${s.toPage}` : '',
    s.toChapter !== s.fromChapter ? `chapitre ${s.fromChapter} → ${s.toChapter}` : '',
    pages > 0 ? `${pages} ${pages > 1 ? 'pages lues' : 'page lue'}` : '',
    s.finished ? 'livre terminé' : '',
  ].filter(Boolean).join(' · ');
};

export default function Detail({ book, sessions, onBack, onProgress, onUndo, onRate, onEdit, onRemove }) {
  const [confirm, setConfirm] = useState(false);
  const facts = [
    ['Pages', book.pages], ['Chapitres', book.chapters], ['Parution', book.year], ['Éditeur', book.publisher], ['ISBN', book.isbn],
    ['Commencé le', longDate(book.startDate)], ['Lu le', longDate(book.date)],
  ];
  return (
    <article className="sheet" style={genreVars(book.genre)}>
      <button type="button" className="btn line" onClick={onBack}>← Retour</button>
      <div className="hero">
        <Cover src={book.cover} title={book.title} className="big" />
        <div className="info">
          <h2>{book.title}</h2>
          <div className="muted">{book.author || 'Auteur non renseigné'}</div>
          <span className="tags"><span className="tag">{genreOf(book.genre).label}</span><span className="tag status">{STATUS[book.status]}</span></span>
          <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        </div>
      </div>
      {book.status === 'done'
        ? <div><h3>Ma note</h3><StarPicker value={book.rating} onPick={onRate} /></div>
        : <Progress book={book} onProgress={onProgress} />}
      <div>
        <h3>Résumé</h3>
        <p className="text">{book.summary || 'Pas encore de résumé.'}</p>
      </div>
      {sessions.length > 0 && (
        <div>
          <h3>Mes étapes de lecture</h3>
          <ul className="steps">
            {sessions.map((s) => <li key={s.id}><b>{longDate(s.date)}</b><span>{step(s)}</span></li>)}
          </ul>
          <button type="button" className="link" onClick={onUndo}>Annuler la dernière étape</button>
        </div>
      )}
      <div className="actions">
        <button type="button" className="btn purple" onClick={onEdit}>Modifier</button>
        <button type="button" className="btn danger" onClick={() => (confirm ? onRemove() : setConfirm(true))}>{confirm ? 'Confirmer la suppression' : 'Supprimer'}</button>
      </div>
    </article>
  );
}
