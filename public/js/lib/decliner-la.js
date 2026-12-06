/**
 * Latin declension engine.
 *
 * Nouns and adjectives, from their dictionary form. A Latin noun is quoted as
 * nominative plus genitive — *puella, puellae* — and that second word is what
 * says which of the five declensions it belongs to and what its stem is, which
 * is exactly why dictionaries print it. So the engine takes principal parts
 * rather than a bare word, and everything else follows from them.
 *
 *   1st   -ae   puella, puellae      stem puell-
 *   2nd   -i    dominus, domini      stem domin-
 *   3rd   -is   rex, regis           stem reg-
 *   4th   -us   manus, manus         stem man-
 *   5th   -ei   dies, diei           stem di-
 *
 * The third is the awkward one, as it is for a student: its nominative is not
 * predictable from its stem, which is why the genitive has to be given, and it
 * splits into consonant stems and i-stems, which differ in four cells.
 */

import { ADJECTIVES, NOUNS } from '../data/lexicon-la.js';

export const CASES = ['nominative', 'vocative', 'accusative', 'genitive', 'dative', 'ablative'];
export const NUMBERS = ['singular', 'plural'];
export const GENDERS = ['masculine', 'feminine', 'neuter'];

/** The order a table is read down the page, which is not the order above. */
export const CASE_ORDER = ['nominative', 'vocative', 'accusative', 'genitive', 'dative', 'ablative'];

// Every ending with its vowel lengths (puellā, puellārum, dominō, rēgēs, manūs, diēbus).
const ENDINGS = {
  1: {
    singular: { nominative: 'a', vocative: 'a', accusative: 'am', genitive: 'ae', dative: 'ae', ablative: 'ā' },
    plural: { nominative: 'ae', vocative: 'ae', accusative: 'ās', genitive: 'ārum', dative: 'īs', ablative: 'īs' },
  },
  2: {
    singular: { nominative: 'us', vocative: 'e', accusative: 'um', genitive: 'ī', dative: 'ō', ablative: 'ō' },
    plural: { nominative: 'ī', vocative: 'ī', accusative: 'ōs', genitive: 'ōrum', dative: 'īs', ablative: 'īs' },
  },
  '2n': {
    singular: { nominative: 'um', vocative: 'um', accusative: 'um', genitive: 'ī', dative: 'ō', ablative: 'ō' },
    plural: { nominative: 'a', vocative: 'a', accusative: 'a', genitive: 'ōrum', dative: 'īs', ablative: 'īs' },
  },
  3: {
    singular: { nominative: null, vocative: null, accusative: 'em', genitive: 'is', dative: 'ī', ablative: 'e' },
    plural: { nominative: 'ēs', vocative: 'ēs', accusative: 'ēs', genitive: 'um', dative: 'ibus', ablative: 'ibus' },
  },
  '3n': {
    singular: { nominative: null, vocative: null, accusative: null, genitive: 'is', dative: 'ī', ablative: 'e' },
    plural: { nominative: 'a', vocative: 'a', accusative: 'a', genitive: 'um', dative: 'ibus', ablative: 'ibus' },
  },
  4: {
    singular: { nominative: 'us', vocative: 'us', accusative: 'um', genitive: 'ūs', dative: 'uī', ablative: 'ū' },
    plural: { nominative: 'ūs', vocative: 'ūs', accusative: 'ūs', genitive: 'uum', dative: 'ibus', ablative: 'ibus' },
  },
  '4n': {
    singular: { nominative: 'ū', vocative: 'ū', accusative: 'ū', genitive: 'ūs', dative: 'ū', ablative: 'ū' },
    plural: { nominative: 'ua', vocative: 'ua', accusative: 'ua', genitive: 'uum', dative: 'ibus', ablative: 'ibus' },
  },
  // the e of the genitive and dative singular is long after a vowel (diēī), short after a consonant (reī, fideī)
  5: {
    singular: { nominative: 'ēs', vocative: 'ēs', accusative: 'em', genitive: 'eī', dative: 'eī', ablative: 'ē' },
    plural: { nominative: 'ēs', vocative: 'ēs', accusative: 'ēs', genitive: 'ērum', dative: 'ēbus', ablative: 'ēbus' },
  },
};

/** Where an i-stem differs from a plain consonant stem. */
const I_STEM = {
  masculine: { plural: { genitive: 'ium' } },
  neuter: { singular: { ablative: 'ī' }, plural: { nominative: 'ia', vocative: 'ia', accusative: 'ia', genitive: 'ium' } },
};

