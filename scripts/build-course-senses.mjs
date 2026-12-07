#!/usr/bin/env node
/**
 * The English the site's course teaches for each word (public/js/data/stages-la.js, the Cambridge course vocabulary), by
 * Whitaker's lemma, for the translator's sense choice (server/translate-la.js chooseSense): among Whitaker's senses, the
 * one the course teaches is said (dominus: master, never owner; via: street, never way). Only words whose course meaning
 * shares a meaning with Whitaker's entry are kept (so the entry is the course word's own). As in server/latin-lexicon.js,
 * the course's English is asked first and Whitaker's is the fallback: a class taught "does" for agit is told "does".
 *
 *   node scripts/build-course-senses.mjs     (writes server/course-senses.js)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { allWords, CHARACTERS } from '../public/js/data/stages-la.js';
import { analyses } from './translator/analyses.mjs';
import { senseAlternatives, englishBase } from '../server/translate-la.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// the course's English, each meaning in its base form, in its order: "delights, pleases" -> delight, please; "I prepare"
// -> prepare; "dining room". For a verb only a verb's meaning is kept ("is afraid" is not one).
function taughtMeanings(english, verb) {
  const out = [];
  for (let part of String(english).replace(/\([^)]*\)/g, ' ').split(/[,;/]/)) {
    part = part.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!part) continue;
    if (verb) {
      const pronoun = /^(?:i|you|we|they|he|she|it) /.test(part);
      part = part.replace(/^(?:i|you|we|they|he|she|it) /, '');
      if (/^(?:is|are|was|were|am|be|has|have) /.test(part)) continue;
      const [head, ...rest] = part.split(' ');
      if (!pronoun && !/[^s]s$/.test(head) && !/(?:ss|sh|ch|x|o)es$/.test(head)) continue;
      out.push([pronoun ? head : englishBase(head), ...rest].join(' '));
    } else {
      if (/^(?:i|you|we|they|he|she|it|is|are) /.test(part)) continue;
      part = part.replace(/^(?:a|an|the) /, '');
      if (part.split(' ').length <= 2) out.push(part);
    }
  }
  return out;
}
const STOP = new Set(['be', 'a', 'an', 'the', 'to', 'in', 'on', 'of', 'for', 'with', 'at', 'by', 'one', 'oneself', 'from', 'into', 'something', 'someone']);
const keyOf = (meaning) => meaning.split(' ').find((w) => w.length > 2) ?? meaning;
const senses = {};
for (const { latin, english } of allWords()) {
  const form = plain(latin.split(',')[0].trim());
  if (!form || form.includes(' ')) continue;
  const entries = ((await analyses(form)) ?? []).filter((a) => ['noun', 'verb', 'adjective'].includes(a.pos) && plain(a.lemma) !== 'sum');
  const shares = (a) => {
    const offered = new Set(senseAlternatives(a.definition).flatMap((x) => x.text.toLowerCase().split(/\s+/).filter((w) => !STOP.has(w)).map(englishBase)));
    return taughtMeanings(english, a.pos === 'verb').some((t) => offered.has(englishBase(keyOf(t))));
  };
  // (the course word's own entry, when none shares a meaning: a noun or adjective under the course's own headword)
  const own = entries.some(shares) ? null : (entries.find((a) => a.pos === 'noun' && plain(a.lemma) === form) ?? entries.find((a) => a.pos === 'adjective' && plain(a.lemma) === form));
  for (const a of entries) {
    const taught = taughtMeanings(english, a.pos === 'verb');
    if (!taught.length) continue;
    // the entry is the course word's where the course and Whitaker's share a meaning (canis: dog, not cano; contendit,
    // hurries: Whitaker's "be in a hurry"), or, where none does, the noun or adjective under the course's own headword
    // (tablinum: the course's study, though Whitaker's has only terrace, archive, gallery; ferox, fierce)
    if (a !== own && !shares(a)) continue;
    const lemma = `${plain(a.lemma)} ${a.pos}`;
    senses[lemma] = [...new Set([...(senses[lemma] ?? []), ...taught])];
  }
}
// the course's people, every case form (without macrons, j as i, v as u) to the name as English writes it: Caecilium,
// Caecilio -> Caecilius; Grumionem -> Grumio; Clementem -> Clemens; Agricolae -> Agricola
const ENDINGS = [
  [/ius$/, 'i', ['ius', 'ium', 'ii', 'io', 'i']], [/us$/, '', ['us', 'um', 'i', 'o', 'e']],
  [/a$/, '', ['a', 'am', 'ae']], [/o$/, '', ['o', 'onem', 'onis', 'oni', 'one']],
  [/ens$/, '', ['ens', 'entem', 'entis', 'enti', 'ente']], [/ans$/, '', ['ans', 'antem', 'antis', 'anti', 'ante']],
  [/ex$/, '', ['ex', 'icem', 'icis', 'ici', 'ice']], [/x$/, '', ['x', 'cem', 'cis', 'ci', 'ce', 'gem', 'gis', 'gi', 'ge']],
  [/er$/, '', ['er', 'rum', 'ri', 'ro', 'erem', 'eris', 'eri', 'ere']], [/or$/, '', ['or', 'orem', 'oris', 'ori', 'ore']],
  [/es$/, '', ['es', 'em', 'is', 'i', 'e']], [/is$/, '', ['is', 'em', 'i', 'e']],
];
const names = {};
for (const name of Object.values(CHARACTERS).flat()) {
  const nom = name.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const key = plain(name).replace(/j/g, 'i').replace(/v/g, 'u').replace(/y/g, 'y');
  const rule = ENDINGS.find(([re]) => re.test(key));
  const stem = rule ? key.replace(rule[0], '') : key;
  for (const ending of rule ? rule[2] : ['']) names[stem + ending] ??= nom;
}
const keys = Object.keys(senses).sort();
fs.writeFileSync(path.join(ROOT, 'server', 'course-senses.js'), `/**
 * The English the site's course vocabulary (public/js/data/stages-la.js) teaches for each word, by Whitaker's lemma and
 * part of speech ("liber noun", "liber adjective"), kept
 * where it is one of Whitaker's own senses or the course word's own entry. Built by scripts/build-course-senses.mjs; the translator's sense choice
 * prefers these (server/translate-la.js chooseSense).
 */
export const COURSE_SENSES = ${JSON.stringify(Object.fromEntries(keys.map((k) => [k, senses[k]])), null, 0).replace(/\],"/g, '],\n"')};

/** The course's people (stages-la.js CHARACTERS), each case form to the name: caecilium -> Caecilius. */
export const COURSE_NAMES = ${JSON.stringify(Object.fromEntries(Object.keys(names).sort().map((k) => [k, names[k]])))};
`);
console.log('course senses', keys.length);
for (const k of ['dominus noun', 'via noun', 'magnus adjective', 'ago verb', 'liber noun', 'liber adjective', 'sanus adjective']) console.log(' ', k, senses[k] ?? '-');
