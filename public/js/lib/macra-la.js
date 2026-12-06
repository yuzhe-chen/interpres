/**
 * Macrons for Latin the site shows but did not build: the dictionary's headwords (Whitaker's Words has none) and any
 * listed word written plain. Each word is looked up in a map of every macronised word the site knows (its verbs'
 * principal parts, its nouns and adjectives, data/lexicon-la.js); a spelling two words share with different lengths
 * (liber, līber) is left as it is rather than guessed.
 */
import { COMMON_VERBS, MODEL_VERBS } from '../data/verbs-la.js';
import { ADJECTIVES, NOUNS } from '../data/lexicon-la.js';

/** A word without its macrons: what is compared and sent to the dictionary. */
export const plainLatin = (text) => String(text ?? '').normalize('NFD').replace(/[̄̆]/g, '').normalize('NFC');

const WORDS = new Map();
const AMBIGUOUS = new Set();
const learn = (text) => {
  for (const word of String(text).split(/[\s,]+/).filter(Boolean)) {
    // a spelling without macrons is learnt too, so liber (book) and līber (free) are seen to clash
    const key = plainLatin(word).toLowerCase();
    if (AMBIGUOUS.has(key)) continue;
    const seen = WORDS.get(key);
    if (seen && seen !== word.toLowerCase()) { WORDS.delete(key); AMBIGUOUS.add(key); continue; }
    WORDS.set(key, word.toLowerCase());
  }
};
COMMON_VERBS.forEach(([parts]) => learn(parts));
Object.values(MODEL_VERBS).forEach((model) => learn(model.parts));
Object.values(NOUNS).forEach(learn);
Object.values(ADJECTIVES).forEach(learn);

/** Every entry the site knows, by its first two words in plain letters (liber libri, liber libera, amo amare). */
const ENTRIES = new Map();
for (const entry of [...COMMON_VERBS.map(([p]) => p), ...Object.values(MODEL_VERBS).map((m) => m.parts), ...Object.values(NOUNS), ...Object.values(ADJECTIVES)]) {
  const words = entry.split(/[\s,]+/).filter(Boolean);
  if (words.length > 1) ENTRIES.set(words.slice(0, 2).map((w) => plainLatin(w).toLowerCase()).join(' '), words);
}

const LETTERS = /[A-Za-zāēīōūȳĀĒĪŌŪȲ]+/g;
const keepCase = (word, found) => (word[0] !== word[0].toLowerCase() ? found[0].toUpperCase() + found.slice(1) : found);

/**
 * The same text with its Latin given macrons, keeping its own capitals and punctuation. A dictionary headword is read as
 * one entry first (liber, libera -um is the adjective līber, lībera: its comparative līberior shares the stem); any
 * other word takes its spelling from the map of words the site knows.
 */
export function withMacrons(text) {
  const source = String(text ?? '');
  const words = source.match(LETTERS) ?? [];
  const entry = words.length > 1 ? ENTRIES.get(words.slice(0, 2).map((w) => plainLatin(w).toLowerCase()).join(' ')) : null;
  const stem = entry ? entry[0].toLowerCase() : null;
  let index = -1;
  return source.replace(LETTERS, (word) => {
    index += 1;
    const key = plainLatin(word).toLowerCase();
    // the entry's words by position (manus, manūs: the same letters twice), then any of its words by spelling
    const own = (entry?.[index] && plainLatin(entry[index]).toLowerCase() === key ? entry[index] : null)
      ?? entry?.find((w) => plainLatin(w).toLowerCase() === key);
    if (own) return keepCase(word, own.toLowerCase());
    // a comparative or superlative of the entry shares its stem's macrons (līber: līberior, līberrimus)
    if (stem && key.length > stem.length && key.startsWith(plainLatin(stem).replace(/(?:us|er|is|s)$/, ''))) {
      const root = plainLatin(stem).replace(/(?:us|er|is|s)$/, '');
      // a length that came from ns or nf goes before nt, nd (ingēns, but ingentior)
      const built = (stem.slice(0, root.length) + key.slice(root.length)).replace(/[āēīōū](?=n[td])/g, (v) => ({ ā: 'a', ē: 'e', ī: 'i', ō: 'o', ū: 'u' }[v]));
      return keepCase(word, built);
    }
    const found = WORDS.get(key);
    return found ? keepCase(word, found) : word;
  });
}
