#!/usr/bin/env node
/**
 * Score a Latin -> English translator against the test set (test/fixtures/translate-la-en.json): the site's own Latin with
 * its own English, the grammar sheets' example sentences and the word of the day's lines.
 *
 *   node scripts/translator/score.mjs <translator module> [--limit N] [--show N]
 *
 * The module exports `translate(latin) -> Promise<string>` (or a batch `translateAll(latins) -> Promise<string[]>`).
 * Each sentence is scored by chrF (character n-gram F-score, n = 1..6, beta = 2: the usual machine translation measure
 * that rewards near misses like "loves"/"love") against the best of its English references; the run reports the mean,
 * the share of exact matches, and the worst sentences. Every change to the translator is judged by this number, never
 * by an example (LESSONS.md 1 and 4).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : fallback; };
const modulePath = args.find((a, i) => !a.startsWith('--') && !/^\d+$/.test(a) && args[i - 1] !== '--set');
if (!modulePath) { console.error('usage: node scripts/translator/score.mjs <translator module> [--limit N] [--show N]'); process.exit(1); }

const normal = (s) => String(s ?? '').toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
function ngrams(text, n) {
  const counts = new Map();
  const s = text.replace(/ /g, '');
  for (let i = 0; i + n <= s.length; i += 1) counts.set(s.slice(i, i + n), (counts.get(s.slice(i, i + n)) ?? 0) + 1);
  return counts;
}
/** chrF, 0..100. */
export function chrf(hypothesis, reference, maxN = 6, beta = 2) {
  const h = normal(hypothesis); const r = normal(reference);
  if (!h || !r) return h === r ? 100 : 0;
  let precision = 0; let recall = 0; let orders = 0;
  for (let n = 1; n <= maxN; n += 1) {
    const hn = ngrams(h, n); const rn = ngrams(r, n);
    const total = (m) => [...m.values()].reduce((a, b) => a + b, 0);
    const th = total(hn); const tr = total(rn);
    if (!th || !tr) continue;
    let match = 0;
    for (const [gram, count] of hn) match += Math.min(count, rn.get(gram) ?? 0);
    precision += match / th; recall += match / tr; orders += 1;
  }
  if (!orders) return 0;
  precision /= orders; recall /= orders;
  if (!precision && !recall) return 0;
  return (100 * (1 + beta ** 2) * precision * recall) / (beta ** 2 * precision + recall);
}

// --set audit: the famous lines and the course's first sentences, with the renderings a teacher accepts
const setName = args.includes('--set') ? args[args.indexOf('--set') + 1] : 'en';
const set = JSON.parse(fs.readFileSync(path.join(ROOT, `test/fixtures/translate-la-${setName}.json`), 'utf8')).slice(0, flag('--limit', Infinity));
const translator = await import(pathToFileURL(path.resolve(modulePath)).href);
const outputs = translator.translateAll
  ? await translator.translateAll(set.map((s) => s.latin))
  : await Promise.all(set.map((s) => translator.translate(s.latin)));

const rows = set.map((s, i) => {
  const out = outputs[i] ?? '';
  const best = Math.max(...s.english.map((e) => chrf(out, e)));
  const exact = s.english.some((e) => normal(e) === normal(out));
  return { latin: s.latin, out, english: s.english[0], score: best, exact };
});
const mean = rows.reduce((a, r) => a + r.score, 0) / rows.length;
const exact = rows.filter((r) => r.exact).length;
console.log(`${path.basename(modulePath)}: chrF ${mean.toFixed(1)} over ${rows.length} sentences; exact ${exact} (${((100 * exact) / rows.length).toFixed(1)}%)`);
for (const r of rows.sort((a, b) => a.score - b.score).slice(0, flag('--show', 0))) {
  console.log(`  ${r.score.toFixed(0).padStart(3)}  ${r.latin}\n       got:  ${r.out}\n       want: ${r.english}`);
}
fs.mkdirSync(path.join(ROOT, '.cache'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.cache', `translator-score-${path.basename(modulePath, '.mjs')}${setName === 'en' ? '' : `-${setName}`}.json`), JSON.stringify({ mean, exact, rows }, null, 1));
