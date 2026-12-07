// The translator (server/translate-la.js), offline: Whitaker's Words, the parser and Wiktionary's English answered from
// test/fixtures/translator-recorded.json (scripts/translator/record.mjs). Each sentence must come out exactly as the
// site's own English for it (the grammar sheets and the word of the day), never as an earlier run of the engine did.
// The translator's overall quality is measured by scripts/translator/score.mjs, not here.
import fs from 'fs';
import { translateLatin, describeWord, sentencesOf, tokenize, analyseTokens } from '../server/translate-la.js';
import { readingsOf, RULES_OF_LATIN } from '../server/latin-grammar.js';
import { placePreposition, adjectivePreposition, takesRecipient, predicativeOnly, goalPreposition } from '../server/english-forms.js';

const REC = JSON.parse(fs.readFileSync(new URL('./fixtures/translator-recorded.json', import.meta.url), 'utf8'));
const missing = (what, key) => { throw new Error(`not recorded: ${what} ${key} (rerun scripts/translator/record.mjs)`); };
const services = {
  analyses: async (w) => (w in REC.analyses ? REC.analyses[w] : missing('analyses', w)),
  parse: async (sentences) => [0, 1, 2].map((m) => sentences.map((s) => REC.parses[s]?.[m] ?? missing('parse', s))),
  verbForms: async (b) => REC.verbForms[b] ?? missing('verbForms', b),
  pluralOf: async (n) => REC.pluralOf[n] ?? missing('pluralOf', n),
  adjectiveForms: async (a) => REC.adjectiveForms[a] ?? missing('adjectiveForms', a),
  uncountable: async (n) => (n in REC.uncountable ? REC.uncountable[n] : missing('uncountable', n)),
  transitiveOnly: async (v) => (v in REC.transitiveOnly ? REC.transitiveOnly[v] : missing('transitiveOnly', v)),
  intransitiveMostly: async (v) => (v in REC.intransitiveMostly ? REC.intransitiveMostly[v] : missing('intransitiveMostly', v)),
  transitiveMostly: async (v) => (v in (REC.transitiveMostly ?? {}) ? REC.transitiveMostly[v] : missing('transitiveMostly', v)),
  adjectiveDomain: async (a) => (a in (REC.adjectiveDomain ?? {}) ? REC.adjectiveDomain[a] : missing('adjectiveDomain', a)),
  nounKind: async (n) => (n in (REC.nounKind ?? {}) ? REC.nounKind[n] : missing('nounKind', n)),
  goesInto: async (v) => (v in (REC.goesInto ?? {}) ? REC.goesInto[v] : missing('goesInto', v)),
  personNoun: async (n) => (n in (REC.personNoun ?? {}) ? REC.personNoun[n] : missing('personNoun', n)),
  intransitiveSense: async (v) => (v in (REC.intransitiveSense ?? {}) ? REC.intransitiveSense[v] : missing('intransitiveSense', v)),
  placePreposition,
  adjectivePreposition,
  takesRecipient,
  predicativeOnly,
  goalPreposition,
};

let failures = 0;
let checks = 0;
const check = (name, ok, detail = '') => { checks += 1; if (!ok) { failures += 1; console.log(`  ✗ ${name}${detail ? `\n    ${detail}` : ''}`); } };

for (const { latin, english } of REC.sentences) {
  const result = await translateLatin(latin, services);
  check(latin, result.english === english, `got ${result.english}, want ${english}`);
  check(`${latin}: every word read`, result.sentences.every((s) => s.words.every((w) => w.what && w.gloss)));
}

