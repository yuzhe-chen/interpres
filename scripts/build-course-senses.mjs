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
import { allWords } from '../public/js/data/stages-la.js';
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
const keyOf = (meaning) => meaning.split(' ').find((w) => w.length > 2) ?? meaning;
const senses = {};
for (const { latin, english } of allWords()) {
  const form = plain(latin.split(',')[0].trim());
  if (!form || form.includes(' ')) continue;
  for (const a of (await analyses(form)) ?? []) {
    if (!['noun', 'verb', 'adjective'].includes(a.pos) || plain(a.lemma) === 'sum') continue;
    const taught = taughtMeanings(english, a.pos === 'verb');
    // the entry is the course word's only where the course and Whitaker's share a meaning (canis: dog, not cano)
    const offered = new Set(senseAlternatives(a.definition).map((x) => englishBase(x.text.toLowerCase().split(/\s+/).filter((w) => !['be', 'a', 'an', 'the', 'to'].includes(w))[0] ?? '')));
    if (!taught.some((t) => offered.has(englishBase(keyOf(t))))) continue;
    const lemma = `${plain(a.lemma)} ${a.pos}`;
    senses[lemma] = [...new Set([...(senses[lemma] ?? []), ...taught])];
  }
}
const keys = Object.keys(senses).sort();
fs.writeFileSync(path.join(ROOT, 'server', 'course-senses.js'), `/**
 * The English the site's course vocabulary (public/js/data/stages-la.js) teaches for each word, by Whitaker's lemma and
 * part of speech ("liber noun", "liber adjective"), kept
 * only where it is one of Whitaker's own senses. Built by scripts/build-course-senses.mjs; the translator's sense choice
 * prefers these (server/translate-la.js chooseSense).
 */
export const COURSE_SENSES = ${JSON.stringify(Object.fromEntries(keys.map((k) => [k, senses[k]])), null, 0).replace(/\],"/g, '],\n"')};
`);
console.log('course senses', keys.length);
for (const k of ['dominus noun', 'via noun', 'magnus adjective', 'ago verb', 'liber noun', 'liber adjective', 'sanus adjective']) console.log(' ', k, senses[k] ?? '-');
