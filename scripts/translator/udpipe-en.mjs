// The translator (server/translate-la.js) for the scorer: the site's own code, with Whitaker's Words, the parser and
// Wiktionary's English answered from disk caches (.cache/alpheios, .cache/udpipe, .cache/kaikki-en), so a scoring run asks
// each service once per word, ever.
import { translateLatin } from '../../server/translate-la.js';
import * as english from '../../server/english-forms.js';
import { parseAll, MODELS } from './udpipe.mjs';
import { analyses } from './analyses.mjs';
import { entries } from './english-forms.mjs';

english.useSource(entries);

export async function translateAll(latins) {
  const models = (process.env.MODELS ?? 'perseus,ittb,udante').split(',').map((m) => MODELS.find((x) => x.includes(`-${m}-`)));
  const services = { analyses, parse: (sentences) => Promise.all(models.map((m) => parseAll(sentences, m, { horizontal: true }))), ...english };
  const out = [];
  for (const latin of latins) {
    try {
      out.push((await translateLatin(latin, services)).english);
    } catch (error) {
      out.push(`[error: ${error.message}]`);
    }
  }
  return out;
}
