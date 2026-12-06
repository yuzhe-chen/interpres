/**
 * Latin conjugation engine.
 *
 * Built from the principal parts, because that is what a Latin verb *is* to a
 * reader: three stems quoted together. The second part gives the present stem
 * and the conjugation, the third the perfect stem, the fourth the supine stem.
 *
 *   amo, amare, amavi, amatus       ama-   amav-  amat-
 *   rego, regere, rexi, rectus      reg-   rex-   rect-
 *
 * Everything else is endings on one of those three, which is why a verb whose
 * parts you know is fully conjugable and one whose parts you do not know is not
 * conjugable at all.
 *
 * Voice is folded into the tense list rather than made a third axis, so the
 * table stays mood → tense → person like the Spanish and French ones and the
 * page can render all three with one set of code. The two tables a mood is
 * drawn as are active and passive here, where they are simple and compound
 * in the modern languages.
 */

import {
  COMMON_VERBS, COMPOUNDS, DEPONENTS, FUTURE_PARTICIPLES, IMPERSONAL_PASSIVE, IRREGULARS, MODEL_VERBS, NO_PASSIVE, PREFIXABLE,
  THIRD_PERSON_PASSIVE,
} from '../data/verbs-la.js';

export const PERSONS = ['s1', 's2', 's3', 'p1', 'p2', 'p3'];

export const PERSON_LABELS = {
  s1: 'ego', s2: 'tu', s3: 'is / ea / id', p1: 'nos', p2: 'vos', p3: 'ei / eae / ea',
};

export const IMPERATIVE_PERSONS = ['tu', 'vos'];

export const SHAPE = {
  moods: ['indicativus', 'coniunctivus'],
  imperative: 'imperativus',
  nonFinite: 'formae',
};

// --- endings ---------------------------------------------------------------

// Every ending carries its vowel lengths; shorten() below then applies the rules that shorten a long vowel where
// two parts meet (moneō, audiunt) or before nt, nd or a final m, t, r (amant, amandus, amem, amat, amer).
const ACTIVE = ['ō', 's', 't', 'mus', 'tis', 'nt'];
const ACTIVE_M = ['m', 's', 't', 'mus', 'tis', 'nt'];
const PASSIVE = ['or', 'ris', 'tur', 'mur', 'minī', 'ntur'];
const PASSIVE_R = ['r', 'ris', 'tur', 'mur', 'minī', 'ntur'];

/** The perfect active has endings of its own, shared by every conjugation. */
const PERFECT = ['ī', 'istī', 'it', 'imus', 'istis', 'ērunt'];
const PLUPERFECT = ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'];
const FUTURE_PERFECT = ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erint'];
const SUBJ_PERFECT = ['erim', 'erīs', 'erit', 'erīmus', 'erītis', 'erint'];
const SUBJ_PLUPERFECT = ['issem', 'issēs', 'isset', 'issēmus', 'issētis', 'issent'];

/** sum, for the compound passive tenses it forms with the perfect participle. */
const SUM = {
  praesens: ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'],
  imperfectum: ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'],
  futurum: ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erunt'],
  coniunctivusPraesens: ['sim', 'sīs', 'sit', 'sīmus', 'sītis', 'sint'],
  coniunctivusImperfectum: ['essem', 'essēs', 'esset', 'essēmus', 'essētis', 'essent'],
};

const strip = (word) => String(word ?? '').trim().toLowerCase();

/** A word without its macrons: what is compared and looked up (the data's keys, what a student types). */
export const plainLatin = (word) => String(word ?? '').normalize('NFD').replace(/[\u0304\u0306]/g, '').normalize('NFC');

const SHORT = { ā: 'a', ē: 'e', ī: 'i', ō: 'o', ū: 'u', ȳ: 'y' };
/**
 * Latin's shortening of long vowels, on every form the engine builds: before an ending's nt or nd (amant, amandus), before a final
 * m, t or r (amem, amat, amer), and before another vowel (moneō, audiunt, audiēbam). Two exceptions keep their length:
 * the ī of fīō (fīunt, fīēbam) and the ē between i and ī in the fifth declension (diēī).
 */
