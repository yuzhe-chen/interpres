// Whitaker's Words (through server/latin.js, the Alpheios service) for scoring runs, cached on disk in .cache/alpheios so
// a run over the test set asks the service once per word, ever.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { analyseQuietly } from '../../server/latin.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(ROOT, '.cache', 'alpheios');
fs.mkdirSync(DIR, { recursive: true });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// each word read from disk once per run, then kept in memory (a sentence asks for the same word many times)
const memory = new Map();
export async function analyses(word) {
  const key = word.toLowerCase();
  if (memory.has(key)) return memory.get(key);
  const file = path.join(DIR, `${encodeURIComponent(key)}.json`);
  let result;
  if (fs.existsSync(file)) result = JSON.parse(fs.readFileSync(file, 'utf8'));
  else {
    result = (await analyseQuietly(key)) ?? null;
    fs.writeFileSync(file, JSON.stringify(result));
    await pause(150);
  }
  memory.set(key, result);
  return result;
}
