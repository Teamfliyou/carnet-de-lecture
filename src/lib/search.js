// Interroge tous les catalogues à la fois et réunit leurs réponses en une seule liste.
import { guessGenre, norm } from './genres.js';
import * as src from './sources.js';

export function looksFrench(text) {
  const words = norm(text).split(' ');
  const count = (list) => words.filter((w) => list.includes(w)).length;
  return count(['le', 'la', 'les', 'des', 'du', 'une', 'est', 'dans', 'qui', 'et', 'sur', 'pour', 'au', 'elle', 'il'])
    > count(['the', 'of', 'and', 'is', 'in', 'to', 'with', 'his', 'her', 'for', 'that', 'der', 'die', 'und', 'el', 'los', 'que', 'di', 'che']);
}

export const isbnOf = (text) => {
  const s = text.replace(/[\s-]/g, '').toUpperCase();
  return /^(97[89]\d{10}|\d{9}[\dX])$/.test(s) ? s : '';
};

export function combine(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || (Array.isArray(out[k]) && !out[k].length)) out[k] = v;
  out.subjects = [...new Set([...(a.subjects || []), ...(b.subjects || [])])];
  return out;
}

const SMALL = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'de', 'du', 'des', 'd', 'et', 'a', 'au', 'aux', 'en', 'the', 'of']);
const ASIDE = /\b(bundle|coffret|integrale|decryptage|resume|analyse|etude|texte etudie|profil|fiche de lecture|extrait|revue)\b/;

// 1 si tous les mots tapés sont dans la fiche ; bonus au titre exact, malus aux produits dérivés.
export function score(book, query) {
  const words = norm(query).split(' ');
  const useful = words.filter((w) => !SMALL.has(w));
  const wanted = useful.length ? useful : words;
  const have = ` ${norm(`${book.title} ${book.author}`)}`;
  let s = wanted.filter((w) => have.includes(` ${w}`)).length / wanted.length;
  const title = src.coreTitle(book.title);
  if (title === norm(query)) s += Number(book.year) >= new Date().getFullYear() - 3 ? 1.15 : 1; // à titre égal, le récent d'abord
  else if (title && norm(query).includes(title)) s += 0.5;
  if (wanted.some((w) => norm(book.author).split(' ').includes(w))) s += 0.3; // le nom tapé est bien celui de l'auteur
  if (ASIDE.test(norm(book.title)) && !ASIDE.test(norm(query))) s -= 0.6;
  if (book.summary && !looksFrench(book.summary)) s -= 0.3;
  return s;
}

// Ajoute une réponse à la liste sans déplacer ce qui est déjà affiché.
export function addResults(shown, found, query) {
  // « L'étranger, Camus » écrit par un autre que Camus est un livre sur le livre.
  const asked = new Set([...shown, ...found].flatMap((b) => src.surnames(b.author)).filter((n) => norm(query).split(' ').includes(n)));
  const about = (b) => !src.surnames(b.author).some((n) => asked.has(n)) && norm(b.title).split(' ').some((w) => asked.has(w));
  let list = found.map((b) => ({ b, s: score(b, query) - (about(b) ? 0.7 : 0) })).sort((x, y) => y.s - x.s);
  const good = list.filter((x) => x.s >= 0.5);
  list = good.length || shown.length ? good : found.slice(0, 8).map((b) => ({ b })); // faute de frappe : on suit l'ordre du catalogue
  const out = [...shown];
  for (const { b } of list) {
    const i = out.findIndex((o) => src.sameBook(o, b));
    if (i >= 0) out[i] = combine(out[i], b);
    else out.push(b);
  }
  return out.slice(0, 30);
}

export async function searchBooks(text, { signal, googleKey, onUpdate } = {}) {
  const isbn = isbnOf(text);
  let results = [];
  let answers = 0;
  const receive = (found) => {
    if (signal?.aborted) return;
    answers += 1;
    results = isbn ? found.reduce((l, b) => (l.some((o) => src.sameBook(o, b)) ? l : [...l, b]), results) : addResults(results, found, text);
    onUpdate?.(results);
  };
  // Apple Books s'affiche en premier : c'est le plus à jour et le plus complet.
  const lead = isbn ? Promise.resolve() : src.apple(text, signal).then(receive);
  const others = [src.google(text, isbn, googleKey, signal), src.openLibrary(text, isbn, signal), src.bnfSearch(text, isbn, signal)]
    .map((p) => Promise.allSettled([p, lead]).then(([r]) => { if (r.status === 'fulfilled') receive(r.value); }));
  await Promise.allSettled([lead, ...others]);
  if (!answers) throw new Error('Les catalogues ne répondent pas.');
  return results;
}

