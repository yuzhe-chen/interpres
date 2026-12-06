#!/usr/bin/env node
/**
 * server/latin-phrases.js: Latin set phrases and proverbs with their English, from Wiktionary's Latin phrase and proverb
 * entries (the kaikki.org extract, CC BY-SA). A set phrase is said as the dictionary gives it (iacta alea est: the die is
 * cast), because its English is not built word by word: Latin's perfect passive is English's present, and the die is
 * cast, not thrown.
 *   node scripts/build-latin-phrases.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, '.cache', 'kaikki-la-phrases');
fs.mkdirSync(DIR, { recursive: true });
const SOURCES = ['phrase', 'proverb', 'prep_phrase'];
const entries = [];
for (const pos of SOURCES) {
  const file = path.join(DIR, `${pos}.jsonl`);
  if (!fs.existsSync(file)) {
    const r = await fetch(`https://kaikki.org/dictionary/Latin/pos-${pos}/kaikki.org-dictionary-Latin-by-pos-${pos}.jsonl`, { headers: { 'User-Agent': 'canere-translator/1.0' } });
    fs.writeFileSync(file, r.ok ? await r.text() : '');
  }
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) if (line.trim()) { try { entries.push(JSON.parse(line)); } catch { /* skip */ } }
}
export const keyOf = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/j/g, 'i').replace(/v/g, 'u').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
const glossOf = new Map();
for (const e of entries) {
  const key = keyOf(e.word ?? '');
  if (!key.includes(' ')) continue;
  for (const s of e.senses ?? []) {
    const g = (s.glosses ?? [])[0];
    if (!g) continue;
    if (!glossOf.has(key)) glossOf.set(key, []);
    glossOf.get(key).push({ gloss: g, tags: s.tags ?? [], word: e.word });
  }
}
/** The English of an entry: its first sense, an alternative form's main entry followed, notes and the Latin left out. */
function english(key, seen = new Set()) {
  if (seen.has(key)) return null;
  seen.add(key);
  for (const { gloss, word } of glossOf.get(key) ?? []) {
    const alt = gloss.match(/^(?:alternative (?:form|spelling) of|synonym of|abbreviation of|form of)\s+(.+?)(?:\s*\(|$)/i);
    if (alt) { const followed = english(keyOf(alt[1]), seen); if (followed) return followed; continue; }
    let g = gloss.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    // the Latin repeated at the head of its own gloss: "carpe diem, enjoy the day"
    const latin = keyOf(word);
    if (keyOf(g.split(',')[0]) === latin) g = g.slice(g.indexOf(',') + 1).trim();
    g = g.split(/;|:\s/)[0].trim();
    // no quotation marks, and of several renderings the first (“Who guards the guards?”, “Who watches the watchers?”)
    g = g.replace(/[“”"‘’]/g, (m) => (m === '’' || m === '‘' ? "'" : '')).trim();
    const quoted = g.match(/^'([^']+)'/);
    if (quoted) g = quoted[1];
    const firstSentence = g.match(/^(.+?[?!.])(?:,|\s)\s*\S/);
    if (firstSentence) g = firstSentence[1];
    g = g.replace(/,\s*$/, '').replace(/[.]$/, '').trim();
    if (!g || /^(used|said|a phrase|an expression|literally|motto|abbreviation)\b/i.test(g)) continue;
    // a gloss that only repeats the Latin (et tu, Brute) is no English: the sentence is translated word by word instead
    const latinWords = new Set(latin.split(' '));
    const glossWords = keyOf(g).split(' ');
    if (glossWords.filter((x) => latinWords.has(x)).length * 2 >= glossWords.length) continue;
    return g;
  }
  return null;
}
const out = {};
for (const key of glossOf.keys()) { const g = english(key); if (g) out[key] = g; }
const keys = Object.keys(out).sort();
fs.writeFileSync(path.join(ROOT, 'server', 'latin-phrases.js'), `/**
 * Latin set phrases and proverbs with their English, from Wiktionary's Latin phrase and proverb entries (the kaikki.org
 * extract, CC BY-SA; built by scripts/build-latin-phrases.mjs). Keys: the Latin without macrons or punctuation, j as i,
 * v as u. A sentence that is one of these is said as the dictionary gives it.
 */
export const PHRASES = ${JSON.stringify(Object.fromEntries(keys.map((k) => [k, out[k]])), null, 0).replace(/","/g, '",\n"')};

export const phraseKey = (s) => String(s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/j/g, 'i').replace(/v/g, 'u').replace(/[^a-z ]+/g, ' ').replace(/\\s+/g, ' ').trim();
`);
console.log('phrases', keys.length);
for (const k of ['iacta alea est', 'alea iacta est', 'carpe diem', 'festina lente', 'ueni uidi uici', 'o tempora o mores', 'cave canem', 'caue canem', 'dulce et decorum est pro patria mori', 'senatus populusque romanus', 'panem et circenses', 'homo homini lupus', 'memento mori', 'sic itur ad astra', 'ora et labora']) console.log(' ', k, '=>', out[k] ?? '-');
