#!/usr/bin/env node
// The capitals the translator gives a line typed in small letters (recase in server/translate-la.js), against the
// scholars' own tags on the gold test sets: every word it would capitalise that they do not call a name, and every name
// it would leave small.   node scripts/translator/capitals.mjs
import { goldSentences as goldSample } from './gold.mjs';
import { tokenize } from '../../server/translate-la.js';
import { analyses } from './analyses.mjs';
process.env.FULL = '1';
let words = 0; let caps = 0; let wrong = 0; let missed = 0; const examples = new Map();
for (const set of ['proiel-test', 'perseus-test']) {
  for (const s of await goldSample(set)) {
    const toks = s.words ?? s.tokens ?? s;
    for (const [k, w] of toks.entries()) {
      if (k === 0 || w.upos === 'PUNCT' || !/^\p{L}+$/u.test(w.form)) continue;
      words += 1;
      const [t] = (await tokenize(`x ${w.form.toLowerCase()}`, analyses)).slice(1);
      const capped = t && /^\p{Lu}/u.test(t.form);
      if (capped) caps += 1;
      if (capped && w.upos !== 'PROPN') { wrong += 1; examples.set(w.form.toLowerCase(), (examples.get(w.form.toLowerCase()) ?? 0) + 1); }
      if (!capped && w.upos === 'PROPN') missed += 1;
    }
  }
}
console.log({ words, caps, wrong, missed });
console.log([...examples.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([w, n]) => `${w}:${n}`).join(' '));
