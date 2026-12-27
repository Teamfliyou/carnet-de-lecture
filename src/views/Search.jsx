import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { bookGenre, completeBook, discover, searchBooks } from '../lib/search.js';
import { GENRES, norm } from '../lib/genres.js';
import { STATUS, emptyBook, longDate, toInt, today } from '../lib/reading.js';
import { Cover, GenrePicker, genreVars } from './ui.jsx';

function Result({ book, onPick, dated }) {
  const soon = book.date > today();
  return (
    <button type="button" className="result" style={genreVars(bookGenre(book))} onClick={() => onPick(book)}>
      <Cover src={book.thumb} title={book.title} className="tiny" />
      <span className="info">
        <span className="title">{book.title}</span>
        <span className="muted">{book.author || 'Auteur non renseigné'}</span>
        {(soon || dated) && book.date
          ? <span className={soon ? 'tag status' : 'small muted'}>{soon ? 'À paraître le' : 'Paru le'} {longDate(book.date)}</span>
          : <span className="small muted">{[book.year, book.pages ? `${book.pages} pages` : '', book.publisher].filter(Boolean).join(' · ')}</span>}
      </span>
    </button>
  );
}

function Discover({ choice, setChoice, onPick }) {
  const { mode, genre } = choice;
  const [state, setState] = useState({ phase: 'loading', list: [] });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let on = true;
    setState({ phase: 'loading', list: [] });
    discover(mode, genre).then((list) => on && setState({ phase: 'ready', list }), () => on && setState({ phase: 'error', list: [] }));
    return () => { on = false; };
  }, [mode, genre, retry]);
  return (
    <>
      <div className="tabs" role="group" aria-label="Sélection">
        <button type="button" aria-pressed={mode === 'new'} onClick={() => setChoice({ mode: 'new', genre })}>Nouveautés</button>
        <button type="button" aria-pressed={mode === 'top'} onClick={() => setChoice({ mode: 'top', genre })}>Meilleures ventes</button>
      </div>
      <div className="chips" role="group" aria-label="Genre">
        {[{ id: 'all', label: 'Tous', color: '#4b2162', pale: '#ffffff', ink: '#4b2162' }, ...GENRES].map((g) => (
          <button key={g.id} type="button" className="chip" aria-pressed={genre === g.id} onClick={() => setChoice({ mode, genre: g.id })}
            style={{ '--g': g.color, '--g-pale': g.pale, '--g-ink': g.ink }}><i />{g.label}</button>
        ))}
      </div>
      <div aria-live="polite">
        {state.phase === 'loading' && <p className="muted">Chargement des livres du moment…</p>}
        {state.phase === 'error' && <div className="note">La sélection ne se charge pas. Vérifiez votre connexion. <button type="button" className="link" onClick={() => setRetry((n) => n + 1)}>Réessayer</button></div>}
        {state.phase === 'ready' && !state.list.length && <p className="muted">Rien dans ce rayon pour le moment.</p>}
      </div>
      <div className="results">{state.list.map((b) => <Result key={b.id} book={b} dated={mode === 'new'} onPick={onPick} />)}</div>
    </>
  );
}

