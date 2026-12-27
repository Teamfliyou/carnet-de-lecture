import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProgress, computeStats, emptyBook, isoDay, normalizeForm, streak, today, undoProgress } from '../src/lib/reading.js';
import { addResults, completeBook, isbnOf, searchBooks } from '../src/lib/search.js';
import { fromBnf, fromGoogle, fromOpenLibrary, sameBook } from '../src/lib/sources.js';
import { GENRES, guessGenre } from '../src/lib/genres.js';
import { isNewer, updateFrom } from '../src/lib/update.js';
import { makeBackup, parseBackup } from '../src/lib/store.js';

const mk = (x) => ({ ...emptyBook(), id: 'a', title: 'T', pages: 300, chapters: 20, ...x });
const go = (b, i) => { const r = applyProgress(b, i); assert.equal(r.error, undefined); return r; };

test('la progression s’additionne, se corrige et se termine sans compter deux fois', () => {
  const s = [];
  let r = go(mk(), { page: '50', chapter: '3', date: '2026-01-31' }); s.push(r.session);
  r = go(r.book, { page: '120', chapter: '', date: '2026-02-01' }); s.push(r.session);
  assert.equal(r.book.chapter, 3);
  r = go(r.book, { page: '100', date: '2026-02-01' }); s.push(r.session);
  r = go(r.book, { finish: true, date: '2026-02-10' }); s.push(r.session);
  assert.equal(r.book.status, 'done');
  assert.equal(r.book.page, 300);
  const jan = computeStats([r.book], s, { mode: 'month', year: 2026, month: 0 }, GENRES);
  const feb = computeStats([r.book], s, { mode: 'month', year: 2026, month: 1 }, GENRES);
  const all = computeStats([r.book], s, { mode: 'year', year: 2026, month: 0 }, GENRES);
  assert.deepEqual([jan.pages, jan.books, feb.pages, feb.books, all.pages, all.chapters], [50, 0, 250, 1, 300, 20]);
  assert.equal(feb.days, 2);
  const undone = undoProgress(r.book, s[3]);
  assert.deepEqual([undone.status, undone.page, undone.date], ['reading', 100, '']);
});

test('atteindre la dernière page termine le livre ; la dépasser est refusé', () => {
  assert.equal(go(mk(), { page: 300, date: today() }).book.status, 'done');
  assert.match(applyProgress(mk(), { page: 301, date: today() }).error, /300 pages/);
  assert.ok(applyProgress(mk(), { page: '', chapter: '', date: today() }).error);
  assert.ok(applyProgress(mk(), { page: 5, date: '2999-01-01' }).error);
});

test('un livre « déjà lu » compte ses pages à sa date de fin, sans créer de série', () => {
  const b = normalizeForm(mk({ status: 'done', date: '2025-06-03', rating: 4 }));
  const s = computeStats([b], [], { mode: 'year', year: 2025, month: 0 }, GENRES);
  assert.deepEqual([s.pages, s.books, s.rating, s.days, s.buckets[5].books], [300, 1, 4, 0, 1]);
});

test('série de jours, y compris au changement d’heure', () => {
  const now = new Date(2026, 2, 30, 9);
  const day = (n) => ({ date: isoDay(new Date(2026, 2, 30 - n)) });
  assert.equal(streak([day(1), day(2), day(3), day(5)], now), 3);
  assert.equal(streak([day(0)], now), 1);
  assert.equal(streak([day(2)], now), 0);
});

test('repasser un livre lu en « en cours » remet la progression à zéro', () => {
  const done = mk({ status: 'done', date: '2026-01-01', page: 300, chapter: 20, rating: 5 });
  const b = normalizeForm({ ...done, status: 'reading' }, done, []);
  assert.deepEqual([b.page, b.chapter, b.date], [0, 0, '']);
});

test('les deux bases sont fusionnées en une seule fiche', () => {
  const g = fromGoogle({ id: 'g1', volumeInfo: { title: 'L’Étranger', authors: ['Albert Camus'], description: '<p>Le récit &amp; la mer</p>', imageLinks: { thumbnail: 'http://x/y?a=1&edge=curl' } } });
  const o = fromOpenLibrary({ key: '/works/OL1W', title: 'The Stranger', author_name: ['Albert Camus'], number_of_pages_median: 180, editions: { docs: [{ key: '/books/OL1M', title: "L'étranger" }] } });
  const [b, ...rest] = addResults([g], [o], 'l’étranger');
  assert.equal(rest.length, 0);
  assert.deepEqual([b.pages, b.summary, b.olWork, b.cover], [180, 'Le récit & la mer', '/works/OL1W', 'https://x/y?a=1']);
});

