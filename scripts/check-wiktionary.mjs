#!/usr/bin/env node
/**
 * Check every form the Latin engines give against Wiktionary's tables (the kaikki.org extract of Wiktionary).
 *
 *   node scripts/check-wiktionary.mjs
 *
 * Downloads each word once into .cache/kaikki/ (gitignored), then compares cell by cell: every common verb (and the
 * irregulars, their compounds and the deponents), and every noun and adjective in the course vocabulary. A form passes
 * when it is one of Wiktionary's forms for that cell, macrons stripped and j read as i. The full list of differences is
 * written to .cache/wiktionary-report.json.
 *
 * Not part of `npm test`, which stays offline. Run it after any change to lib/conjugator-la.js, lib/decliner-la.js or
 * data/verbs-la.js. What it still reports, and why each is not an error, is recorded in LESSONS.md (11).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache', 'kaikki');
const REPORT = path.join(ROOT, '.cache', 'wiktionary-report.json');
const C = await import('../public/js/lib/conjugator-la.js');
const D = await import('../public/js/lib/decliner-la.js');

// ---------- the words, and Wiktionary's entry for each ----------
const { COMMON_VERBS, IRREGULARS } = await import('../public/js/data/verbs-la.js');
const stages = await import('../public/js/data/stages-la.js');
const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const words = new Set();
for (const [parts] of COMMON_VERBS) words.add(strip(parts.split(',')[0].trim()));
for (const k of Object.keys(IRREGULARS)) words.add(k);
const STAGES = stages.STAGES || stages.default;
for (const stage of Object.values(STAGES)) for (const [latin] of stage.words || []) for (const w of latin.split(/[,;\/]/).slice(0, 1)) { const x = strip(w.trim()); if (/^[A-Za-z]+$/.test(x)) words.add(x); }
for (const extra of ['conor', 'vereor', 'sequor', 'patior', 'loquor', 'hortor', 'morior', 'nascor', 'proficiscor', 'audeo', 'gaudeo', 'affero', 'redeo', 'transeo', 'refero', 'adsum', 'prosum', 'absum', 'rex', 'puella', 'dominus', 'puer', 'ager', 'bellum', 'nomen', 'corpus', 'civis', 'mare', 'animal', 'urbs', 'manus', 'cornu', 'dies', 'res', 'domus', 'vis', 'deus', 'filius', 'filia', 'dea', 'iter', 'senex', 'nox', 'mons', 'pars', 'turris', 'navis', 'vir', 'bonus', 'miser', 'pulcher', 'acer', 'fortis', 'ingens', 'felix', 'vetus', 'celer', 'omnis', 'unus', 'magnus', 'liber'])
  words.add(extra);
fs.mkdirSync(CACHE, { recursive: true });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let fetched = 0, missing = [];
for (const w of words) {
  const file = `${CACHE}/${w}.jsonl`;
  if (fs.existsSync(file)) continue;
  const url = `https://kaikki.org/dictionary/Latin/meaning/${w[0]}/${w.slice(0, 2)}/${w}.jsonl`;
  let ok = false;
  for (const wait of [0, 3000, 10000]) {
    await pause(wait);
    try { const r = await fetch(url, { headers: { 'User-Agent': 'latin-table-check/1.0' } }); if (r.status === 404) break; if (r.ok) { fs.writeFileSync(file, await r.text()); ok = true; break; } } catch {}
  }
  if (!ok) missing.push(w);
  fetched += 1; await pause(250);
}

console.log(`Wiktionary: ${words.size} words, ${fetched} fetched now, ${missing.length} not found ${missing.slice(0, 20).join(' ')}`);

// ---------- the comparison ----------


// macrons count: only breves and accents are dropped, and j is read as i
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u0303\u0306-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/j/g, 'i').replace(/\s+/g, ' ').trim();
const plainKey = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().trim();
const entries = (word) => { try { return fs.readFileSync(`${CACHE}/${word}.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };
const has = (tags, ...want) => want.every((w) => tags.includes(w));
const PERSON = { 'first-person': 1, 'second-person': 2, 'third-person': 3 };
const report = { verbs: [], nouns: [], adjectives: [], 'typed short': [] };
const stats = { verbs: [0, 0], nouns: [0, 0], adjectives: [0, 0], 'typed short': [0, 0] };

// ---------- verbs ----------
const SUM = {
  'present active indicative': ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'],
  'imperfect active indicative': ['eram', 'eras', 'erat', 'eramus', 'eratis', 'erant'],
  'future active indicative': ['ero', 'eris', 'erit', 'erimus', 'eritis', 'erunt'],
  'present active subjunctive': ['sim', 'sis', 'sit', 'simus', 'sitis', 'sint'],
  'imperfect active subjunctive': ['essem', 'esses', 'esset', 'essemus', 'essetis', 'essent'],
};
const CELLS = ['s1', 's2', 's3', 'p1', 'p2', 'p3'];
function tenseKey(tags) {
  if (has(tags, 'future', 'perfect')) return 'futurumExactum';
  if (has(tags, 'pluperfect')) return 'plusquamperfectum';
  if (has(tags, 'perfect')) return 'perfectum';
  if (has(tags, 'future')) return 'futurum';
  if (has(tags, 'imperfect')) return 'imperfectum';
  if (has(tags, 'present')) return 'praesens';
  return null;
}
function verbReference(entry, deponent) {
  const ref = new Map();
  const add = (key, form) => { if (!form || form === '-') return; (ref.get(key) || ref.set(key, new Set()).get(key)).add(norm(form)); };
  const participle = entry.forms.find((f) => has(f.tags || [], 'participle', 'perfect') && !has(f.tags, 'future') && !has(f.tags, 'potential') && f.form !== '-')?.form;
  for (const f of entry.forms) {
    const t = f.tags || [];
    if (!f.form || f.form === '-' || t.includes('canonical') || t.includes('table-tags') || t.includes('inflection-template')) continue;
    if (t.includes('sigmatic') || t.includes('aorist') || t.includes('potential')) continue;
    const mood = t.includes('indicative') ? 'indicativus' : t.includes('subjunctive') ? 'coniunctivus' : t.includes('imperative') ? 'imperativus' : null;
    const passive = t.includes('passive');
    if (mood && mood !== 'imperativus') {
      const tense = tenseKey(t); if (!tense) continue;
      const key = `${mood}.${tense}${passive && !deponent ? 'Passivum' : ''}`;
      if (f.form.includes(' + ')) {
        // "amatus + present active indicative of sum": the participle agrees (amati in the plural)
        const [p, rest] = f.form.split(' + ');
        const sum = SUM[rest.toLowerCase().trim().replace(/ of sum$/, '')];
        if (!sum) continue;
        const SUM_MACRA = { sis: 'sīs', simus: 'sīmus', sitis: 'sītis', eras: 'erās', eramus: 'erāmus', eratis: 'erātis', ero: 'erō', esses: 'essēs', essemus: 'essēmus', essetis: 'essētis' };
        CELLS.forEach((cell, i) => add(`${key}.${cell}`, `${i < 3 ? p : norm(p).replace(/us$/, 'ī')} ${SUM_MACRA[sum[i]] ?? sum[i]}`));
        continue;
      }
      const person = Object.keys(PERSON).find((p) => t.includes(p)); if (!person) continue;
      const cell = `${t.includes('plural') ? 'p' : 's'}${PERSON[person]}`;
      add(`${key}.${cell}`, f.form);
    } else if (mood === 'imperativus') {
      if (t.includes('future') || !t.includes('second-person') || !t.includes('present')) continue;
      if (passive && !deponent) continue;
      add(`imperativus.praesens.${t.includes('plural') ? 'vos' : 'tu'}`, f.form);
    } else if (t.includes('infinitive')) {
      if (t.includes('future') && t.includes('perfect')) continue;
      if (has(t, 'present') && (!passive || deponent)) add('formae.infinitivusPraesens', f.form);
      if (has(t, 'present') && passive && !deponent) add('formae.infinitivusPraesensPassivus', f.form);
      if (has(t, 'perfect') && !t.includes('future') && (!passive || deponent)) add('formae.infinitivusPerfectus', f.form);
      if (has(t, 'future') && !passive) add('formae.infinitivusFuturus', f.form);
    } else if (t.includes('participle')) {
      if (has(t, 'present') && !passive) add('formae.participiumPraesens', f.form);
      if (has(t, 'perfect') && !t.includes('future') && (passive || deponent)) add('formae.participiumPerfectum', f.form);
      if (has(t, 'future') && !passive && !t.includes('perfect')) add('formae.participiumFuturum', f.form);
      if (has(t, 'future') && passive && !t.includes('perfect')) add('formae.gerundivum', f.form);
    } else if (t.includes('gerund') && t.includes('accusative')) add('formae.gerundium', f.form);
    else if (t.includes('supine') && t.includes('accusative')) add('formae.supinum', f.form);
  }
  return ref;
}
function checkVerb(input) {
  const r = C.conjugate(input);
  const lemma = plainKey(input.split(',')[0]);
  if (!r.ok) { report.verbs.push({ verb: input, problem: `engine refused: ${r.error}` }); return; }
  const candidates = entries(lemma).filter((e) => e.pos === 'verb' && e.forms?.some((f) => (f.tags || []).includes('inflection-template')));
  const inf = norm(r.table.formae.infinitivusPraesens);
  const entry = candidates.find((e) => e.forms.some((f) => has(f.tags || [], 'infinitive', 'present') && norm(f.form) === inf)) || candidates[0];
  if (!entry) { report.verbs.push({ verb: input, problem: 'no Wiktionary table' }); return; }
  const deponent = entry.forms.some((f) => (f.tags || []).includes('table-tags') && /deponent/.test(f.form)) && !/semi/.test(entry.forms.find((f) => (f.tags || []).includes('table-tags'))?.form || '');
  const ref = verbReference(entry, deponent || r.deponent && !IRREGULARS[lemma]?.semiDeponent);
  const problems = [];
  for (const [key, forms] of ref) {
    const [mood, tense, cell] = key.split('.');
    const got = cell ? r.table[mood]?.[tense]?.[cell] : r.table[mood]?.[tense];
    stats.verbs[0] += 1;
    if (!got) { problems.push(`${key}: missing (Wiktionary ${[...forms].join(' / ')})`); continue; }
    let ok = forms.has(norm(got));
    // a convention, not an error: the future infinitive as -urus esse (the site) or -urum esse (Wiktionary)
    if (!ok && tense === 'infinitivusFuturus') ok = forms.has(norm(got).replace(/ūrus esse$/, 'ūrum esse'));
    if (!ok && tense === 'infinitivusPerfectus') ok = forms.has(norm(got).replace(/us esse$/, 'um esse'));
    if (ok) stats.verbs[1] += 1; else problems.push(`${key}: site "${got}", Wiktionary ${[...forms].join(' / ')}`);
  }
  // the site shows a form Wiktionary says does not exist
  for (const mood of ['indicativus', 'coniunctivus']) for (const [tense, cells] of Object.entries(r.table[mood] || {})) for (const cell of CELLS) {
    if (cells?.[cell] && !ref.has(`${mood}.${tense}.${cell}`)) problems.push(`${mood}.${tense}.${cell}: site "${cells[cell]}", Wiktionary has no such form`);
  }
  if (problems.length) report.verbs.push({ verb: input, problems });
}
const verbList = new Set([...COMMON_VERBS.map(([p]) => p), ...Object.keys(IRREGULARS), 'affero', 'redeo', 'transeo', 'refero', 'adsum', 'prosum', 'absum',
  'conor, conari, conatus', 'vereor, vereri, veritus', 'sequor, sequi, secutus', 'patior, pati, passus', 'loquor, loqui, locutus', 'hortor, hortari, hortatus', 'morior, mori, mortuus', 'proficiscor, proficisci, profectus']);
for (const v of verbList) checkVerb(v);

// ---------- nouns and adjectives ----------
const CASES = ['nominative', 'vocative', 'accusative', 'genitive', 'dative', 'ablative'];
for (const word of words) {
  for (const e of entries(word)) {
    if (!e.forms?.some((f) => (f.tags || []).includes('inflection-template'))) continue;
    const head = e.forms.filter((f) => !(f.tags || []).some((t) => t === 'singular' || t === 'plural'));
    const tableTags = e.forms.find((f) => (f.tags || []).includes('table-tags'))?.form || '';
    if (e.pos === 'noun') {
      const nom = e.forms.find((f) => (f.tags || []).includes('canonical'))?.form || e.word;
      const gen = head.find((f) => has(f.tags || [], 'genitive'))?.form;
      // the gender is in the headline: "forum n (genitive forī)", "canis m or f (genitive canis)"
      const headline = e.head_templates?.[0]?.expansion || '';
      const g = headline.match(/^\S+ (m|f|n)\b/)?.[1];
      const gender = { m: 'masculine', f: 'feminine', n: 'neuter' }[g] || '';
      if (!gen || /indeclinable|Greek/i.test(tableTags + headline)) continue;
      // typed as a student would, without macrons: the site must supply them
      const r = D.declineNoun(plainKey(nom), plainKey(gen), gender);
      const label = `${norm(nom)}, ${norm(gen)} (${gender}) ${e.senses?.[0]?.glosses?.[0]?.slice(0, 30) ?? ''}`;
      if (!r.ok) { report.nouns.push({ noun: label, problem: `engine refused: ${r.error}` }); continue; }
      const problems = [];
      for (const number of ['singular', 'plural']) for (const c of CASES) {
        const forms = new Set(e.forms.filter((f) => has(f.tags || [], c, number) && f.form !== '-').map((f) => norm(f.form)));
        if (!forms.size) continue; // plural-only, singular-only
        stats.nouns[0] += 1;
        const got = r.table[number][c];
        if (forms.has(norm(got))) stats.nouns[1] += 1; else problems.push(`${c} ${number}: site "${got}", Wiktionary ${[...forms].join(' / ')}`);
      }
      if (problems.length) report.nouns.push({ noun: label, tableTags, problems });
    } else if (e.pos === 'adj') {
      const m = e.forms.find((f) => (f.tags || []).includes('canonical'))?.form || e.word;
      const fem = head.find((f) => has(f.tags || [], 'feminine') && !(f.tags || []).includes('comparative'))?.form;
      const neu = head.find((f) => has(f.tags || [], 'neuter') && !(f.tags || []).includes('comparative'))?.form;
      const gen = head.find((f) => has(f.tags || [], 'genitive'))?.form;
      const parts = fem && neu ? (norm(fem) === norm(m) ? [m, neu] : [m, fem, neu]) : neu ? [m, neu] : gen ? [m, gen] : null;
      if (!parts || /indeclinable|Greek/i.test(tableTags)) continue;
      // typed in full, and the shorter ways a student types it where the shape alone says which adjective it is:
      // bonus, bona and bonus (a lone -us); miser, misera; fortis (a lone -is, two terminations). A lone -er (miser,
      // pulcher, acer) or a 3rd declension pair like acer, acris could be more than one kind, and is left out.
      const plainParts = parts.map((x) => norm(x));
      const typings = [[parts, 'adjectives']];
      if (parts.length === 3 && plainParts[1].endsWith('a')) typings.push([parts.slice(0, 2), 'typed short']);
      if (parts.length === 3 && plainParts[1].endsWith('a') && plainParts[0].endsWith('us')) typings.push([parts.slice(0, 1), 'typed short']);
      if (parts.length === 2 && plainParts[0].endsWith('is') && plainParts[1].endsWith('e')) typings.push([parts.slice(0, 1), 'typed short']);
      for (const [typed, kind] of typings) {
        const r = D.declineAdjective(typed.map(plainKey));
        const label = typed.map(norm).join(', ');
        if (!r.ok) { report[kind].push({ adjective: label, problem: `engine refused: ${r.error}` }); continue; }
        const problems = [];
        for (const g of ['masculine', 'feminine', 'neuter']) for (const number of ['singular', 'plural']) for (const c of CASES) {
          const forms = new Set(e.forms.filter((f) => has(f.tags || [], c, number, g) && !(f.tags || []).includes('comparative') && !(f.tags || []).includes('superlative') && f.form !== '-').map((f) => norm(f.form)));
          if (!forms.size) continue;
          stats[kind][0] += 1;
          const got = r.table[g]?.[number]?.[c];
          if (forms.has(norm(got))) stats[kind][1] += 1; else problems.push(`${g} ${c} ${number}: site "${got}", Wiktionary ${[...forms].join(' / ')}`);
        }
        if (problems.length) report[kind].push({ adjective: label, tableTags, problems });
      }
    }
  }
}
fs.writeFileSync(REPORT, JSON.stringify({ stats, report }, null, 1));
for (const k of Object.keys(stats)) console.log(k.padEnd(11), `${stats[k][1]} of ${stats[k][0]} cells agree;`, report[k].length, 'entries with a difference');
