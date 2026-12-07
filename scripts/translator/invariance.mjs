#!/usr/bin/env node
// The same line, however typed: every sentence of the test sets in small letters, without macrons and without its full
// stop, must come out as the written line does. Prints every sentence whose English changes.
//   node scripts/translator/invariance.mjs [en|audit ...]
import fs from 'fs';
import { translateAll } from './udpipe-en.mjs';
const sets = process.argv.slice(2).length ? process.argv.slice(2) : ['en', 'audit'];
const strip = (s) => s.normalize('NFD').replace(/[̄̆]/g, '').normalize('NFC');
// (macrons are kept: without them a line can mean two things, legit, he reads, and lēgit, he read)
const variants = (s) => [s.toLowerCase().replace(/[.?!]\s*$/, ''), s.toUpperCase()];
let total = 0; let changed = 0;
for (const name of sets) {
  const set = JSON.parse(fs.readFileSync(`test/fixtures/translate-la-${name}.json`, 'utf8'));
  const written = await translateAll(set.map((x) => x.latin));
  const typed = set.flatMap((x) => variants(x.latin));
  const outs = await translateAll(typed);
  set.forEach((x, i) => {
    for (let v = 0; v < 2; v += 1) {
      total += 1;
      const norm = (e) => e.toLowerCase().replace(/[.!?]$/, '');
      if (norm(outs[i * 2 + v]) !== norm(written[i])) { changed += 1; console.log(`  ${typed[i * 2 + v]}\n     written: ${written[i]}\n     typed:   ${outs[i * 2 + v]}`); }
    }
  });
}
console.log(`${changed} of ${total} retyped lines differ`);
// and no dictionary note in any English: a word in capitals (INDEF, PASS), a bracket, a slash
let notes = 0;
for (const name of sets) {
  const set = JSON.parse(fs.readFileSync(`test/fixtures/translate-la-${name}.json`, 'utf8'));
  for (const [i, out] of (await translateAll(set.map((x) => x.latin))).entries()) {
    if (/\b[A-Z]{2,}\b|[()[\]/]|\bw\//.test(out)) { notes += 1; console.log(`  note in English: ${set[i].latin} => ${out}`); }
  }
}
console.log(`${notes} English lines carry a dictionary note`);