test('un catalogue en panne n’empêche pas la recherche, tous oui', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => (String(u).includes('itunes')
    ? new Response(JSON.stringify({ results: [{ trackId: 1, trackName: 'Dune', artistName: 'Frank Herbert', artworkUrl100: 'https://x/a.jpg/100x100bb.jpg' }] })) : new Response('{}', { status: 429 }));
  const r = await searchBooks('dune');
  assert.deepEqual([r.length, r[0].cover], [1, 'https://x/a.jpg/600x600bb.jpg']);
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  await assert.rejects(searchBooks('dune'));
  assert.equal((await completeBook(r[0])).title, 'Dune');
  globalThis.fetch = real;
});

test('les notices BnF donnent pages, éditeur et auteur, sans les livres audio', () => {
  const rec = (t, f) => `<srw:record><dc:identifier>http://catalogue.bnf.fr/ark:/12148/cb1${f.length}</dc:identifier><dc:identifier>ISBN 9782707356741</dc:identifier><dc:title>${t}</dc:title><dc:creator>McFadden, Freida (1980-....). Auteur du texte</dc:creator><dc:publisher>City (Bernay)</dc:publisher><dc:date>2023</dc:date><dc:format>${f}</dc:format></srw:record>`;
  const l = fromBnf(rec('Les secrets &amp; co / F. McFadden', '1 volume/407 pages ; 19 cm') + rec('X / F ; lu par Y', '1 CD MP3'));
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].title, l[0].author, l[0].pages, l[0].publisher, l[0].isbn], ['Les secrets & co', 'Freida McFadden', 407, 'City', '9782707356741']);
});

test('à titre égal, le livre récent et le bon auteur passent devant', () => {
  const b = (title, author, year) => ({ id: author, title, author, year, subjects: [] });
  const y = String(new Date().getFullYear());
  assert.equal(addResults([], [b('La maison vide', 'A. Vieux', '1973'), b('La maison vide', 'L. Neuf', y)], 'la maison vide')[0].author, 'L. Neuf');
  assert.equal(addResults([], [b('"L’étranger", Camus', 'P. Rey', '1991'), b('L’étranger', 'Albert Camus', '1942')], 'l’étranger camus')[0].author, 'Albert Camus');
});

test('les éditions d’un même livre se rejoignent, pas les autres tomes', () => {
  const b = (title, author = 'Freida McFadden') => ({ title, author });
  assert.ok(sameBook(b('La femme de ménage'), b('La femme de ménage. Tome 1')));
  assert.ok(!sameBook(b('La femme de ménage'), b('La femme de ménage voit tout')));
  assert.ok(!sameBook(b('Fury - Tome 1'), b('Fury - Tome 02')));
  assert.ok(!sameBook(b('Orlando', 'Virginia Woolf'), b('Orlando', 'Lucinda Riley & Harry Whittaker')));
  assert.equal(isbnOf('978-2-7073-5674-1'), '9782707356741');
});

test('le genre est deviné d’après les sujets', () => {
  assert.equal(guessGenre(['Fiction, thrillers, suspense', 'Murder']), 'thriller');
  assert.equal(guessGenre(['Fantasy fiction', 'Magic', 'Juvenile fiction']), 'sf');
  assert.equal(guessGenre(['Dark romance']), 'dark');
  assert.equal(guessGenre(['Fiction', 'Philosophy']), 'contemp');
  assert.equal(guessGenre(['Philosophy']), 'nonfic');
  assert.equal(guessGenre([]), 'contemp');
});

test('la sauvegarde se relit à l’identique et refuse un autre fichier', () => {
  const { book, session } = go(mk(), { page: 10, date: '2026-01-01' });
  assert.deepEqual(parseBackup(makeBackup([book], [session])), { books: [book], sessions: [session] });
  assert.throws(() => parseBackup('{"a":1}'));
  assert.throws(() => parseBackup('pas du json'));
});

test('seule une version plus récente est proposée', () => {
  assert.ok(isNewer('v1.1.10', '1.1.9'));
  assert.ok(isNewer('1.2.0', '1.1.99'));
  assert.ok(!isNewer('v1.1.0', '1.1.0'));
  assert.ok(!isNewer('v1.0.9', '1.1.0'));
  const r = { tag_name: 'v1.1.4', assets: [{ name: 'a.apk', browser_download_url: 'u' }] };
  assert.deepEqual(updateFrom(r, '1.1.0'), { version: '1.1.4', url: 'u' });
  assert.equal(updateFrom({ tag_name: 'v9.0.0', assets: [] }, '1.1.0'), null);
});
