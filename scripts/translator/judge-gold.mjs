// The judge run on the scholars' own analyses: every flaw it finds in gold Latin is a rule of the grammar that is wrong.
import { goldSample } from './gold.mjs';
import { analyses } from './analyses.mjs';
import { readingsOf, judge } from '../../server/latin-grammar.js';
const set = process.argv[2] ?? 'proiel-dev';
const sample = await goldSample(set, set === 'proiel-dev' ? 50 : 60);
const counts = new Map(); const examples = new Map(); let clean = 0;
for (const s of sample) {
  const tokens = s.words.map((w) => ({ form: w.form, punct: w.upos === 'PUNCT' }));
  const dict = [];
  for (const t of tokens) dict.push(t.punct ? [] : readingsOf((await analyses(t.form.toLowerCase())) ?? [], t.form));
  const j = judge(tokens, s.words, dict);
  if (!j.problems.length) clean += 1;
  for (const p of j.problems) {
    const kind = p.replace(/\(.*?\)|\b[\wÀ-ɏ]+\b(?= (read|does|is|introduces))/g, '').replace(/\s+/g, ' ').trim().replace(/^.*? (read as|does not agree|does not govern|is not|is an object|introduces)/, '$1');
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    if (!examples.has(kind)) examples.set(kind, []);
    if (examples.get(kind).length < 6) examples.get(kind).push(`${p}  «${s.text.slice(0, 70)}»`);
  }
}
console.log(`${set}: ${clean} of ${sample.length} gold sentences pass the judge`);
for (const [k, c] of [...counts].sort((a, b) => b[1] - a[1])) { console.log(`\n${c}  ${k}`); for (const e of examples.get(k)) console.log(`    ${e}`); }
