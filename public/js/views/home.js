import { el } from '../lib/dom.js';
import { t } from '../lib/i18n.js';

/**
 * The home page opens on its tool: look up a word. Troy, where the voyage starts, stands beside it (app.js adds the
 * band and the voyage underneath, as on every page).
 */
export function renderHome(main) {
  const finder = buildFinder();
  main.append(el('div', { class: 'page shell' },
    el('div', { class: 'page__head' },
      el('h1', {}, t('finder.title')),
      el('p', {}, t('finder.lead')),
      finder)));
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
    placeholder: t('finder.samples').split(',')[0],
    autocomplete: 'off',
    spellcheck: false,
    'aria-label': t('finder.label'),
  });

  const form = el('form', { class: 'finder__form' },
    input,
    el('button', { class: 'btn btn--primary', type: 'submit' }, t('finder.button')));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    openDictionary(input.value);
  });

  return el('div', { class: 'finder', id: 'buscador' },
    form,
    el('div', { class: 'finder__hints' },
      el('span', {}, t('finder.tryWith')),
      ...t('finder.samples').split(',').map((word) =>
        el('button', { type: 'button', onclick: () => openDictionary(word) }, word))));
}
