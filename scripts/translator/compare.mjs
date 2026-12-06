#!/usr/bin/env node
// Two scoring runs side by side (.cache/translator-score-*.json): every sentence that got worse, then every one that got
// better.   node scripts/translator/compare.mjs base udpipe-en      (or base-audit udpipe-en-audit)
import fs from 'fs';
const [a, b] = process.argv.slice(2).map((n) => JSON.parse(fs.readFileSync(`.cache/translator-score-${n}.json`, 'utf8')));
const before = new Map(a.rows.map((r) => [r.latin, r]));
const rows = b.rows.map((r) => ({ ...r, was: before.get(r.latin) })).filter((r) => r.was && r.was.out !== r.out);
console.log(`chrF ${a.mean.toFixed(1)} -> ${b.mean.toFixed(1)}; exact ${a.exact} -> ${b.exact}`);
for (const [title, list] of [['worse', rows.filter((r) => r.score < r.was.score)], ['better', rows.filter((r) => r.score >= r.was.score)]]) {
  console.log(`\n${title} (${list.length})`);
  for (const r of list) console.log(`  ${r.was.score.toFixed(0).padStart(3)} -> ${r.score.toFixed(0).padStart(3)}  ${r.latin}\n         was: ${r.was.out}\n         now: ${r.out}`);
}