const strip = (word) => String(word ?? '').trim().toLowerCase().normalize('NFC');
/** A word without its macrons: what the rules and the data's keys are read on. */
const plainOf = (word) => strip(word).normalize('NFD').replace(/[\u0304\u0306]/g, '').normalize('NFC');

/**
 * Nouns that break their declension's pattern in a few cells, as a student learns them. Checked against Wiktionary.
 *   deus: the vocative is deus;  dea, filia: -abus in the dative and ablative plural, to tell them from deis, filiis;
 *   vis: vim, vi, and its plural on vir- (vires, virium, viribus).
 */
const IRREGULAR_NOUNS = {
  deus: { singular: { vocative: 'deus' } },
  dea: { plural: { dative: 'deābus', ablative: 'deābus' } },
  filia: { plural: { dative: 'fīliābus', ablative: 'fīliābus' } },
  vis: {
    singular: { genitive: 'vīs', dative: 'vī', accusative: 'vim', ablative: 'vī' },
    plural: { nominative: 'vīrēs', vocative: 'vīrēs', accusative: 'vīrēs', genitive: 'vīrium', dative: 'vīribus', ablative: 'vīribus' },
  },
};

/** Parisyllabic nouns that are not i-stems all the same (canum, iuvenum, panum, vatum, sedum), as taught. */
const NOT_I_STEMS = new Set(['canis', 'iuvenis', 'panis', 'vates', 'sedes']);

/**
 * Nouns used only in the plural, known by their nominative and genitive plural: tenebrae, tenebrarum (first); liberi,
 * liberorum (second); castra, castrorum and arma, armorum (second, neuter); moenia, moenium (third, neuter).
 */
function pluralOnly(nom, gen, nomM, genM) {
  if (nom.endsWith('ae') && gen === `${nom.slice(0, -2)}arum`) return { declension: 1, stem: nomM.slice(0, -2), key: 1 };
  if (nom.endsWith('i') && gen === `${nom.slice(0, -1)}orum`) return { declension: 2, stem: nomM.slice(0, -1), key: 2 };
  if (nom.endsWith('a') && gen === `${nom.slice(0, -1)}orum`) return { declension: 2, stem: nomM.slice(0, -1), key: '2n' };
  if (nom.endsWith('ia') && gen === `${nom.slice(0, -1)}um`) return { declension: 3, stem: nomM.slice(0, -2), key: '3n', iStem: true };
  if (nom.endsWith('es') && gen.endsWith('um')) {
    const iStem = gen.endsWith('ium');
    return { declension: 3, stem: genM.slice(0, iStem ? -3 : -2), key: 3, iStem };
  }
  return null;
}

/** Split "puella, puellae (f.)" into its parts. */
export function parseParts(input) {
  const cleaned = String(input ?? '').replace(/\((.*?)\)/g, ' $1 ').trim();
  const parts = cleaned.split(',').map((part) => part.trim()).filter(Boolean);
  return parts.map((part) => part.split(/\s+/)[0].replace(/[^a-zāēīōūăĕĭŏŭ-]/gi, ''));
}

/**
 * Which declension a noun belongs to, and the stem to build it on.
 *
 * The genitive decides both. Where it is ambiguous — *-us* is both a fourth
 * declension genitive singular and a second declension nominative — the
 * nominative breaks the tie.
 */
