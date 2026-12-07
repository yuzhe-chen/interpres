import { el, clear, getJson, working, painted } from '../lib/dom.js';
import { remember, recall } from '../lib/memory.js';
import { plainLatin, withMacrons } from '../lib/macra-la.js';
import { t } from '../lib/i18n.js';
import { confirmReport } from '../lib/report.js';

/**
 * The translator (/interpres): Latin in, English out, side by side as on Profe; under them, each sentence word by word:
 * what each word is, what it does in the sentence, and what it means. The English is built from that reading
 * (server/translate-la.js), so the table is the working behind it.
 *
 * What was typed is kept for the visit, and so is each answer (getJson), so coming back shows both at once.
 */
const MAX_CHARS = 400;

export function renderTranslator(main) {
  const state = { request: 0 };

  const input = el('textarea', {
    maxLength: MAX_CHARS,
    spellcheck: false,
    placeholder: t('translator.placeholder'),
    'aria-label': t('translator.latin'),
  });
  const counter = el('span', {}, `0 / ${MAX_CHARS}`);
  const button = el('button', { class: 'btn btn--primary', type: 'submit' }, t('translator.button'));
  const output = el('div', { class: 'pane__out', 'aria-live': 'polite' });
  const reading = el('div', { class: 'reading' });
  // a translation that looks wrong is reported (lib/report.js); the link is there only while a translation is shown,
  // and the popup shows what will be sent
  const shown = { text: '', english: '' };
  const report = el('button', { class: 'pane__report', type: 'button', hidden: true }, t('report.link'));
  report.addEventListener('click', async () => {
    if (!shown.english) return;
    const sent = await confirmReport({
      title: t('report.title'),
      rows: [
        [t('translator.latin'), shown.text, 'la'],
        [t('translator.english'), shown.english, 'en'],
        [t('report.when'), new Date().toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })],
      ],
      report: { kind: 'translation', text: shown.text, translation: shown.english },
    });
    if (sent) {
      report.textContent = t('report.sent');
      setTimeout(() => { report.textContent = t('report.link'); }, 2400);
    }
  });

  const form = el('form', { class: 'panes' },
    el('div', { class: 'pane' },
      el('div', { class: 'pane__bar' }, t('translator.latin')),
      input,
      el('div', { class: 'pane__foot' }, counter, button)),
    el('div', { class: 'pane' },
      el('div', { class: 'pane__bar' }, t('translator.english')),
      output,
      el('div', { class: 'pane__foot pane__foot--end' }, report)));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    translate();
  });
  input.addEventListener('input', () => { counter.textContent = `${input.value.length} / ${MAX_CHARS}`; });
  // Ctrl or Cmd with Enter translates; Enter alone is a new line
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); translate(); }
  });

  main.append(el('div', { class: 'page shell' },
    el('div', { class: 'page__head' }, el('h1', {}, t('translator.title'))),
    form,
    reading));

  const kept = recall('translator');
  if (kept) {
    input.value = kept;
    counter.textContent = `${kept.length} / ${MAX_CHARS}`;
    translate();
  }

  async function translate() {
    const text = input.value.replace(/\s+/g, ' ').trim();
    if (!text) return;
    remember('translator', input.value);
    const request = ++state.request;
    button.disabled = true;
    output.classList.remove('is-error');
    report.hidden = true;
    shown.english = '';
    clear(output).append(...working());
    clear(reading);
    try {
      await painted();
      const data = await getJson(`/api/translate?text=${encodeURIComponent(text)}`, { memoryOnly: true });
      if (request !== state.request) return;
      clear(output).append(data.english);
      Object.assign(shown, { text, english: data.english });
      report.hidden = !data.english;
      showReading(data.sentences ?? [], text);
    } catch (error) {
      if (request !== state.request) return;
      output.classList.add('is-error');
      clear(output).append(error.message);
    } finally {
      if (request === state.request) button.disabled = false;
    }
  }

  /** Each sentence: the Latin as typed, its English, and a table of its words. */
  function showReading(sentences, typed) {
    const spell = spelling(typed);
    // the typed sentences, split as the server splits them, so each heading is the student's own line, punctuation and all
    const lines = typed.replace(/["“”«»„]/g, ' ').match(/[^.?!;]+[.?!;]*/g)?.map((s) => s.trim()).filter((s) => /\p{L}/u.test(s)) ?? [];
    sentences.forEach((s, i) => {
      const line = lines.length === sentences.length ? lines[i] : s.words.map((w) => spell(w.form)).join(' ');
      const rows = s.words.map((w) => el('tr', {},
        el('th', { scope: 'row' }, spell(w.form)),
        el('td', { class: 'is-quiet', 'data-label': t('translator.what') }, w.what),
        el('td', { class: 'is-quiet', 'data-label': t('translator.role') }, w.role || '-'),
        el('td', { 'data-label': t('translator.meaning') }, w.gloss || '-')));
      reading.append(el('section', { class: 'reading__sentence' },
        el('h2', { class: 'reading__latin' }, plainLatin(line) === line ? withMacrons(line) : line),
        sentences.length > 1 ? el('p', { class: 'reading__english' }, s.english) : null,
        el('div', { class: 'tablewrap' },
          el('table', { class: 'conj conj--paradigm conj--reading' },
            el('thead', {}, el('tr', {},
              el('th', { scope: 'col' }, t('translator.word')),
              el('th', { scope: 'col' }, t('translator.what')),
              el('th', { scope: 'col' }, t('translator.role')),
              el('th', { scope: 'col' }, t('translator.meaning')))),
            el('tbody', {}, ...rows)))));
    });
  }
}

/**
 * The words as the student wrote them, macrons and all (the server reads plain letters): a parsed word is matched to the
 * typed word it came from, and an enclitic split off it (virum que, from virumque) is the matching part of that word. A
 * word typed without macrons takes the site's spelling where it is sure of it.
 */
function spelling(typed) {
  const words = typed.normalize('NFC').match(/[\p{L}\p{M}]+/gu) ?? [];
  const byPlain = new Map();
  for (const word of words) {
    const key = plainLatin(word).toLowerCase();
    if (!byPlain.has(key)) byPlain.set(key, word);
  }
  return (form) => {
    const key = plainLatin(form).toLowerCase();
    let found = byPlain.get(key);
    if (!found) {
      for (const [plain, word] of byPlain) {
        if (plain.startsWith(key)) { found = word.slice(0, key.length); break; }
        if (plain.endsWith(key) && plain !== key) { found = word.slice(word.length - key.length); break; }
      }
    }
    if (!found) return form;
    return found === plainLatin(found) ? withMacrons(found) : found;
  };
}
