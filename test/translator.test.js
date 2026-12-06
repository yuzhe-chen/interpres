// The translator (server/translate-la.js), offline: Whitaker's Words, the parser and Wiktionary's English answered from
// test/fixtures/translator-recorded.json (scripts/translator/record.mjs). Each sentence must come out exactly as the
// site's own English for it (the grammar sheets and the word of the day), never as an earlier run of the engine did.
// The translator's overall quality is measured by scripts/translator/score.mjs, not here.
import fs from 'fs';
import { translateLatin, describeWord, sentencesOf } from '../server/translate-la.js';

const REC = JSON.parse(fs.readFileSync(new URL('./fixtures/translator-recorded.json', import.meta.url), 'utf8'));
const missing = (what, key) => { throw new Error(`not recorded: ${what} ${key} (rerun scripts/translator/record.mjs)`); };
const services = {
  analyses: async (w) => (w in REC.analyses ? REC.analyses[w] : missing('analyses', w)),
  parse: async (sentences) => [0, 1, 2].map((m) => sentences.map((s) => REC.parses[s]?.[m] ?? missing('parse', s))),
  verbForms: async (b) => REC.verbForms[b] ?? missing('verbForms', b),
  pluralOf: async (n) => REC.pluralOf[n] ?? missing('pluralOf', n),
  adjectiveForms: async (a) => REC.adjectiveForms[a] ?? missing('adjectiveForms', a),
  uncountable: async (n) => (n in REC.uncountable ? REC.uncountable[n] : missing('uncountable', n)),
};

let failures = 0;
let checks = 0;
const check = (name, ok, detail = '') => { checks += 1; if (!ok) { failures += 1; console.log(`  ✗ ${name}${detail ? `\n    ${detail}` : ''}`); } };

for (const { latin, english } of REC.sentences) {
  const result = await translateLatin(latin, services);
  check(latin, result.english === english, `got ${result.english}, want ${english}`);
  check(`${latin}: every word read`, result.sentences.every((s) => s.words.every((w) => w.what && w.gloss)));
}

// the pieces around the engine
check('two sentences', sentencesOf('"Unde venīs?" "Lūtētiā veniō."').length === 2);
check('macrons taken off for the parser', sentencesOf('Rōmae habitat.')[0] === 'Romae habitat.');
check('a word described in full', describeWord({ upos: 'NOUN', feats: { Case: 'Abl', Number: 'Sing' } }) === 'noun, ablative, singular');
check('a verb described in full', describeWord({ upos: 'VERB', feats: { VerbForm: 'Fin', Mood: 'Ind', Tense: 'Past', Aspect: 'Imp', Person: '3', Number: 'Sing' } }) === 'verb, imperfect, third person, singular');

if (failures) { console.log(`\n✗ ${failures} of ${checks} translator checks failed`); process.exit(1); }
console.log(`✓ all ${checks} translator checks passed (${REC.sentences.length} sentences exactly as the site's English)`);