export function classifyNoun(nominative, genitive, gender = '') {
  // the rules read the plain spelling; the stem keeps the genitive's macrons (rēx, rēgis: rēg-)
  const nom = plainOf(nominative);
  const gen = plainOf(genitive);
  const genM = strip(genitive);
  if (!nom || !gen) return null;

  const neuter = gender === 'neuter';

  if (gen.endsWith('ae')) return { declension: 1, stem: genM.slice(0, -2), key: 1 };

  // Fifth declension: dies, diei; res, rei. The nominative ends in -es, which is what tells deus, dei and horreum,
  // horrei (second declension) apart.
  if (gen.endsWith('ei') && nom.endsWith('es')) return { declension: 5, stem: genM.slice(0, -2), key: 5 };

  // Fourth declension: the genitive singular repeats the nominative (manus,
  // manus) or the noun is a neuter in -u (cornu, cornus).
  if (gen.endsWith('us') && (nom.endsWith('us') || nom.endsWith('u')) && gen === nom.replace(/u$/, 'us')) {
    return { declension: 4, stem: genM.slice(0, -2), key: neuter ? '4n' : 4 };
  }
  if (gen.endsWith('us') && nom === gen) return { declension: 4, stem: genM.slice(0, -2), key: neuter ? '4n' : 4 };

  if (gen.endsWith('is')) {
    const stem = genM.slice(0, -2);
    // with no gender given, the endings only a neuter has: corpus, corporis; nomen, nominis; caput, capitis; mare, maris
    const neuterByForm = !gender && (/us$/.test(nom) && /(?:or|er|ur)is$/.test(gen) || /men$/.test(nom) && /minis$/.test(gen)
      || /ut$/.test(nom) && /itis$/.test(gen) || /e$/.test(nom) && gen === `${nom.slice(0, -1)}is`);
    const asNeuter = neuter || neuterByForm;
    return { declension: 3, stem, key: asNeuter ? '3n' : 3, iStem: isIStem(nom, plainOf(stem), asNeuter ? 'neuter' : gender) };
  }

  if (gen.endsWith('i')) {
    const stem = genM.slice(0, -1);
    // a noun in -um is neuter whatever gender came with it (forum, bellum)
    return { declension: 2, stem, key: neuter || nom.endsWith('um') ? '2n' : 2 };
  }

  const plural = pluralOnly(nom, gen, strip(nominative), genM);
  if (plural) return { ...plural, pluralOnly: true };
  return null;
}

/**
 * Whether a third declension noun is an i-stem.
 *
 * Three rules, all of which a student is taught as a list:
 *   parisyllabic — the nominative and genitive have the same syllable count
 *                  (civis, civis; nubes, nubis)
 *   two consonants closing the stem (urbs, urbis; mons, montis)
 *   neuters in -al, -ar and -e (animal, mare)
 *
 * The third is gated on the gender rather than the ending alone, because
 * *Caesar* and *consul* end that way too and decline as consonant stems.
 */
export function isIStem(nominative, stem, gender = '') {
  const nom = plainOf(nominative);
  const syllables = (word) => (word.match(/[aeiouāēīōū]+/g) || []).length;

  if (NOT_I_STEMS.has(nom)) return false;
  if (gender === 'neuter' && /(?:al|ar|e)$/.test(nom) && nom.length > 2) return true;
  // two consonants closing the stem of a nominative in -s or -x (urbs, mons, nox, ars); not pater, patris
  if (/[sx]$/.test(nom) && /[bcdfgklmnprstvxz]{2}$/.test(stem)) return true;
  if (/(?:is|es)$/.test(nom) && syllables(nom) === syllables(`${stem}is`)) return true;
  return false;
}

function endingsFor(key, iStem, gender) {
  const base = structuredClone(ENDINGS[key]);
  if (!iStem) return base;
  const patch = gender === 'neuter' ? I_STEM.neuter : I_STEM.masculine;
  for (const [number, cells] of Object.entries(patch)) {
    for (const [name, ending] of Object.entries(cells)) base[number][name] = ending;
  }
  return base;
}

/**
 * Decline a noun.
 * @param {string} nominative  the dictionary nominative, e.g. "puella"
 * @param {string} genitive    the dictionary genitive, e.g. "puellae"
 * @returns {{ok: boolean, table?: object, declension?: number, error?: string}}
 */
