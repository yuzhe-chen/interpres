#!/usr/bin/env node
// Fits SENSE_WEIGHTS (server/translate-la.js) on the site's own Latin and English: for each content word, the reading the
// dictionary gives first for its kind of word, and whether the chosen English word is the one the site's English uses.
import fs from 'fs';
import { chooseSense } from '../../server/translate-la.js';
import { analyses } from './analyses.mjs';
const set = JSON.parse(fs.readFileSync(new URL('../../test/fixtures/translate-la-en.json', import.meta.url), 'utf8'));
const plain = (s) => s.normalize('NFD').replace(/[̄̆]/g, '').normalize('NFC').toLowerCase();
const stem = (w) => w.toLowerCase().replace(/(ing|ed|es|s|ly)$/, '');
const items = [];
for (const item of set) {
  const ref = new Set((item.english.join(' ').toLowerCase().match(/[a-z]+/g) ?? []).map(stem));
  for (const word of item.latin.match(/[\p{L}]+/gu)) {
    const a = ((await analyses(plain(word))) ?? []).find((x) => ['noun', 'verb', 'adjective'].includes(x.pos) && String(x.definition ?? '').trim());
    if (a) items.push({ def: a.definition, ref });
  }
}
const hits = (w) => items.filter((it) => { const s = chooseSense(it.def, w); return s && s.split(/\s+/).some((t) => t.length > 2 && it.ref.has(stem(t))); }).length;
const first = { group: 99, place: 99, phrase: 0 };
console.log('first alternative:', hits(first), 'of', items.length);
let best = null;
for (const group of [0.8, 1.6, 2, 2.5, 3, 3.5, 4, 5]) for (const place of [0, 0.25, 0.5, 0.75, 1, 1.5]) for (const phrase of [0, 0.8, 1.6, 2, 2.5, 3, 4, 6]) {
  const h = hits({ group, place, phrase });
  if (!best || h > best.h) best = { h, w: { group, place, phrase } };
}
console.log('best:', best.h, 'of', items.length, JSON.stringify(best.w));
