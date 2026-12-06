// Gold Latin from the Universal Dependencies treebanks (UD_Latin-PROIEL and UD_Latin-Perseus, CC BY-NC-SA, downloaded to
// .cache/ud, never shipped): sentences analysed word by word by scholars (lemma, part of speech, case, mood..., and which
// word each depends on as what). The translator's analysis is measured against them: the expected readings come from
// the annotators, never from the engine.
//
// A fixed sample by author, so a score is comparable run to run: for tuning, PROIEL's dev set; for evaluation, its test
// set (Caesar, Cicero, the Vulgate, Palladius) and Perseus' test set (Phaedrus, Vergil, Ovid, Petronius).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(ROOT, '.cache', 'ud');
const FILES = {
  'proiel-dev': 'la_proiel-ud-dev.conllu',
  'proiel-test': 'la_proiel-ud-test.conllu',
  'perseus-test': 'la_perseus-ud-test.conllu',
};
const URLS = {
  'la_proiel-ud-dev.conllu': 'https://raw.githubusercontent.com/UniversalDependencies/UD_Latin-PROIEL/master/la_proiel-ud-dev.conllu',
  'la_proiel-ud-test.conllu': 'https://raw.githubusercontent.com/UniversalDependencies/UD_Latin-PROIEL/master/la_proiel-ud-test.conllu',
  'la_perseus-ud-test.conllu': 'https://raw.githubusercontent.com/UniversalDependencies/UD_Latin-Perseus/master/la_perseus-ud-test.conllu',
};

/** Each sentence: { id, source, text, words: [{ id, form, lemma, upos, feats, head, deprel }] } (multiword lines skipped). */
export async function goldSentences(name) {
  const file = path.join(DIR, FILES[name]);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(DIR, { recursive: true });
    const r = await fetch(URLS[FILES[name]]);
    fs.writeFileSync(file, await r.text());
  }
  const out = [];
  for (const block of fs.readFileSync(file, 'utf8').split(/\n\s*\n/)) {
    const lines = block.split('\n');
    const id = lines.find((l) => l.startsWith('# sent_id'))?.split('= ')[1];
    if (!id) continue;
    const source = (lines.find((l) => l.startsWith('# source'))?.split('= ')[1] ?? id.split('.')[0]).split(',')[0];
    const words = [];
    for (const line of lines) {
      const c = line.split('\t');
      if (!/^\d+$/.test(c[0] ?? '')) continue;
      words.push({ id: Number(c[0]), form: c[1], lemma: c[2], upos: c[3], feats: Object.fromEntries((c[5] === '_' ? [] : c[5].split('|')).map((kv) => kv.split('='))), head: Number(c[6]), deprel: c[7] });
    }
    out.push({ id, source, text: words.map((w) => w.form).join(' '), words });
  }
  return out;
}

/** A fixed sample: every nth sentence of each source, up to `per` per source (FULL=1: every sentence). */
export async function goldSample(name, per = 60) {
  const all = await goldSentences(name);
  if (process.env.FULL) return all;
  const bySource = new Map();
  for (const s of all) (bySource.get(s.source) ?? bySource.set(s.source, []).get(s.source)).push(s);
  const out = [];
  for (const [, list] of bySource) {
    const step = Math.max(1, Math.floor(list.length / per));
    for (let i = 0; i < list.length && out.filter((s) => s.source === list[0].source).length < per; i += step) out.push(list[i]);
  }
  return out;
}
