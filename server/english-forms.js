/**
 * English inflections for the translator, from Wiktionary (the kaikki.org extract): a verb's third person, -ing, past and
 * past participle; a noun's plural and whether it is uncountable (peace, fear: no article); an adjective's comparative
 * and superlative. Each word is fetched once and kept as those few facts, never the whole entry. The regular rules
 * answer for a word Wiktionary has no entry for.
 */

import { NOUN_USAGE, PLACE_PREPOSITIONS, ADJECTIVE_PREPOSITIONS, ADJECTIVE_PREPS, VERB_USAGE, RELATIVE_USAGE, ADJECTIVE_USAGE, VERB_PLACES } from './english-usage.js';

const PERSON_HEADS = /^(?:person|persons|people|man|men|woman|women|male|female|monarch|ruler|child|children|boy|girl|member|individual|human|deity|god|goddess|servant|slave|citizen|soldier|officer|priest|king|queen|lord|master|owner|wife|husband|son|daughter|father|mother|brother|sister|friend|relative|leader|warrior|inhabitant|resident|native|worker|employee|recipient|visitor|stranger|guest|host|follower|believer|student|pupil|teacher|parent|ancestor|descendant|youth|adult|baby|infant|official|magistrate|judge|merchant|trader|dealer|seller|buyer|clergyman|\w+man|\w+woman)$/;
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
  // (of several entries for one spelling, the one with the most senses is the word: lead, to guide, led; not lead, to
  // cover with lead, leaded)
  const senses = (x) => (x.senses ?? []).filter((s) => !(s.tags ?? []).some((t) => t === 'form-of' || t === 'alt-of' || t === 'misspelling')).length;
  const verb = entries.filter((x) => x.pos === 'verb' && x.forms?.length).sort((a, b) => senses(b) - senses(a))[0];
  const noun = entries.find((x) => x.pos === 'noun');
  const adj = entries.find((x) => x.pos === 'adj' && x.forms?.length);
  const tags = noun?.senses?.[0]?.tags ?? [];
  // a verb that Wiktionary gives only transitive senses (inhabit), which English cannot say without an object
  const verbTags = entries.filter((x) => x.pos === 'verb').flatMap((x) => x.senses ?? []).filter((s) => !(s.tags ?? []).some((t) => SKIP.test(t) || t === 'form-of' || t === 'alt-of')).map((s) => s.tags ?? []);
  const found = {
    third: pick(verb, 'present', 'singular', 'third-person'),
    ing: pick(verb, 'participle', 'present'),
    past: pick(verb, 'past'),
    participle: pick(verb, 'participle', 'past') ?? pick(verb, 'past'),
    plural: pick(noun, 'plural'),
    uncountable: tags.includes('uncountable') && !tags.includes('countable'),
    // what an adjective's first meaning is said of, where Wiktionary restricts it (loud: "(of a sound) of great
    // intensity": sound); and the noun a noun's definition is built on (voice: "sound uttered by the mouth": sound)
    domain: (() => {
      const g = entries.filter((x) => x.pos === 'adj').flatMap((x) => x.senses ?? []).find((x) => !(x.tags ?? []).some((t) => SKIP.test(t) || t === 'form-of' || t === 'alt-of'));
      const m = /^\(of (?:an? |the )?([a-z]+)[,)]/i.exec(((g?.raw_glosses ?? g?.glosses) ?? [''])[0]);
      return m ? m[1].toLowerCase().replace(/s$/, '') : null;
    })(),
    kind: (() => {
      const g = ((noun?.senses ?? []).find((x) => !(x.tags ?? []).some((t) => SKIP.test(t) || t === 'form-of' || t === 'alt-of'))?.glosses?.[0] ?? '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      const m = /^(?:an? |the )?(?:[a-z-]+ )??([a-z]+)(?=\s+(?:who|which|that|of|uttered|made|used|for|in|with|from|by|produced|emitted|having)\b|[,;:.]|$)/.exec(g);
      return m?.[1] ?? null;
    })(),
    // a noun for a person, by the noun Wiktionary's definition of it is built on (king: "a male monarch"; thief: "one
    // who carries out theft"; priest: "a religious clergyman"; never house, "a structure built ... of human beings")
    person: (() => {
      const g = ((noun?.senses ?? []).find((x) => !(x.tags ?? []).some((t) => SKIP.test(t) || t === 'form-of' || t === 'alt-of'))?.glosses?.[0] ?? '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^(?:one|someone|somebody|anyone|a person) who\b/.test(g)) return true;
      const m = /^(?:an?|the)?\s*(.*?)(?=\s+(?:who|whom|that|which|of|built|serving|used|for|in|with|from|to|by|whose|having|living|made|or|and)\b|[,;:.]|$)/.exec(g);
      const head = m?.[1].split(' ').pop() ?? '';
      return PERSON_HEADS.test(head);
    })(),    comparative: pick(adj, 'comparative'),
    superlative: pick(adj, 'superlative'),
    transitiveOnly: verbTags.some((t) => t.includes('transitive')) && !verbTags.some((t) => t.includes('intransitive') || !t.includes('transitive')),
    // a verb whose first meaning is a going into (enter: "to go into a room"), which takes the place as its object
    goesInto: /^to (?:(?:go|come|move|get|pass|walk|step|break)(?: or (?:go|come|move|get|pass|walk|step|break))? into)\b/i.test((entries.filter((x) => x.pos === 'verb').flatMap((x) => x.senses ?? []).find((x) => !(x.tags ?? []).some((t) => SKIP.test(t) || t === 'form-of' || t === 'alt-of'))?.glosses?.[0] ?? '').trim()),
    // a verb Wiktionary gives a current intransitive sense (obey: "to do as one is told"), which English says alone
    intransitiveSense: verbTags.some((t) => t.includes('intransitive')),
    // the verb Wiktionary defines it by ("desire: to want; to wish for earnestly": want), for usage it lacks itself
    definedBy: (() => {
      const g = entries.find((x) => x.pos === 'verb')?.senses?.[0]?.glosses?.[0] ?? '';
      const m = g.toLowerCase().match(/^to ([a-z]+)\b/);
      return m && m[1] !== word ? m[1] : null;
    })(),
    // a verb Wiktionary gives mostly transitive senses (desire: never "he was desiring" with nothing desired)
    transitiveMostly: (() => {
      const intrans = verbTags.filter((t) => t.includes('intransitive')).length;
      const trans = verbTags.filter((t) => t.includes('transitive') && !t.includes('intransitive')).length;
      return trans >= 2 && trans >= 2 * intrans;
    })(),
    // a verb Wiktionary gives mostly intransitive senses (appear: never "appear the leader")
    intransitiveMostly: (() => {
      const intrans = verbTags.filter((t) => t.includes('intransitive') || t.includes('copulative')).length;
      const trans = verbTags.filter((t) => t.includes('transitive') && !t.includes('intransitive')).length;
      return intrans > 0 && intrans >= 3 * trans;
    })(),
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
  // (a noun of several words is plural in its head: young man, young men; son of the king, sons of the king)
  const words = noun.split(' ');
  if (words.length > 1) {
    const at = words.indexOf('of') > 0 ? words.indexOf('of') - 1 : words.length - 1;
    return [...words.slice(0, at), await pluralOf(words[at]), ...words.slice(at + 1)].join(' ');
  }
  if (/^[A-Z]/.test(noun)) return plural(noun);
  return (await facts(noun)).plural ?? plural(noun);
}

/**
 * Whether an English noun is used without an article (peace, wine, fear), and so takes none: from how often English
 * uses it so in the UD English treebanks (english-usage.js; at least 8 singular uses, half of them bare), else from
 * Wiktionary's marking of its first sense as uncountable. (The earth, the ground: English says them with "the".)
 */
export async function uncountable(noun) {
  const u = NOUN_USAGE[noun];
  if (u && u[0] >= 8) return u[1] / u[0] >= 0.5;
  return (await facts(noun)).uncountable;
}

/**
 * Whether English says a verb with an object nearly always (desire): from how often the UD English treebanks use it so
 * (at least 5 uses, three in four with an object or a clause), else from Wiktionary's marking of its senses.
 */
export async function transitiveMostly(verb, depth = 0) {
  const u = VERB_USAGE[verb];
  if (u && u[0] >= 5) return u[1] / u[0] >= 0.75;
  if (!/^[a-z]+$/.test(verb)) return false;
  const f = await facts(verb);
  if (f.transitiveMostly) return true;
  // (too rare in the treebanks: the verb that defines it says, desire by want)
  return depth < 1 && f.definedBy && VERB_USAGE[f.definedBy]?.[0] >= 5 ? transitiveMostly(f.definedBy, depth + 1) : false;
}

/** Whether Wiktionary gives an English verb mostly intransitive senses (appear: never with an object). */
export async function intransitiveMostly(verb) {
  return /^[a-z]+$/.test(verb) ? (await facts(verb)).intransitiveMostly : false;
}

/** Whether an English verb's first meaning is a going into (enter): it takes the place as its object, entered the city. */
export async function goesInto(verb) {
  return /^[a-z]+$/.test(verb) ? (await facts(verb)).goesInto : false;
}

/** What an English adjective's first meaning is said of, where Wiktionary restricts it (loud: sound), or null. */
export async function adjectiveDomain(adjective) {
  return /^[a-z]+$/.test(adjective) ? (await facts(adjective)).domain : null;
}

/** The noun an English noun's definition is built on (voice: sound), or null. */
export async function nounKind(noun) {
  return /^[a-z]+$/.test(noun) ? (await facts(noun)).kind : null;
}

/** Whether Wiktionary gives an English verb a current intransitive sense (obey: the soldiers obey). */
export async function intransitiveSense(verb) {
  return /^[a-z]+$/.test(verb) ? (await facts(verb)).intransitiveSense : false;
}

/**
 * Whether an English noun is a person's, said with "who": by the relative pronoun English uses of it in the treebanks
 * (the man who, the city which), else by Wiktionary's definition (king: a male monarch; merchant: a person who...).
 */
export async function personNoun(noun) {
  const u = RELATIVE_USAGE[noun];
  if (u && u[0] !== u[1]) return u[0] > u[1];
  return /^[a-z]+$/.test(noun) ? (await facts(noun)).person : false;
}

/** Whether Wiktionary gives an English verb only transitive senses (inhabit: never without an object). */
export async function transitiveOnly(verb) {
  return /^[a-z]+$/.test(verb) ? (await facts(verb)).transitiveOnly : false;
}

/**
 * The English preposition of place a noun takes, from the treebanks' counts (english-usage.js): where a thing is (in
 * the garden, on the island) or where to (into the city, to the island). Null where English uses the noun too seldom to
 * say (the caller keeps in, into).
 */
export function placePreposition(noun, towards) {
  const u = NOUN_USAGE[noun];
  if (!u) return null;
  const n = (p) => u[2 + PLACE_PREPOSITIONS.indexOf(p)];
  // (its uses as a plain "the X" or "his X" are its sense of a place, where they lean one way: on the stage, though
  // "stage" is mostly "in the final stages"; else all its uses, at least three)
  const plainIn = u[2 + PLACE_PREPOSITIONS.length] ?? 0;
  const plainOn = u[3 + PLACE_PREPOSITIONS.length] ?? 0;
  // (where its plain uses tie, Latin's in stands: in manu, in his hand)
  const on = plainIn !== plainOn ? plainOn > plainIn : plainIn > 0 ? false : (n('in') + n('on') >= 3 ? n('on') > n('in') : null);
  if (on === null) return null;
  if (!towards) return on ? 'on' : 'in';
  // (where to: onto or to only for a noun all of whose uses lean to on as well, the island; never "to three parts")
  if (!on || n('in') + n('on') < 3 || n('on') <= n('in')) return null;
  return n('onto') > n('to') ? 'onto' : 'to';
}

/**
 * Whether an English verb takes a recipient beside its object (give him the book, show her the toga, hand over the
 * letter to him): with an object, a recipient in at least 15% of its uses in the treebanks (at least 3 such uses).
 */
export function takesRecipient(verb) {
  const u = VERB_USAGE[verb];
  return Boolean(u && u[2] >= 3 && u[3] / u[2] >= 0.15);
}

/** Whether English uses an adjective only after its noun, never before it (alone, afraid, glad: the woman was alone). */
export function predicativeOnly(adjective) {
  const u = ADJECTIVE_USAGE[adjective];
  return Boolean(u && u[0] >= 5 && u[1] / u[0] < 0.1);
}

/**
 * The preposition an English verb takes for where it goes in place of "to", where it almost never takes "to" (arrive:
 * at; one use in forty is to), or null.
 */
export function goalPreposition(verb) {
  const u = VERB_PLACES[verb];
  if (!u) return null;
  const total = u.reduce((a, b) => a + b, 0);
  return total >= 10 && u[0] / total < 0.05 && u[1] / total >= 0.25 ? 'at' : null;
}

/** The preposition an English adjective's complement takes most (worthy of, eager for, free from), or null. */
export function adjectivePreposition(adjective) {
  const c = ADJECTIVE_PREPOSITIONS[adjective];
  if (!c) return null;
  let best = -1;
  ADJECTIVE_PREPS.forEach((p, k) => { if (p !== 'than' && (best < 0 || c[k] > c[best])) best = k; });
  return best >= 0 && c[best] >= 2 ? ADJECTIVE_PREPS[best] : null;
}

/** { comparative, superlative } for an English adjective; "more X", "most X" where Wiktionary gives none. */
export async function adjectiveForms(base) {
  const f = await facts(base);
  return { comparative: f.comparative ?? `more ${base}`, superlative: f.superlative ?? `most ${base}` };
}
