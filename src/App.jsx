import { useCallback, useEffect, useRef, useState } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { applyProgress, emptyBook, newId, normalizeForm, sessionsOf, today, undoProgress } from './lib/reading.js';
import { loadAll, makeBackup, parseBackup, saveGoogleKey, write } from './lib/store.js';
import { coverFromUrl, isNative, shareBackup } from './lib/device.js';
import { checkUpdate, installUpdate } from './lib/update.js';
import Library from './views/Library.jsx';
import Search from './views/Search.jsx';
import Detail from './views/Detail.jsx';
import BookForm from './views/BookForm.jsx';
import Stats from './views/Stats.jsx';
import Settings from './views/Settings.jsx';

const upsert = (list, items) => {
  const map = new Map(list.map((x) => [x.id, x]));
  items.forEach((x) => map.set(x.id, x));
  return [...map.values()];
};

export default function App() {
  const [data, setData] = useState(null);
  const [stack, setStack] = useState([{ view: 'library' }]);
  const [toast, setToast] = useState('');
  const [fatal, setFatal] = useState('');
  const [update, setUpdate] = useState(null);
  const [installing, setInstalling] = useState(false);
  const main = useRef(null);
  const dataRef = useRef(null);
  dataRef.current = data;
  const here = stack[stack.length - 1];

  useEffect(() => {
    loadAll().then(setData, () => setFatal('Impossible d’ouvrir le carnet sur cet appareil. Fermez puis relancez l’application.'));
  }, []);

  // À l'ouverture et à chaque retour dans l'application, au plus une fois par heure.
  useEffect(() => {
    let last = 0;
    const look = () => {
      if (document.hidden || Date.now() - last < 3600e3) return;
      last = Date.now();
      checkUpdate(__APP_VERSION__).then((u) => u && setUpdate(u), () => {});
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  const runUpdate = async () => {
    setInstalling(true);
    try { await installUpdate(update); } catch { window.open(update.url, '_blank'); }
    setInstalling(false);
  };
  const lookNow = async () => {
    try {
      const u = await checkUpdate(__APP_VERSION__);
      setUpdate(u);
      setToast(u ? `La version ${u.version} est disponible.` : 'Vous avez la dernière version.');
    } catch { setToast('Impossible de vérifier pour l’instant.'); }
  };

  const go = (view, extra) => setStack((s) => [...s, { view, ...extra }]);
  const tab = (view) => setStack(view === 'library' ? [{ view }] : [{ view: 'library' }, { view }]);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  useEffect(() => { main.current?.scrollTo(0, 0); window.scrollTo(0, 0); }, [stack]);

  const depth = useRef(1);
  depth.current = stack.length;
  useEffect(() => {
    if (!isNative) return undefined;
    const sub = NativeApp.addListener('backButton', () => (depth.current > 1 ? back() : NativeApp.exitApp()));
    return () => { sub.then((s) => s.remove()); };
  }, [back]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Écrit d'abord sur l'appareil, puis met à jour l'écran : ce qui s'affiche est vraiment enregistré.
  const commit = async (change) => {
    try {
      await write(change);
    } catch {
      setToast('Enregistrement impossible : vérifiez l’espace libre du téléphone.');
      return false;
    }
    const { books = [], sessions = [], deleteBooks = [], deleteSessions = [] } = change;
    setData((d) => ({
      ...d,
      books: upsert(d.books, books).filter((b) => !deleteBooks.includes(b.id)),
      sessions: upsert(d.sessions, sessions).filter((s) => !deleteSessions.includes(s.id)),
    }));
    return true;
  };

  const keepCoverOffline = async (id, url) => {
    try {
      const cover = await coverFromUrl(url);
      const book = dataRef.current.books.find((b) => b.id === id);
      if (book?.cover === url) await commit({ books: [{ ...book, cover }] });
    } catch { /* l'image en ligne reste utilisée */ }
  };

  const saveBook = async (form) => {
    const previous = data.books.find((b) => b.id === form.id);
    const book = normalizeForm({ ...form, id: form.id || newId(), createdAt: form.createdAt || Date.now() }, previous, data.sessions);
    if (!(await commit({ books: [book] }))) return;
    if (book.cover.startsWith('https:')) keepCoverOffline(book.id, book.cover);
    setToast(previous ? 'Modifications enregistrées.' : 'Livre ajouté au carnet.');
    setStack([{ view: 'library' }, { view: 'detail', id: book.id }]);
  };

  const progress = async (book, input) => {
    const res = applyProgress(book, input);
    if (res.error) return res.error;
    if (await commit({ books: [res.book], sessions: [res.session] })) {
      setToast(res.session.finished ? 'Bravo, livre terminé !' : 'Progression enregistrée.');
    }
    return '';
  };

  const undo = async (book) => {
    const last = sessionsOf(data.sessions, book.id)[0];
    if (last && await commit({ books: [undoProgress(book, last)], deleteSessions: [last.id] })) setToast('Dernière étape annulée.');
  };

  const remove = async (book) => {
    if (await commit({ deleteBooks: [book.id], deleteSessions: sessionsOf(data.sessions, book.id).map((s) => s.id) })) {
      setToast('Livre supprimé.');
      tab('library');
    }
  };

  const importBackup = async (text) => {
    try {
      const backup = parseBackup(text);
      if (await commit(backup)) {
        setToast(`${backup.books.length} livre(s) restauré(s).`);
        tab('library');
      }
    } catch (e) { setToast(e.message); }
  };

  const exportBackup = async () => {
    try { await shareBackup(makeBackup(data.books, data.sessions), `carnet-de-lecture-${today()}.json`); }
    catch { setToast('La sauvegarde n’a pas pu être partagée.'); }
  };

  if (fatal) return <p className="empty" role="alert">{fatal}</p>;
  if (!data) return null;

  const book = here.id && data.books.find((b) => b.id === here.id);
  const reading = data.books.filter((b) => b.status === 'reading').length;
  const done = data.books.filter((b) => b.status === 'done').length;
  const inStats = here.view === 'stats';
  const inAdd = here.view === 'search';
  const nav = (
    <>
      <button type="button" className={!inStats && !inAdd ? 'on' : ''} onClick={() => tab('library')}><span className="wide">Bibliothèque</span><span className="narrow">Livres</span></button>
      <button type="button" className="add" onClick={() => tab('search')}>+ Ajouter<span className="wide"> un livre</span></button>
      <button type="button" className={inStats ? 'on' : ''} onClick={() => tab('stats')}><span className="wide">Statistiques</span><span className="narrow">Stats</span></button>
    </>
  );

  return (
    <div className="app">
      <header>
        <div>
          <h1>Mon carnet de lecture</h1>
          <div className="sub">{reading} en cours · {done} {done > 1 ? 'livres lus' : 'livre lu'}</div>
        </div>
        <nav className="top">{nav}</nav>
        <button type="button" className="gear" aria-label="Réglages et sauvegarde" onClick={() => tab('settings')}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg>
        </button>
      </header>
      {update && (
        <div className="update" role="status">
          <span>La version {update.version} est prête.</span>
          <button type="button" className="btn pink" disabled={installing} onClick={runUpdate}>{installing ? 'Téléchargement…' : 'Mettre à jour'}</button>
        </div>
      )}
      <main ref={main}>
        {here.view === 'library' && <Library books={data.books} onOpen={(id) => go('detail', { id })} onAdd={() => tab('search')} />}
        {here.view === 'search' && (
          <Search
            googleKey={data.googleKey} owned={data.books}
            onSave={saveBook} onOpen={(id) => go('detail', { id })}
            onManual={(title) => go('form', { form: { ...emptyBook(), title } })}
            onForm={(form) => go('form', { form })}
          />
        )}
        {here.view === 'detail' && book && (
          <Detail
            key={book.id} book={book} sessions={sessionsOf(data.sessions, book.id)}
            onBack={back} onProgress={(i) => progress(book, i)} onUndo={() => undo(book)}
            onRate={(rating) => commit({ books: [{ ...book, rating }] })}
            onEdit={() => go('form', { form: { ...book } })} onRemove={() => remove(book)}
          />
        )}
        {here.view === 'form' && <BookForm initial={here.form} onSave={saveBook} onCancel={back} />}
        {here.view === 'stats' && <Stats books={data.books} sessions={data.sessions} />}
        {here.view === 'settings' && (
          <Settings
            googleKey={data.googleKey} onExport={exportBackup} onImport={importBackup} onLook={isNative ? lookNow : null}
            onKey={async (k) => {
              try { await saveGoogleKey(k); setData((d) => ({ ...d, googleKey: k })); setToast('Clé enregistrée.'); }
              catch { setToast('La clé n’a pas pu être enregistrée.'); }
            }}
          />
        )}
      </main>
      <nav className="bottom">{nav}</nav>
      <div className="toast" role="status" data-on={!!toast}>{toast}</div>
    </div>
  );
}