// the grammar of the famous lines: what Latin grammar says each word is and does, checked on the analysis (the parsers
// misread all of these; the dictionary's readings and the rules of Latin put them right)
async function analysis(line) {
  const tokens = await tokenize(sentencesOf(line)[0], services.analyses);
  const parses = (await services.parse([tokens.map((t) => t.form).join(' ')])).map((byModel) => byModel[0]);
  return (await analyseTokens(tokens, parses, services.analyses)).words;
}
const word = (ws, form) => ws.find((w) => w.form.toLowerCase() === form);
{
  const ws = await analysis('Arma virumque canō.');
  check('arma virumque cano: cano is the main verb, I sing', word(ws, 'cano')?.head === 0 && word(ws, 'cano')?.feats.VerbForm === 'Fin');
  check('arma virumque cano: arma and virum are accusatives', word(ws, 'arma')?.feats.Case === 'Acc' && word(ws, 'virum')?.feats.Case === 'Acc');
  check('arma virumque cano: -que joins virum to arma', word(ws, 'virum')?.deprel === 'conj' && word(ws, 'virum')?.head === word(ws, 'arma')?.id);
}
{
  const ws = await analysis('Ō tempora, ō mōrēs!');
  check('o tempora, o mores: the two nouns are in one case', word(ws, 'tempora')?.feats.Case && word(ws, 'tempora')?.feats.Case === word(ws, 'mores')?.feats.Case);
  check('o tempora, o mores: no verb', !ws.some((w) => w.feats.VerbForm === 'Fin'));
}
{
  const ws = await analysis('Ōrandum est ut sit mēns sāna in corpore sānō.');
  check('orandum est ut sit mens sana: mens is not the subject of orandum', word(ws, 'mens')?.head !== word(ws, 'orandum')?.id);
}
{
  const ws = await analysis('Tantae mōlis erat Rōmānam condere gentem.');
  check('tantae molis erat: molis is the genitive, tantae agrees with it', word(ws, 'molis')?.feats.Case === 'Gen' && word(ws, 'tantae')?.head === word(ws, 'molis')?.id);
}
{
  const ws = await analysis('Miseret mē tuī.');
  check('miseret me tui: tui is the pronoun tu, not the possessive', word(ws, 'tui')?.lemma === 'tu');
}
{
  const english = (await translateLatin('Pācis petendae causā vēnērunt.', services)).english;
  check('pacis petendae causa: purpose, "to ..."', /^They came to \w+(?: for)? peace\.$/.test(english), english);
  const absolute = (await translateLatin('Urbe captā, Rōmānī discessērunt.', services)).english;
  check('urbe capta: the ablative absolute, "when the city had been ..."', /^When the city had been \w+, the Romans/.test(absolute), absolute);
}

