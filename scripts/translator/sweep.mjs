// The sweep: sentences in the course's vocabulary, stage by stage, each with every English a teacher accepts
// (test/fixtures/translate-la-sweep.txt). A line is Latin; each `= ...` under it is an accepted English, where
// (a|b) offers alternatives and (a|) makes a word optional. Capitals and final punctuation are ignored.
// Prints every sentence whose English is not accepted and exits 1 if there is one.
//   node scripts/translator/sweep.mjs [--all]      (--all prints every sentence)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { translateLatin } from '../../server/translate-la.js';
import * as english from '../../server/english-forms.js';
import { analyses } from './analyses.mjs';
import { entries } from './english-forms.mjs';
import { parseAll, MODELS } from './udpipe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
english.useSource(entries);
const models = ['perseus', 'ittb', 'udante'].map((m) => MODELS.find((x) => x.includes(`-${m}-`)));
const services = { analyses, parse: (s) => Promise.all(models.map((m) => parseAll(s, m, { horizontal: true }))), ...english };

export function readSweep(file = path.join(ROOT, 'test/fixtures/translate-la-sweep.txt')) {
  const items = [];
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('=')) items.at(-1).accept.push(line.slice(1).trim());
    else items.push({ latin: line, accept: [] });
  }
  return items;
}

const CONTRACTIONS = { "can't": 'cannot', "won't": 'will not', "shan't": 'shall not' };
const norm = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\b(can't|won't|shan't)\b/g, (c) => CONTRACTIONS[c])
  .replace(/\b(\w+)n't\b/g, '$1 not').replace(/[.,!?;:"“”]/g, ' ').replace(/\s+/g, ' ').trim();

/** Every English a pattern accepts: (a|b|) groups expanded. */
export function expand(pattern) {
  let out = [''];
  for (const part of pattern.split(/(\([^()]*\))/)) {
    const options = part.startsWith('(') && part.endsWith(')') ? part.slice(1, -1).split('|') : [part];
    out = out.flatMap((o) => options.map((x) => o + x));
  }
  return out.map(norm);
}

export const accepted = (out, patterns) => patterns.some((p) => expand(p).includes(norm(out)));

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const all = process.argv.includes('--all');
  const items = readSweep();
  let misses = 0;
  for (const { latin, accept } of items) {
    const out = (await translateLatin(latin, services)).english;
    const ok = accept.length && accepted(out, accept);
    if (!ok) misses += 1;
    if (!ok || all) console.log(`${ok ? '  ' : '✗ '}${latin}\n     got:  ${out}${ok ? '' : `\n     want: ${accept[0] ?? '(no accepted English given)'}`}`);
  }
  console.log(`${items.length - misses} of ${items.length} sweep sentences accepted`);
  process.exit(misses ? 1 : 0);
}
