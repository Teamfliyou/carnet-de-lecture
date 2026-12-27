export const GENRES = [
  { id: 'romance', label: 'Romance', color: '#e4739b', pale: '#fbe3ec', ink: '#8f2250' },
  { id: 'dark', label: 'Dark romance', color: '#3f8f63', pale: '#ddf0e4', ink: '#1f5c3b' },
  { id: 'thriller', label: 'Thriller', color: '#e8833a', pale: '#fce8d8', ink: '#8a4308' },
  { id: 'sf', label: 'Fantasy / SF', color: '#4a7fd4', pale: '#e0eafb', ink: '#1f4a8f' },
  { id: 'contemp', label: 'Contemporain', color: '#8b5cc7', pale: '#ede3f8', ink: '#55308a' },
  { id: 'jeunesse', label: 'Jeunesse', color: '#8e8a93', pale: '#e9e7ec', ink: '#4a4651' },
  { id: 'nonfic', label: 'Non-fiction / Historique', color: '#e3b620', pale: '#fcf1c7', ink: '#6e5400' },
];

export const genreOf = (id) => GENRES.find((g) => g.id === id) || GENRES.find((g) => g.id === 'contemp');

// Minuscules, sans accents ni ponctuation : sert à comparer titres, auteurs et sujets.
export const norm = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, ' ').trim();

const RULES = [
  ['dark', /\bdark romance\b/],
  ['thriller', /\b(thrillers?|suspense|mystery|detective|crime|murder|policiers?|enquetes?|noir)\b/],
  ['sf', /\b(fantasy|fantastique|science fiction|dystopi\w*|sf|magic|magie|wizards?|dragons?|space)\b/],
  ['jeunesse', /\b(juvenile|jeunesse|children s?|enfants?|adolescents|jeunes adultes|young adult)\b/],
  ['romance', /\b(romance|romantiques?|love stories|romans? d amour|man woman relationships)\b/],
  ['nonfic', /\b(nonfiction|non fiction|history|histoire|historical|historique|biograph\w*|autobiograph\w*|memoirs?|essais?|essays?|philosoph\w*|psycholog\w*|self help|developpement personnel|cooking|cuisine|politi\w*|business|sciences sociales|sante|religion|entreprise|sciences humaines)\b/],
];

// Devine le genre d'après les sujets fournis par la base : le plus cité l'emporte.
export function guessGenre(subjects = []) {
  const list = subjects.map(norm);
  if (list.some((s) => RULES[0][1].test(s))) return 'dark';
  // Un roman aux thèmes philosophiques ou politiques reste un roman.
  const novel = list.some((s) => /\b(fiction|romans?|novels?)\b/.test(s) && !/\bnon ?fiction\b/.test(s));
  let best = 'contemp';
  let score = 0;
  for (const [id, re] of RULES) {
    const test = id === 'nonfic' && novel ? /\b(historical|historiques?)\b/ : re;
    const n = list.filter((s) => test.test(s)).length;
    if (n > score) { best = id; score = n; }
  }
  return best;
}
