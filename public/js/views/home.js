import { el } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { behind } from '../lib/gallery.js';
import { remember, recall } from '../lib/memory.js';

/**
 * The home page opens on its tool: look up a word. The lookup stands on a photograph of the Forum, over its left edge
 * near the top (the picture behind the tool, as on Profe's translator, in Canere's own arrangement).
 */
export function renderHome(main) {
  main.append(el('section', { class: 'page shell lookup' },
    el('div', { class: 'page__head' }, el('h1', {}, t('finder.title'))),
    el('div', { class: 'lookup__stage' },
      behind('lookup__pic'),
      el('div', { class: 'lookup__panel' }, buildFinder()))));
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
