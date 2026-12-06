// Every proposal for a sentence, its tree, the judge's objections and score, which won, and the English.
//   node scripts/translator/explain.mjs "Haec nōbīs agenda sunt."
import { analyseTokens, tokenize, sentencesOf, translateLatin } from '../../server/translate-la.js';
import * as english from '../../server/english-forms.js';
import { analyses } from './analyses.mjs';
import { entries } from './english-forms.mjs';
import { parseAll, MODELS } from './udpipe.mjs';
import { judge, pickAnalysis } from '../../server/latin-grammar.js';
english.useSource(entries);
const models = ['perseus', 'ittb', 'udante'].map((m) => MODELS.find((x) => x.includes(`-${m}-`)));
const services = { analyses, parse: (s) => Promise.all(models.map((m) => parseAll(s, m, { horizontal: true }))), ...english, debug: true };
for (const text of process.argv.slice(2)) {
  for (const s of sentencesOf(text)) {
    const tokens = await tokenize(s, analyses);
    const line = tokens.map((t) => t.form).join(' ');
    const parses = await Promise.all(models.map((m) => parseAll([line], m, { horizontal: true }).then((x) => x[0])));
    const picked = await analyseTokens(tokens, parses, analyses, { all: true });
    console.log(`\n== ${line}`);
    for (const p of picked.all) {
      console.log(`  ${p === picked.winner ? '*' : ' '} ${p.name.padEnd(8)} score ${p.score.toFixed(2)} (evidence ${p.evidence.toFixed(2)}, penalty ${p.penalty.toFixed(2)}) ${p.problems.join('; ')}`);
      console.log(`      ${p.words.map((w) => `${w.form}/${w.upos}${w.feats.Case ? `.${w.feats.Case}` : ''}${w.feats.VerbForm ? `.${w.feats.VerbForm}` : ''}<${w.head}:${w.deprel}`).join('  ')}`);
    }
  }
  console.log(`  => ${(await translateLatin(text, services)).english}`);
}
