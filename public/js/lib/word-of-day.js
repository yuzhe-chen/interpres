import { el } from './dom.js';
import { WORDS } from '../data/words-la.js';
import { PLAN } from '../data/photos.js';
import { picture, tint } from './gallery.js';

/**
 * The word of the day (data/words-la.js): one a day, in order, changing at midnight in New York like the rest of the
 * course's world; round and round when the list ends.
 */
export function wordOfDay(now = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const index = Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
  return WORDS[((index % WORDS.length) + WORDS.length) % WORDS.length];
}

/** The word and everything about it in one column, a picture in the other (Terentius Neo and his wife, with a scroll,
 * wax tablets and a stylus: reading and writing in a house at Pompeii). The famous line, its English and its source sit
 * close together; under them, one button shows the line's history and one opens the word in the dictionary. */
export function wordCard() {
  const entry = wordOfDay();
  const lemma = entry.word.split(',')[0].trim();
  const dictionary = `/diccionario?q=${encodeURIComponent(lemma)}`;
  const note = el('p', { class: 'wotd__note', id: 'wotd-note', hidden: true }, entry.note);
  const history = el('button', {
    class: 'btn btn--primary', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'wotd-note',
    onclick: () => {
      note.hidden = !note.hidden;
      history.setAttribute('aria-expanded', String(!note.hidden));
      history.textContent = note.hidden ? 'history' : 'hide history';
    },
  }, 'history');
  // the title and the filled button take the picture's colour
  return tint(el('section', { class: 'wotd', 'aria-labelledby': 'wotd-title' },
    el('div', { class: 'wotd__info' },
      el('h2', { class: 'wotd__title', id: 'wotd-title' }, 'word of the day'),
      el('a', { class: 'wotd__lemma', href: dictionary, 'data-link': '', lang: 'la' }, entry.word),
      el('p', { class: 'wotd__meaning' }, `${entry.meaning} (${entry.kind})`),
      el('div', { class: 'wotd__line' },
        el('p', { class: 'wotd__quote', lang: 'la' }, entry.quote),
        el('p', { class: 'wotd__english' }, entry.english),
        el('p', { class: 'wotd__source' }, entry.source)),
      el('div', { class: 'wotd__actions' },
        history,
        el('a', { class: 'btn', href: dictionary, 'data-link': '' }, 'dictionary')),
      note),
    picture(PLAN.word, { className: 'wotd__pic', sizes: '(max-width: 760px) 100vw, 40vw' })), [PLAN.word]);
}
