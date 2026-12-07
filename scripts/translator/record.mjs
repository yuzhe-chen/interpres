#!/usr/bin/env node
// Records what the services answered while translating test/fixtures/translate-la-en.json's sentences that the
// translator renders exactly as the site's own English, into test/fixtures/translator-recorded.json, so that
// test/translator.test.js runs offline. Rerun after a change that makes more sentences exact.
//
//   node scripts/translator/record.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { translateLatin } from '../../server/translate-la.js';
import * as english from '../../server/english-forms.js';
import { parseAll, MODELS } from './udpipe.mjs';
import { analyses } from './analyses.mjs';
import { entries } from './english-forms.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
english.useSource(entries);
const models = ['perseus', 'ittb', 'udante'].map((m) => MODELS.find((x) => x.includes(`-${m}-`)));
const set = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/translate-la-en.json'), 'utf8'));

const record = { analyses: {}, parses: {}, verbForms: {}, pluralOf: {}, adjectiveForms: {}, uncountable: {}, transitiveOnly: {}, intransitiveMostly: {}, transitiveMostly: {}, intransitiveSense: {}, personNoun: {}, goesInto: {}, adjectiveDomain: {}, nounKind: {}, sentences: [] };
const keep = (name, fn) => async (x) => { const v = await fn(x); record[name][x] = v; return v; };
const services = {
  analyses: keep('analyses', analyses),
  parse: async (sentences) => {
    const out = await Promise.all(models.map((m) => parseAll(sentences, m, { horizontal: true })));
    sentences.forEach((s, i) => { record.parses[s] = out.map((byModel) => byModel[i]); });
    return out;
  },
  verbForms: keep('verbForms', english.verbForms),
  pluralOf: keep('pluralOf', english.pluralOf),
  adjectiveForms: keep('adjectiveForms', english.adjectiveForms),
  uncountable: keep('uncountable', english.uncountable),
  transitiveOnly: keep('transitiveOnly', english.transitiveOnly),
  intransitiveMostly: keep('intransitiveMostly', english.intransitiveMostly),
  transitiveMostly: keep('transitiveMostly', english.transitiveMostly),
  intransitiveSense: keep('intransitiveSense', english.intransitiveSense),
  personNoun: keep('personNoun', english.personNoun),
  goesInto: keep('goesInto', english.goesInto),
  adjectiveDomain: keep('adjectiveDomain', english.adjectiveDomain),
  nounKind: keep('nounKind', english.nounKind),
  placePreposition: english.placePreposition,
  adjectivePreposition: english.adjectivePreposition,
  takesRecipient: english.takesRecipient,
  predicativeOnly: english.predicativeOnly,
  goalPreposition: english.goalPreposition,
};
const normal = (s) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
for (const item of set) {
  const { english: out } = await translateLatin(item.latin, services);
  if (item.english.some((e) => normal(e) === normal(out))) record.sentences.push({ latin: item.latin, english: item.english[0] });
}
// and the lines whose grammar test/translator.test.js checks (their expectations come from Latin grammar)
const GRAMMAR_LINES = ['Athēnīs studēbat.', 'Mīlitēs ducī pārent.', 'milites duci parent', 'Mīlitēs dūcī volunt.', 'Mīles vulnerātus discessit.', 'Mīles ā Gallīs vulnerātus discessit.', 'Vulnerātus discessit.', 'Mīlitēs captīvum vulnerātum vīdērunt.', 'Puer puellam currentem videt.', 'Gallia est omnis dīvīsa in partēs trēs.', 'gallia est omnis divisa in partes tres', 'Rōma nōn ūnō diē aedificāta est.', 'Porta est clausa.', 'Rōmā discessit.', 'Nautae in īnsulā habitant.', 'Dignus laude est.', 'Urbem metū līberāvit.', 'carpe diem quam minimum credula postero', 'caecilius est in horto', 'CAECILIUS EST IN HORTO', 'Caecilius est in hortō.', 'grumio in culina laborat', 'Quīntus est fīlius.', 'Cerberus est canis.', 'Mārcus librum legit.', 'Per aspera ad astra.', 'Rōmānī urbem dēlent.', 'Mīlitēs ad castra redeunt.', 'Mīlitēs gladiōs habent.', 'Arma virumque canō.', 'Iacta ālea est.', 'Ō tempora, ō mōrēs!', 'Ōrandum est ut sit mēns sāna in corpore sānō.', 'Tantae mōlis erat Rōmānam condere gentem.', 'Miseret mē tuī.', 'Pācis petendae causā vēnērunt.', 'Urbe captā, Rōmānī discessērunt.'];
// keep only what those sentences asked for: record again with just them
const exact = record.sentences;
record.grammarLines = GRAMMAR_LINES;
for (const k of ['analyses', 'parses', 'verbForms', 'pluralOf', 'adjectiveForms', 'uncountable', 'transitiveOnly', 'intransitiveMostly', 'transitiveMostly', 'intransitiveSense', 'personNoun', 'goesInto', 'adjectiveDomain', 'nounKind']) record[k] = {};
record.sentences = exact;
for (const item of exact) await translateLatin(item.latin, services);
for (const line of GRAMMAR_LINES) await translateLatin(line, services);
record.grammarLines = GRAMMAR_LINES;
fs.writeFileSync(path.join(ROOT, 'test/fixtures/translator-recorded.json'), `${JSON.stringify(record)}\n`);
console.log(`recorded ${exact.length} sentences`);