export default function Search({ googleKey, owned, onSave, onOpen, onManual, onForm }) {
  const [text, setText] = useState('');
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({ phase: 'idle', results: [] });
  const [choice, setChoice] = useState({ mode: 'new', genre: 'all' });
  const [picked, setPicked] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const pickCtrl = useRef(null);
  const query = text.trim();

  useEffect(() => {
    if (query.length < 2) { setState({ phase: 'idle', results: [] }); return undefined; }
    const ctrl = new AbortController();
    setState((s) => ({ ...s, phase: 'loading' }));
    const t = setTimeout(async () => {
      try {
        const onUpdate = (results) => setState({ phase: results.length ? 'more' : 'loading', results });
        const results = await searchBooks(query, { signal: ctrl.signal, googleKey, onUpdate });
        if (!ctrl.signal.aborted) setState({ phase: 'ready', results });
      } catch {
        if (!ctrl.signal.aborted) setState({ phase: 'error', results: [] });
      }
    }, 500);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query, googleKey, retry]);

  useEffect(() => () => pickCtrl.current?.abort(), []);

  const scroll = useRef(0);
  const main = () => document.querySelector('main');
  useLayoutEffect(() => { main().scrollTop = picked ? 0 : scroll.current; }, [!!picked]);

  const pick = async (found) => {
    scroll.current = main().scrollTop;
    const ctrl = new AbortController();
    pickCtrl.current = ctrl;
    setPicked({ ...found, genre: bookGenre(found) });
    setLoading(true);
    const full = await completeBook(found, { signal: ctrl.signal });
    if (ctrl.signal.aborted) return;
    setPicked((p) => ({ ...full, genre: p.touched ? p.genre : bookGenre(full), touched: p.touched }));
    setLoading(false);
  };
  const unpick = () => { pickCtrl.current?.abort(); setPicked(null); setLoading(false); };

  if (picked) {
    const toBook = (status) => ({
      ...emptyBook(), status, title: picked.title, author: picked.author, genre: picked.genre, cover: picked.cover,
      pages: toInt(picked.pages), chapters: picked.chapters, year: picked.year, publisher: picked.publisher, isbn: picked.isbn, summary: picked.summary,
      date: status === 'done' ? today() : '',
    });
    const save = async (status) => { setSaving(true); await onSave(toBook(status)); setSaving(false); };
    const mine = owned.find((b) => norm(b.title) === norm(picked.title) && norm(b.author) === norm(picked.author));
    const facts = [['Pages', picked.pages], ['Chapitres', picked.chapters], [picked.date > today() ? 'À paraître le' : 'Parution', longDate(picked.date) || picked.year], ['Éditeur', picked.publisher], ['ISBN', picked.isbn]];
    return (
      <article className="sheet" style={genreVars(picked.genre)}>
        <button type="button" className="btn line" onClick={unpick}>← Retour</button>
        <div className="hero">
          <Cover src={picked.cover} title={picked.title} className="big" />
          <div className="info">
            <h2>{picked.title}</h2>
            <div className="muted">{picked.author || 'Auteur non renseigné'}</div>
            <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </div>
        </div>
        {mine && <div className="note">Ce livre est déjà dans votre carnet ({STATUS[mine.status].toLowerCase()}). <button type="button" className="link" onClick={() => onOpen(mine.id)}>Ouvrir ma fiche</button></div>}
        <div className="actions">
          <button type="button" className="btn pink" disabled={loading || saving} onClick={() => save('reading')}>Je le lis</button>
          <button type="button" className="btn purple" disabled={loading || saving} onClick={() => save('toread')}>À lire plus tard</button>
          <button type="button" className="btn line" disabled={loading || saving} onClick={() => onForm(toBook('done'))}>Déjà lu</button>
        </div>
        <div className="progress">
          <h3>Mon édition</h3>
          {loading ? <p className="muted">Recherche du nombre de pages…</p> : (
            <>
              {picked.editions?.length > 1 && (
                <div className="editions" role="group" aria-label="Édition">
                  {picked.editions.map((e) => (
                    <button key={`${e.publisher}-${e.pages}`} type="button" aria-pressed={e.pages === picked.pages && e.publisher === picked.publisher} onClick={() => setPicked((p) => ({ ...p, ...e }))}>
                      <b>{e.pages} pages</b><span>{[e.publisher, e.year].filter(Boolean).join(', ')}</span>
                    </button>
                  ))}
                </div>
              )}
              <label className="field">Nombre de pages
                <input type="number" inputMode="numeric" min="0" value={picked.pages || ''} placeholder="Inconnu : à compléter si vous l’avez" onChange={(e) => setPicked((p) => ({ ...p, pages: toInt(e.target.value) }))} />
              </label>
            </>
          )}
        </div>
        <div>
          <h3>Résumé</h3>
          <p className="text">{picked.summary || (loading ? 'Recherche du résumé…' : 'Aucun résumé trouvé. Vous pourrez l’écrire vous-même.')}</p>
        </div>
        <div>
          <h3>Genre</h3>
          <GenrePicker value={picked.genre} onPick={(genre) => setPicked((p) => ({ ...p, genre, touched: true }))} />
        </div>
      </article>
    );
  }

  return (
    <div className="search">
      <label className="field">Quel livre cherchez-vous ?
        <input type="search" value={text} enterKeyHint="search" placeholder="Titre, auteur ou ISBN" onChange={(e) => setText(e.target.value)} />
      </label>
      <div aria-live="polite">
        {state.phase === 'loading' && !state.results.length && <p className="muted">Recherche…</p>}
        {state.phase === 'error' && (
          <div className="note">Les catalogues ne répondent pas. Vérifiez votre connexion.
            <button type="button" className="link" onClick={() => setRetry((n) => n + 1)}>Réessayer</button></div>
        )}
        {state.phase === 'ready' && !state.results.length && <p className="muted">Aucun livre trouvé pour « {query} ».</p>}
        {state.phase === 'more' && <p className="small muted">D’autres catalogues sont en cours de lecture…</p>}
      </div>
      <div className="results" data-stale={state.phase === 'loading'}>
        {state.results.map((b) => <Result key={b.id} book={b} onPick={pick} />)}
      </div>
      {state.phase === 'idle' && <Discover choice={choice} setChoice={setChoice} onPick={pick} />}
      {(state.phase === 'ready' || state.phase === 'error') && (
        <button type="button" className="btn line" onClick={() => onManual(query)}>Remplir la fiche moi-même</button>
      )}
    </div>
  );
}
