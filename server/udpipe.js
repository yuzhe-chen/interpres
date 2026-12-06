/**
 * UDPipe, the dependency parser the translator reads Latin with (LINDAT, Charles University, Prague). For each sentence
 * it gives every word's lemma, part of speech, case, number, tense, mood and voice, and which word it hangs on, as what
 * (subject, object, phrase...). Three of its Latin models, each trained on a different treebank (classical verse and
 * prose; Aquinas; Dante's Latin), parse every text, and the translator keeps, per sentence, the parse Whitaker's Words
 * agrees with most: 0.7 chrF better than the classical model alone on the test set, where the other two models add
 * nothing. One request per model for all the sentences of a text; each parse is kept.
 */

export const MODELS = ['perseus', 'ittb', 'udante'].map((m) => `latin-${m}-ud-2.17-251125`);
const ENDPOINT = 'https://lindat.mff.cuni.cz/services/udpipe/api/process';

export const UDPIPE_CREDIT = {
  name: 'UDPipe 2',
  by: 'Milan Straka, LINDAT/CLARIAH-CZ, Charles University',
  model: 'the Perseus, ITTB and UDante Latin treebank models (CC BY-NC-SA)',
  url: 'https://lindat.mff.cuni.cz/services/udpipe/',
};

const cache = new Map();

/** One CoNLL-U sentence block as a list of words. */
export function readConllu(block) {
  const words = [];
  for (const line of String(block).split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const c = line.split('\t');
    if (!/^\d+$/.test(c[0])) continue; // multiword ranges and empty nodes
    const feats = Object.fromEntries((c[5] === '_' ? [] : c[5].split('|')).map((kv) => kv.split('=')));
    words.push({ id: Number(c[0]), form: c[1], lemma: c[2], upos: c[3], feats, head: Number(c[6]), deprel: c[7] });
  }
  return words;
}

/** For each model, a parse of each sentence: [model][sentence]. */
export async function parseLatin(sentences) {
  return Promise.all(MODELS.map((model) => parseWith(model, sentences)));
}

/** One model's parses for many sentences, in order (one sentence per line, already split into words). */
async function parseWith(model, sentences) {
  const key = (s) => `${model}\n${s}`;
  const out = sentences.map((s) => cache.get(key(s)) ?? null);
  const missing = sentences.map((s, i) => (out[i] ? -1 : i)).filter((i) => i >= 0);
  if (!missing.length) return out;
  // input=horizontal: one sentence a line, its words already split (one space between each), never re-split, so the
  // parse lines up word for word with the translator's own tokens
  const form = { model, input: 'horizontal', tagger: '', parser: '', data: missing.map((i) => sentences[i].replace(/\s+/g, ' ')).join('\n') };
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: Object.entries(form).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&'),
  });
  if (!response.ok) throw new Error(`the parser answered ${response.status}`);
  const blocks = String((await response.json()).result ?? '').trim().split(/\n\s*\n/);
  if (blocks.length !== missing.length) throw new Error('the parser lost a sentence');
  missing.forEach((i, j) => {
    out[i] = readConllu(blocks[j]);
    cache.set(key(sentences[i]), out[i]);
  });
  return out;
}
