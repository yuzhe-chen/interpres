import { el } from './dom.js';
import { WORDS } from '../data/words-la.js';

/**
 * The word of the day (data/words-la.js): one a day, in order, changing at midnight in New York like the rest of the
 * course's world; round and round when the list ends.
 */
export function wordOfDay(now = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const index = Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
  return WORDS[((index % WORDS.length) + WORDS.length) % WORDS.length];
}

/** The word, its meaning, and beside them the line it is known for, with its source and why it matters. */
export function wordCard() {
  const entry = wordOfDay();
  const lemma = entry.word.split(',')[0].trim();
  return el('section', { class: 'wotd', 'aria-labelledby': 'wotd-title' },
    el('h2', { class: 'wotd__title', id: 'wotd-title' }, 'word of the day'),
    el('div', { class: 'wotd__grid' },
      el('div', { class: 'wotd__word' },
        el('a', { class: 'wotd__lemma', href: `/diccionario?q=${encodeURIComponent(lemma)}`, 'data-link': '', lang: 'la' }, entry.word),
        el('p', { class: 'wotd__kind' }, entry.kind),
        el('p', { class: 'wotd__meaning' }, entry.meaning)),
      el('figure', { class: 'wotd__line' },
        el('blockquote', { class: 'wotd__quote', lang: 'la' }, entry.quote),
        el('p', { class: 'wotd__english' }, entry.english),
        el('figcaption', { class: 'wotd__source' }, entry.source),
        el('p', { class: 'wotd__note' }, entry.note))));
}
