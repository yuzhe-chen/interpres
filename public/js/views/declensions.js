/**
 * The declensions page — Latin only.
 *
 * Latin's five noun declensions have no counterpart in the modern languages,
 * which is why this page exists there and nowhere else. It takes a noun the way
 * a dictionary quotes it — nominative and genitive — because the genitive is
 * what says which declension it is and what its stem will be. Give it only the
 * nominative and there is genuinely no answer: *rex* alone could belong to any
 * of several patterns, and the page says so rather than guessing.
 */

import { el, icon, ICONS, clear, debounce, getJson, busy } from '../lib/dom.js';
import { remember, recall } from '../lib/memory.js';
import {
  CASE_ORDER, declineAdjective, declineNoun, parseParts,
} from '../lib/decliner-la.js';
import { resolveLatinWord } from '../lib/latin-lookup.js';
import { withMacrons } from '../lib/macra-la.js';
import { lang, t } from '../lib/i18n.js';

/**
 * One model per declension.
 *
 * The second and third have `variants`, because a neuter of either declines
 * differently enough to need its own table — nominative, accusative and
 * vocative fall together, and the nominative plural is -a.
 *
 * **Those two open their menu on any click**, and never show a paradigm
 * directly. The rule used to be "click the tab you are already on", which meant
 * the first click quietly picked the masculine for you and only a second one
 * admitted there had been a choice — so a reader after *bellum* got *dominus*
 * and no reason to think anything else existed. A tab that holds two paradigms
 * asks which; the caret beside it says so before the click.
 */
const MODELS = [
  { key: '1st', parts: 'puella, puellae', gender: 'feminine', gloss: 'girl' },
  {
    key: '2nd',
    parts: 'dominus, domini',
    gender: 'masculine',
    gloss: 'master',
    variants: [
      { label: 'declension.menuGendered', parts: 'dominus, domini', gender: 'masculine' },
      { label: 'declension.menuNeuter', parts: 'bellum, belli', gender: 'neuter' },
    ],
  },
  {
    key: '3rd',
    parts: 'rex, regis',
    gender: 'masculine',
    gloss: 'king',
    variants: [
      { label: 'declension.menuGendered', parts: 'rex, regis', gender: 'masculine' },
      { label: 'declension.menuNeuter', parts: 'nomen, nominis', gender: 'neuter' },
    ],
  },
  { key: '4th', parts: 'manus, manus', gender: 'feminine', gloss: 'hand' },
  { key: '5th', parts: 'dies, diei', gender: 'masculine', gloss: 'day' },
];

/**
 * The adjectives, in their two families.
 *
 * 1st/2nd declension adjectives decline like *dominus*, *puella* and *bellum*;
 * the -er kind splits on whether the e stays (*miser, misera*) or goes
 * (*pulcher, pulchra*). 3rd declension adjectives are quoted with one, two or
 * three endings, and the dictionary form says which.
 */
const ADJECTIVE_MODELS = [
  {
    key: 'adj12',
    label: 'declension.adjectives12',
    parts: 'bonus, bona, bonum',
    menuTitle: 'declension.pickKind',
    variants: [
      { label: 'declension.kindUs', parts: 'bonus, bona, bonum' },
      { label: 'declension.kindErKeeps', parts: 'miser, misera, miserum' },
      { label: 'declension.kindErDrops', parts: 'pulcher, pulchra, pulchrum' },
    ],
  },
  {
    key: 'adj3',
    label: 'declension.adjectives3',
    parts: 'fortis, forte',
    menuTitle: 'declension.pickEndings',
    variants: [
      { label: 'declension.endings3', parts: 'acer, acris, acre' },
      { label: 'declension.endings2', parts: 'fortis, forte' },
      { label: 'declension.endings1', parts: 'ingens, ingentis' },
    ],
  },
];

const SAMPLES = ['puella, puellae', 'bellum, belli', 'urbs, urbis', 'mare, maris', 'bonus, bona, bonum', 'fortis, forte'];

