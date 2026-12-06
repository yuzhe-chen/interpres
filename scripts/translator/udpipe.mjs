// UDPipe (LINDAT; the Perseus Latin treebank model unless another is named) for scoring runs: each sentence's words with lemma, part of speech,
// morphology and dependency (which word each one hangs on, and as what: nsubj, obj, obl...). One request per batch of
// sentences, one sentence per line; parses cached on disk in .cache/udpipe.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(ROOT, '.cache', 'udpipe');
fs.mkdirSync(DIR, { recursive: true });
export const MODEL = 'latin-perseus-ud-2.17-251125';
/** The current Latin models, each trained on a different treebank: classical verse and prose (perseus), the Vulgate and
 * Caesar (proiel), Aquinas (ittb), early medieval charters (llct), Dante's Latin (udante), Seneca (circse). */
export const MODELS = ['perseus', 'proiel', 'ittb', 'llct', 'udante', 'circse'].map((m) => `latin-${m}-ud-2.17-251125`);
const URL_ = 'https://lindat.mff.cuni.cz/services/udpipe/api/process';

import { readConllu } from '../../server/udpipe.js';

const key = (s, model, horizontal) => crypto.createHash('sha1').update(`${model}\n${horizontal ? 'h\n' : ''}${s}`).digest('hex');

/** Parses for many sentences, in order. `horizontal`: the words are given, one space between each, never re-split. */
export async function parseAll(sentences, model = MODEL, { horizontal = false } = {}) {
  const out = new Array(sentences.length);
  const missing = [];
  sentences.forEach((s, i) => {
    const file = path.join(DIR, `${key(s, model, horizontal)}.json`);
    if (fs.existsSync(file)) out[i] = JSON.parse(fs.readFileSync(file, 'utf8')); else missing.push(i);
  });
  for (let start = 0; start < missing.length; start += 100) {
    const batch = missing.slice(start, start + 100);
    const body = new URLSearchParams({ model, ...(horizontal ? { input: 'horizontal' } : { tokenizer: 'presegmented' }), tagger: '', parser: '', data: batch.map((i) => sentences[i].replace(/\s+/g, ' ')).join('\n') });
    const response = await fetch(URL_, { method: 'POST', body });
    if (!response.ok) throw new Error(`UDPipe ${response.status}`);
    const blocks = (await response.json()).result.trim().split(/\n\s*\n/);
    if (blocks.length !== batch.length) throw new Error(`UDPipe gave ${blocks.length} sentences for ${batch.length}`);
    batch.forEach((i, j) => {
      out[i] = readConllu(blocks[j]);
      fs.writeFileSync(path.join(DIR, `${key(sentences[i], model, horizontal)}.json`), JSON.stringify(out[i]));
    });
  }
  return out;
}
