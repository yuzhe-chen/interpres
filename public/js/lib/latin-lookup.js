/**
 * Working out what a Latin word is before declining it.
 *
 * A noun is quoted with its genitive because the genitive is what carries the
 * declension and the stem — but a reader does not always have it to hand, and
 * typing *puella* on its own is a perfectly reasonable thing to do. So the
 * dictionary is asked, and it supplies the missing part.
 *
 * It works from the other end too, and that end matters more. A reader meets
 * *regis* in a text and wants to know what it belongs to; the genitive is the
 * form that *carries* the declension, so a word given as one is more use than a
 * nominative, not less. Whitaker's says outright that *regis* is the genitive
 * singular of *rex, regis*, and this used to throw that away and answer "the
 * dictionary does not have that word" about a word it had just parsed.
 *
 * The same lookup catches a wrong one. *puer, pueris* is not a word: puer's
 * genitive is *pueri*, and declining the second declension noun as though it
 * were third would produce a whole table of forms that do not exist. Better to
 * refuse and say what the genitive actually is.
 */

import { getJson } from './dom.js';
import { plainLatin } from './macra-la.js';
import { parseParts } from './decliner-la.js';
import { allWords } from '../data/stages-la.js';

/** Whitaker's marks of how common a word is, commonest first. */
const FREQUENCY = ['very frequent', 'frequent', 'common', 'lesser', 'uncommon', 'very rare', 'inscription', 'graffiti', 'pliny'];
const rank = (sense) => { const i = FREQUENCY.indexOf(sense?.frequency ?? ''); return i < 0 ? FREQUENCY.length : i; };

