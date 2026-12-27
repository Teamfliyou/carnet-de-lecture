// Une fonction par catalogue. Toutes rendent des fiches de même forme.
import { norm } from './genres.js';
import { getJson, getText } from './http.js';

const enc = encodeURIComponent;
const first = (v) => (Array.isArray(v) ? v[0] : v) || '';
const yearOf = (v) => (String(v || '').match(/\d{4}/) || [''])[0];
const ENTITIES = { nbsp: ' ', quot: '"', apos: '’', rsquo: '’', lt: '<', gt: '>', amp: '&' };

export const decode = (s) => String(s || '')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
  .replace(/&(nbsp|quot|apos|rsquo|lt|gt|amp);/g, (_, n) => ENTITIES[n]);

export const cleanText = (html) =>
  decode(String(html || '').replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const blank = { title: '', author: '', thumb: '', cover: '', year: '', date: '', pages: 0, chapters: 0, publisher: '', isbn: '', summary: '', subjects: [] };

// --- Comparaison de titres -------------------------------------------------
export const coreTitle = (t) => {
  const s = String(t || '').replace(/^\s*[[(][^\])]*[\])]\s*/, '');
  return norm(s.split(/\s*(?:[:([]|\. | [-–—] |, tome\b| tome \d)/i)[0]) || norm(s);
};
const volume = (t) => Number((norm(t).match(/\b(?:tome|t|vol|volume|livre) 0*(\d+)\b/) || [])[1] || 0);
export const surnames = (author) => String(author || '').split(/,|&| et /).map((a) => norm(a).split(' ').pop()).filter(Boolean);

export function sameBook(a, b) {
  if (coreTitle(a.title) !== coreTitle(b.title)) return false;
  const [va, vb] = [volume(a.title), volume(b.title)];
  if (va && vb && va !== vb) return false;
  const names = surnames(b.author);
  return !names.length || !a.author || surnames(a.author).some((n) => names.includes(n));
}

// --- Apple Books : nouveautés, couvertures, résumés en français ------------
// Apple refuse parfois une demande au hasard : deux nouveaux essais espacés suffisent en général.
async function appleJson(url, signal) {
  for (let i = 0; ; i += 1) {
    try { return await getJson(url, signal); } catch (e) {
      if (i === 2 || signal?.aborted || !/HTTP (403|429|5\d\d)/.test(e.message)) throw e;
      await new Promise((r) => { setTimeout(r, 500 * (i + 1)); });
    }
  }
}

const artwork = (url, size) => String(url || '').replace(/\/[^/]*$/, `/${size}x${size}bb.jpg`);

const tidy = (t) => String(t || '').replace(/\s*\((?:enhanced edition|[ée]dition fran[çc]aise|version fran[çc]aise)\)/gi, '').trim();

export function fromApple(r) {
  return {
    ...blank, id: `apple-${r.trackId}`, apple: true,
    title: tidy(r.trackName), author: r.artistName || '',
    thumb: artwork(r.artworkUrl100, 200), cover: artwork(r.artworkUrl100, 600),
    date: String(r.releaseDate || '').slice(0, 10), year: yearOf(r.releaseDate),
    summary: cleanText(r.description), subjects: (r.genres || []).filter((g) => g !== 'Livres'),
  };
}

export const apple = async (text, signal) =>
  ((await appleJson(`https://itunes.apple.com/search?term=${enc(text)}&country=FR&media=ebook&entity=ebook&lang=fr_fr&limit=25`, signal)).results || []).map(fromApple);

export function fromAppleFeed(e) {
  const img = e['im:image']?.at(-1)?.label;
  return {
    ...blank, id: `apple-${e.id.attributes['im:id']}`, apple: true,
    title: tidy(e['im:name'].label), author: e['im:artist']?.label || '',
    thumb: artwork(img, 200), cover: artwork(img, 600),
    date: String(e['im:releaseDate']?.label || '').slice(0, 10), year: yearOf(e['im:releaseDate']?.label),
    publisher: e['im:vendorName']?.label || '', summary: cleanText(e.summary?.label),
    subjects: [e.category?.attributes?.label].filter(Boolean),
  };
}

export async function appleChart(genre, signal) {
  const data = await appleJson(`https://itunes.apple.com/fr/rss/toppaidebooks/limit=100/${genre ? `genre=${genre}/` : ''}json`, signal);
  return [data.feed?.entry || []].flat().map(fromAppleFeed);
}

// --- BnF : dépôt légal français, pages et éditeur de chaque édition --------
const personName = (s) => {
  const [last, given] = s.replace(/\s*\(.*$/, '').replace(/\.? (?:Auteur|Autrice|Sc[ée]nari|Dessinat).*$/, '').split(', ');
  return given ? `${given} ${last}` : last;
};

export function fromBnf(xml) {
  return String(xml).split('<srw:record>').slice(1).map((rec) => {
    const all = (tag) => [...rec.matchAll(new RegExp(`<dc:${tag}(?: [^>]*)?>([^<]*)<`, 'g'))].map((m) => decode(m[1]).trim());
    const full = first(all('title'));
    const format = all('format').join(' ');
    const isbn = all('identifier').map((i) => i.replace(/[-\s]/g, '').match(/ISBN(\d{13}|\d{9}[\dXx])/)?.[1]).find(Boolean) || '';
    const authors = all('creator').filter((c) => /auteur|autrice|sc[ée]nari|dessinat/i.test(c));
    return {
      ...blank, id: `bnf-${(rec.match(/ark:\/12148\/(\w+)/) || [])[1]}`,
      title: full.split(' / ')[0].replace(/\s*\(Nouvelle éd\.\)|\s*:\s*roman$/gi, '').replace(/[[\]]/g, '').trim(),
      author: authors.slice(0, 2).map(personName).join(', '),
      thumb: isbn && `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`,
      cover: isbn && `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`,
      year: yearOf(first(all('date'))), pages: Number((format.match(/(\d+)\s*(?:p\.|pages)/) || [])[1] || 0),
      publisher: first(all('publisher')).replace(/\s*\([^)]*\)$/, ''), isbn,
      audio: /\bCD\b|\blu par\b/i.test(`${format} ${full}`),
    };
  }).filter((b) => b.title && !b.audio);
}

const cql = (s) => norm(s).replace(/"/g, '');
async function bnf(query, signal) {
  return fromBnf(await getText(`https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&recordSchema=dublincore&maximumRecords=30&query=${enc(query)}`, signal));
}
// Le catalogue classe mal les nouveautés : on demande aussi à part les parutions récentes.
export async function bnfSearch(text, isbn, signal) {
  if (isbn) return bnf(`bib.isbn adj "${isbn}"`, signal);
  const all = `bib.anywhere all "${cql(text)}" and bib.doctype any "a"`;
  const recent = `bib.anywhere all "${cql(text)}" and bib.doctype any "a" and bib.publicationdate >= "${new Date().getFullYear() - 2}"`;
  const title = `bib.title all "${cql(text)}" and bib.doctype any "a" and bib.publicationdate >= "${new Date().getFullYear() - 2}"`;
  const done = (await Promise.allSettled([title, recent, all].map((q) => bnf(q, signal)))).filter((r) => r.status === 'fulfilled');
  if (!done.length) throw new Error('BnF indisponible');
  return done.flatMap((r) => r.value);
}
export const bnfEditions = async (book, signal) => {
  const names = surnames(book.author).join(' ');
  const list = await bnf(`bib.title all "${coreTitle(book.title)}"${names ? ` and bib.author any "${names}"` : ''} and bib.doctype any "a"`, signal);
  return list.filter((b) => sameBook(b, book));
};

// --- Google Livres ---------------------------------------------------------
export function fromGoogle(item) {
  const v = item.volumeInfo || {};
  const img = (v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '').replace(/^http:/, 'https:').replace('&edge=curl', '');
  const ids = v.industryIdentifiers || [];
  return {
    ...blank, id: `google-${item.id}`,
    title: v.title || '', author: (v.authors || []).slice(0, 2).join(', '), thumb: img, cover: img,
    year: yearOf(v.publishedDate), pages: v.pageCount || 0, publisher: v.publisher || '',
    isbn: (ids.find((i) => i.type === 'ISBN_13') || ids[0])?.identifier || '',
    summary: cleanText(v.description), subjects: v.categories || [],
  };
}
export const google = async (text, isbn, key, signal) =>
  ((await getJson(`https://www.googleapis.com/books/v1/volumes?q=${enc(isbn ? `isbn:${isbn}` : text)}&langRestrict=fr&country=FR&printType=books&maxResults=15${key ? `&key=${enc(key)}` : ''}`, signal)).items || []).map(fromGoogle);

// --- Open Library : surtout les classiques et les livres étrangers ---------
const olCover = (id, size) => (id ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : '');
export function fromOpenLibrary(doc) {
  const ed = doc.editions?.docs?.[0] || {};
  const cover = ed.cover_i || doc.cover_i;
  return {
    ...blank, id: `ol-${doc.key}`, olWork: doc.key, olEdition: ed.key || '',
    title: ed.title || doc.title || '', author: (doc.author_name || []).slice(0, 2).join(', '),
    thumb: olCover(cover, 'M'), cover: olCover(cover, 'L'), year: String(doc.first_publish_year || ''),
    pages: doc.number_of_pages_median || 0, publisher: first(ed.publisher), isbn: first(ed.isbn),
    subjects: (doc.subject || []).slice(0, 40),
  };
}
const OL_FIELDS = 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,subject,editions,editions.key,editions.title,editions.cover_i,editions.publisher,editions.isbn,editions.language';
export const openLibrary = async (text, isbn, signal) =>
  ((await getJson(`https://openlibrary.org/search.json?q=${enc(isbn ? `isbn:${isbn}` : text)}&lang=fr&limit=15&fields=${OL_FIELDS}`, signal)).docs || []).map(fromOpenLibrary);

export async function openLibraryDetails(book, signal) {
  const get = (key) => (key ? getJson(`https://openlibrary.org${key}.json`, signal).catch(() => null) : null);
  const [work, edition] = await Promise.all([get(book.olWork), get(book.olEdition)]);
  const text = (v) => cleanText(typeof v === 'string' ? v : v?.value);
  const toc = edition?.table_of_contents || [];
  return { pages: edition?.number_of_pages || 0, chapters: toc.length > 1 ? toc.length : 0, summary: text(edition?.description) || text(work?.description) };
}

// --- Wikipédia : dernier recours pour un résumé en français ----------------
export async function wikipedia(book, signal) {
  const data = await getJson(`https://fr.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrsearch=${enc(`${book.title} ${book.author}`)}&gsrlimit=5&prop=extracts&exintro=1&explaintext=1&exlimit=5`, signal);
  const names = surnames(book.author);
  const page = Object.values(data.query?.pages || {}).find((p) =>
    norm(p.title.replace(/\(.*\)/, '')) === norm(book.title) && norm(p.extract).split(' ').some((w) => names.includes(w)));
  return page ? cleanText(page.extract) : '';
}
