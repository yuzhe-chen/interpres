/**
 * English inflections for the translator, from Wiktionary (the kaikki.org extract): a verb's third person, -ing, past and
 * past participle; a noun's plural and whether it is uncountable (peace, fear: no article); an adjective's comparative
 * and superlative. Each word is fetched once and kept as those few facts, never the whole entry. The regular rules
 * answer for a word Wiktionary has no entry for.
 */

const SKIP = /dialectal|archaic|obsolete|nonstandard|rare|poetic|colloquial|informal|regional|British|US|alternative|misspelling/;

const cache = new Map();

/** A word's Wiktionary entries; the scorer swaps in its disk copy (useSource). */
let source = async (word) => {
  const response = await fetch(`https://kaikki.org/dictionary/English/meaning/${word[0]}/${word.slice(0, 2)}/${word}.jsonl`, {
    headers: { 'User-Agent': 'canere-translator/1.0' },
  });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`Wiktionary ${response.status}`);
  const text = (await response.text()).trim();
  return text ? text.split('\n').map((line) => JSON.parse(line)) : [];
};
export function useSource(fn) { source = fn; }

const pick = (entry, ...tags) => entry?.forms?.find((f) => tags.every((t) => (f.tags || []).includes(t))
  && !(f.tags || []).some((t) => SKIP.test(t)) && /^[a-z]+$/.test(f.form))?.form ?? null;

// the regular rules
const third = (v) => (/(?:[sxz]|ch|sh|o)$/.test(v) ? `${v}es` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ies` : `${v}s`);
const past = (v) => (/e$/.test(v) ? `${v}d` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ied` : `${v}ed`);
const ing = (v) => (/ie$/.test(v) ? `${v.slice(0, -2)}ying` : /[^e]e$/.test(v) ? `${v.slice(0, -1)}ing` : `${v}ing`);
const plural = (n) => (/(?:[sxz]|ch|sh)$/.test(n) ? `${n}es` : /[^aeiou]y$/.test(n) ? `${n.slice(0, -1)}ies` : `${n}s`);

const BE = { base: 'be', third: 'is', ing: 'being', past: 'was', participle: 'been' };

/** The facts kept for one English word. */
async function facts(word) {
  if (cache.has(word)) return cache.get(word);
  let entries = [];
  if (/^[a-z]+$/.test(word)) {
    try { entries = await source(word); } catch { entries = []; }
  }
  const verb = entries.find((x) => x.pos === 'verb' && x.forms?.length);
  const noun = entries.find((x) => x.pos === 'noun');
  const adj = entries.find((x) => x.pos === 'adj' && x.forms?.length);
  const tags = noun?.senses?.[0]?.tags ?? [];
  const found = {
    third: pick(verb, 'present', 'singular', 'third-person'),
    ing: pick(verb, 'participle', 'present'),
    past: pick(verb, 'past'),
    participle: pick(verb, 'participle', 'past') ?? pick(verb, 'past'),
    plural: pick(noun, 'plural'),
    uncountable: tags.includes('uncountable') && !tags.includes('countable'),
    comparative: pick(adj, 'comparative'),
    superlative: pick(adj, 'superlative'),
  };
  cache.set(word, found);
  return found;
}

/** { base, third, ing, past, participle } for an English verb. */
export async function verbForms(base) {
  if (base === 'be') return BE;
  const f = await facts(base);
  return { base, third: f.third ?? third(base), ing: f.ing ?? ing(base), past: f.past ?? past(base), participle: f.participle ?? past(base) };
}

/** An English noun's plural (a name keeps its capital and takes the rule: Roman, Romans). */
export async function pluralOf(noun) {
  if (/^[A-Z]/.test(noun)) return plural(noun);
  return (await facts(noun)).plural ?? plural(noun);
}

/** Whether an English noun is uncountable in its first sense, and so takes no article. */
export async function uncountable(noun) {
  return (await facts(noun)).uncountable;
}

/** { comparative, superlative } for an English adjective; "more X", "most X" where Wiktionary gives none. */
export async function adjectiveForms(base) {
  const f = await facts(base);
  return { comparative: f.comparative ?? `more ${base}`, superlative: f.superlative ?? `most ${base}` };
}