export function declineNoun(givenNominative, givenGenitive, gender = '') {
  // a noun the site knows is declined with its macrons, however it was typed (rex, regis -> rēx, rēgis)
  const known = NOUNS[`${plainOf(givenNominative)}, ${plainOf(givenGenitive)}`];
  const [nominative, genitive] = known ? known.split(', ') : [givenNominative, givenGenitive];
  const found = classifyNoun(nominative, genitive, gender);
  if (!found) return { ok: false, error: 'not-a-noun' };

  const nom = strip(nominative);
  const nomPlain = plainOf(nominative);
  const neuterNoun = gender === 'neuter' || found.key === '2n' || found.key === '3n' || found.key === '4n';
  const endings = endingsFor(found.key, found.iStem, neuterNoun ? 'neuter' : gender);
  const table = {};

  for (const number of NUMBERS) {
    table[number] = {};
    for (const name of CASES) {
      const ending = endings[number][name];
      if (ending === null) {
        // The third declension nominative is not built from the stem — it is
        // the reason the genitive has to be quoted at all — so it is copied in,
        // and a neuter carries it into the accusative and vocative too.
        table[number][name] = number === 'singular' ? nom : null;
      } else {
        table[number][name] = found.stem + ending;
      }
    }
  }
  // a noun used only in the plural has no singular
  if (found.pluralOnly) for (const name of CASES) table.singular[name] = null;

  // Second declension nouns in -er keep the nominative in the vocative, and
  // -ius nouns contract it: fili, not filie.
  if (found.declension === 2 && !neuterNoun && !found.pluralOnly) {
    if (/(?:er|ir)$/.test(nomPlain)) { table.singular.nominative = nom; table.singular.vocative = nom; }
    else if (nomPlain.endsWith('ius')) table.singular.vocative = `${found.stem.slice(0, -1)}ī`;
    else table.singular.nominative = nom;
  }
  if ((found.declension === 1 || found.declension === 4 || found.declension === 5) && !found.pluralOnly) {
    table.singular.nominative = nom;
  }
  // the fifth declension's e is long after a vowel: diēī (but reī, fideī)
  if (found.declension === 5 && /[aeiouāēīōū]$/.test(found.stem)) Object.assign(table.singular, { genitive: `${found.stem}ēī`, dative: `${found.stem}ēī` });
  for (const [number, cells] of Object.entries(IRREGULAR_NOUNS[nomPlain] ?? {})) Object.assign(table[number], cells);

  return {
    ok: true,
    lemma: nom,
    genitive: strip(genitive),
    declension: found.declension,
    gender: gender || '',
    stem: found.stem,
    iStem: Boolean(found.iStem),
    pluralOnly: Boolean(found.pluralOnly),
    table,
  };
}

// ---------------------------------------------------------------------------
// adjectives
// ---------------------------------------------------------------------------

/** The nine that take -ius in the genitive singular and -i in the dative, all genders (unus, solus, totus...). */
const PRONOMINAL = new Set(['unus', 'solus', 'totus', 'nullus', 'ullus', 'alius', 'alter', 'uter', 'neuter']);

/**
 * Third declension adjectives that are consonant stems, not i-stems: ablative -e, genitive plural -um, neuter plural
 * -a (vetere, veterum, vetera). Comparatives (melior, melius) are all of this kind; these are the others taught.
 */
const CONSONANT_ADJECTIVES = new Set(['vetus', 'dives', 'pauper', 'particeps', 'compos', 'superstes', 'sospes', 'caelebs', 'senex', 'iuvenis']);

/**
 * Adjectives come in two families, and the dictionary form says which:
 *   first and second declension — bonus, bona, bonum
 *   third declension           — fortis, forte · acer, acris, acre · ingens, ingentis
 */
