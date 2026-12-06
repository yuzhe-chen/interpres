#!/usr/bin/env node
/**
 * Tunes the judge's weights (how much each flaw costs, how much the parsers' agreement counts) on the gold dev sample,
 * by coordinate search: the proposals are computed once, then the choice among them is remade under each weighting and
 * scored against the gold (attachment with relation, case, and the main word). Report on the test samples, never on
 * the sample tuned on.
 *
 *   node scripts/translator/tune.mjs [proiel-dev]
 */
import fs from 'fs';
import { goldSample } from './gold.mjs';
import { analyses } from './analyses.mjs';
import { parseAll, MODELS } from './udpipe.mjs';
import { readingsOf, readingFromParse, chooseReadings, toWords, pickAnalysis, refitReadings, DEFAULT_WEIGHTS } from '../../server/latin-grammar.js';
import { reconcile, agreement, GRAMMAR_MAX_WORDS } from '../../server/translate-la.js';

const set = process.argv[2] ?? 'proiel-dev';
const models = ['perseus', 'ittb', 'udante'].map((m) => MODELS.find((x) => x.includes(`-${m}-`)));
const sample = await goldSample(set, set === 'proiel-dev' ? 50 : 60);
const lines = sample.map((s) => s.words.map((w) => w.form).join(' '));
const parsed = await Promise.all(models.map((m) => parseAll(lines, m, { horizontal: true })));
const lookup = async (form) => (await analyses(form.toLowerCase())) ?? [];
const coarse = (d) => String(d ?? '').split(':')[0];

const items = [];
for (let i = 0; i < sample.length; i += 1) {
  const gold = sample[i].words;
  const parses = parsed.map((byModel) => byModel[i]);
  if (parses.some((p) => p.length !== gold.length)) continue;
  const tokens = gold.map((w) => ({ form: w.form, punct: w.upos === 'PUNCT', enclitic: ['que', 've', 'ne'].includes(w.form.toLowerCase()) }));
  const dict = []; const candidates = [];
  for (let k = 0; k < tokens.length; k += 1) {
    if (tokens[k].punct) { dict.push([]); candidates.push([{ lemma: tokens[k].form, upos: 'PUNCT', feats: {}, genders: [], freq: 1 }]); continue; }
    const list = readingsOf(await lookup(tokens[k].form), tokens[k].form);
    dict.push([...list]);
    if (!list.length) list.push(readingFromParse(parses[0][k]));
    candidates.push(list);
  }
  const grammar = tokens.filter((t) => !t.punct).length <= GRAMMAR_MAX_WORDS ? chooseReadings(tokens, candidates, parses) : null;
  const proposals = [];
  const agreed = await Promise.all(parses.map((p) => agreement(p, lookup)));
  const chosenModel = agreed.indexOf(Math.max(...agreed));
  for (let m = 0; m < parses.length; m += 1) {
    const words = await reconcile(parses[m].map((w) => ({ ...w, feats: { ...w.feats } })), lookup);
    proposals.push({ name: `parse-${m}`, words, chosen: m === chosenModel });
    proposals.push({ name: `refit-${m}`, words: refitReadings(tokens, words, dict, undefined, {}, parses), chosen: m === chosenModel });
  }
  if (grammar) proposals.push({ name: 'grammar', words: toWords(tokens, grammar.readings, grammar) });
  items.push({ tokens, dict, parses, proposals, gold });
}

function evaluate(W) {
  let las = 0; let caseOk = 0; let caseN = 0; let roots = 0; let n = 0;
  for (const it of items) {
    const picked = pickAnalysis(it.tokens, it.proposals, it.dict, it.parses, W);
    it.gold.forEach((g, k) => {
      if (g.upos === 'PUNCT') return;
      const o = picked.words[k];
      n += 1;
      if (g.head === o.head && coarse(g.deprel) === coarse(o.deprel)) las += 1;
      if (g.feats.Case) { caseN += 1; if (g.feats.Case === o.feats?.Case) caseOk += 1; }
    });
    const r = it.gold.findIndex((w) => w.head === 0);
    if (picked.words[r]?.head === 0) roots += 1;
  }
  return { las: (100 * las) / n, case: (100 * caseOk) / caseN, root: (100 * roots) / items.length, objective: (100 * las) / n + 0.5 * ((100 * caseOk) / caseN) + 0.3 * ((100 * roots) / items.length) };
}

// which flaws to hold as rules of Latin (ruling an analysis out) rather than weigh: compared on this set
if (process.env.RULE_SETS) {
  for (const rules of process.env.RULE_SETS.split(';')) {
    for (const max of (process.env.MAX_WORDS ?? 'Infinity').split(',').map(Number)) {
      const r = evaluate({ ...DEFAULT_WEIGHTS, rules: rules.split(',').filter(Boolean), rulesMaxWords: max });
      console.log(`rules [${rules}] up to ${max} words: LAS ${r.las.toFixed(2)} case ${r.case.toFixed(2)} root ${r.root.toFixed(2)}`);
    }
  }
  process.exit(0);
}
const KEYS = ['priorChosen', 'priorFirstModel', 'priorRefit', 'priorGrammar', 'evidence', 'notInDictionary', 'noVerbMain', 'badAgreement', 'badSubject', 'badObject', 'unlikeJoin', 'twoVerbs', 'prepNoObject', 'loose', 'orphanPossessive'];
let W = { ...DEFAULT_WEIGHTS };
let best = evaluate(W);
console.log('start', JSON.stringify(best));
// the oracle: the best proposal for each sentence, the most any judge could get
{
  let las = 0; let n = 0;
  for (const it of items) {
    let top = -1; let topWords = null;
    for (const p of it.proposals) {
      let s = 0;
      it.gold.forEach((g, k) => { if (g.upos !== 'PUNCT' && g.head === p.words[k].head && coarse(g.deprel) === coarse(p.words[k].deprel)) s += 1; });
      if (s > top) { top = s; topWords = p.words; }
    }
    las += top; n += it.gold.filter((g) => g.upos !== 'PUNCT').length;
  }
  console.log('oracle LAS', ((100 * las) / n).toFixed(1));
}
for (let round = 0; round < 3; round += 1) {
  for (const key of KEYS) {
    const values = key.startsWith('prior') ? [-4, -2, -1, 0, 1, 2, 3, 4, 6, 8] : [0, 0.25, 0.5, 0.75, 1.5, 2, 3].map((f) => DEFAULT_WEIGHTS[key] * f);
    for (const value of values) {
      const trial = { ...W, [key]: value };
      if (trial[key] === W[key]) continue;
      const r = evaluate(trial);
      if (r.objective > best.objective + 1e-6) { best = r; W = trial; console.log(`  ${key} = ${trial[key].toFixed(2)}: ${JSON.stringify(r)}`); }
    }
  }
}
const tuned = Object.fromEntries(KEYS.map((k) => [k, Number(W[k].toFixed(3))]));
console.log('tuned', JSON.stringify(tuned));
fs.writeFileSync('.cache/judge-weights.json', JSON.stringify(tuned, null, 1));
