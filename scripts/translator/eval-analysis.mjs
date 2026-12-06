#!/usr/bin/env node
/**
 * The translator's reading of Latin, measured against the UD Latin treebanks' gold analyses (scripts/translator/gold.mjs):
 * per word, its part of speech, case, verb form and mood, and lemma; and which word it hangs on (UAS) and as what (LAS,
 * coarse relations); and whether each sentence's main word is right. Every change to server/latin-grammar.js is judged
 * by these numbers, on the dev sample while working and the test samples to report.
 *
 *   node scripts/translator/eval-analysis.mjs [proiel-dev|proiel-test|perseus-test] [--system old|new|both] [--show N]
 */
import { goldSample } from './gold.mjs';
import { analyses } from './analyses.mjs';
import { parseAll, MODELS } from './udpipe.mjs';
import { readingsOf, readingFromParse, chooseReadings, toWords, pickAnalysis, refitReadings } from '../../server/latin-grammar.js';
import { reconcile, agreement, GRAMMAR_MAX_WORDS } from '../../server/translate-la.js';
import os from 'os';
import { fork } from 'child_process';

const args = process.argv.slice(2);
const set = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) ?? 'proiel-dev';
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const system = opt('--system', 'all');
const picks = {};
const show = Number(opt('--show', 0));
const models = ['perseus', 'ittb', 'udante'].map((m) => MODELS.find((x) => x.includes(`-${m}-`)));

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\d+$/, '').replace(/j/g, 'i').replace(/v/g, 'u');
const FAMILY = { NOUN: 'N', PROPN: 'N', PRON: 'P', DET: 'P', ADJ: 'A', NUM: 'A', VERB: 'V', AUX: 'V', ADV: 'D', PART: 'D', ADP: 'R', CCONJ: 'C', SCONJ: 'S', INTJ: 'I', X: 'X', PUNCT: 'U', SYM: 'U' };
const coarse = (d) => String(d ?? '').split(':')[0];
const verbForm = (f) => `${f.VerbForm ?? ''}/${f.VerbForm === 'Fin' ? (f.Mood ?? '') : ''}`;