const LONG = { a: 'ā', e: 'ē', i: 'ī', o: 'ō', u: 'ū', y: 'ȳ' };
export function shorten(form) {
  if (form == null) return form;
  return String(form).split(' ').map((word) => word
    // and the one lengthening: a vowel before ns or nf is long (dāns, īnferō)
    .replace(/[aeiouy](?=n[sf])/g, (v) => LONG[v])
    // before the -nt, -ntur, -ndus, -ndum of an ending (amant, amantur, amandus), not inside a stem (vēndō, vēndunt)
    .replace(/[āēīōūȳ](?=n(?:t|tur|dus|dum)$)/g, (v) => SHORT[v])
    .replace(/[āēīōūȳ](?=[mtr]$)/g, (v) => SHORT[v])
    .replace(/[āēīōūȳ](?=[aeiouyāēīōūȳ])/g, (v, i, w) => ((v === 'ī' && w[i - 1] === 'f') || (v === 'ē' && w[i - 1] === 'i' && w[i + 1] === 'ī') ? v : SHORT[v])))
    .join(' ');
}

function row(forms) {
  return Object.fromEntries(PERSONS.map((person, index) => [person, shorten(forms[index]) ?? null]));
}

const add = (stem, endings) => endings.map((ending) => (stem == null ? null : stem + ending));

/** The macronised principal parts of every verb the site lists, by their plain spelling and by their first part alone. */
const KNOWN = new Map();
for (const parts of [...COMMON_VERBS.map(([p]) => p), ...Object.values(MODEL_VERBS).map((m) => m.parts)]) {
  KNOWN.set(plainLatin(parts).toLowerCase().replace(/\s+/g, ' '), parts);
  const first = plainLatin(parts.split(',')[0]).trim().toLowerCase();
  if (!KNOWN.has(first)) KNOWN.set(first, parts);
}

/** Swap an active personal ending for the matching passive one. */
/** Each person's active ending, taken off before its passive one goes on: feram, feras, ferat -> ferar, feraris, feratur. */
const ACTIVE_ENDING = [/(?:o|ō|m)$/, /s$/, /t$/, /mus$/, /tis$/, /nt$/];
// The third persons take the second person's stem, whose vowel the final -t, -nt has not shortened (ībās: ībātur).
const passiveOf = (activeForms, endings) => activeForms.map((form, index) => {
  if (!form) return null;
  const second = activeForms[index < 3 ? 1 : 4];
  const stem = (index === 2 || index === 5) && second ? second.replace(ACTIVE_ENDING[index < 3 ? 1 : 4], '') : form.replace(ACTIVE_ENDING[index], '');
  return stem + endings[index];
});

// --- the parts -------------------------------------------------------------

/** Split "amo, amare, amavi, amatus" into its parts. */
export function parseParts(input) {
  return String(input ?? '')
    .split(',')
    // letters only, macrons kept (amō, amāre): a breve or a stray accent is not Latin spelling
    .map((part) => strip(part).normalize('NFC').replace(/\(.*?\)/g, '').split(/\s+/)[0].replace(/[^a-zāēīōūȳ]/g, ''))
    .filter(Boolean);
}

/**
 * Which conjugation, and the present stem.
 *
 * The infinitive decides. The only pair that cannot be told apart by it is the
 * third and the third -io, which share *-ere* — so the first principal part
 * breaks the tie, exactly as a textbook tells you to look at *capio* against
 * *rego*.
 */
