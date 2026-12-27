// Règles du carnet : progression, fin de lecture, statistiques. Aucun accès à l'écran ni au stockage.

export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const STATUS = { toread: 'À lire', reading: 'En cours', done: 'Lu' };

const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDay(new Date());
export const longDate = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return y && m && d ? `${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}` : '';
};
export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const toInt = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const emptyBook = () => ({
  id: '', title: '', author: '', genre: 'contemp', status: 'reading', rating: 0,
  pages: 0, chapters: 0, page: 0, chapter: 0, startDate: '', date: '',
  summary: '', cover: '', year: '', publisher: '', isbn: '', createdAt: 0,
});

export function percent(book) {
  if (book.status === 'done') return 100;
  if (book.pages) return Math.min(100, Math.round((book.page / book.pages) * 100));
  if (book.chapters) return Math.min(100, Math.round((book.chapter / book.chapters) * 100));
  return 0;
}

const snapshot = ({ status, page, chapter, startDate, date }) => ({ status, page, chapter, startDate, date });

// Enregistre « je suis page X, chapitre Y ». Une valeur laissée vide ne change pas.
export function applyProgress(book, { page, chapter, date, finish = false }) {
  const blank = (v) => v === '' || v === undefined || v === null;
  if (!date) return { error: 'Choisissez une date.' };
  if (date > today()) return { error: 'La date ne peut pas être dans le futur.' };
  let p = blank(page) ? book.page : toInt(page);
  let c = blank(chapter) ? book.chapter : toInt(chapter);
  if (finish) {
    p = book.pages || p;
    c = book.chapters || c;
  } else {
    if (book.pages && p > book.pages) return { error: `Ce livre compte ${book.pages} pages. Si votre édition est différente, corrigez-le avec « Modifier ».` };
    if (book.chapters && c > book.chapters) return { error: `Ce livre compte ${book.chapters} chapitres. Vous pouvez le corriger avec « Modifier ».` };
    if (p === book.page && c === book.chapter) return { error: 'Indiquez une nouvelle page ou un nouveau chapitre.' };
  }
  const done = finish || (book.pages > 0 && p === book.pages);
  if (done && book.chapters) c = book.chapters;
  const session = {
    id: newId(), bookId: book.id, date, createdAt: Date.now(),
    fromPage: book.page, toPage: p, fromChapter: book.chapter, toChapter: c,
    finished: done, before: snapshot(book),
  };
  const next = {
    ...book, page: p, chapter: c,
    status: done ? 'done' : 'reading',
    startDate: book.startDate || date,
    date: done ? date : '',
  };
  return { book: next, session };
}

export const sessionsOf = (sessions, bookId) =>
  sessions.filter((s) => s.bookId === bookId).sort((a, b) => b.createdAt - a.createdAt);

export const undoProgress = (book, session) => ({ ...book, ...session.before });

// Remet la fiche en cohérence quand on change le statut à la main.
export function normalizeForm(form, previous, sessions = []) {
  const b = { ...form, title: form.title.trim(), author: form.author.trim(), pages: toInt(form.pages), chapters: toInt(form.chapters) };
  if (b.status === 'done') {
    b.date = b.date || today();
    b.page = b.pages || b.page;
    b.chapter = b.chapters || b.chapter;
  } else {
    b.date = '';
    b.rating = 0;
    if (previous?.status === 'done') {
      const last = sessionsOf(sessions, b.id)[0];
      const resume = last && !last.finished;
      b.page = resume ? last.toPage : 0;
      b.chapter = resume ? last.toChapter : 0;
    }
    if (b.status === 'toread') { b.page = 0; b.chapter = 0; b.startDate = ''; }
    if (b.status === 'reading') b.startDate = b.startDate || today();
    if (b.pages) b.page = Math.min(b.page, b.pages);
    if (b.chapters) b.chapter = Math.min(b.chapter, b.chapters);
  }
  return b;
}

// Tout ce qui a été lu, jour par jour. Un livre ajouté comme « déjà lu » n'a pas
// d'étapes : ses pages manquantes sont comptées à sa date de fin.
export function readingEvents(books, sessions) {
  const known = new Map(books.map((b) => [b.id, { pages: 0, chapters: 0 }]));
  const events = [];
  for (const s of sessions) {
    const sum = known.get(s.bookId);
    if (!sum) continue;
    const pages = s.toPage - s.fromPage;
    const chapters = s.toChapter - s.fromChapter;
    sum.pages += pages;
    sum.chapters += chapters;
    events.push({ date: s.date, pages, chapters, tracked: true });
  }
  for (const b of books) {
    if (b.status !== 'done') continue;
    const sum = known.get(b.id);
    const pages = Math.max(0, b.pages - sum.pages);
    const chapters = Math.max(0, b.chapters - sum.chapters);
    if (pages || chapters) events.push({ date: b.date, pages, chapters, tracked: false });
  }
  return events;
}

export function streak(sessions, now = new Date()) {
  const days = new Set(sessions.map((s) => s.date));
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(isoDay(d))) d.setDate(d.getDate() - 1); // la journée en cours n'est pas finie
  let n = 0;
  while (days.has(isoDay(d))) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}

export function computeStats(books, sessions, { mode, year, month }, genres) {
  const monthKey = (m) => `${year}-${pad(m + 1)}`;
  const inPeriod = (date) => String(date).startsWith(mode === 'month' ? monthKey(month) : `${year}-`);
  const events = readingEvents(books, sessions);
  const sum = (list, key) => Math.max(0, list.reduce((t, e) => t + e[key], 0));
  const done = books.filter((b) => b.status === 'done');
  const finished = done.filter((b) => inPeriod(b.date));
  const period = events.filter((e) => inPeriod(e.date));
  const rated = finished.filter((b) => b.rating > 0);
  const days = new Set(period.filter((e) => e.tracked).map((e) => e.date)).size;
  const tracked = sum(period.filter((e) => e.tracked), 'pages');
  const perBucket = mode === 'month'
    ? Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => ({
      label: String(i + 1), pages: sum(events.filter((e) => e.date === `${monthKey(month)}-${pad(i + 1)}`), 'pages'),
    }))
    : MONTHS.map((m, i) => ({
      label: m,
      pages: sum(events.filter((e) => e.date.startsWith(monthKey(i))), 'pages'),
      books: done.filter((b) => b.date.startsWith(monthKey(i))).length,
    }));
  return {
    books: finished.length,
    pages: sum(period, 'pages'),
    chapters: sum(period, 'chapters'),
    rating: rated.length ? rated.reduce((t, b) => t + b.rating, 0) / rated.length : null,
    days,
    pagesPerDay: days ? Math.round(tracked / days) : 0,
    genres: genres.map((g) => ({ ...g, count: finished.filter((b) => b.genre === g.id).length })),
    buckets: perBucket,
  };
}