const jobs = Number(opt('--jobs', process.env.SLICE ? 1 : Math.max(1, os.cpus().length - 1)));
const whole = await goldSample(set, set === 'proiel-dev' ? 50 : 60);
if (!process.env.SLICE && jobs > 1) {
  // the parent: one worker per slice, their counts summed
  const results = await Promise.all(Array.from({ length: jobs }, (_, i) => new Promise((resolve, reject) => {
    const child = fork(process.argv[1], process.argv.slice(2), { env: { ...process.env, SLICE: `${i}/${jobs}` }, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    child.on('message', resolve);
    child.on('exit', (code) => { if (code) reject(new Error(`worker ${i} exited ${code}`)); });
  })));
  const stats = {}; const picks = {};
  for (const r of results) {
    for (const [sys, s] of Object.entries(r.stats)) for (const [k, [n, ok]] of Object.entries(s)) { const c = ((stats[sys] ??= {})[k] ??= [0, 0]); c[0] += n; c[1] += ok; }
    for (const [k, v] of Object.entries(r.picks)) picks[k] = (picks[k] ?? 0) + v;
  }
  report(whole.length, stats, picks);
  process.exit(0);
}
const [sliceIndex, sliceCount] = (process.env.SLICE ?? '0/1').split('/').map(Number);
const sample = whole.filter((_, i) => i % sliceCount === sliceIndex);
const lines = sample.map((s) => s.words.map((w) => w.form).join(' '));
const parsed = await Promise.all(models.map((m) => parseAll(lines, m, { horizontal: true })));
const lookup = async (form) => (await analyses(form.toLowerCase())) ?? [];

const stats = {};
const bump = (sys, key, ok) => { const s = (stats[sys] ??= {}); const c = (s[key] ??= [0, 0]); c[0] += 1; if (ok) c[1] += 1; };
const worst = [];

for (let i = 0; i < sample.length; i += 1) {
  const gold = sample[i].words;
  const parses = parsed.map((byModel) => byModel[i]);
  if (parses.some((p) => p.length !== gold.length)) continue; // the parser split a word differently: skip the sentence
  const tokens = gold.map((w) => ({ form: w.form, punct: w.upos === 'PUNCT', enclitic: ['que', 've', 'ne'].includes(w.form.toLowerCase()) }));
  const outputs = {};
  if (system !== 'new') {
    // the translator as it was: the parse Whitaker agrees with most, checked against the dictionary
    let best = parses[0]; let bestScore = await agreement(best, lookup);
    for (const p of parses.slice(1)) { const s = await agreement(p, lookup); if (s > bestScore) { best = p; bestScore = s; } }
    outputs.old = await reconcile(best.map((w) => ({ ...w, feats: { ...w.feats } })), lookup);
  }
  if (system !== 'old') {
    const candidates = [];
    const dict = [];
    for (let k = 0; k < tokens.length; k += 1) {
      if (tokens[k].punct) { dict.push([]); candidates.push([{ lemma: tokens[k].form, upos: 'PUNCT', feats: {}, genders: [], freq: 1 }]); continue; }
      const list = readingsOf(await lookup(tokens[k].form), tokens[k].form);
      dict.push([...list]);
      const fromParser = readingFromParse(parses[0][k]);
      if (!list.length) list.push(fromParser);
      candidates.push(list);
    }
    const chosen = tokens.filter((t) => !t.punct).length <= GRAMMAR_MAX_WORDS ? chooseReadings(tokens, candidates, parses) : null;
    outputs.new = chosen ? toWords(tokens, chosen.readings, chosen) : parses[0].map((w) => ({ ...w }));
    outputs.new.problems = chosen?.problems ?? [];
    // judged: every proposal (each parser's analysis checked against the dictionary, and the grammar's) by one test
    const proposals = [];
    const agreed = await Promise.all(parses.map((p) => agreement(p, lookup)));
    const chosenModel = agreed.indexOf(Math.max(...agreed));
    for (let m = 0; m < parses.length; m += 1) {
      const words = await reconcile(parses[m].map((w) => ({ ...w, feats: { ...w.feats } })), lookup);
      proposals.push({ name: `parse-${m}`, words, chosen: m === chosenModel });
      proposals.push({ name: `refit-${m}`, words: refitReadings(tokens, words, dict, undefined, {}, parses), chosen: m === chosenModel });
    }
    if (chosen) proposals.push({ name: 'grammar', words: outputs.new });
    const picked = pickAnalysis(tokens, proposals, dict, parses);
    if (opt('--each', '') ) for (const p of proposals) outputs[p.name] = p.words;
    picks[picked.name] = (picks[picked.name] ?? 0) + 1;
    outputs.judged = picked.words;
    outputs.judged.problems = picked.problems;
  }
  for (const [sys, out] of Object.entries(outputs)) {
    let wrongHere = 0;
    for (let k = 0; k < gold.length; k += 1) {
      const g = gold[k]; const o = out[k];
      if (g.upos === 'PUNCT') continue;
      bump(sys, 'pos', FAMILY[g.upos] === FAMILY[o.upos]);
      if (g.feats.Case) bump(sys, 'case', g.feats.Case === o.feats?.Case);
      if (g.feats.VerbForm) bump(sys, 'verb form', verbForm(g.feats) === verbForm(o.feats ?? {}));
      bump(sys, 'lemma', norm(g.lemma) === norm(o.lemma));
      bump(sys, 'UAS', g.head === o.head);
      const las = g.head === o.head && coarse(g.deprel) === coarse(o.deprel);
      bump(sys, 'LAS', las);
      if (!las) wrongHere += 1;
    }
    const goldRoot = gold.findIndex((w) => w.head === 0);
    bump(sys, 'root', out[goldRoot]?.head === 0);
    if (sys === (opt('--worst', 'judged'))) worst.push({ text: sample[i].text, wrong: wrongHere / gold.length, out, gold, problems: out.problems });
  }
}

if (process.env.SLICE && process.send) { process.send({ stats, picks }, () => process.exit(0)); await new Promise(() => {}); }
function report(count, stats, picks) {
  const pct = ([n, ok]) => `${((100 * ok) / n).toFixed(1)}`;
  console.log(`${set}: ${count} sentences`);
  console.log(['', 'pos', 'case', 'verb form', 'lemma', 'UAS', 'LAS', 'root'].map((x) => x.padEnd(10)).join(''));
  for (const sys of ['old', 'new', 'judged', ...Object.keys(stats).filter((k) => !['old', 'new', 'judged'].includes(k))]) {
    const s = stats[sys];
    if (s) console.log([sys, ...['pos', 'case', 'verb form', 'lemma', 'UAS', 'LAS', 'root'].map((k) => (s[k] ? pct(s[k]) : '-'))].map((x) => String(x).padEnd(10)).join(''));
  }
  console.log('picked:', JSON.stringify(picks));
}
report(sample.length, stats, picks);
for (const w of worst.sort((a, b) => b.wrong - a.wrong).slice(0, show)) {
  console.log(`\n${w.text}  (${w.problems.join('; ')})`);
  w.gold.forEach((g, k) => { const o = w.out[k]; console.log(`  ${g.form.padEnd(14)} gold ${g.upos.padEnd(5)} ${String(g.head).padStart(2)} ${g.deprel.padEnd(10)} | new ${o.upos.padEnd(5)} ${String(o.head).padStart(2)} ${o.deprel.padEnd(10)} ${o.lemma} ${o.feats.Case ?? ''}${o.feats.VerbForm ?? ''}`); });
}