export function classify(parts) {
  const [givenFirst, given] = parts;
  if (!givenFirst || !given) return null;
  // the patterns are read on the plain spelling; the stem keeps the given one's macrons, and the vowel that marks the
  // conjugation is long whether or not it was typed so (amāre, monēre, audīre; cōnārī)
  const first = plainLatin(givenFirst);
  const infinitive = plainLatin(given);
  const stemOf = (cut, vowel = '') => given.slice(0, given.length - cut) + vowel;

  if (infinitive.endsWith('are')) return { conjugation: '1st', stem: stemOf(3, 'ā') };
  if (infinitive.endsWith('ire')) return { conjugation: '4th', stem: stemOf(3, 'ī') };

  // A deponent quotes the passive infinitive, which is where its conjugation
  // shows: conari, vereri, partiri, and a bare -i for the third. Its first part
  // is passive too (conor, vereor), which is what tells fieri (fio) apart.
  const passiveFirst = first.endsWith('r');
  if (passiveFirst && infinitive.endsWith('ari')) return { conjugation: '1st', stem: stemOf(3, 'ā'), deponent: true };
  if (passiveFirst && infinitive.endsWith('eri')) return { conjugation: '2nd', stem: stemOf(3, 'ē'), deponent: true };
  if (passiveFirst && infinitive.endsWith('iri')) return { conjugation: '4th', stem: stemOf(3, 'ī'), deponent: true };
  if (passiveFirst && infinitive.endsWith('i')) {
    return { conjugation: /ior$/.test(first) ? '3rd-io' : '3rd', stem: stemOf(1), deponent: true };
  }
  if (infinitive.endsWith('ere')) {
    // Without macrons *monēre* and *regere* are spelled alike, so the
    // infinitive cannot tell the second conjugation from the third. The first
    // principal part can: a second conjugation verb ends in -eo and a third
    // -io verb ends in -io, which is the same test a textbook gives.
    if (/eo$/.test(first)) return { conjugation: '2nd', stem: stemOf(3, 'ē') };
    if (/io$/.test(first)) return { conjugation: '3rd-io', stem: stemOf(3) };
    return { conjugation: '3rd', stem: stemOf(3) };
  }
  // esse, posse, velle, nolle, malle, ferre, fieri — the infinitives that do
  // not end in -re at all, or end in it without belonging to a conjugation.
  // Everything they need comes from their entry in data/verbs-la.js; the stem
  // here only feeds the gerund, which several of them do not have either.
  if (/(?:re|se|le|ri)$/.test(infinitive)) {
    return { conjugation: 'irregular', stem: given.replace(/(?:re|sse|lle|ri|rī)$/, '') };
  }
  return null;
}

/**
 * The prefixes Latin actually builds compound verbs with.
 *
 * Without this list any verb ending in the letters of a base counts as a
 * compound of it, and *moneo* becomes *mon-* plus *eo* — inheriting the
 * irregular forms of "to go" and conjugating as *monis, monit, moneunt*.
 * A real compound takes a real preposition.
 */
const PREFIXES = new Set([
  'ab', 'abs', 'ad', 'ante', 'circum', 'co', 'con', 'com', 'de', 'dis', 'di',
  'e', 'ex', 'in', 'inter', 'intro', 'ob', 'per', 'prae', 'praeter', 'pro',
  'prod', 'red', 're', 'retro', 'se', 'sub', 'subter', 'super', 'trans', 'tra',
  'af', 'ag', 'al', 'ap', 'ar', 'as', 'at', 'ac', 'il', 'im', 'ir', 'col', 'cor',
  'of', 'op', 'suc', 'suf', 'sug', 'sup', 'sus', 'ne', 'non', 've',
]);

/** Look up explicit irregularity, following compounds to their base. */
function findIrregular(lemma) {
  if (IRREGULARS[lemma]) return { data: IRREGULARS[lemma], prefix: '', base: lemma };
  let best = null;
  for (const base of PREFIXABLE) {
    if (!IRREGULARS[base]) continue;
    if (lemma.length <= base.length || !lemma.endsWith(base)) continue;
    const prefix = lemma.slice(0, lemma.length - base.length);
    if (!PREFIXES.has(prefix)) continue;
    if (!best || base.length > best.base.length) best = { data: IRREGULARS[base], prefix, base };
  }
  return best;
}

/** A prefix joined to a form: pro- is prōd- before a vowel (prōdes, prōdesse, prōderam), as in prōdeō. */
const join = (prefix, form) => (plainLatin(prefix) === 'pro' && /^[aeiouāēīōū]/.test(form) ? `${prefix}d${form}` : prefix + form);
const withPrefix = (value, prefix) => {
  if (!prefix || value == null) return value;
  if (Array.isArray(value)) return value.map((item) => (item == null ? null : join(prefix, item)));
  return join(prefix, value);
};

