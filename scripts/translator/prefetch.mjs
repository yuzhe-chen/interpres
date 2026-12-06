// Fetches Whitaker's Words' analysis of every word form in the gold samples once, into the disk cache, four at a time.
import { goldSample } from './gold.mjs';
import { analyses } from './analyses.mjs';
const forms = new Set();
for (const name of ['proiel-dev', 'proiel-test', 'perseus-test']) {
  for (const s of await goldSample(name, name === 'proiel-dev' ? 50 : 60)) for (const w of s.words.filter((x) => x.upos !== 'PUNCT')) if (/\p{L}/u.test(w.form)) forms.add(w.form.toLowerCase().replace(/j/g, 'i').replace(/v/g, 'v'));
}
const list = [...forms];
console.log('forms', list.length);
let done = 0;
async function worker() { while (list.length) { const f = list.pop(); try { await analyses(f); } catch { /* retry next run */ } done += 1; if (done % 500 === 0) console.log(done); } }
await Promise.all([worker(), worker(), worker(), worker()]);
console.log('done', done);
