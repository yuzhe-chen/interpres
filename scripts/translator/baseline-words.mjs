// Baseline 0: each word's first dictionary sense, in the Latin order. The floor every real translator must clear.
import { analyses } from './analyses.mjs';

/** The first sense of a Whitaker definition: "see, look at; consider; (PASS) seem" -> "see". */
export function firstSense(definition) {
  return String(definition ?? '').replace(/\([^)]*\)/g, '').split(/[;,]/).map((s) => s.trim()).find(Boolean) ?? '';
}

export async function translate(latin) {
  const words = latin.match(/[\p{L}]+/gu) ?? [];
  const out = [];
  for (const word of words) {
    const found = await analyses(word);
    out.push(found?.length ? firstSense(found[0].definition) || word : word);
  }
  return out.join(' ');
}
