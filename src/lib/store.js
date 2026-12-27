// Stockage sur le téléphone (IndexedDB) : tout reste disponible sans connexion.
import { emptyBook, newId, toInt } from './reading.js';

let opening;
const open = () => (opening ||= new Promise((resolve, reject) => {
  const req = indexedDB.open('carnet-de-lecture', 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore('books', { keyPath: 'id' });
    req.result.createObjectStore('sessions', { keyPath: 'id' });
    req.result.createObjectStore('settings');
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
}));

async function transaction(mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['books', 'sessions', 'settings'], mode);
    const out = work(tx);
    tx.oncomplete = () => resolve(out);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export async function loadAll() {
  const reqs = await transaction('readonly', (tx) => [
    tx.objectStore('books').getAll(), tx.objectStore('sessions').getAll(), tx.objectStore('settings').get('googleKey'),
  ]);
  return { books: reqs[0].result, sessions: reqs[1].result, googleKey: reqs[2].result || '' };
}

export const write = ({ books = [], sessions = [], deleteBooks = [], deleteSessions = [] }) =>
  transaction('readwrite', (tx) => {
    books.forEach((b) => tx.objectStore('books').put(b));
    sessions.forEach((s) => tx.objectStore('sessions').put(s));
    deleteBooks.forEach((id) => tx.objectStore('books').delete(id));
    deleteSessions.forEach((id) => tx.objectStore('sessions').delete(id));
  });

export const saveGoogleKey = (key) => transaction('readwrite', (tx) => { tx.objectStore('settings').put(key, 'googleKey'); });

const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Ce fichier n’est pas une sauvegarde du carnet.'); }
  if (data?.app !== 'carnet-de-lecture' || !Array.isArray(data.books) || !Array.isArray(data.sessions)) {
    throw new Error('Ce fichier n’est pas une sauvegarde du carnet.');
  }
  const books = data.books.filter((b) => b && b.title).map((b) => {
    const book = { ...emptyBook(), ...b, id: String(b.id || newId()), title: String(b.title), author: String(b.author || '') };
    if (!['toread', 'reading', 'done'].includes(book.status)) book.status = 'toread';
    if (book.status === 'done' && !isDay(book.date)) throw new Error(`Date de fin illisible pour « ${book.title} ».`);
    for (const k of ['pages', 'chapters', 'page', 'chapter']) book[k] = toInt(book[k]);
    book.rating = Math.min(5, toInt(book.rating));
    if (!/^(data:image\/|https:\/\/)/.test(book.cover)) book.cover = '';
    return book;
  });
  const ids = new Set(books.map((b) => b.id));
  const sessions = data.sessions.filter((s) => s?.id && s.before && ids.has(s.bookId) && isDay(s.date)
    && [s.fromPage, s.toPage, s.fromChapter, s.toChapter, s.createdAt].every(Number.isFinite));
  return { books, sessions };
}

export const makeBackup = (books, sessions) =>
  JSON.stringify({ app: 'carnet-de-lecture', version: 1, exportedAt: new Date().toISOString(), books, sessions });
