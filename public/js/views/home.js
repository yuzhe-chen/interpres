import { el } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { behind, tint } from '../lib/gallery.js';
import { PLAN } from '../data/photos.js';
import { wordCard } from '../lib/word-of-day.js';
import { remember, recall } from '../lib/memory.js';

/**
 * The home page opens on its tool: the title and the search bar on one line, and a long picture of the Forum under
 * them (nothing overlaps; on a phone the search bar takes the line under the title).
 */
export function renderHome(main) {
  // the title takes its picture's colour, as Profe's "busca una palabra" does
  main.append(tint(el('section', { class: 'page shell lookup tinted-head' },
    el('div', { class: 'lookup__row' },
      el('div', { class: 'page__head' }, el('h1', {}, t('finder.title'))),
      buildFinder()),
    behind('strip lookup__strip'),
    // the word of the day, under the picture
    wordCard()), [PLAN.behind]));
}

/** Send the visitor to the dictionary page with the query already applied. */
function openDictionary(word) {
  const query = String(word || '').trim();
  if (!query) return;
  history.pushState({}, '', `/diccionario?q=${encodeURIComponent(query)}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

// ---------------------------------------------------------------------------

function buildFinder() {
  const input = el('input', {
    type: 'search',
    name: 'q',
    placeholder: t('finder.label'),
    autocomplete: 'off',
    spellcheck: false,
    'aria-label': t('finder.label'),
  });

  const form = el('form', { class: 'finder__form' },
    input,
    el('button', { class: 'btn btn--primary', type: 'submit' }, t('finder.button')));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim()) remember('lookup', input.value.trim());
    openDictionary(input.value);
  });

  return el('div', { class: 'finder', id: 'buscador' }, form);
}