// Complète le livre choisi : résumé, couverture, et surtout les éditions papier avec leurs pages.
export async function completeBook(found, { signal } = {}) {
  const ok = (p) => Promise.resolve(p).catch(() => null);
  const [app, editions, ol] = await Promise.all([
    found.apple ? null : ok(src.apple(`${found.title} ${found.author}`, signal).then((l) => l.find((b) => src.sameBook(b, found)))),
    ok(src.bnfEditions(found, signal)),
    found.olWork ? ok(src.openLibraryDetails(found, signal)) : null,
  ]);
  let book = { ...found };
  if (app) {
    book = combine({ ...book, cover: '', thumb: '' }, app);
    if (!looksFrench(book.summary)) book.summary = app.summary || book.summary;
  }
  if (ol) book = combine(book, { chapters: ol.chapters });

  const list = [];
  const add = (e) => { if (e.pages && !list.some((x) => x.pages === e.pages && norm(x.publisher) === norm(e.publisher))) list.push(e); };
  const edition = ({ pages, publisher, year, isbn }) => ({ pages, publisher, year, isbn });
  if (found.pages) add(edition(found));
  (editions || []).sort((a, b) => b.year.localeCompare(a.year)).forEach((e) => add(edition(e)));
  if (ol?.pages) add({ ...edition(found), pages: ol.pages });
  book.editions = list.slice(0, 8);
  if (list[0]) book = { ...book, pages: list[0].pages, publisher: list[0].publisher || book.publisher, isbn: list[0].isbn || book.isbn };
  const real = (editions || []).find((e) => e.author);
  if (real && /&/.test(book.author)) book.author = real.author; // Apple mêle auteurs et traducteurs

  if (!looksFrench(book.summary)) {
    const wiki = await ok(src.wikipedia(book, signal));
    book.summary = wiki || book.summary || ol?.summary || '';
  }
  return book;
}

export const bookGenre = (b) => guessGenre([...(b.subjects || []), ...(/dark romance/i.test(`${b.title} ${b.summary}`) ? ['dark romance'] : [])]);

// Rayons du classement Apple Books France correspondant aux genres du carnet.
const SHELVES = { all: [''], romance: [9003], dark: [9003], thriller: [9032], sf: [9020], contemp: [9031], jeunesse: [9010, 11165], nonfic: [9002, 9008, 9015] };
const cache = new Map();

function chart(shelf) {
  const hit = cache.get(shelf);
  if (hit && Date.now() - hit.at < 3600e3) return hit.list;
  const list = src.appleChart(shelf);
  cache.set(shelf, { at: Date.now(), list });
  list.catch(() => cache.delete(shelf));
  return list;
}

export async function discover(mode, genre, now = new Date()) {
  const shelves = mode === 'new' && genre === 'all' ? ['', 9003, 9020, 9032, 9031, 9010, 9002] : SHELVES[genre];
  const done = (await Promise.allSettled(shelves.map(chart))).filter((r) => r.status === 'fulfilled');
  if (!done.length) throw new Error('Classements indisponibles.');
  const seen = new Set();
  let list = done.flatMap((r) => r.value).filter((b) => !seen.has(b.id) && seen.add(b.id) && looksFrench(b.summary || 'le'));
  if (genre === 'dark') list = list.filter((b) => bookGenre(b) === 'dark');
  if (mode === 'new') {
    const day = (n) => new Date(now.getTime() + n * 864e5).toISOString().slice(0, 10);
    list = list.filter((b) => b.date >= day(-90)).sort((a, b) => b.date.localeCompare(a.date));
    // Déjà en librairie d'abord, à paraître ensuite.
    list = [...list.filter((b) => b.date <= day(0)), ...list.filter((b) => b.date > day(0)).reverse()];
  }
  return list.slice(0, 60);
}