export function declineAdjective(parts) {
  const given = (Array.isArray(parts) ? parts : parseParts(parts)).map(strip).filter(Boolean);
  if (!given.length) return { ok: false, error: 'not-an-adjective' };
  // an adjective the site knows is declined with its macrons (ingens, ingentis -> ingēns, ingentis), found by the parts
  // typed so far (bonus, bona finds bonus, bona, bonum), unless they begin two entries
  const typed = given.map(plainOf);
  const keys = Object.keys(ADJECTIVES).filter((k) => { const p = k.split(', '); return typed.every((x, i) => p[i] === x); });
  const known = keys.length === 1 ? ADJECTIVES[keys[0]] : null;
  const forms = known ? known.split(', ') : given;

  const [first, second, third] = forms;

  // The dictionary form says the family, however much of it is typed. A feminine in -a (bonus, bona, bonum; bonus,
  // bona; miser, misera; alius, alia, aliud), a neuter in -um (bonus, bonum) or a lone -us (bonus) is 1st/2nd, with three terminations
  // and the feminine's stem (bon-, miser-, pulchr-). The 3rd declension's -us words (vetus, veteris) are consonant stems
  // quoted with their genitive, never alone or with an -a.
  const p2 = second ? plainOf(second) : '';
  const p3 = third ? plainOf(third) : '';
  const firstSecond = (p2.endsWith('a') && (!third || p3.endsWith('um') || p3.endsWith('ud')))
    || (p2.endsWith('um') && !third)
    || (!second && plainOf(first).endsWith('us') && !CONSONANT_ADJECTIVES.has(plainOf(first)));
  if (firstSecond) {
    const stem = p2.endsWith('a') ? second.slice(0, -1) : p2.endsWith('um') ? second.slice(0, -2) : first.slice(0, -2);
    const neuter = third ?? (p2.endsWith('um') ? second : `${stem}um`);
    const table = {
      masculine: declineNoun(first, `${stem}i`, 'masculine').table,
      feminine: declineNoun(`${stem}a`, `${stem}ae`, 'feminine').table,
      neuter: declineNoun(neuter, `${stem}i`, 'neuter').table,
    };
    // an adjective in -ius keeps the e of its vocative (egregie, medie); a noun contracts it (fili, nunti)
    if (plainOf(first).endsWith('ius')) table.masculine.singular.vocative = `${stem}e`;
    // unus, solus, totus...: solius and soli in every gender (alius: alius, alii, neuter aliud)
    if (PRONOMINAL.has(plainOf(first))) {
      // the genitive's -īus takes the place of a stem's own i (alīus, not aliīus); the dative adds its ī (aliī)
      for (const gender of GENDERS) Object.assign(table[gender].singular, { genitive: `${stem.replace(/i$/, '')}īus`, dative: `${stem}ī` });
      if (third === 'aliud') Object.assign(table.neuter.singular, { nominative: 'aliud', vocative: 'aliud', accusative: 'aliud' });
    }
    return { ok: true, lemma: first, parts: [first, `${stem}a`, neuter], family: '1st/2nd', terminations: 3, stem, table };
  }

  // Third declension adjectives come with one, two or three terminations, and
  // the dictionary form says which:
  //   acer, acris, acre   three — a separate form for each gender
  //   fortis, forte       two   — the second is the neuter nominative
  //   ingens, ingentis    one   — the second is the genitive, and every gender
  //                               shares the nominative
  const genitiveQuoted = Boolean(second) && /is$/.test(second) && !third;
  const stem = third ? second.replace(/is$/, '')
    : genitiveQuoted ? second.slice(0, -2)
      : first.replace(/(?:is|s)$/, '');

  const neuterNominative = third || (genitiveQuoted ? first : second) || `${stem}e`;
  // a comparative's stem has a long o (meliōrem, meliōris), short in the nominative only before its final r (melior)
  const comparative = /ior$/.test(plainOf(first)) && /ius$/.test(plainOf(neuterNominative));
  // a comparative (melior, melius) or one of the taught consonant stems (vetus, veteris)
  const consonant = comparative || CONSONANT_ADJECTIVES.has(plainOf(first));
  const masculine = thirdAdjective(comparative ? `${first.slice(0, -3)}iōr` : stem, first, false, consonant);

  return {
    ok: true,
    lemma: first,
    parts: forms,
    family: '3rd',
    terminations: third ? 3 : genitiveQuoted ? 1 : 2,
    stem,
    table: {
      masculine,
      feminine: third ? thirdAdjective(stem, second, false, consonant) : masculine,
      neuter: thirdAdjective(comparative ? `${first.slice(0, -3)}iōr` : stem, neuterNominative, true, consonant),
    },
  };
}

/** Third declension adjectives are i-stems (abl. sg. -i, gen. pl. -ium), save the consonant stems (-e, -um, -a). */
function thirdAdjective(stem, nominative, neuter, consonant = false) {
  const nom = strip(nominative);
  if (consonant) {
    return {
      singular: { nominative: nom, vocative: nom, accusative: neuter ? nom : `${stem}em`, genitive: `${stem}is`, dative: `${stem}ī`, ablative: `${stem}e` },
      plural: {
        nominative: neuter ? `${stem}a` : `${stem}ēs`, vocative: neuter ? `${stem}a` : `${stem}ēs`, accusative: neuter ? `${stem}a` : `${stem}ēs`,
        genitive: `${stem}um`, dative: `${stem}ibus`, ablative: `${stem}ibus`,
      },
    };
  }
  return {
    singular: {
      nominative: nom,
      vocative: nom,
      accusative: neuter ? nom : `${stem}em`,
      genitive: `${stem}is`,
      dative: `${stem}ī`,
      ablative: `${stem}ī`,
    },
    plural: {
      nominative: neuter ? `${stem}ia` : `${stem}ēs`,
      vocative: neuter ? `${stem}ia` : `${stem}ēs`,
      accusative: neuter ? `${stem}ia` : `${stem}ēs`,
      genitive: `${stem}ium`,
      dative: `${stem}ibus`,
      ablative: `${stem}ibus`,
    },
  };
}

/**
 * One form of a noun, built from its dictionary parts.
 *
 * This is what lets the translator put a word right rather than only say it is
 * wrong: given *canem* and the knowledge that the phrase wanted a nominative,
 * the headword *canis, canis* yields *canis*.
 */
export function formOf(nominative, genitive, gender, wantedCase, number = 'singular') {
  const declined = declineNoun(nominative, genitive, gender);
  if (!declined.ok) return null;
  return declined.table[number]?.[wantedCase] ?? null;
}