/**
 * The conjugation a verb outside the conjugations (esse, posse, velle, ferre, fieri) is built on, for what its record
 * does not give, and measured against when marking what is irregular: the third, as a textbook teaches ferre against
 * regere, from the first principal part (fero -> fer-, volo -> vol-, sum -> s-, fio -> f- as a third -io verb).
 */
function thirdConjugationOf(first) {
  if (/io$/.test(plainLatin(first))) return { conjugation: '3rd-io', stem: first.slice(0, -2) };
  return { conjugation: '3rd', stem: first.replace(/(?:um|o|ō)$/, '') };
}

/** The lengths the grammar fixes in a typed verb's principal parts (see conjugate). */
function markLengths(parts, shape) {
  const { conjugation: conj, stem, deponent } = shape;
  if (conj === 'irregular') return parts;
  const long = { '1st': 'ā', '2nd': 'ē', '4th': 'ī' }[conj];
  const out = [...parts];
  out[0] = out[0].replace(/o$/, 'ō');
  out[1] = long ? `${stem}${deponent ? 'rī' : 're'}` : `${stem}${deponent ? 'ī' : 'ere'}`;
  const mark = (part) => {
    if (!part) return part;
    if (conj === '1st') part = part.replace(/av(?=i$)/, 'āv').replace(/at(?=us$|um$)/, 'āt');
    if (conj === '4th') part = part.replace(/iv(?=i$)/, 'īv').replace(/it(?=us$|um$)/, 'īt');
    if (conj === '2nd') part = part.replace(/ev(?=i$)/, 'ēv').replace(/et(?=us$|um$)/, 'ēt');
    return part.replace(/i$/, 'ī').replace(/urus$/, 'ūrus');
  };
  if (out[2]) out[2] = mark(out[2]);
  if (out[3]) out[3] = mark(out[3]);
  return out;
}

// --- the paradigm ----------------------------------------------------------

/**
 * Build the full paradigm for a verb.
 * @param {string} input  principal parts, or a bare lemma if it is a known irregular
 * @returns {{ok: boolean, table?: object, error?: string}}
 */