export function renderDeclensions(main) {
  const state = { request: 0 };

  const results = el('div', {});

  const input = el('input', {
    type: 'search',
    placeholder: t('declension.search'),
    autocomplete: 'off',
    spellcheck: false,
    'aria-label': t('declension.searchLabel'),
  });

  // the search bar, and its button beside it (not inside it)
  const submit = el('button', { class: 'btn btn--primary', type: 'submit' }, t('declension.button'));
  const form = el('form', { class: 'search search--button' },
    el('div', { class: 'search__field' },
      icon(ICONS.search, { size: 15 }),
      input),
    submit);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim()) remember('decline', input.value.trim());
    show(input.value);
  });

  const tabs = el('div', { class: 'tabs', role: 'tablist' });
  const tabButtons = [];

  for (const model of [...MODELS, ...ADJECTIVE_MODELS]) {
    const label = model.label
      ? t(model.label)
      : t('declension.tab', { n: model.key });

    const holder = el('div', { class: 'tabmenu' });
    const button = el('button', {
      type: 'button',
      role: 'tab',
      onclick: () => {
        // A tab with two paradigms behind it always asks which; only a tab with
        // one answer goes straight to it.
        if (model.variants) {
          openVariants(holder, model);
          return;
        }
        closeMenus();
        // a tab is shown, never written into the box: only what was typed goes there
        show(model.parts, model.gender, kindOf(model));
      },
    }, label, model.variants
      ? el('span', { class: 'tabmenu__caret' }, icon(ICONS.caret, { size: 12 }))
      : null);

    holder.appendChild(button);
    tabs.appendChild(holder);
    tabButtons.push([model.parts, button, model]);
  }

  /** Whether a tab's paradigm is a noun's or an adjective's. */
  const kindOf = (model) => (ADJECTIVE_MODELS.includes(model) ? 'adjective' : 'noun');

  function closeMenus() {
    for (const menu of tabs.querySelectorAll('.tabmenu__list')) menu.remove();
  }

  function openVariants(holder, model) {
    if (holder.querySelector('.tabmenu__list')) { closeMenus(); return; }
    closeMenus();

    const list = el('div', { class: 'tabmenu__list', role: 'menu' },
      el('p', { class: 'tabmenu__title' }, t(model.menuTitle ?? 'declension.pickGender')),
      ...model.variants.map((variant) => el('button', {
        type: 'button',
        role: 'menuitem',
        onclick: () => {
          closeMenus();
          show(variant.parts, variant.gender, kindOf(model));
        },
      }, t(variant.label),
      el('em', {}, withMacrons(variant.parts)))));

    holder.appendChild(list);
    if (list.getBoundingClientRect().right > document.documentElement.clientWidth - 8) list.classList.add('tabmenu__list--right');
  }

  const onOutsideTab = (event) => {
    if (!event.target.closest('.tabmenu')) closeMenus();
  };
  document.addEventListener('click', onOutsideTab);

  main.append(el('div', { class: 'page shell' },
    el('div', { class: 'page__head' },
      el('h1', {}, t('declension.title'))),
    el('div', { class: 'toolbar' }, tabs, el('div', { class: 'search' }, form)),
    el('div', { class: 'declresults' }, results),
  ));

  // --- rendering -----------------------------------------------------------

  /**
   * Nouns and adjectives are quoted alike — *rex, regis* against *ingens,
   * ingentis* — so where two parts could be either, the dictionary is asked.
   */
  async function show(raw, knownGender = '', knownKind = '') {
    const ticket = (state.request += 1);
    // busy from the click: a typed word goes to the dictionary first, which can take a moment
    const done = await busy(results, knownKind ? null : submit);
    try { await decline(raw, knownGender, knownKind, ticket); } finally { if (ticket === state.request) done(); }
  }

  async function decline(raw, knownGender, knownKind, ticket) {
    // A tab's own paradigm is known already: declined at once, with no trip to the dictionary (which took seconds).
    // Only a word someone typed is checked there: it fills in a missing genitive and refuses a wrong one (*puer,
    // pueris* is not a word). See lib/latin-lookup.js.
    const resolved = knownKind
      ? { ok: true, parts: parseParts(raw), gender: knownGender, kind: knownKind }
      : await resolveLatinWord(raw);
    if (ticket !== state.request) return;

    if (!resolved.ok) {
      clear(results);
      // the plain fact (and, for a wrong genitive, the right one), no instructions
      results.appendChild(el('div', { class: 'empty' },
        el('h3', {}, t('declension.notANoun')),
        resolved.error === 'wrong-genitive'
          // the right genitive in bold, no quotes: "Its genitive is castrae."
          ? el('p', {}, ...t('declension.wrongGenitive', { expected: '\u0000' }).split('\u0000')
            .flatMap((part, i) => (i ? [el('b', {}, resolved.expected), part] : [part])))
          : null));
      return;
    }

    const { parts } = resolved;
    const gender = knownGender || resolved.gender || '';

    for (const [parts_, button, model] of tabButtons) {
      const own = [parts_, ...(model.variants ?? []).map((variant) => variant.parts)];
      button.classList.toggle('is-active', own.some((candidate) => parseParts(candidate).join() === parts.join()));
    }

    const url = new URL(window.location.href);
    url.searchParams.set('n', parts.join(', '));
    history.replaceState({}, '', url.pathname + url.search);

    const asNoun = () => { const r = declineNoun(parts[0], parts[1], gender); return r.ok ? r : null; };
    const asAdjective = () => { const r = declineAdjective(parts); return r.ok ? r : null; };
    const order = resolved.kind === 'adjective' ? [asAdjective, asNoun] : [asNoun, asAdjective];
    const result = order.reduce((carry, attempt) => carry ?? attempt(), null);

    clear(results);
    if (!result) {
      results.appendChild(el('div', { class: 'empty' }, el('h3', {}, t('declension.notANoun'))));
      return;
    }

    results.appendChild(result.family ? adjectiveCard(result, parts) : nounCard(result, gender));
  }

  const requested = new URLSearchParams(window.location.search).get('n') || recall('decline');
  if (requested) { if (requested === recall('decline')) input.value = requested; show(requested); }
  else show(MODELS[0].parts, MODELS[0].gender, 'noun');

  return () => {
    document.removeEventListener('click', onOutsideTab);
  };
}

