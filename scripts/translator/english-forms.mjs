// Wiktionary's English entries (the kaikki.org extract) from a disk cache, .cache/kaikki-en, for the scorer: each word
// fetched once, ever. server/english-forms.js reads them through useSource.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(ROOT, '.cache', 'kaikki-en');
fs.mkdirSync(DIR, { recursive: true });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function entries(word) {
  const w = word.toLowerCase();
  if (!/^[a-z]+$/.test(w)) return [];
  const file = path.join(DIR, `${w}.jsonl`);
  if (!fs.existsSync(file)) {
    let text = '';
    for (const wait of [0, 3000]) {
      await pause(wait);
      try {
        const r = await fetch(`https://kaikki.org/dictionary/English/meaning/${w[0]}/${w.slice(0, 2)}/${w}.jsonl`, { headers: { 'User-Agent': 'canere-translator/1.0' } });
        if (r.status === 404) break;
        if (r.ok) { text = await r.text(); break; }
      } catch { /* retry */ }
    }
    fs.writeFileSync(file, text);
    await pause(200);
  }
  const text = fs.readFileSync(file, 'utf8').trim();
  return text ? text.split('\n').map((line) => JSON.parse(line)) : [];
}