export function conjugate(input, { plain = false } = {}) {
  const raw = String(input ?? '').trim();
  if (!raw) return { ok: false, error: 'empty' };

  // a verb the site lists is taken with its macronised parts, however it was typed (amo, amo amare amavi amatus)
  const known = KNOWN.get(plainLatin(raw).toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', '));
  let parts = parseParts(known ?? raw);
  // the plain spelling is the key to everything the data says about a verb
  const lemma = plainLatin(parts[0] ?? '').toLowerCase();
  if (!lemma) return { ok: false, error: 'empty' };

  // The irregular verb's record gives its principal parts either way; `plain` (the regular paradigm built from those
  // parts, for marking what is irregular) leaves out its irregular forms.
  const found = findIrregular(lemma);
  // A bare lemma is enough when it is a verb we hold parts for: a compound whose prefix changes its sound has its own
  // (affero, attuli), any other compound of an irregular verb is its base's with the prefix (redeo, redii).
  const own = COMPOUNDS[lemma] ?? {};
  if (parts.length < 2 && own.parts) parts = parseParts(own.parts);
  else if (parts.length < 2 && found?.data?.parts) {
    parts = parseParts(found.data.parts).map((part, index) => (index === 0 ? lemma : join(found.prefix, part)));
  }
  if (parts.length < 2) return { ok: false, error: 'needs-principal-parts' };

  const classified = classify(parts);
  if (!classified) return { ok: false, error: 'not-a-verb' };
  // A verb typed without macrons that the site does not list: what the grammar fixes is marked (the final ō and ī, the
  // infinitive from its stem, -āvī and -ātus, -īvī and -ītus); the rest of its stem stays as typed.
  if (!known && !found && !own.parts && !/[āēīōūȳ]/.test(raw)) parts = markLengths(parts, classified);
  // A verb whose infinitive fits no conjugation (esse, velle, ferre) takes whatever its record does not give from the
  // third conjugation, built on its first part: ferebam, feram, ferens, volebam, volam. It is still reported as
  // irregular.
  const outside = classified.conjugation === 'irregular';
  const shape = outside ? thirdConjugationOf(parts[0]) : classified;

  const irr = plain ? {} : (found?.data ?? {});
  // the prefix as the compound spells it, macrons and all (prō-sum, dē-ferō)
  const prefix = plain || !found?.prefix ? '' : parts[0].slice(0, found.prefix.length);
  // A deponent is passive in form and active in meaning, so its perfect system
  // is a participle plus sum. Semi-deponents do that for the perfect only.
  const deponent = DEPONENTS.has(lemma) || Boolean(irr.semiDeponent) || Boolean(shape.deponent)
    || (parts.length === 3 && /r$/.test(lemma));
  // A deponent is passive in form throughout the present system, so the forms
  // that carry its active meaning are the passive ones. Everything is built
  // both ways and the right set is chosen at the end.
  const passiveMeansActive = deponent && !irr.semiDeponent;

  // a record may give the present stem outright (dō: da-, its a short throughout)
  const present = irr.stem ? join(prefix, irr.stem) : shape.stem;
  // The third part is a perfect (amavi) for most verbs and a participle (conatus, factus) for deponents; only a
  // perfect gives a perfect stem.
  const perfectStem = parts[2] && /i$/.test(plainLatin(parts[2])) ? parts[2].slice(0, -1) : null;
  // The fourth part is quoted as a participle (amatus) or as a supine (amatum); either way the stem is what is left
  // when the ending goes. A verb with no supine quotes its future participle there instead (sum, esse, fui, futurus),
  // which is then the future participle itself and gives no stem.
  const futureFourth = /urus$/.test(plainLatin(parts[3] ?? ''));
  const supineStem = futureFourth ? null
    : parts[3] ? parts[3].replace(/(?:us|um|a)$/, '') : (deponent && parts[2] ? parts[2].replace(/(?:us|um)$/, '') : null);
  const futureParticiple = FUTURE_PARTICIPLES[lemma] ?? (futureFourth ? parts[3] : (supineStem ? `${supineStem}ūrus` : null));

  const conj = shape.conjugation;
  const io = conj === '3rd-io' || conj === '4th';
  const third = conj === '3rd' || conj === '3rd-io';

  // --- present system, active ---
  const praesens = irr.praesens ? withPrefix(irr.praesens, prefix) : (() => {
    if (conj === '1st') return [`${present.slice(0, -1)}ō`, ...add(present, ACTIVE.slice(1))];
    if (conj === '2nd') return add(present, ACTIVE);
    if (conj === '3rd') return [`${present}ō`, `${present}is`, `${present}it`, `${present}imus`, `${present}itis`, `${present}unt`];
    if (conj === '3rd-io') return [`${present}iō`, `${present}is`, `${present}it`, `${present}imus`, `${present}itis`, `${present}iunt`];
    return [`${present}ō`, ...add(present, ACTIVE.slice(1, 5)), `${present}unt`];
  })();

  const imperfectStem = present + ({
    '1st': 'bā', '2nd': 'bā', '3rd': 'ēbā', '3rd-io': 'iēbā', '4th': 'ēbā',
  }[conj] ?? 'bā');
  const imperfectum = irr.imperfectum ? withPrefix(irr.imperfectum, prefix) : add(imperfectStem, ACTIVE_M);

  const futurum = irr.futurum ? withPrefix(irr.futurum, prefix) : (() => {
    if (conj === '1st' || conj === '2nd') return [`${present}bō`, `${present}bis`, `${present}bit`, `${present}bimus`, `${present}bitis`, `${present}bunt`];
    const stem = conj === '3rd-io' ? `${present}i` : present;
    return [`${stem}am`, `${stem}ēs`, `${stem}et`, `${stem}ēmus`, `${stem}ētis`, `${stem}ent`];
  })();

  // --- perfect system, active ---
  const perfectum = perfectStem ? add(perfectStem, PERFECT) : row([]);
  const plusquamperfectum = perfectStem ? add(perfectStem, PLUPERFECT) : [];
  const futurumExactum = perfectStem ? add(perfectStem, FUTURE_PERFECT) : [];

  // --- subjunctive, active ---
  // amo -> amem, moneo -> moneam, rego -> regam, capio -> capiam, audio -> audiam.
  const subjStem = conj === '1st' ? `${present.slice(0, -1)}ē`
    : conj === '3rd-io' ? `${present}iā`
      : `${present}ā`;
  const coniunctivusPraesens = irr.coniunctivusPraesens
    ? withPrefix(irr.coniunctivusPraesens, prefix)
    : add(subjStem, ACTIVE_M);

  const infinitive = parts[1];
  // A deponent quotes only the passive infinitive, but the imperfect
  // subjunctive is built on the active one in both voices — sequerer comes
  // from *sequere*, which is never printed in a dictionary.
  const activeInfinitive = passiveMeansActive
    ? `${present}${third ? 'ere' : 're'}`
    : infinitive;
  // the imperfect subjunctive is the active infinitive with its e long: amārem, amārēs (amāre)
  const subjImperfectStem = `${activeInfinitive.slice(0, -1)}ē`;
  const coniunctivusImperfectum = irr.coniunctivusImperfectum
    ? withPrefix(irr.coniunctivusImperfectum, prefix)
    : add(subjImperfectStem, ACTIVE_M);

  const coniunctivusPraesensPassivum = irr.coniunctivusPraesensPassivum ? withPrefix(irr.coniunctivusPraesensPassivum, prefix)
    : irr.coniunctivusPraesens ? passiveOf(withPrefix(irr.coniunctivusPraesens, prefix), PASSIVE_R)
      : add(subjStem, PASSIVE_R);
  const coniunctivusImperfectumPassivum = irr.coniunctivusImperfectumPassivum
    ? withPrefix(irr.coniunctivusImperfectumPassivum, prefix)
    : add(subjImperfectStem, PASSIVE_R);

  const coniunctivusPerfectum = perfectStem ? add(perfectStem, SUBJ_PERFECT) : [];
  const coniunctivusPlusquamperfectum = perfectStem ? add(perfectStem, SUBJ_PLUPERFECT) : [];

  // --- passive ---
  const noPassive = Boolean(irr.noPassive) || NO_PASSIVE.has(lemma);
  // An intransitive verb's passive is impersonal: the third person singular alone (itur, venitur), its perfect in
  // the neuter (itum est), and its participle and gerundive neuter too. A few are used of things, in both third
  // persons (responsum est, responsa sunt).
  const impersonal = IMPERSONAL_PASSIVE.has(lemma);
  const thirdOnly = THIRD_PERSON_PASSIVE.has(lemma);
  const personal = (forms) => (impersonal ? forms.map((form, index) => (index === 2 ? form : null))
    : thirdOnly ? forms.map((form, index) => (index === 2 || index === 5 ? form : null)) : forms);
  const participle = supineStem ? `${supineStem}${impersonal || thirdOnly ? 'um' : 'us'}` : null;
  // the participle agrees with its subject: amatus sum, amati sumus (responsa sunt)
  const participlePlural = !participle || impersonal ? null : thirdOnly ? `${supineStem}a` : participle.replace(/us$/, 'ī');

  const praesensPassivum = noPassive ? [] : (irr.praesensPassivum ? withPrefix(irr.praesensPassivum, prefix) : (() => {
    if (conj === '1st') return [`${present.slice(0, -1)}or`, `${present}ris`, `${present}tur`, `${present}mur`, `${present}minī`, `${present}ntur`];
    if (conj === '2nd') return add(present, PASSIVE);
    if (conj === '3rd') return [`${present}or`, `${present}eris`, `${present}itur`, `${present}imur`, `${present}iminī`, `${present}untur`];
    if (conj === '3rd-io') return [`${present}ior`, `${present}eris`, `${present}itur`, `${present}imur`, `${present}iminī`, `${present}iuntur`];
    return [`${present}or`, `${present}ris`, `${present}tur`, `${present}mur`, `${present}minī`, `${present}untur`];
  })());

  // A recorded passive is taken as it is (facio's, from fio); a recorded active imperfect or future gives its passive
  // (ibam -> ibar, ibo -> ibor, iberis); otherwise the stem does.
  const imperfectumPassivum = noPassive ? [] : irr.imperfectumPassivum ? withPrefix(irr.imperfectumPassivum, prefix)
    : (irr.imperfectum ? passiveOf(imperfectum, PASSIVE_R) : add(imperfectStem, PASSIVE_R));
  const futurumPassivum = noPassive ? [] : (() => {
    if (irr.futurumPassivum) return withPrefix(irr.futurumPassivum, prefix);
    if (irr.futurum && /b[oō]$/.test(futurum[0])) {
      const stem = futurum[0].slice(0, -2);
      return [`${stem}bor`, `${stem}beris`, `${stem}bitur`, `${stem}bimur`, `${stem}biminī`, `${stem}buntur`];
    }
    if (irr.futurum) return passiveOf(futurum, PASSIVE_R);
    if (conj === '1st' || conj === '2nd') return [`${present}bor`, `${present}beris`, `${present}bitur`, `${present}bimur`, `${present}biminī`, `${present}buntur`];
    const stem = conj === '3rd-io' ? `${present}i` : present;
    return [`${stem}ar`, `${stem}ēris`, `${stem}ētur`, `${stem}ēmur`, `${stem}ēminī`, `${stem}entur`];
  })();

  // Gated on having a participle alone: a verb with no passive can still form
  // its own perfect this way, which is what a deponent does. The plural takes the plural participle.
  const compound = (auxiliary) => (participle
    ? personal(auxiliary.map((aux, index) => `${index < 3 ? participle : participlePlural} ${aux}`))
    : []);

  const indicativus = {
    praesens: row(passiveMeansActive ? praesensPassivum : praesens),
    imperfectum: row(passiveMeansActive ? imperfectumPassivum : imperfectum),
    futurum: row(passiveMeansActive ? futurumPassivum : futurum),
    perfectum: row(deponent ? compound(SUM.praesens) : perfectum),
    plusquamperfectum: row(deponent ? compound(SUM.imperfectum) : plusquamperfectum),
    futurumExactum: row(deponent ? compound(SUM.futurum) : futurumExactum),
    praesensPassivum: row(deponent ? [] : personal(praesensPassivum)),
    imperfectumPassivum: row(deponent ? [] : personal(imperfectumPassivum)),
    futurumPassivum: row(deponent ? [] : personal(futurumPassivum)),
    perfectumPassivum: row(deponent || noPassive ? [] : compound(SUM.praesens)),
    plusquamperfectumPassivum: row(deponent || noPassive ? [] : compound(SUM.imperfectum)),
    futurumExactumPassivum: row(deponent || noPassive ? [] : compound(SUM.futurum)),
  };

  const coniunctivus = {
    praesens: row(passiveMeansActive ? coniunctivusPraesensPassivum : coniunctivusPraesens),
    imperfectum: row(passiveMeansActive ? coniunctivusImperfectumPassivum : coniunctivusImperfectum),
    perfectum: row(deponent ? compound(SUM.coniunctivusPraesens) : coniunctivusPerfectum),
    plusquamperfectum: row(deponent ? compound(SUM.coniunctivusImperfectum) : coniunctivusPlusquamperfectum),
    praesensPassivum: row(deponent || noPassive ? [] : personal(coniunctivusPraesensPassivum)),
    imperfectumPassivum: row(deponent || noPassive ? [] : personal(coniunctivusImperfectumPassivum)),
    perfectumPassivum: row(deponent || noPassive ? [] : compound(SUM.coniunctivusPraesens)),
    plusquamperfectumPassivum: row(deponent || noPassive ? [] : compound(SUM.coniunctivusImperfectum)),
  };

  // --- imperative ---
  const explicit = irr.imperativus ? withPrefix(irr.imperativus, prefix) : null;
  // A deponent's imperative is passive in form too: sequere, sequimini.
  const singular = explicit ? explicit[0]
    : passiveMeansActive ? `${present}${third ? 'e' : ''}re`
      : (third ? `${present}e` : present);
  const plural = explicit ? explicit[1]
    : passiveMeansActive ? `${present}${third ? 'i' : ''}minī`
      : (third ? `${present}ite` : `${present}te`);

  const imperativus = {
    praesens: { tu: shorten(singular), vos: shorten(plural) },
    negativus: {
      tu: singular ? `nōlī ${infinitive}` : null,
      vos: plural ? `nōlīte ${infinitive}` : null,
    },
  };

  // --- non-finite ---
  const presentParticiple = irr.participiumPraesens !== undefined
    ? (irr.participiumPraesens === null ? null : join(prefix, irr.participiumPraesens))
    : present + ({ '1st': 'ns', '2nd': 'ns', '3rd': 'ēns', '3rd-io': 'iēns', '4th': 'ēns' }[conj] ?? 'ns');

  const missing = new Set(irr.without ?? []);
  const unless = (name, value) => (missing.has(name) ? null : value);

  const formae = {
    infinitivusPraesens: infinitive,
    infinitivusPraesensPassivus: noPassive ? null : (third && !outside ? `${present}ī` : `${infinitive.slice(0, -1)}ī`),
    infinitivusPerfectus: perfectStem ? `${perfectStem}isse` : (deponent && participle ? `${participle} esse` : null),
    infinitivusFuturus: futureParticiple && !missing.has('participiumFuturum') ? `${futureParticiple} esse` : null,
    participiumPraesens: presentParticiple,
    participiumPerfectum: participle,
    participiumFuturum: unless('participiumFuturum', futureParticiple),
    gerundivum: unless('gerundivum', (irr.gerundivum ? join(prefix, irr.gerundivum) : present + ({ '1st': 'ndus', '2nd': 'ndus', '3rd': 'endus', '3rd-io': 'iendus', '4th': 'endus' }[conj] ?? 'ndus')).replace(/us$/, impersonal || thirdOnly ? 'um' : 'us')),
    gerundium: unless('gerundium', irr.gerundium ? join(prefix, irr.gerundium) : present + ({ '1st': 'ndum', '2nd': 'ndum', '3rd': 'endum', '3rd-io': 'iendum', '4th': 'endum' }[conj] ?? 'ndum')),
    supinum: supineStem ? `${supineStem}um` : null,
  };
  // what a record says outright: its own forms with the prefix (fio's factum iri), a compound's as they are (absens)
  for (const [name, value] of Object.entries(irr.formae ?? {})) formae[name] = value === null ? null : join(prefix, value);
  if (!plain) for (const [name, value] of Object.entries(own.formae ?? {})) formae[name] = value;
  for (const name of Object.keys(formae)) formae[name] = shorten(formae[name]);

  return {
    ok: true,
    verb: lemma,
    input: raw,
    parts,
    principalParts: parts.join(', '),
    // whether the parts came with their macrons (a verb the site lists) or only as typed
    macra: Boolean(known) || Boolean(found?.data?.parts) || Boolean(own.parts) || /[āēīōū]/.test(raw),
    class: classified.conjugation,
    stem: present,
    source: 'local',
    deponent,
    flags: {
      irregular: !plain && Boolean(found),
      derivedFrom: prefix ? found.base : null,
      deponent,
      conjugation: classified.conjugation,
      noPassive,
    },
    table: { formae, indicativus, coniunctivus, imperativus },
  };
}

/** Cells that differ from the plain regular paradigm — the forms to remember. */
export function irregularCells(input, table = null) {
  const shown = table ?? conjugate(input).table;
  const plain = conjugate(input, { plain: true });
  const marks = new Set();
  if (!shown || !plain.ok) return marks;

  for (const mood of SHAPE.moods) {
    for (const [tense, forms] of Object.entries(shown[mood] ?? {})) {
      const reference = plain.table[mood][tense];
      if (!reference) continue;
      for (const person of PERSONS) {
        if (forms[person] && forms[person] !== reference[person]) marks.add(`${mood}.${tense}.${person}`);
      }
    }
  }
  for (const [kind, forms] of Object.entries(shown.imperativus ?? {})) {
    for (const [person, form] of Object.entries(forms)) {
      if (form && form !== plain.table.imperativus[kind]?.[person]) marks.add(`imperativus.${kind}.${person}`);
    }
  }
  for (const [name, form] of Object.entries(shown.formae ?? {})) {
    if (form && form !== plain.table.formae[name]) marks.add(`formae.${name}`);
  }
  return marks;
}
