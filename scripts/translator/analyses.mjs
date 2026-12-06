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

export async function analyses(word) {
  const key = word.toLowerCase();
  const file = path.join(DIR, `${encodeURIComponent(key)}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const result = await analyseQuietly(key);
  fs.writeFileSync(file, JSON.stringify(result ?? null));
  await pause(150);
  return result ?? null;
}