/** A reading's meanings, one per item: "good/moral/honest man; ..." -> good man, moral man, honest man, ... */
function meanings(sense) {
  const out = [];
  for (const item of String(sense?.description ?? '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[;,]/)) {
    const parts = item.trim().split('/').map((p) => p.trim()).filter(Boolean);
    if (!parts.length) continue;
    const tail = parts[parts.length - 1].split(' ').slice(1).join(' ');
    parts.forEach((p, k) => out.push((k < parts.length - 1 && tail && !p.includes(' ') ? `${p} ${tail}` : p).toLowerCase()));
  }
  return out;
}

/**
 * Which of a word's readings the site's course means by it (data/stages-la.js): amicus is taught as "friend", the noun;
 * sapiens as "wise", the adjective. Null where the course does not teach the word or its English fits both.
 */
function courseKind(word, noun, adjective) {
  const plainWord = plainLatin(word).toLowerCase();
  const taught = allWords().filter((w) => plainLatin(w.latin.split(',')[0]).trim().toLowerCase() === plainWord)
    .flatMap((w) => w.english.toLowerCase().split(/[,;]/).map((x) => x.trim().replace(/^(?:a|an|the) /, '')));
  if (!taught.length) return null;
  const fits = (sense) => sense && meanings(sense).some((m) => taught.includes(m));
  if (fits(noun) && !fits(adjective)) return 'noun';
  if (fits(adjective) && !fits(noun)) return 'adjective';
  return null;
}

/** The noun and adjective readings Whitaker's has for a word. */
async function readings(lemma) {
  const data = await getJson(`/api/dictionary?word=${encodeURIComponent(plainLatin(lemma))}&study=la`)
    .catch(() => null);
  return data?.entries?.[0]?.senses ?? [];
}

/** The genitive out of a headword like "puella, puellae" or "rex, regis". */
function genitiveOf(sense) {
  const parts = sense.principalParts ?? parseParts(sense.headword ?? '');
  return parts[1] ?? '';
}

/**
 * The declinable part of a Whitaker adjective headword.
 *
 * Whitaker's quotes the comparative and superlative too, and compresses the
 * base forms:
 *
 *   bonus, bona -um, melior -or -us, optimus -a -um   ->  bonus, bona, bonum
 *   acer, acris -e, acrior -or -us, acerrimus -a -um  ->  acer, acris, acre
 *   fortis, forte, fortior -or -us, fortissimus       ->  fortis, forte
 *   ingens, ingentis (gen.), ingentior -or -us        ->  ingens, ingentis
 *
 * Taken whole, the decliner reads *ingentior* as the neuter nominative.
 */
export function adjectiveBaseParts(headword) {
  const out = [];

  for (const segment of String(headword).split(',').map((part) => part.trim())) {
    // The comparative is where the base forms stop, and it always offers -or.
    if (/\s-or\b/.test(segment)) break;

    const [first, ...rest] = segment.split(/\s+/);
    const word = first.replace(/[^a-z]/gi, '').toLowerCase();
    if (!word) continue;
    out.push(word);

    // "bona -um" carries the neuter as an ending on the same segment.
    for (const piece of rest) {
      if (!piece.startsWith('-')) continue;
      const ending = piece.replace(/[^a-z]/gi, '').toLowerCase();
      if (!ending) continue;
      out.push(word.replace(/(?:us|um|is|a|e)$/, '') + ending);
    }
  }

  return out;
}

/** A noun reading only describes the word if its nominative is the word. */
const nominativeMatches = (sense, lemma) => {
  const parts = sense.principalParts ?? parseParts(sense.headword ?? '');
  return (parts[0] ?? '').toLowerCase() === lemma.toLowerCase();
};

/**
 * ...or if its genitive is.
 *
 * Checked against the headword's own second part rather than against the
 * parse, because the parse is routinely ambiguous — *puellae* is genitive,
 * dative, locative, nominative plural and vocative plural at once — while
 * "the genitive of *puella, puellae* is *puellae*" is a fact about the
 * dictionary entry and cannot be anything else.
 */
const genitiveMatches = (sense, lemma) => {
  const parts = sense.principalParts ?? parseParts(sense.headword ?? '');
  return Boolean(parts[1]) && parts[1].toLowerCase() === lemma.toLowerCase();
};

/**
 * Settle what a reader typed into something declinable.
 *
 * @returns {Promise<{ok: boolean, parts?: string[], gender?: string,
 *                    kind?: string, error?: string, expected?: string}>}
 */
export async function resolveLatinWord(input) {
  const parts = parseParts(input);
  if (!parts.length) return { ok: false, error: 'empty' };

  // Three parts can only be an adjective, and it carries its own genders.
  if (parts.length >= 3) return { ok: true, parts, kind: 'adjective', gender: '' };

  const senses = await readings(parts[0]);
  // *fortis* is listed as a noun, but only as the genitive of *fors* — it does
  // not describe the word that was typed, so it must not be used to judge it.
  // Of the nouns the word is the nominative of, one Whitaker's glosses as plural (liber, liberi: "children (pl.)") is not
  // what a typed singular means, so a singular one comes first: liber is the book, liber, libri.
  const nouns = senses.filter((sense) => sense.category === 'noun' && nominativeMatches(sense, parts[0]));
  const pluralGloss = (sense) => /\(pl\.\)/.test(String(sense.description ?? '').split(';')[0]);
  let noun = nouns.find((sense) => !pluralGloss(sense)) ?? nouns[0];
  const adjective = senses.find((sense) => sense.category === 'adjective');
  // A word that is both a noun and an adjective (bonus: good, and a good man) is the reading the course teaches for it,
  // else the commoner by Whitaker's mark: bonus, bona, bonum (very frequent) before bonus, boni (common); amicus, amici,
  // the course's "friend", before the adjective
  if (parts.length === 1 && noun && adjective) {
    const kind = courseKind(parts[0], noun, adjective) ?? (rank(adjective) < Math.min(...nouns.map(rank)) ? 'adjective' : 'noun');
    if (kind === 'adjective') noun = undefined;
  }

  /**
   * The same word read as somebody's genitive, which only matters when one
   * word was given and it is not a nominative.
   *
   * The nominative reading wins where there is one, because a word that *is* a
   * nominative was almost certainly typed as one — *canis* is both, and it is
   * the entry for *canis, canis* either way.
   */
  // (and, failing that, any form of a noun the dictionary reads the word as: horto is hortus, horti; an adjective's form
  // is its adjective: bonam is bonus, bona, bonum)
  const byGenitive = parts.length === 1 && !noun && !adjective
    ? senses.find((sense) => sense.category === 'noun' && genitiveMatches(sense, parts[0]))
      ?? senses.find((sense) => sense.category === 'noun' && (sense.parses ?? []).length)
    : null;

  // Nothing known: take the reader at their word if they gave two parts, and
  // admit defeat if they gave one, since there is nothing to complete it with.
  if (!noun && !adjective && !byGenitive) {
    return parts.length >= 2
      ? { ok: true, parts, kind: '', gender: '' }
      : { ok: false, error: 'unknown' };
  }

  if (parts.length === 1) {
    const entry = noun ?? byGenitive;
    const full = entry
      ? (entry.principalParts ?? parseParts(entry.headword ?? ''))
      : adjectiveBaseParts(adjective.headword ?? '');
    if (full.length < 2) return { ok: false, error: 'unknown' };
    return {
      ok: true,
      parts: full,
      kind: entry ? 'noun' : 'adjective',
      gender: entry ? (entry.gender || '') : '',
      completed: true,
      // Which half was supplied, so the page can say so accurately.
      completedFrom: byGenitive && !noun ? 'genitive' : 'nominative',
    };
  }

  // Two parts given: check the second against what the dictionary has. An
  // adjective quoting its neuter (fortis, forte) is not quoting a genitive, so
  // only a noun is checked this way.
  // Any reading that fits settles it: a noun whose genitive is the one typed, or one whose plural this is when a
  // genitive plural was typed (castra, castrorum is castrum's plural, a camp, though castra, castrae is a word too).
  const typedGenitive = parts[1].toLowerCase();
  const sameGenitive = nouns.find((sense) => genitiveOf(sense).toLowerCase() === typedGenitive);
  if (sameGenitive) return { ok: true, parts, kind: 'noun', gender: sameGenitive.gender || '' };
  const pluralOf = /(?:arum|orum|um)$/.test(typedGenitive)
    && senses.find((sense) => sense.category === 'noun' && (sense.parses ?? []).some((parse) => /^nominative plural/.test(parse)));
  if (pluralOf) return { ok: true, parts, kind: 'noun', gender: pluralOf.gender || '' };

  if (noun) {
    const expected = genitiveOf(noun);
    if (expected && expected.toLowerCase() !== parts[1].toLowerCase()) {
      // The word may be an adjective the reader quoted correctly, in which case
      // the noun reading is the wrong one to judge it by — and the answer is an
      // adjective table, not a rejection.
      const adjectiveParts = adjective ? adjectiveBaseParts(adjective.headword ?? '') : [];
      if (adjectiveParts.some((part) => part.toLowerCase() === parts[1].toLowerCase())) {
        return { ok: true, parts, kind: 'adjective', gender: '' };
      }
      return { ok: false, error: 'wrong-genitive', expected, lemma: parts[0] };
    }
    return { ok: true, parts, kind: 'noun', gender: noun.gender || '' };
  }

  return { ok: true, parts, kind: 'adjective', gender: '' };
}