// ---------------------------------------------------------------------------

const caseLabel = (name) => t(`declension.${name}`);

function nounCard(result, gender) {
  // what kind of noun it is, as one line of plain facts under its name
  const facts = [
    t('declension.tab', { n: ordinal(result.declension) }),
    result.iStem ? t('declension.iStem') : null,
    gender ? t(`declension.${gender}`) : null,
    result.pluralOnly ? t('declension.pluralOnly') : null,
    `${t('declension.stem')} ${result.stem}-`,
  ].filter(Boolean).join(', ');

  return el('div', {},
    el('div', { class: 'verbcard' },
      el('div', {},
        el('h2', {}, `${result.lemma}, ${result.genitive}`),
        el('p', { class: 'facts' }, facts))),
    el('div', { class: 'conj-tables' },
      // one table, whose own header says what it is: no heading over it
      el('section', { class: 'mood' }, caseTable(result.table))));
}

function adjectiveCard(result, parts) {
  const facts = [
    t('declension.adjective'),
    t('declension.family', { family: result.family === '1st/2nd' ? t('declension.firstSecond') : result.family }),
    result.terminations ? t(`declension.terminations${result.terminations}`) : null,
    `${t('declension.stem')} ${result.stem}-`,
  ].filter(Boolean).join(', ');

  return el('div', {},
    el('div', { class: 'verbcard' },
      el('div', {},
        el('h2', {}, (result.parts ?? parts).join(', ')),
        el('p', { class: 'facts' }, facts))),
    el('div', { class: 'conj-tables' },
      ...['masculine', 'feminine', 'neuter'].map((gender) =>
        el('section', { class: 'mood' },
          el('h2', { class: 'mood__title' }, t(`declension.${gender}`)),
          caseTable(result.table[gender])))));
}

/** Cases down, singular and plural across — the way a Latin table is set out. */
function caseTable(table) {
  const head = el('tr', {},
    el('th', { scope: 'col' }, t('declension.cases')),
    el('th', { scope: 'col' }, t('declension.singular')),
    el('th', { scope: 'col' }, t('declension.plural')));

  const body = el('tbody', {}, ...CASE_ORDER.map((name) => el('tr', {},
    el('th', { scope: 'row' }, caseLabel(name)),
    el('td', { class: table.singular[name] ? '' : 'is-empty' }, table.singular[name] || '-'),
    el('td', { class: table.plural[name] ? '' : 'is-empty' }, table.plural[name] || '-'))));

  return el('div', { class: 'tablewrap' },
    el('table', { class: 'conj' }, el('thead', {}, head), body));
}

const ordinal = (n) => ({ 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th' }[n] ?? String(n));
