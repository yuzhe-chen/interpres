#!/usr/bin/env node
/**
 * Rebuild public/js/data/lexicon-la.js: the macronised dictionary form of every noun and adjective in the downloaded
 * Wiktionary entries (.cache/kaikki/, filled by `node scripts/check-wiktionary.mjs`), keyed by plain spelling, so a word
 * typed without macrons is declined with them. Only entries with a long vowel are kept; breves are dropped.
 *
 *   node scripts/check-wiktionary.mjs && node scripts/build-lexicon-la.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache', 'kaikki');
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̄̆]/g, '').normalize('NFC').toLowerCase();
const noBreve = (s) => s && s.normalize('NFD').replace(/̆/g, '').normalize('NFC');
const head = (e) => noBreve(e.forms?.find((f) => (f.tags || []).includes('canonical'))?.form ?? e.head_templates?.[0]?.expansion?.split(/\s/)[0] ?? e.word);
const headForm = (e, ...tags) => noBreve(e.forms?.find((f) => tags.every((t) => (f.tags || []).includes(t))
  && !(f.tags || []).some((t) => ['singular', 'plural', 'comparative', 'superlative'].includes(t)))?.form);

const nouns = {}; const adjectives = {};
for (const file of fs.readdirSync(CACHE)) {
  const text = fs.readFileSync(path.join(CACHE, file), 'utf8').trim();
  if (!text) continue;
  for (const line of text.split('\n')) {
    const e = JSON.parse(line);
    if (!e.forms?.some((f) => (f.tags || []).includes('inflection-template'))) continue;
    const h = head(e);
    if (e.pos === 'noun') {
      const gen = headForm(e, 'genitive');
      if (gen) nouns[`${plain(h)}, ${plain(gen)}`] ??= `${h.toLowerCase()}, ${gen}`;
    } else if (e.pos === 'adj') {
      const f = headForm(e, 'feminine'); const n = headForm(e, 'neuter'); const g = headForm(e, 'genitive');
      const parts = f && n ? (plain(f) === plain(h) ? [h, n] : [h, f, n]) : n ? [h, n] : g ? [h, g] : null;
      if (parts) adjectives[parts.map(plain).join(', ')] ??= parts.join(', ');
    }
  }
}
const keep = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== k && /[āēīōūȳ]/.test(v)).sort());
const literal = (o) => JSON.stringify(keep(o), null, 1).replace(/\n /g, '\n  ').replace(/\n}$/, ',\n}').replace(/"/g, "'");
fs.writeFileSync(path.join(ROOT, 'public/js/data/lexicon-la.js'), `/**
 * The macronised dictionary form of every noun and adjective the site knows (its course vocabulary, its models), by
 * plain spelling, so a word typed without macrons is declined with them: rex, regis -> rēx, rēgis. Generated from
 * Wiktionary's entries (the kaikki.org extract) by scripts/build-lexicon-la.mjs; a word not here is declined with the
 * macrons its endings carry and its stem as typed.
 */
export const NOUNS = ${literal(nouns)};

export const ADJECTIVES = ${literal(adjectives)};
`);
console.log(`lexicon: ${Object.keys(keep(nouns)).length} nouns, ${Object.keys(keep(adjectives)).length} adjectives`);
