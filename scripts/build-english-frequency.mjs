#!/usr/bin/env node
// server/english-frequency.js from FrequencyWords' English list (Hermit Dave, MIT; word counts from the OpenSubtitles
// 2018 corpus): the 15,000 commonest English words in order, so the translator can tell which of a dictionary entry's
// English words people use most (great before large, believe before trust).
//   node scripts/build-english-frequency.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(ROOT, '.cache', 'freq', 'en_50k.txt');
if (!fs.existsSync(file)) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const r = await fetch('https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt');
  fs.writeFileSync(file, await r.text());
}
const words = [];
const seen = new Set();
for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
  const w = line.split(' ')[0];
  if (!/^[a-z]+$/.test(w) || seen.has(w)) continue;
  seen.add(w); words.push(w);
  if (words.length >= 15000) break;
}
fs.writeFileSync(path.join(ROOT, 'server', 'english-frequency.js'), `/**
 * The 15,000 commonest English words, commonest first (FrequencyWords by Hermit Dave, MIT, from OpenSubtitles 2018;
 * built by scripts/build-english-frequency.mjs). rankOf(word): its place, or 20,000 for a word past the list.
 */
const WORDS = '${words.join(' ')}';

let ranks = null;
export function rankOf(word) {
  if (!ranks) { ranks = new Map(); WORDS.split(' ').forEach((w, i) => ranks.set(w, i + 1)); }
  return ranks.get(String(word).toLowerCase()) ?? 20000;
}
`);
console.log('wrote', words.length, 'words');