// the English the site's own pages give these lines (its word of the day, its grammar sheets): English grammar (sing of
// a topic; no article on a general plural) and the dictionary's set phrases (Wiktionary's Latin phrase entries)
// the same line, however typed: capitals come from what a word is (an unknown word is a name), a missing full stop is
// supplied; names are the subject of est; macrons decide present and perfect; Whitaker's plural senses (castra, camp);
// Wiktionary's order of senses (deleo, destroy)
for (const [latin, english] of [['Arma virumque canō.', 'I sing of arms and the man.'], ['Iacta ālea est.', 'The die is cast.'], ['Mīlitēs gladiōs habent.', 'The soldiers have swords.'],
  ['caecilius est in horto', 'Caecilius is in the garden.'], ['CAECILIUS EST IN HORTO', 'Caecilius is in the garden.'], ['Caecilius est in hortō.', 'Caecilius is in the garden.'],
  ['grumio in culina laborat', 'Grumio works in the kitchen.'], ['Quīntus est fīlius.', 'Quintus is a son.'], ['Cerberus est canis.', 'Cerberus is a dog.'],
  ['Mārcus librum legit.', 'Marcus reads the book.'], ['Per aspera ad astra.', 'Through hardships to the stars.'], ['Rōmānī urbem dēlent.', 'The Romans destroy the city.'],
  ['Mīlitēs ad castra redeunt.', 'The soldiers return to the camp.'],
  // sum before its participle is the present state (Gallia est divisa); after it, or with an agent or a time, the event
  ['Gallia est omnis dīvīsa in partēs trēs.', 'All Gaul is divided into three parts.'], ['Rōma nōn ūnō diē aedificāta est.', 'Rome was not built in one day.'],
  ['Porta est clausa.', 'The gate is shut.'],
  // a long final ā is the ablative; the place preposition and the article English uses (treebank counts); the
  // preposition an adjective takes; the ablative of separation; a famous line typed plain
  ['Rōmā discessit.', 'He departed from Rome.'], ['Nautae in īnsulā habitant.', 'The sailors live on the island.'], ['Dignus laude est.', 'He is worthy of the praise.'],
  ['Urbem metū līberāvit.', 'He freed the city from fear.'],
  // a participle belongs to the noun it agrees with (case, number, gender): before it alone, after it with its own words
  ['Mīles vulnerātus discessit.', 'The wounded soldier departed.'], ['Mīles ā Gallīs vulnerātus discessit.', 'The soldier, wounded by the Gauls, departed.'],
  ['Vulnerātus discessit.', 'The wounded man departed.'], ['Mīlitēs captīvum vulnerātum vīdērunt.', 'The soldiers saw the wounded captive.'],
  ['Puer puellam currentem videt.', 'The boy sees the running girl.'],
  // the typed lengths rule readings out (ducī, dux's dative; dūcī, the verb); a dative verb takes no infinitive; an
  // English verb is said with an object only if English can say it so (obey, never appear)
  ['Mīlitēs ducī pārent.', 'The soldiers obey the leader.'],
  // a verb used without the case its dictionary meaning needs takes the meaning that needs none (Wiktionary's marks)
  ['Athēnīs studēbat.', 'He was studying at Athens.'], ['milites duci parent', 'The soldiers obey the leader.'], ['Mīlitēs dūcī volunt.', 'The soldiers wish to be led.'], ['carpe diem quam minimum credula postero', 'Seize the day, trusting as little as possible in tomorrow.']]) {
  const got = (await translateLatin(latin, services)).english;
  check(`${latin} is ${english}`, got === english, got);
}

// the dictionary's missing pronouns and the rules of Latin
check('quem is qui, accusative singular masculine', readingsOf([], 'quem').some((r) => r.lemma === 'qui' && r.feats.Case === 'Acc' && r.feats.Number === 'Sing' && r.genders.includes('Masc')));
check('quibus is dative and ablative plural', ['Dat', 'Abl'].every((c) => readingsOf([], 'quibus').some((r) => r.feats.Case === c && r.feats.Number === 'Plur')));
check('the rules of Latin', ['vocativeRoot', 'apposCase', 'unlikeJoin', 'markNoClause', 'predicateDisagrees', 'copulaOutOfPlace', 'personSubject', 'encliticOffHost', 'adjectiveConjunct', 'twoObjects', 'twoVerbs', 'prepNoObject'].every((k) => RULES_OF_LATIN.has(k)) && RULES_OF_LATIN.size === 12);

// the pieces around the engine
check('two sentences', sentencesOf('"Unde venīs?" "Lūtētiā veniō."').length === 2);
check('macrons taken off for the parser', sentencesOf('Rōmae habitat.')[0] === 'Romae habitat.');
check('a word described in full', describeWord({ upos: 'NOUN', feats: { Case: 'Abl', Number: 'Sing' } }) === 'noun, ablative, singular');
check('a verb described in full', describeWord({ upos: 'VERB', feats: { VerbForm: 'Fin', Mood: 'Ind', Tense: 'Past', Aspect: 'Imp', Person: '3', Number: 'Sing' } }) === 'verb, imperfect, third person, singular');

if (failures) { console.log(`\n✗ ${failures} of ${checks} translator checks failed`); process.exit(1); }
console.log(`✓ all ${checks} translator checks passed (${REC.sentences.length} sentences exactly as the site's English)`);
