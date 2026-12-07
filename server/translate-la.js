/**
 * Latin to English, by structure: the sentence is parsed (UDPipe, a dependency parser trained on the Perseus Latin
 * treebank: every word's lemma, case, number, tense, mood and voice, and which word it depends on as what), each word
 * is given its meaning (the course's gloss, else Whitaker's Words), and the English is built from the parse: subject,
 * verb in its English tense, object, then the phrases, each noun phrase with its article, adjectives and genitive.
 *
 * Nothing here guesses at structure: the parser decides it, and this file only says it in English. The words and the
 * parse are returned with the translation, so the page can show its working.
 *
 * The lookups are passed in (deps), so the same code runs on the site and in the scorer:
 *   gloss(word)        -> the English for a parsed word ({ form, lemma, upos, feats })
 *   verbForms(base)    -> { base, third, ing, past, participle }
 *   pluralOf(noun)     -> the English plural
 */

import { readingsOf, readingFromParse, chooseReadings, toWords, pickAnalysis, refitReadings } from './latin-grammar.js';
import { rankOf } from './english-frequency.js';
import { PHRASES, phraseKey } from './latin-phrases.js';
import { FAMOUS_LINES } from './famous-lines.js';
import { COURSE_SENSES, COURSE_NAMES } from './course-senses.js';
import { SENSE_ORDER } from './sense-order.js';
import { NAME_FORMS } from './latin-names.js';
import { CONSTRUCTIONS } from './constructions.js';
import { INTRANSITIVE } from './latin-intransitive.js';
import { COMMON_VERBS, MODEL_VERBS } from '../public/js/data/verbs-la.js';
import { conjugate } from '../public/js/lib/conjugator-la.js';
import { declineNoun, declineAdjective } from '../public/js/lib/decliner-la.js';

// --- the closed classes: words whose English depends on grammar rather than on a dictionary ------------------------

const PERSONAL = {
  1: { Sing: { nom: 'I', acc: 'me', poss: 'my' }, Plur: { nom: 'we', acc: 'us', poss: 'our' } },
  2: { Sing: { nom: 'you', acc: 'you', poss: 'your' }, Plur: { nom: 'you', acc: 'you', poss: 'your' } },
  3: {
    Sing: { nom: 'he', acc: 'him', poss: 'his' }, Plur: { nom: 'they', acc: 'them', poss: 'their' },
    Fem: { nom: 'she', acc: 'her', poss: 'her' }, Neut: { nom: 'it', acc: 'it', poss: 'its' },
  },
};

/** Pronouns and determiners by lemma: [as a pronoun, as a determiner before a noun]. */
const PRONOUNS = {
  ego: 'I', tu: 'you', nos: 'we', vos: 'you',
  is: 'he', ille: 'he', iste: 'that', hic: 'this', ipse: 'himself', idem: 'the same',
  qui: 'who', quis: 'who', aliquis: 'someone', quidam: 'a certain', nemo: 'no one', nihil: 'nothing', quisque: 'each',
  omnis: 'all', nullus: 'no', alius: 'another', alter: 'the other', uterque: 'both', ullus: 'any', totus: 'whole',
  meus: 'my', tuus: 'your', suus: 'his', noster: 'our', vester: 'your',
  se: 'himself', sui: 'himself',
};
const DETERMINERS = {
  hic: 'this', ille: 'that', iste: 'that', is: 'that', idem: 'the same', ipse: 'the very',
  meus: 'my', tuus: 'your', suus: 'his', noster: 'our', vester: 'your',
  omnis: 'every', nullus: 'no', alius: 'another', alter: 'the other', ullus: 'any', totus: 'the whole',
  quidam: 'a certain', qui: 'which', quis: 'which', uterque: 'each', multus: 'much', paucus: 'few', unus: 'one', solus: 'the only',
  quivis: 'any', quilibet: 'any', quisque: 'each', quisquam: 'any', aliqui: 'some', aliquis: 'some', ceterus: 'the other', reliquus: 'the remaining', nonnullus: 'some',
};
/** A possessive, or a personal pronoun's genitive, standing for its person as an object (oblivisci mei: forget me). */
const PERSONAL_POSSESSIVE = { ego: 'my', tu: 'your', nos: 'our', vos: 'your', is: 'his', se: 'his', sui: 'his', ille: 'his' };
const PERSON_OF_POSSESSIVE = { meus: 'me', tuus: 'you', noster: 'us', vester: 'you', suus: 'himself', ego: 'me', tu: 'you', nos: 'us', vos: 'you', sui: 'himself' };
const PLURAL_DETERMINERS = { hic: 'these', ille: 'those', iste: 'those', is: 'those', omnis: 'all', multus: 'many', meus: 'my', tuus: 'your', suus: 'their', noster: 'our', vester: 'your', paucus: 'a few', ceterus: 'the other', reliquus: 'the remaining', nonnullus: 'some', aliquot: 'several' };

/** Prepositions by lemma; in and sub change with their case. */
const PREPOSITIONS = {
  a: 'from', ab: 'from', abs: 'from', ad: 'to', ante: 'before', apud: 'at', circum: 'around', contra: 'against',
  cum: 'with', de: 'about', e: 'out of', ex: 'out of', extra: 'outside', infra: 'below', inter: 'among', intra: 'within',
  ob: 'because of', per: 'through', post: 'after', prae: 'before', praeter: 'past', pro: 'for', prope: 'near',
  propter: 'because of', secundum: 'along', sine: 'without', super: 'over', supra: 'above', trans: 'across',
  ultra: 'beyond', usque: 'up to', erga: 'towards', iuxta: 'next to', coram: 'in front of', penes: 'with',
};
const PREPOSITIONS_BY_CASE = { in: { Acc: 'into', Abl: 'in' }, sub: { Acc: 'under', Abl: 'under' }, super: { Acc: 'over', Abl: 'about' } };

/** A bare case where English needs a preposition. */
const CASE_PREPOSITION = { Dat: 'to', Abl: 'with', Gen: 'of', Loc: 'at' };
/**
 * Verbs whose object is in the ablative or the dative, where English takes a plain object: careo (lack), utor (use),
 * credo (believe), pareo (obey), noceo (harm)... their case-object gets no preposition.
 */
/** Verbs of separation, whose ablative is what is separated from (Allen and Greenough 400-401). */
/** Nouns of the way by which, whose bare ablative is "by" (via, by the road; porta, by the gate). */
const ROUTE_NOUNS = new Set(['via', 'porta', 'pons', 'iter', 'semita', 'callis', 'vadum', 'fretum']);
const SEPARATION_VERBS = new Set(['libero', 'privo', 'spolio', 'nudo', 'orbo', 'exuo', 'solvo', 'expedio', 'abstineo', 'arceo', 'prohibeo', 'excludo', 'depello', 'expello', 'pello', 'moveo', 'removeo', 'abeo', 'discedo', 'cedo', 'desisto', 'egredior', 'exeo', 'careo', 'vaco', 'levo', 'eximo']);
/** Verbs of asking, commanding, urging and persuading, whose ut or ne clause is what is asked (Allen and Greenough 563):
 * me rogavit ut manerem, he asked me to stay; militibus imperavit ut pugnarent, he ordered the soldiers to fight. */
const COMMAND_VERBS = new Set(['rogo', 'oro', 'peto', 'postulo', 'posco', 'flagito', 'impero', 'mando', 'praecipio', 'moneo', 'admoneo', 'hortor', 'cohortor', 'persuadeo', 'suadeo', 'cogo', 'obsecro', 'precor', 'impello', 'permitto', 'concedo', 'edico', 'opto', 'quaeso']);
/** Verbs whose accusative and infinitive is a command or a wish, not a statement (A&G 563.a, b): servos laborare iussit,
 * he ordered the slaves to work; te venire volo, I want you to come. */
const ORDER_INFINITIVE_VERBS = new Set(['iubeo', 'veto', 'sino', 'patior', 'cogo', 'volo', 'nolo', 'malo', 'cupio', 'prohibeo']);
/** Verbs of knowing, asking and telling, whose clause with a question word is an indirect question (A&G 574): nescio
 * quis sis, I do not know who you are; rogavit cur puer lacrimaret, he asked why the boy was crying. */
const QUESTION_VERBS = new Set(['scio', 'nescio', 'rogo', 'interrogo', 'quaero', 'intellego', 'video', 'cognosco', 'dico', 'narro', 'doceo', 'miror', 'dubito', 'audio', 'sentio', 'ignoro', 'considero', 'memini', 'obliviscor', 'cogito', 'delibero', 'exploro', 'nuntio', 'scribo', 'percontor', 'quaeso', 'demonstro', 'ostendo', 'indico', 'disco', 'reperio', 'invenio', 'animadverto', 'comperio']);
/** The question words of an indirect question, in English (ubi is where; as a conjunction with the indicative, when). */
const QUESTION_WORDS = { quis: 'who', quid: 'what', cur: 'why', ubi: 'where', quando: 'when', quomodo: 'how', unde: 'where from', quo: 'where', quot: 'how many', quantus: 'how great', qualis: 'what kind of', uter: 'which', num: 'whether', utrum: 'whether', qui: 'who', quam: 'how' };
/** Words of degree in the main clause that make its ut clause a result (A&G 537): tam fessus erat ut dormiret, he was so
 * tired that he slept. */
const RESULT_WORDS = new Set(['tam', 'ita', 'sic', 'adeo', 'tantus', 'talis', 'tot', 'tantopere', 'tantum']);
/** Wiktionary's case marks on a verb's senses (constructions.js): with the dative, ablative, genitive. */
const MARK_CASE = { D: 'Dat', A: 'Abl', G: 'Gen' };
const CASE_OBJECT_VERBS = new Set([
  'careo', 'utor', 'fruor', 'fungor', 'potior', 'vescor', 'egeo', 'indigeo', 'dignor',
  'credo', 'faveo', 'pareo', 'noceo', 'placeo', 'displiceo', 'studeo', 'resisto', 'persuadeo', 'impero', 'ignosco',
  'invideo', 'servio', 'subvenio', 'succurro', 'obsto', 'occurro', 'appropinquo', 'confido', 'diffido', 'nubo',
  'praesum', 'adsum', 'desum', 'obsum', 'prosum', 'intersum', 'cedo', 'obtempero', 'obsequor', 'irascor', 'minor',
]);

const CONJUNCTIONS = { et: 'and', atque: 'and', ac: 'and', que: 'and', sed: 'but', aut: 'or', vel: 'or', ve: 'or', nec: 'nor', neque: 'nor', at: 'but', autem: 'but', tamen: 'yet', nam: 'for', enim: 'for', igitur: 'so', ergo: 'so', itaque: 'so' };
const SUBORDINATORS = { ut: 'so that', uti: 'so that', ne: 'so that not', cum: 'when', si: 'if', nisi: 'unless', quia: 'because', quod: 'because', quoniam: 'since', postquam: 'after', antequam: 'before', priusquam: 'before', dum: 'while', donec: 'until', ubi: 'when', quamquam: 'although', etsi: 'although', quamvis: 'although', sicut: 'just as', quasi: 'as if', tamquam: 'as if', simul: 'as soon as' };
const ADVERBS = { recte: 'rightly', iuste: 'justly', sapienter: 'wisely', fortiter: 'bravely', celeriter: 'quickly', diligenter: 'carefully', facile: 'easily', libenter: 'gladly', frustra: 'in vain', non: 'not', cur: 'why', ubi: 'where', quando: 'when', quomodo: 'how', quot: 'how many', quam: 'how', unde: 'from where', quo: 'where', num: '', nonne: '', ne: '', iam: 'already', nunc: 'now', tum: 'then', tunc: 'then', semper: 'always', saepe: 'often', numquam: 'never', nondum: 'not yet', etiam: 'also', quoque: 'also', modo: 'only', solum: 'only', tantum: 'only', valde: 'very', ita: 'so', sic: 'thus', ibi: 'there', hic: 'here', huc: 'here', illuc: 'there', heri: 'yesterday', hodie: 'today', cras: 'tomorrow', mox: 'soon', statim: 'immediately', subito: 'suddenly', diu: 'for a long time', bene: 'well', male: 'badly', magis: 'more', minus: 'less', maxime: 'most', nimis: 'too', paene: 'almost', vix: 'hardly', fortasse: 'perhaps', certe: 'certainly', vero: 'indeed', satis: 'enough', iterum: 'again', adhuc: 'still', deinde: 'then', postea: 'afterwards', interdum: 'sometimes', aliquando: 'sometimes', umquam: 'ever', usquam: 'anywhere', nusquam: 'nowhere', undique: 'from all sides', procul: 'far away', prope: 'near', tam: 'so', quidem: 'indeed', immo: 'rather' };
const INTERROGATIVES = new Set(['cur', 'ubi', 'quando', 'quomodo', 'quot', 'quam', 'unde', 'quo', 'quis', 'quid', 'qui', 'quantus', 'qualis', 'uter']);
/** Adverbs that go before the verb in English; the rest go after the clause. */
const BEFORE_VERB = new Set(['always', 'often', 'never', 'already', 'also', 'only', 'almost', 'hardly', 'sometimes', 'still', 'ever', 'just', 'soon', 'suddenly', 'finally']);

/** Verbs that take a bare infinitive in English, the modals. */
const MODALS = { possum: { Pres: 'can', Past: 'could', Fut: 'will be able to' }, debeo: { Pres: 'must', Past: 'had to', Fut: 'will have to' } };

/** English verbs that take their topic with of (sing of, speak of), and the things they take plainly (sing a song). */
const TOPIC_OF = new Set(['sing', 'speak', 'talk', 'dream', 'boast', 'complain']);
/** Things there is one of, which English always names with "the" (the earth, the sky), though it counts them as a mass. */
/** Adverbs of time, which make a perfect passive an event (iam, heri, olim: already, yesterday, once). */
const TIME_ADVERBS = new Set(['iam', 'heri', 'olim', 'nuper', 'tum', 'tunc', 'mox', 'statim', 'subito', 'deinde', 'postea', 'primum', 'hodie', 'pridie', 'postridie', 'saepe', 'semel', 'numquam', 'umquam']);
const SAID_THINGS = /^(?:song|hymn|poem|verse|tune|chant|story|tale|word|lie|truth|name|speech|news|praise)s?$/;

const VOWEL_SOUND = /^(?:[aeio]|u(?![nr]i|s[eu])|hon|hour|heir)/i;
const article = (word) => (VOWEL_SOUND.test(word) ? 'an' : 'a');
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̄̆]/g, '').normalize('NFC');
/** An ordinal in words: 1 first, 3 third, 21 twenty-first (Whitaker's numerals give "3th - (ORD ...)"). */
function ordinalWord(n) {
  const ONES = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'];
  const TENS = { 20: 'twenty', 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety' };
  const TENTHS = { 20: 'twentieth', 30: 'thirtieth', 40: 'fortieth', 50: 'fiftieth', 60: 'sixtieth', 70: 'seventieth', 80: 'eightieth', 90: 'ninetieth' };
  if (n < 20) return ONES[n];
  if (n < 100) return n % 10 ? `${TENS[n - (n % 10)]}-${ONES[n % 10]}` : TENTHS[n];
  if (n === 100) return 'hundredth';
  if (n === 1000) return 'thousandth';
  return `${n}th`;
}
/** A word as the name tables key it: no macrons, small letters, j as i, v as u. */
const lemmaKeyOf = (s) => String(s ?? '').toLowerCase().replace(/\d+$/, '').replace(/j/g, 'i').replace(/v/g, 'u');
const nameKey = (form) => plain(String(form).toLowerCase()).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/j/g, 'i').replace(/v/g, 'u');
/**
 * A name in the nominative, as English writes it: a course name from its table (Grumionem: Grumio); else a name of the
 * first or second declension from its ending in the case it is in (Holconio, dative: Holconius; Rufillam: Rufilla;
 * Marce, vocative: Marcus); else the name as written.
 */
function nameNominative(w) {
  const key = nameKey(w.form);
  if (COURSE_NAMES[key]) return COURSE_NAMES[key];
  const form = plain(w.form).normalize('NFD').replace(/[̀-ͯ]/g, '');
  const kase = w.feats?.Case;
  const swaps = { Acc: [[/um$/, 'us'], [/am$/, 'a']], Gen: [[/ii$/, 'ius'], [/i$/, 'us'], [/ae$/, 'a']], Dat: [[/o$/, 'us'], [/ae$/, 'a']],
    Abl: [[/o$/, 'us'], [/a$/, 'a']], Voc: [[/ie$/, 'ius'], [/i$/, 'ius'], [/e$/, 'us']] }[kase] ?? [];
  for (const [re, to] of swaps) if (re.test(form) && form.length > 3) return form.replace(re, to).replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  return form.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
}

/** Numbers as words (Whitaker gives the cardinals as figures: "3 - (CARD answers 'how many')"). */
/** The cardinal numbers by lemma (the dictionary's first sense of unus is "alone"). */
const CARDINALS = { unus: 'one', duo: 'two', tres: 'three', quattuor: 'four', quinque: 'five', sex: 'six', septem: 'seven', octo: 'eight', novem: 'nine', decem: 'ten', undecim: 'eleven', duodecim: 'twelve', viginti: 'twenty', triginta: 'thirty', centum: 'a hundred', mille: 'a thousand' };
/** Interjections, as English says them (the dictionary's ecce is "behold! see! look!"). */
const INTERJECTIONS = { ecce: 'behold', o: 'O', heu: 'alas', eheu: 'alas', vae: 'woe to', io: 'hurrah', euge: 'well done', salve: 'hello', salvete: 'hello', vale: 'goodbye', valete: 'goodbye' };
/** A verb's meaning ending in a preposition is said without it when the verb has no object (spero, hope for: spero, I hope). */
const TRAILING_PREPOSITION = /\s+(?:for|at|to|of|with|about|upon|on|in|into)$/;
const NUMBER_WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', 20: 'twenty', 100: 'a hundred', 1000: 'a thousand' };
const numberWord = (g) => { const m = String(g).match(/^(\d+)\b/); return m ? (NUMBER_WORDS[m[1]] ?? m[1]) : g; };

/** The impersonal verbs of feeling: who feels it is in the accusative, what is felt in the genitive. */
const IMPERSONAL = { paeniteo: 'regret', paenitet: 'regret', misereo: 'pity', miseret: 'pity', pudeo: 'be ashamed of', pudet: 'be ashamed of', piget: 'be disgusted with', taedet: 'be tired of', taedeo: 'be tired of' };
/** Verbs whose object is in the genitive. */
const GENITIVE_OBJECT_VERBS = new Set(['obliviscor', 'memini', 'reminiscor', 'misereor']);
/** Adjectives whose ablative is said with "of" (dignus laude, worthy of praise), and those whose dative takes no preposition. */
/** Adjectives whose ablative is not their respect: contentus, content with; fretus, relying on; praeditus, endowed with. */
const ABLATIVE_WITH_ADJECTIVES = new Set(['contentus', 'fretus', 'praeditus', 'liber', 'vacuus', 'nudus', 'orbus', 'alienus', 'laetus', 'superbus', 'frequens', 'onustus', 'refertus', 'affectus']);
const ABLATIVE_OF_ADJECTIVES = new Set(['dignus', 'indignus', 'plenus', 'liber', 'vacuus', 'expers']);
const DATIVE_PLAIN_ADJECTIVES = new Set(['similis', 'dissimilis', 'par', 'proximus']);
/** Verbs of state, said in the simple past for the imperfect (habebat: he had), where action verbs take was ...ing. */
const STATIVE = new Set(['sum', 'possum', 'volo', 'nolo', 'malo', 'habeo', 'scio', 'nescio', 'credo', 'puto', 'amo', 'odi', 'debeo', 'licet', 'oportet', 'video', 'audio', 'timeo', 'cupio', 'memini', 'intellego', 'cognosco', 'existimo', 'arbitror', 'spero', 'decet', 'placeo', 'pertineo', 'careo', 'egeo', 'valeo']);
/** The locative and its neighbours: place words whose case alone says where. */
/** Verbs of buying, selling and costing, whose bare ablative is the price (A&G 416): librum decem denariis emit, for ten denarii. */
const PRICE_VERBS = new Set(['emo', 'redimo', 'vendo', 'veneo', 'conduco', 'loco', 'consto', 'sto', 'liceor', 'mercor', 'muto']);
/** Nouns of feeling, whose bare ablative is the cause (A&G 404): timore fugerunt, they fled out of fear. */
const CAUSE_NOUNS = new Set(['timor', 'metus', 'terror', 'pavor', 'odium', 'amor', 'ira', 'dolor', 'gaudium', 'laetitia', 'invidia', 'pudor', 'misericordia', 'cupiditas', 'avaritia', 'superbia', 'iracundia', 'desiderium', 'spes', 'fames', 'sitis', 'inopia', 'gloria']);
/** Verbs of birth, whose bare ablative is the origin (A&G 403): nobili genere natus, born of a noble family. */
const ORIGIN_VERBS = new Set(['nascor', 'orior', 'gigno', 'edo', 'creo', 'genero', 'procreo']);
/** Verbs of differing and excelling, whose bare ablative is the respect (A&G 418): lingua differunt, they differ in language. */
const RESPECT_VERBS = new Set(['differo', 'discrepo', 'praesto', 'supero', 'vinco', 'excello', 'antecedo', 'antecello', 'praecedo', 'valeo', 'floreo', 'abundo']);
/** Compounds of de-, ab-, ex- whose dative is what is taken from (A&G 381): militi scutum detraxit, from the soldier. */
const DATIVE_SEPARATION_VERBS = new Set(['detraho', 'eripio', 'adimo', 'aufero', 'demo', 'eximo', 'extorqueo', 'abstraho', 'subtraho', 'detergeo', 'excutio']);
/** Verbs of accusing, condemning and acquitting, whose genitive is the charge (A&G 352): proditionis accusatus, of treason. */
const CHARGE_VERBS = new Set(['accuso', 'arguo', 'insimulo', 'damno', 'condemno', 'absolvo', 'postulo', 'convinco', 'coarguo']);
/** Verbs of valuing, with the genitive of value (A&G 417): magni aestimo, I value highly. */
const VALUE_VERBS = new Set(['aestimo', 'facio', 'puto', 'duco', 'habeo', 'pendo', 'existimo', 'sum']);
const VALUE_GENITIVES = { magnus: 'highly', multus: 'highly', plurimus: 'very highly', maximus: 'very highly', plus: 'more highly', parvus: 'little', minor: 'less', minimus: 'very little', tantus: 'so highly', quantus: 'how highly', nihilum: 'at nothing', nihil: 'at nothing', pluris: 'more highly', minoris: 'less', magni: 'highly', parvi: 'little', tanti: 'so highly' };
/** Verbs of making, naming and choosing, whose second noun in the same case is a predicate (A&G 393): consul creatus est, was elected consul. */
const MAKING_VERBS = new Set(['creo', 'facio', 'reddo', 'appello', 'nomino', 'voco', 'declaro', 'eligo', 'dico', 'habeo', 'existimo', 'iudico', 'puto', 'duco', 'designo', 'instituo', 'constituo']);
/** The English verbs that take an object and its predicate (they elected Cicero consul), in the order they are preferred. */
const PREDICATE_VERBS = ['elect', 'appoint', 'make', 'name', 'call', 'choose', 'declare', 'consider'];
/** Verbs of motion: a town's name or domum in the accusative is where to (A&G 427): Romam rediit, he returned to Rome. */
const MOTION_VERBS_TO = new Set(['eo', 'abeo', 'adeo', 'redeo', 'exeo', 'transeo', 'venio', 'advenio', 'pervenio', 'revenio', 'convenio', 'festino', 'propero', 'curro', 'accurro', 'contendo', 'proficiscor', 'revertor', 'fugio', 'confugio', 'navigo', 'ambulo', 'migro', 'mitto', 'duco', 'reduco', 'deduco', 'traduco', 'porto', 'fero', 'refero', 'redeo', 'cedo', 'discedo', 'accedo', 'recipio', 'vado', 'remeo']);
/** Degree adverbs, said inside a "be" meaning (multum valet: he is very strong) or after any other (greatly). */
const DEGREE = { multum: ['very', 'greatly'], plurimum: ['most', 'very greatly'], valde: ['very', 'greatly'], maxime: ['most', 'most of all'], magnopere: ['very', 'greatly'], nimis: ['too', 'too much'], nimium: ['too', 'too much'], paulum: ['a little', 'a little'], parum: ['too little', 'too little'] };
const PLACE_FORMS = { domi: 'at home', domum: 'home', domo: 'from home', ruri: 'in the country', rure: 'from the country', rus: 'to the country', humi: 'on the ground', foris: 'outside' };
/** A noun of time: its ablative is when (at first light, in three days), its accusative how long (for three hours). */
const TIME_NOUN = /^(?:day|night|hour|year|month|time|summer|winter|spring|autumn|light|dawn|morning|evening|age|period|moment|week)s?$/;
const AT_TIME = /^(?:light|dawn|night|hour|moment|time)s?$/;
/** Question words. */
const WH = { quis: 'who', quid: 'what', qui: 'who', cur: 'why', ubi: 'where', quando: 'when', quomodo: 'how', unde: 'where from', quo: 'where', quot: 'how many', quantus: 'how great', qualis: 'what kind of', uter: 'which' };

const BE = { base: 'be', participle: 'been', ing: 'being', third: 'is', past: 'was' };
/** "not" after an auxiliary's first word: will be -> will not be; was -> was not. */
const negate = (aux) => (aux === 'can' ? 'cannot' : aux.replace(/^(\S+)/, '$1 not'));

// --- the engine ----------------------------------------------------------------------------------------------------

export async function translateParse(words, deps) {
  const byHead = new Map();
  for (const w of words) (byHead.get(w.head) ?? byHead.set(w.head, []).get(w.head)).push(w);
  // (a relative clause's pronoun, said at the clause's head in its role, is said nowhere else: said holds it)
  const said = new Set();
  const kids = (w, ...rels) => (byHead.get(w.id) ?? []).filter((c) => !said.has(c.id) && (!rels.length || rels.some((r) => c.deprel === r || c.deprel.startsWith(`${r}:`))));
  const wordById = new Map(words.map((x) => [x.id, x]));
  /** Whose suus is: its clause's subject, his, her, its or their by that subject (Metella filiam suam laudavit, her
   * daughter; milites arma sua ceperunt, their weapons); with no subject said, by the verb's number. */
  function ownerOf(w) {
    let v = wordById.get(w.head);
    while (v && !['VERB', 'AUX'].includes(v.upos) && !kids(v, 'cop').length && v.head) v = wordById.get(v.head);
    const subject = v ? (byHead.get(v.id) ?? []).find((x) => x.deprel.startsWith('nsubj')) : null;
    const number = subject?.feats.Number ?? v?.feats.Number ?? (v ? kids(v, 'cop')[0]?.feats.Number : null);
    if (number === 'Plur') return 'their';
    if (subject?.feats.Gender === 'Fem') return 'her';
    if (subject?.feats.Gender === 'Neut') return 'its';
    return 'his';
  }
  /** The one spoken to: O Fortune, Brutus (ō with it is O). */
  async function vocativePhrase(v) {
    const o = kids(v, 'advmod:emph', 'advmod', 'discourse').some((x) => lemma(x) === 'o') ? 'O ' : '';
    const np = await nounPhrase(v, 'vocative');
    return o ? `${o}${np.replace(/^\p{Ll}/u, (c) => c.toUpperCase())}` : np;
  }
  /** A verb's phrases (obl), without the ones that are its arguments (obl:arg), which are said with its objects. */
  const phrasesOf = (w) => kids(w, 'obl').filter((o) => o.deprel !== 'obl:arg');
  const lemma = (w) => plain(w.lemma).toLowerCase().replace(/\d+$/, '');
  const glosses = new Map();
  // (with what the word governs: a verb with no object is said with a verb English can say without one; an adjective
  // with its genitive or ablative with one English says with a preposition, dignus laude: worthy of praise)
  const gloss = async (w) => {
    if (!glosses.has(w.id)) {
      const context = {
        // (an object: an accusative, a clause, or the bare ablative, dative or genitive of a verb that governs one: urbe
        // potiti sunt, they took possession of the city)
        // (a town's name in the locative is a place, though a parser call it an argument: Romae habitat, he lives at Rome)
        // (an accusative of time is how long, no object: multos annos habitabat, he lived there for many years)
        object: (await Promise.all(kids(w, 'obj', 'iobj', 'ccomp', 'xcomp').map(async (o) => !(o.feats.Case === 'Acc' && TIME_NOUN.test(String(await gloss(o))))))).some(Boolean) || isPassive(w)
          // (an argument in the accusative is an object; one in another case only of a verb that governs that case:
          // humi iacebat, he was lying on the ground, has none)
          || kids(w, 'obl:arg').some((o) => o.feats.Case === 'Acc' && !PLACE_FORMS[plain(o.form).toLowerCase()])
          || ((CASE_OBJECT_VERBS.has(lemma(w)) || GENITIVE_OBJECT_VERBS.has(lemma(w))) && kids(w, 'obl').some((o) => !kids(o, 'case').length && notPlace(o))),
        // (an object in the dative, ablative or genitive the verb governs: English must say the verb with an object)
        caseObject: (CASE_OBJECT_VERBS.has(lemma(w)) || GENITIVE_OBJECT_VERBS.has(lemma(w))) && kids(w, 'obl').some((o) => !kids(o, 'case').length && notPlace(o)),
        makeOrDo: kids(w, 'obj').some((o) => ['NOUN', 'PROPN'].includes(o.upos)) ? 'make' : kids(w, 'obj').length ? 'do' : null,
        // (the bare cases the verb has: a verb whose meaning needs one it lacks is used absolutely, studebat, he studied)
        // (an ablative the dictionary also reads as a dative, by a verb whose senses Wiktionary marks for the dative and
        // never the ablative, is the dative: litteris studet, he dedicates himself to literature)
        cases: [...new Set(await Promise.all(kids(w, 'obl', 'obl:arg', 'iobj', 'obj', 'nmod').filter((o) => !kids(o, 'case').length && notPlace(o) && o.feats.Case).map(async (o) => {
          const marks = (CONSTRUCTIONS[lemma(w).replace(/j/g, 'i')] ?? []).map(([m]) => m).join('');
          return o.feats.Case === 'Abl' && marks.includes('D') && !marks.includes('A') && await deps.canBe?.(o, 'dative') ? 'Dat' : o.feats.Case;
        })))],
        // (a predicate of making or naming: consul creatus est, he was elected consul)
        predicate: Boolean(predicateOf(w)),
        // (a genitive of the charge: accused of treason)
        charge: CHARGE_VERBS.has(lemma(w)) && kids(w, 'nmod', 'obl').some((o) => o.feats.Case === 'Gen'),
        passive: isPassive(w),
        // (a verb's object noun, where it has one: petivit furem, a person, is never "begged for")
        objectNoun: ['VERB', 'AUX'].includes(w.upos) && kids(w, 'obj').some((o) => o.upos === 'NOUN') ? String(await gloss(kids(w, 'obj').find((o) => o.upos === 'NOUN'))).split(' ').pop() : null,
        // (the noun an adjective is said of: magna voce, loud, the meaning said of a sound)
        modifies: w.upos === 'ADJ' && w.deprel === 'amod' && wordById.get(w.head)?.upos === 'NOUN' ? String(await gloss(wordById.get(w.head))).split(' ').pop() : null,
        complement: w.upos === 'ADJ' && kids(w, 'obl', 'nmod').some((x) => ['Abl', 'Gen'].includes(x.feats.Case) && !kids(x, 'case').length),
      };
      glosses.set(w.id, (await deps.gloss(w, context)) ?? plain(w.form));
    }
    return glosses.get(w.id);
  };
  const isGerundive = (w) => w.feats.VerbForm === 'Gdv' || (w.feats.VerbForm === 'Part' && w.feats.Aspect === 'Prosp' && w.feats.Voice === 'Pass');
  const isPassive = (w) => Boolean(w) && ((w.feats.Voice === 'Pass' && !deps.deponent?.(w)) || kids(w, 'aux:pass').length > 0);
  // (a name in a bare case is a town's, a place, unless it is a person's: one of the course's people, or a name no town
  // has in the singular dative: Afro non credebant, they did not trust Afer; Romae habitat is a place)
  const notPlace = (o) => o.upos !== 'PROPN' || Boolean(COURSE_NAMES[nameKey(o.form)])
    || (!PLACE_FORMS[plain(o.form).toLowerCase()] && o.feats.Case === 'Dat' && o.feats.Number !== 'Plur');
  const joinWord = (c) => { const cc = kids(c, 'cc')[0]; return cc ? ` ${CONJUNCTIONS[lemma(cc)] ?? 'and'} ` : ', '; };

  /** The English verb phrase for a verb in its sentence, as words: [auxiliary..., main]. */
  async function verbPhrase(w, { subjectPerson = 3, subjectNumber = 'Sing', negated = false, question = false, passive = null, meaning = null } = {}) {
    const f = w.feats;
    const raw = meaning ?? ((lemma(w) === 'sum' || w.deprel === 'cop') ? 'be' : String(await gloss(w)).replace(/^to /, ''));
    // a meaning can be a phrase ("be in charge of", "take care of"): its first word is the verb
    const [head, ...rest] = raw.split(' ');
    // (oneself in a meaning is the subject's own: dedicate oneself to, he dedicates himself to)
    const self = { 1: { Sing: 'myself', Plur: 'ourselves' }, 2: { Sing: 'yourself', Plur: 'yourselves' }, 3: { Sing: 'himself', Plur: 'themselves' } }[subjectPerson]?.[subjectNumber === 'Plur' ? 'Plur' : 'Sing'] ?? 'himself';
    const tail = rest.length ? ` ${rest.join(' ').replace(/\boneself\b/, self)}` : '';
    const isBe = head === 'be';
    const forms = isBe ? BE : await deps.verbForms(head);
    const sing3 = subjectPerson === 3 && subjectNumber === 'Sing';
    let tense = f.Tense ?? 'Pres';
    let perfect = f.Aspect === 'Perf';
    // a verb with only perfect forms means the present (odi, I hate; memini, I remember)
    if ((perfect || tense === 'Pqp') && deps.perfectIsPresent?.(w)) {
      perfect = false;
      tense = tense === 'Pqp' ? 'Past' : tense === 'Past' ? 'Pres' : tense;
    }
    const voicePass = passive ?? (f.Voice === 'Pass' && !deps.deponent?.(w));
    const beNow = subjectPerson === 1 && subjectNumber === 'Sing' ? 'am' : sing3 ? 'is' : 'are';
    const beThen = (subjectPerson === 1 || subjectPerson === 3) && subjectNumber === 'Sing' ? 'was' : 'were';

    if (f.VerbForm === 'Inf') {
      if (voicePass) return ['to be', `${forms.participle}${tail}`];
      if (perfect || tense === 'Past') return ['to have', `${forms.participle}${tail}`];
      return [`to ${head}${tail}`];
    }
    if (f.Mood === 'Imp') return [negated ? "don't" : null, `${head}${tail}`].filter(Boolean);
    if (f.VerbForm === 'Part') {
      if (perfect || tense === 'Past') return [`${forms.participle}${tail}`];
      if (f.Aspect === 'Prosp' && f.Voice !== 'Pass') return [`about to ${head}${tail}`];
      return [`${forms.ing}${tail}`];
    }
    if (f.VerbForm === 'Ger' || f.VerbForm === 'Gdv' || f.VerbForm === 'Sup') return [`${forms.ing}${tail}`];

    if (isBe && !voicePass) {
      const be = tense === 'Fut' ? (perfect ? 'will have been' : 'will be') : tense === 'Pqp' ? 'had been' : tense === 'Past' ? beThen : beNow;
      const [first, ...more] = (negated ? negate(be) : be).split(' ');
      const restWords = [...more, ...rest].join(' ');
      return restWords ? [first, restWords] : [first];
    }
    if (voicePass) {
      const aux = tense === 'Fut' ? 'will be' : tense === 'Pqp' ? 'had been' : (tense === 'Past' || perfect) ? beThen : beNow;
      return [negated ? negate(aux) : aux, `${forms.participle}${tail}`];
    }
    if (f.Progressive && tense === 'Pres' && !perfect && !negated && !question) return [beNow, `${forms.ing}${tail}`];
    if (tense === 'Fut') return [negated ? 'will not' : 'will', perfect ? `have ${forms.participle}${tail}` : `${head}${tail}`];
    if (tense === 'Pqp') return [negated ? 'had not' : 'had', `${forms.participle}${tail}`];
    if (tense === 'Past') {
      // the imperfect is an action going on: laborabat, he was working
      if (!perfect && f.Mood !== 'Sub' && !STATIVE.has(lemma(w)) && !/sum$/.test(lemma(w)) && head !== 'be') return [negated ? negate(beThen) : beThen, `${forms.ing}${tail}`];
      if (negated || question) return [negated ? "didn't" : 'did', `${head}${tail}`];
      return [`${forms.past}${tail}`];
    }
    if (negated || question) return [negated ? (sing3 ? "doesn't" : "don't") : (sing3 ? 'does' : 'do'), `${head}${tail}`];
    return [`${sing3 ? forms.third : head}${tail}`];
  }

  /** An adjective with its adverbs, in its degree: clarius, brighter. */
  async function adjective(a) {
    // a participle as an adjective is said as one: currentem, running; vulneratum, wounded
    // (one the dictionary lists as an adjective under its own form says that adjective: fessus, tired; iratus, angry)
    // (a perfect participle only: a present one says what is going on, currentem, running, never current)
    const asAdjective = a.feats.VerbForm === 'Part' && !isGerundive(a) && (a.feats.Aspect === 'Perf' || a.feats.Tense === 'Past') && !kids(a, 'obj', 'obl', 'iobj', 'advmod').length ? await deps.participleAdjective?.(a) : null;
    if (asAdjective) return asAdjective;
    if (a.feats.VerbForm === 'Part' && !isGerundive(a)) {
      const forms = await deps.verbForms(String(await gloss(a)).replace(/^to /, '').split(' ')[0]);
      const said = a.feats.Aspect === 'Perf' || a.feats.Tense === 'Past' ? (deps.deponent?.(a) ? `having ${forms.participle}` : forms.participle) : forms.ing;
      const own = [await objectsOf(a)];
      for (const o of phrasesOf(a)) own.push(await obliquePhrase(o, a));
      return [said, ...own].filter(Boolean).join(' ');
    }
    if (/^\p{Lu}/u.test(a.form) && /(?:ius|ia|ium|io|iam|iae|iis|ios|ias)$/i.test(plain(a.form)) && (a.upos === 'PROPN' || !(await deps.nounSense?.(a)))) {
      const stem = plain(a.form).replace(/(?:ius|ia|ium|io|iam|iae|iis|ios|ias)$/i, '');
      if (a.upos === 'PROPN' || /^\p{Lu}/u.test(String(await gloss(a)))) return `${stem}ian`;
    }
    let g = await gloss(a);
    // (said of the subject after the verb, a meaning English says only there: femina sola erat, the woman was alone)
    if (a.deprel === 'xcomp' && deps.predicativeSense) g = (await deps.predicativeSense(a)) ?? g;
    if (a.feats.Degree === 'Cmp' && deps.adjectiveForms) g = (await deps.adjectiveForms(g)).comparative;
    else if ((a.feats.Degree === 'Sup' || a.feats.Degree === 'Abs') && deps.adjectiveForms) {
      // (a superlative said of its subject, compared with nothing, is "very": leo ferocissimus erat, the lion was very
      // fierce; Allen and Greenough 291. With a group it is the most: fortissimus omnium, the bravest of all)
      const predicate = kids(a, 'cop').length > 0 || ['xcomp'].includes(a.deprel.split(':')[0]);
      const compared = kids(a, 'nmod', 'obl').some((x) => x.feats.Case === 'Gen' || kids(x, 'case').some((c) => ['ex', 'e', 'de', 'inter'].includes(lemma(c))));
      g = predicate && !compared ? `very ${g}` : `${predicate ? 'the ' : ''}${(await deps.adjectiveForms(g)).superlative}`;
    }
    const mods = [];
    for (const m of kids(a, 'advmod')) mods.push(ADVERBS[lemma(m)] ?? await gloss(m));
    return [...mods, g].join(' ');
  }

  /** What an adjective governs: cupidus gloriae, eager for glory; dignus laude, worthy of praise. */
  async function adjectiveArgs(a) {
    const out = [];
    // (the genitive with the preposition English gives the adjective: cupidus gloriae, eager for glory; else of)
    const prep = deps.adjectivePreposition?.(String(await gloss(a)).split(' ').pop()) ?? 'of';
    // (omnium alone, of everyone, is "of all": fortissimus omnium, the bravest of all)
    for (const g of kids(a, 'nmod')) out.push(`${g.feats.Case === 'Gen' && !kids(g, 'case').length ? prep : 'of'} ${lemma(g) === 'omnis' && !kids(g).length ? 'all' : await nounPhrase(g)}`);
    for (const o of kids(a, 'obl:arg')) out.push(await obliquePhrase(o, a));
    return out.join(' ');
  }

  /** A noun phrase: determiner or article, adjectives, the noun, then its genitive and relative clause. */
  async function nounPhrase(w, role = 'other') {
    if (w.upos === 'PRON' || w.upos === 'DET') {
      const all = kids(w, 'det', 'amod').some((d) => lemma(d) === 'omnis') ? 'all ' : '';
      const adjs = [];
      for (const a of kids(w, 'amod')) if (lemma(a) !== 'omnis') adjs.push(await adjective(a));
      // a genitive of the whole after nothing, something, what (nihil humani, aliquid novi): an adjective after it, in
      // English (nothing human, something new); a noun's genitive is of (nemo nostrum: none of us)
      const after = [];
      for (const g of kids(w, 'nmod')) {
        if (g.feats.Case === 'Gen' && (g.upos === 'ADJ' || (g.upos === 'DET' && !g.feats.PronType))) after.push(await adjective(g));
        else after.push(`of ${await nounPhrase(g)}`);
      }
      // a possessive in the plural standing alone is its people (nostris: our men; suos: his men)
      if (w.upos === 'DET' && PLURAL_DETERMINERS[lemma(w)] && ['meus', 'tuus', 'suus', 'noster', 'vester'].includes(lemma(w)) && w.feats.Number === 'Plur' && !adjs.length) {
        return `${PLURAL_DETERMINERS[lemma(w)]} ${w.feats.Gender === 'Neut' ? 'things' : 'men'}`;
      }
      return [all + adjs.join(' '), pronoun(w, role), ...after].filter(Boolean).join(' ').trim();
    }
    if (w.upos === 'PROPN') {
      // a name with its adjectives before it (pius Aeneas: dutiful Aeneas)
      // (omnis or totus with a name is all of it: omnis Gallia, all Gaul)
      const adjs = [];
      for (const d of kids(w, 'det', 'amod')) if (['omnis', 'totus', 'cunctus', 'universus'].includes(lemma(d))) adjs.push('all');
      for (const a of kids(w, 'amod')) if (!['omnis', 'totus', 'cunctus', 'universus'].includes(lemma(a))) adjs.push(await adjective(a));
      for (const r of kids(w, 'acl').filter((x) => x.feats.VerbForm === 'Part' && !isGerundive(x) && !kids(x).some((y) => y.deprel !== 'punct') && !deps.deponent?.(x))) {
        const forms = await deps.verbForms(String(await gloss(r)).replace(/^to /, '').split(' ')[0]);
        adjs.push(r.feats.Aspect === 'Perf' || r.feats.Tense === 'Past' ? forms.participle : forms.ing);
      }
      // (a name in the plural is a people, said with the: Britannos regebat, he ruled the Britons)
      // (a town's plural name is a place, never a people: Athenis, at Athens; Athenas venit, to Athens)
      const placeUse = !['nsubj', 'nsubj:pass', 'obj', 'iobj'].includes(w.deprel) || (MOTION_VERBS_TO.has(lemma(wordById.get(w.head) ?? w)) && w.feats.Case === 'Acc');
      const peopleName = w.feats.Number === 'Plur' && !adjs.length && !['vocative', 'bare'].includes(role) && !placeUse && /s$/.test(String(await gloss(w)));
      return [peopleName ? 'the' : null, ...adjs, await gloss(w), ...await modifiersAfter(w)].filter(Boolean).join(' ');
    }
    if (w.upos === 'VERB' || w.upos === 'AUX') {
      // a verbal noun (a gerund, an infinitive, a participle standing for a noun) has no subject of its own
      if (['Ger', 'Gdv', 'Inf', 'Part', 'Sup'].includes(w.feats.VerbForm)) {
        const phrase = (await verbPhrase(w, {})).join(' ');
        const objects = await objectsOf(w);
        const phrases = [];
        for (const o of phrasesOf(w)) phrases.push(await obliquePhrase(o, w));
        // a participle for a person: audentes, the daring; dona ferentes, those bringing gifts
        // a perfect participle alone for a person: vulneratus, the wounded man; vulnerati, the wounded
        if (w.feats.VerbForm === 'Part' && role !== 'other' && (w.feats.Aspect === 'Perf' || w.feats.Tense === 'Past') && !objects && !phrases.length && !deps.deponent?.(w)) {
          const said = phrase.split(' ').pop();
          return w.feats.Number === 'Plur' ? `the ${said}` : w.feats.Gender === 'Fem' ? `the ${said} woman` : w.feats.Gender === 'Neut' ? `what was ${said}` : `the ${said} man`;
        }
        if (w.feats.VerbForm === 'Part' && role !== 'other' && w.feats.Aspect !== 'Perf') {
          const asAdjective = !objects && !phrases.length ? await deps.participleAdjective?.(w) : null;
          return [objects ? 'those' : 'the', asAdjective ?? phrase, objects, ...phrases].filter(Boolean).join(' ');
        }
        return [phrase, objects, ...phrases].filter(Boolean).join(' ');
      }
      return clause(w, { embedded: true });
    }
    // (plus, minus with a genitive of the whole: plus pecuniae, more money; minus laboris, less work)
    const QUANTITY = { plus: 'more', amplius: 'more', minus: 'less', plurimum: 'most', multum: 'more' };
    const whole = kids(w, 'nmod').find((g) => g.feats.Case === 'Gen' && ['NOUN', 'PROPN'].includes(g.upos));
    if (whole && QUANTITY[lemma(w)] && (lemma(w) !== 'multum' || w.feats.Degree === 'Cmp')) return `${QUANTITY[lemma(w)]} ${(await nounPhrase(whole, 'bare')).replace(/^the /, '')}`;
    if (w.upos === 'ADV') return ADVERBS[lemma(w)] ?? await gloss(w);
    if (w.upos === 'NUM') return CARDINALS[lemma(w)] ?? numberWord(await gloss(w));
    const number = w.feats.Number ?? 'Sing';
    let noun;
    let common = w.upos === 'NOUN';
    if (w.upos === 'ADJ') {
      // an adjective standing for a noun: Romani, the Romans; omnia, everything; mortalia, mortal things
      const asNoun = await deps.nounSense?.(w);
      if (asNoun) {
        noun = number === 'Plur' && !/s$/.test(asNoun) && !deps.pluralSense?.(w) ? await deps.pluralOf(asNoun) : asNoun;
        common = true;
        // a neuter adjective's noun in the plural is general (per aspera: through difficulties)
        if (number === 'Plur' && w.feats.Gender === 'Neut' && !kids(w, 'det', 'amod').length) return [noun, ...await modifiersAfter(w)].join(' ');
      }
      else if (lemma(w) === 'omnis') return number === 'Plur' && w.feats.Gender !== 'Neut' ? 'everyone' : 'everything';
      else if (lemma(w) === 'multus' && number === 'Plur') return w.feats.Gender === 'Neut' ? 'many things' : 'many people';
      else {
        const adj = await adjective(w);
        if (number === 'Plur' && w.feats.Gender === 'Neut') return `${adj} things`;
        // (a people's adjective in the plural is the people, a noun with its own words: Pompeiani, the Pompeians; multi
        // Pompeiani, many Pompeians)
        if (number === 'Plur' && /^\p{Lu}/u.test(adj) && !/\s/.test(adj)) {
          noun = await deps.pluralOf(adj);
          common = true;
        } else return `the ${adj}`;
      }
    } else {
      noun = await gloss(w);
      // a sense the dictionary gives for the plural (castra, camp (pl.); litterae, (pl.) letter) is said as it gives it
      // (a gloss in -s is plural already, but not one in -us, -is, -ss: denarius, denarii)
      if (number === 'Plur' && (!/s$/.test(noun) || /(?:us|is|ss|as)$/.test(noun)) && !deps.pluralSense?.(w)) noun = await deps.pluralOf(noun);
    }
    const dets = [];
    for (const d of kids(w, 'det')) {
      const l = lemma(d);
      if (l === 'suus') { dets.push(ownerOf(w)); continue; }
      dets.push(number === 'Plur' ? (PLURAL_DETERMINERS[l] ?? DETERMINERS[l] ?? await gloss(d)) : (DETERMINERS[l] ?? await gloss(d)));
    }
    const nums = [];
    for (const n of kids(w, 'nummod')) nums.push(CARDINALS[lemma(n)] ?? numberWord(await gloss(n)));
    const adjs = [];
    // (a participle with words of its own follows its noun: epistulam a rege scriptam, the letter written by the king)
    const trailing = [];
    for (const a of kids(w, 'amod')) {
      if (a.feats.VerbForm === 'Part' && role === 'absolute') continue;
      if (lemma(a) === 'suus' && !dets.length) { dets.push(ownerOf(w)); continue; }
      if (DETERMINERS[lemma(a)] && !dets.length) { dets.push(number === 'Plur' ? (PLURAL_DETERMINERS[lemma(a)] ?? DETERMINERS[lemma(a)]) : DETERMINERS[lemma(a)]); continue; }
      if (a.feats.VerbForm === 'Part' && !isGerundive(a) && kids(a).some((x) => ['obj', 'obl', 'iobj', 'advmod'].includes(x.deprel.split(':')[0]))) { trailing.push(await adjective(a)); continue; }
      adjs.push(await adjective(a));
    }
    // a participle with no words of its own stands before its noun, as an adjective (the wounded prisoner)
    const bareParticiples = kids(w, 'acl').filter((r) => r.feats.VerbForm === 'Part' && !isGerundive(r) && !kids(r).some((x) => x.deprel !== 'punct') && !deps.deponent?.(r));
    for (const r of bareParticiples) {
      const forms = await deps.verbForms(String(await gloss(r)).replace(/^to /, '').split(' ')[0]);
      adjs.push(r.feats.Aspect === 'Perf' || r.feats.Tense === 'Past' ? forms.participle : forms.ing);
    }
    const out = [...dets, ...nums, ...adjs, noun];
    // an article where English wants one: a common noun with nothing else to determine it
    // (not before a noun English counts as a mass, sine metu: without fear)
    if (!dets.length && !nums.length && common) {
      const mass = number === 'Sing' && role !== 'place' && await deps.uncountable?.(noun);
      // a plural object or topic with nothing restricting it (no adjective, genitive or clause) is general in English and
      // takes no article: I sing of arms; he bought books. A singular one, or a restricted one, is particular: the man
      // (but a deed done, in the perfect, is done to particular ones: dux milites in castra duxit, the leader led the
      // soldiers into the camp; and a people is particular, the Britons)
      // (an infinitive's object takes the tense of the verb it completes: servos punire voluit, to punish the slaves)
      const near = wordById.get(w.head);
      const governor = near?.feats.VerbForm === 'Inf' && wordById.get(near.head) ? wordById.get(near.head) : near;
      const deed = (['Past', 'Pqp'].includes(governor?.feats.Tense) && governor?.feats.Aspect === 'Perf') || (governor?.feats.VerbForm === 'Part' && (governor.feats.Aspect === 'Perf' || governor.feats.Tense === 'Past'));
      const people = /^\p{Lu}/u.test(noun);
      const general = number === 'Plur' && ['object', 'topic'].includes(role) && !GENERAL_OFF && !adjs.length && !trailing.length && !kids(w, 'nmod', 'acl').length && !deed && !people;
      // (what one has is new to the telling: Salvius villam magnam habebat, Salvius had a large house)
      const had = role === 'object' && number === 'Sing' && near && ['VERB', 'AUX'].includes(near.upos) && String(await gloss(near)).replace(/^to /, '') === 'have';
      // (a superlative before the noun makes it the one: cibum optimum, the best food; maxima urbs, the greatest city)
      const superlative = kids(w, 'amod').some((a) => ['Sup', 'Abs'].includes(a.feats.Degree)) && adjs.length > 0;
      if (role === 'vocative') { /* O Fortune; Marce: no article for the one spoken to */ }
      else if (superlative && role !== 'bare') out.unshift('the');
      else if (had && !mass) out.unshift(article(out[0]));
      else if (role === 'predicate' && number === 'Sing') { if (!mass) out.unshift(article(out[0])); }
      else if (role !== 'predicate' && !mass && !general && (number === 'Sing' || deps.pluralArticle !== false)) out.unshift('the');
    }
    // (bare: a phrase said without its article, the ablative of respect or a predicate of description)
    if (role === 'bare' && out[0] === 'the') out.shift();
    return [...out, ...trailing, ...await modifiersAfter(w, role)].join(' ');
  }

  async function modifiersAfter(w, role = 'other') {
    const out = [];
    // (ex in a noun's phrase is where it comes from: deus ex machina, the god from the machine)
    // (an ablative with its adjective is a description: vir magna virtute, a man of great courage)
    for (const g of kids(w, 'nmod')) {
      if (kids(g, 'case').length) out.push((await obliquePhrase(g)).replace(/^out of /, 'from '));
      else if (g.feats.Case === 'Abl' && kids(g, 'amod').length) out.push(`of ${(await nounPhrase(g)).replace(/^the /, '')}`);
      else out.push(`of ${await nounPhrase(g)}`);
    }
    for (const r of kids(w, 'acl')) {
      if (r.feats.VerbForm === 'Part' && !isGerundive(r) && !kids(r).some((x) => x.deprel !== 'punct') && !deps.deponent?.(r)) continue;
      // a participle (or gerundive) beside its noun is a participle phrase (urbs capta: the city captured; pax petenda:
      // peace to be sought), never a clause; a relative clause (acl:relcl) is one
      if (['Part', 'Gdv'].includes(r.feats.VerbForm) || isGerundive(r)) {
        const forms = await deps.verbForms(String(await gloss(r)).replace(/^to /, '').split(' ')[0]);
        const phrase = isGerundive(r) ? `to be ${forms.participle}` : r.feats.Aspect === 'Perf' || r.feats.Tense === 'Past' ? forms.participle : forms.ing;
        const objects = await objectsOf(r);
        const phrases = [];
        for (const o of phrasesOf(r)) phrases.push(await obliquePhrase(o, r));
        out.push([phrase, objects, ...phrases].filter(Boolean).join(' '));
      } else out.push(await clause(r, { embedded: true, relative: true }));
    }
    for (const p of kids(w, 'appos')) if (!predicates.has(p.id)) out.push(`, ${await nounPhrase(p)},`);
    let text = out.join(' ');
    // joined nouns (a verb joined to a noun is a clause of its own, said by the clause)
    // (a list written without conjunctions is said with "and" before its last: lingua, institutis, legibus: language,
    // customs and laws; its members take the article the first takes, none after a bare first)
    const joined = kids(w, 'conj').filter((c) => !((c.upos === 'VERB' || c.upos === 'AUX') && !['Part', 'Inf', 'Ger'].includes(c.feats.VerbForm)));
    for (const [k, c] of joined.entries()) {
      const asyndeton = !kids(c, 'cc').length;
      const joiner = asyndeton ? (k === joined.length - 1 ? ' and ' : ', ') : joinWord(c);
      text += `${joiner}${await nounPhrase(c, role === 'bare' ? 'bare' : 'other')}`;
    }
    return text ? [text] : [];
  }

  function pronoun(w, role) {
    const l = lemma(w);
    const f = w.feats;
    const form = plain(w.form).toLowerCase();
    const person = Number(f.Person) || ({ ego: 1, nos: 1, tu: 2, vos: 2 }[l] ?? 3);
    const number = f.Number ?? ({ nos: 'Plur', vos: 'Plur' }[l] ?? 'Sing');
    const kase = role === 'subject' ? 'nom' : 'acc';
    if (form === 'quid' || form === 'quod' && role !== 'subject') return 'what';
    if (['ego', 'tu', 'nos', 'vos', 'is', 'ille', 'ipse', 'iste'].includes(l) || (f.PronType === 'Prs' && !f.Poss)) {
      const table = PERSONAL[person];
      const cell = person === 3 && number === 'Sing' ? (f.Gender === 'Fem' ? table.Fem : f.Gender === 'Neut' ? table.Neut : table.Sing) : table[number];
      return cell?.[kase] ?? PRONOUNS[l] ?? w.form;
    }
    if ((l === 'se' || l === 'sui') && (role === 'subject' || reportedSubjects.has(w.id))) return number === 'Plur' ? 'they' : (f.Gender === 'Fem' ? 'she' : 'he');
    if (l === 'se' || l === 'sui') return number === 'Plur' ? 'themselves' : (f.Gender === 'Fem' ? 'herself' : 'himself');
    if (l === 'quis') return f.Gender === 'Neut' ? 'what' : 'who';
    if (l === 'qui') return f.Gender === 'Neut' ? 'which' : 'who';
    if (l === 'hic' || l === 'iste' || l === 'ille') return number === 'Plur' ? (f.Gender === 'Neut' ? 'these things' : 'these') : 'this';
    if (l === 'omnis') return number === 'Plur' && f.Gender !== 'Neut' ? 'everyone' : 'everything';
    if (l === 'nihil' || l === 'nil') return 'nothing';
    return PRONOUNS[l] ?? DETERMINERS[l] ?? w.form;
  }

  /** The ablative absolute: urbe capta, when the city had been captured. */
  async function absolute(subject, participle, mainPast) {
    const np = subject ? await nounPhrase(subject, 'absolute') : '';
    const forms = await deps.verbForms(String(await gloss(participle)).replace(/^to /, '').split(' ')[0]);
    const plural = subject?.feats.Number === 'Plur';
    if (participle.feats.Aspect === 'Perf' || participle.feats.Tense === 'Past') {
      if (deps.deponent?.(participle)) return `when ${np} had ${forms.participle}`.replace(/\s+/g, ' ');
      return `when ${np} ${mainPast ? 'had' : (plural ? 'have' : 'has')} been ${forms.participle}`.replace(/\s+/g, ' ');
    }
    return `while ${np} ${mainPast ? (plural ? 'were' : 'was') : (plural ? 'are' : 'is')} ${forms.ing}`.replace(/\s+/g, ' ');
  }

  /** A phrase hanging on a verb (or adjective) by case or preposition: "in the garden", "with a sword", "at Rome". */
  async function obliquePhrase(o, head = null) {
    const c = kids(o, 'case')[0];
    const kase = o.feats.Case;
    // ad with a gerund is purpose: ad volandum, to fly
    if (c && lemma(c) === 'ad' && ['Ger', 'Gdv'].includes(o.feats.VerbForm)) return `to ${String(await gloss(o)).replace(/^to /, '')}`;
    // an ablative absolute written as a noun with its participle
    const part = kids(o, 'amod').find((a) => a.feats.VerbForm === 'Part');
    if (!c && kase === 'Abl' && part && head && !isPassive(head)) return absolute(o, part, ['Past', 'Pqp'].includes(head.feats.Tense));
    // causa or gratia after a gerund or gerundive is purpose: pacis petendae causa, to seek peace
    // (the construction is read wherever its two genitives hang under causa: the parsers attach them differently)
    if (!c && ['causa', 'gratia'].includes(lemma(o))) {
      const genitives = kids(o, 'nmod');
      const nested = genitives.flatMap((x) => kids(x, 'amod', 'acl', 'nmod'));
      const pool = [...genitives, ...nested];
      const gerundiveWord = pool.find((x) => isGerundive(x) || ['Ger', 'Gdv'].includes(x.feats.VerbForm));
      const nounWord = pool.find((x) => x !== gerundiveWord && ['NOUN', 'PROPN', 'PRON'].includes(x.upos));
      const g = nounWord ?? gerundiveWord;
      const gerundive = gerundiveWord;
      if (gerundive) {
        const verb = String(await gloss(gerundive)).replace(/^to /, '');
        const thing = !nounWord ? '' : (await nounPhrase({ ...nounWord, id: -nounWord.id }, 'object')).trim().replace(/^the /, '') || await gloss(nounWord);
        return `to ${verb}${thing ? ` ${thing}` : ''}`;
      }
    }
    const place = PLACE_FORMS[plain(o.form).toLowerCase()];
    if (!c && place && !kids(o, 'amod').length && !kids(o, 'det').length) return place;
    // (a place after a preposition of place is a place, counted: ex silva venit, he came out of the wood, never "out of
    // wood", the stuff)
    const placeRole = c && ['ex', 'e', 'ad', 'per', 'trans', 'sub', 'circum', 'prope', 'ante'].includes(lemma(c)) && o.upos === 'NOUN';
    // (the bare case a verb governs is its object, said as one: litteris studet, he dedicates himself to letters)
    const np = await nounPhrase(o, placeRole ? 'place' : !c && head && CASE_OBJECT_VERBS.has(lemma(head)) && ['Dat', 'Abl', 'Gen'].includes(kase) ? 'object' : 'oblique');
    if (c) {
      const l = lemma(c);
      if (['a', 'ab', 'abs'].includes(l) && isPassive(head)) return `by ${np}`;
      // inter se is one another (inter se differunt: they differ from one another; inter se pugnant: with one another)
      if (l === 'inter' && ['se', 'sui', 'nos', 'vos'].includes(lemma(o))) return head && ['differo', 'discrepo', 'dissentio', 'distinguo'].includes(lemma(head)) ? 'from one another' : 'with one another';
      let prep = PREPOSITIONS_BY_CASE[l]?.[kase] ?? PREPOSITIONS[l] ?? await gloss(c);
      // (in: the place preposition English uses with this noun, counted in its treebanks: on the island, in the garden)
      if (l === 'in' && ['Acc', 'Abl'].includes(kase)) prep = deps.placePreposition?.(String(await gloss(o)).split(' ').pop(), kase === 'Acc') ?? prep;
      // (to, after a verb English never says with it: ad villam advenerunt, they arrived at the house)
      if (l === 'ad' && kase === 'Acc' && head && ['VERB', 'AUX'].includes(head.upos)) prep = deps.goalPreposition?.(String(await gloss(head)).replace(/^to /, '').split(' ')[0]) ?? prep;
      // (into, after a verb whose English is a going into and has no other object, is that verb's object: in urbem
      // ingressus, having entered the city)
      if (l === 'in' && kase === 'Acc' && head && !kids(head, 'obj').length && await deps.goesInto?.(String(await gloss(head)).replace(/^to /, '').split(' ')[0])) return np;
      return `${prep} ${np}`;
    }
    if (o.upos === 'ADV' || o.deprel.includes('tmod')) return np;
    // a town's name before the verb's own case: Athenis studebat, he was studying at Athens
    if (o.upos === 'PROPN' && !c) {
      if (kase === 'Acc') return `to ${np}`;
      if (kase === 'Loc' || kase === 'Gen' || (['Abl', 'Dat'].includes(kase) && o.feats.Number === 'Plur')) return `at ${np}`;
    }
    const bare = np.replace(/^the /, '');
    if (head && PRICE_VERBS.has(lemma(head)) && ['Abl', 'Dat'].includes(kase)) return `for ${bare}`;
    // (the dative of purpose beside a place or time chosen or named, A&G 382.2: locum castris delegit, he chose a place
    // for a camp; diem colloquio dixit, a day for the meeting)
    if (head && ['Dat', 'Abl'].includes(kase) && kids(head, 'obj').some((x) => ['locus', 'dies', 'tempus', 'hora'].includes(lemma(x))) && await deps.canBe?.(o, 'dative')) return `for ${o.feats.Number === 'Plur' && !deps.pluralSense?.(o) ? bare : `${article(bare)} ${bare}`}`;
    if (head && DATIVE_SEPARATION_VERBS.has(lemma(head)) && ['Dat', 'Abl'].includes(kase)) return `from ${np}`;
    if (head && ORIGIN_VERBS.has(lemma(head)) && kase === 'Abl') return `of ${bare}`;
    if (head && RESPECT_VERBS.has(lemma(head)) && kase === 'Abl') return `in ${await nounPhrase(o, 'bare')}`;
    // (what a verb of separation frees from comes before a feeling's cause: metu liberavit, freed from fear)
    if (head && SEPARATION_VERBS.has(lemma(head)) && kase === 'Abl' && !TIME_NOUN.test(String(await gloss(o)))) return `from ${bare}`;
    if (kase === 'Abl' && CAUSE_NOUNS.has(lemma(o))) return `out of ${bare}`;
    if (head && CASE_OBJECT_VERBS.has(lemma(head)) && (kase === 'Abl' || kase === 'Dat')) return np;
    // the ablative of separation (urbem metu liberavit: he freed the city from fear), never a time (prima luce discesserunt)
    if (head && SEPARATION_VERBS.has(lemma(head)) && kase === 'Abl' && !TIME_NOUN.test(String(await gloss(o)))) return `from ${np.replace(/^the /, '')}`;
    // the ablative of the way by which (Allen and Greenough 429a): via Appia iter fecit, he travelled by the Appian Way
    if (kase === 'Abl' && ROUTE_NOUNS.has(lemma(o))) return `by ${np}`;
    if (head && GENITIVE_OBJECT_VERBS.has(lemma(head)) && kase === 'Gen') return np;
    // a town's name: Romae, at Rome; Romam, to Rome; Roma, from Rome
    if (o.upos === 'PROPN') {
      if (kase === 'Acc') return `to ${np}`;
      if (kase === 'Loc' || kase === 'Gen' || (kase === 'Abl' && o.feats.Number === 'Plur')) return `at ${np}`;
      if (kase === 'Abl') return `from ${np}`;
    }
    const noun = String(await gloss(o));
    if (TIME_NOUN.test(noun)) {
      // (post or ante with it, on the noun or on the verb: paucis post diebus, a few days later)
      const which = [...kids(o, 'advmod', 'case'), ...(head ? kids(head, 'advmod') : [])].find((a) => ['post', 'ante'].includes(lemma(a)));
      if (kase === 'Abl' && which) {
        return `${np.replace(/^the /, '').replace(/\b(?:after|behind|afterwards|before)\b\s*/g, '')} ${lemma(which) === 'post' ? 'later' : 'earlier'}`;
      }
      // (on a day, at an hour, in a year; with an ordinal, the: tertia hora, at the third hour; quarto die, on the fourth day)
      if (kase === 'Abl') {
        // (but counted, the time within which: uno die, in one day)
        const counted = kids(o, 'nummod').length > 0 || kids(o, 'amod', 'det').some((x) => x.upos === 'NUM' || CARDINALS[lemma(x)]);
        const prep = /^days?$/.test(noun) && !counted ? 'on' : AT_TIME.test(noun) && !counted ? 'at' : 'in';
        const ordinal = kids(o, 'amod', 'nummod', 'det').length > 0 && /\b(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|[a-z]+tieth|[a-z]+-(?:first|second|third|[a-z]+th))\b/.test(np);
        return `${prep} ${ordinal ? `the ${np.replace(/^the /, '')}` : np.replace(/^the /, '')}`;
      }
      if (kase === 'Acc') return `for ${np.replace(/^the /, '')}`;
    }
    if (head?.upos === 'ADJ') {
      if (kase === 'Abl' && head.feats.Degree === 'Cmp') return `than ${np}`;
      // the ablative an adjective governs, with the preposition English gives the adjective (dignus laude: worthy of
      // praise; liber metu: free of fear), counted in its treebanks
      // (the dative too, but like: similis patri, like his father, similar to his father)
      const englishAdjective = String(await gloss(head)).split(' ').pop();
      const adjectivePrep = ['Abl', 'Gen', 'Dat'].includes(kase) && !['like', 'unlike', 'near'].includes(englishAdjective) ? deps.adjectivePreposition?.(englishAdjective) : null;
      if (adjectivePrep) return `${adjectivePrep} ${np}`;
      if (kase === 'Abl' && ABLATIVE_OF_ADJECTIVES.has(lemma(head))) return `of ${np}`;
      // any other bare ablative on an adjective is its respect (variabilis statu: changeable in state)
      if (kase === 'Abl' && !c && !head.feats.Degree?.match(/Sup/) && !ABLATIVE_WITH_ADJECTIVES.has(lemma(head))) return `in ${np.replace(/^the /, '')}`;
      if (kase === 'Dat' && DATIVE_PLAIN_ADJECTIVES.has(lemma(head))) return np;
    }
    if (kase === 'Dat' && head && isGerundive(head)) return `by ${np}`;
    if (kase === 'Acc') return np;
    const prep = CASE_PREPOSITION[kase];
    // (a bare ablative by a verb is its manner or means, said with "a" where English counts the thing: magna voce
    // clamaverunt, they shouted with a loud voice; gladio vulneratus, wounded with a sword; A&G 409, 412)
    if (kase === 'Abl' && head && ['VERB', 'AUX'].includes(head.upos) && o.upos === 'NOUN' && o.feats.Number !== 'Plur' && /^the /.test(np)
      && !kids(o, 'det', 'nmod', 'acl').length && !(await deps.uncountable?.(String(await gloss(o)).split(' ').pop()))) {
      const bare = np.replace(/^the /, '');
      return `with ${article(bare)} ${bare}`;
    }
    return prep ? `${prep} ${np}` : np;
  }

  /** A whole clause headed by w. A clause is never entered again while it is being built: a parse that points back at it
   * gets the word's meaning instead of an endless loop. */
  const building = new Set();
  // the second noun of a verb of making or naming, said as its predicate (consul creatus est: was elected consul)
  const predicates = new Set();
  const predicateOf = (w) => {
    if (!MAKING_VERBS.has(lemma(w))) return null;
    const holders = [...kids(w, 'nsubj', 'nsubj:pass', 'obj')];
    for (const h of holders) {
      const p = kids(h, 'appos').find((x) => ['NOUN', 'ADJ'].includes(x.upos) && x.feats.Case === h.feats.Case);
      if (p) return p;
    }
    return kids(w, 'xcomp').find((x) => ['NOUN', 'ADJ'].includes(x.upos)) ?? null;
  };
  const reportedSubjects = new Set();
  const reportedSubjectOf = new Map();
  async function clause(w, options = {}) {
    if (building.has(w.id)) return gloss(w);
    building.add(w.id);
    try { return await buildClause(w, options); } finally { building.delete(w.id); }
  }
  async function buildClause(w, { embedded = false, relative = false, reportedBy = null, sharedSubject = false, freeRelative = false } = {}) {
    const all = byHead.get(w.id) ?? [];
    // interest with a genitive or an infinitive and no subject is impersonal (A&G 355): interest omnium recte facere,
    // it is in everyone's interest to act rightly
    if (lemma(w) === 'intersum' && w.feats.VerbForm === 'Fin' && !kids(w, 'nsubj').length && all.some((c) => c.feats.Case === 'Gen' || c.feats.VerbForm === 'Inf')) {
      const what = all.find((c) => c.feats.VerbForm === 'Inf');
      // (whose interest it is, hung on interest or on its infinitive)
      const whose = all.find((c) => c.feats.Case === 'Gen') ?? (what ? kids(what).find((c) => c.feats.Case === 'Gen') : null);
      if (whose) reportedSubjectOf.set(what?.id ?? -1, whose);
      const be = ['Past', 'Pqp'].includes(w.feats.Tense) ? 'was' : w.feats.Tense === 'Fut' ? 'will be' : 'is';
      let doing = '';
      if (what) {
        const manner = [];
        for (const a of [...kids(what, 'advmod'), ...all.filter((c) => c.deprel === 'advmod' && c.id > w.id)]) manner.push(ADVERBS[lemma(a)] ?? await gloss(a));
        doing = [(await verbPhrase(what, {})).join(' '), await objectsOf(what), ...manner].filter(Boolean).join(' ');
      }
      return `it ${be} in ${whose ? `the interest of ${(await nounPhrase(whose, 'object')).replace(/^the /, '')}` : 'the interest'}${doing ? ` ${doing}` : ''}`;
    }
    // reported speech (accusative and infinitive): dicit se non desperare, he says that he does not despair. The
    // infinitive becomes a finite verb in the tense it stands for against the verb of saying.
    if (reportedBy && w.feats.VerbForm === 'Inf') {
      const mainPast = ['Past', 'Pqp'].includes(reportedBy.feats.Tense);
      const tense = w.feats.Aspect === 'Perf' || w.feats.Tense === 'Past' ? (mainPast ? 'Pqp' : 'Past') : w.feats.Tense === 'Fut' ? 'Fut' : (mainPast ? 'Past' : 'Pres');
      // a reported infinitive always has an accusative subject: with none marked, its first accusative is the subject
      // (dicit puellam venire: he says that the girl comes), never its object
      let s = kids(w, 'nsubj')[0];
      if (!s) {
        const acc = kids(w, 'obj').find((o) => o.feats.Case === 'Acc');
        if (acc) { reportedSubjectOf.set(w.id, acc); s = acc; }
      }
      // (a reported present action is going on: dicit puellam venire, that the girl is coming; a state is not)
      w = { ...w, feats: { ...w.feats, VerbForm: 'Fin', Mood: 'Ind', Tense: tense, Aspect: tense === 'Past' && w.feats.Aspect === 'Perf' ? 'Perf' : undefined, Person: s?.feats.Person ?? '3', Number: s?.feats.Number ?? 'Sing', Progressive: tense === 'Pres' && !STATIVE.has(lemma(w)) && lemma(w) !== 'sum' ? '1' : undefined } };
      if (s && ['se', 'sui'].includes(lemma(s))) reportedSubjects.add(s.id);
    }
    // (and a reported predicate with esse: dixit se fessum esse, he said that he was tired; putat patrem in foro esse,
    // that his father is in the forum. Its copula is the infinitive made finite, its accusative the subject)
    let reportedCop = null;
    const infCop = reportedBy && w.feats.VerbForm !== 'Inf' ? kids(w, 'cop').find((c) => c.feats.VerbForm === 'Inf') : null;
    if (infCop) {
      const mainPast = ['Past', 'Pqp'].includes(reportedBy.feats.Tense);
      const tense = infCop.feats.Aspect === 'Perf' || infCop.feats.Tense === 'Past' ? (mainPast ? 'Pqp' : 'Past') : infCop.feats.Tense === 'Fut' ? 'Fut' : (mainPast ? 'Past' : 'Pres');
      const s = kids(w, 'nsubj')[0];
      if (s && ['se', 'sui'].includes(lemma(s))) reportedSubjects.add(s.id);
      reportedCop = { ...infCop, feats: { ...infCop.feats, VerbForm: 'Fin', Mood: 'Ind', Tense: tense, Person: s?.feats.Person ?? '3', Number: s?.feats.Number ?? 'Sing' } };
    }
    const cop = reportedCop ?? kids(w, 'cop')[0];
    const auxPass = kids(w, 'aux:pass')[0] ?? kids(w, 'aux')[0];
    let subj = kids(w, 'nsubj')[0] ?? kids(w, 'csubj')[0] ?? reportedSubjectOf.get(w.id);
    // (a clausal subject with a relative pronoun of its own is a free relative, the subject itself: qui sani sunt, non
    // egent medico, those who are healthy do not need a doctor)
    const freeSubject = subj && subj.deprel.startsWith('csubj') && (byHead.get(subj.id) ?? []).some((x) => ['PRON', 'DET'].includes(x.upos) && /^(?:qui|quae|quod|quem|quam|quos|quas)$/.test(plain(x.form).toLowerCase()));
    const clausalSubject = subj && !freeSubject && subj.deprel.startsWith('csubj') && !['Inf', 'Ger'].includes(subj.feats.VerbForm)
      && (kids(subj, 'mark').length > 0 || kids(subj, 'cop').length > 0 || subj.feats.VerbForm === 'Fin');
    const negated = kids(w, 'advmod:neg').length > 0 || kids(w, 'advmod').some((a) => lemma(a) === 'non');
    const mark = kids(w, 'mark')[0];
    // (the infinitive a modal governs: its phrases and adverbs are said with the clause, sine pecunia nihil emere possum)
    let modalX = null;
    const finite = cop ?? (auxPass && ['Part', 'Gdv'].includes(w.feats.VerbForm) ? auxPass : w);
    const question = !embedded && deps.question;
    const wh = all.find((c) => INTERROGATIVES.has(lemma(c)) && c.deprel !== 'mark');
    const whHead = question && !wh && INTERROGATIVES.has(lemma(w));
    // a relative clause: its pronoun opens it in English, in its role, and of its noun (a person's: who, whom, to whom;
    // a thing's: which): servus qui laborabat, the slave who was working; puer quem vidisti, the boy whom you saw;
    // mercator cui pecuniam dedi, the merchant to whom I gave the money; villa quam aedificavit, the house which he built
    // (any form of qui: quam is also how and than, and a parser may file it so)
    const relForm = (c) => ['qui', 'quis', 'quicumque'].includes(lemma(c)) || /^(?:qui|quae|quod|quem|quam|cuius|cui|quo|qua|quos|quas|quorum|quarum|quibus)$/.test(plain(c.form).toLowerCase());
    const rel = relative ? all.find((c) => relForm(c) && ['PRON', 'DET'].includes(c.upos) && c.deprel !== 'mark') : null;
    let relText = null;
    if (rel) {
      // (a clause with no noun of its own, a free relative: qui sani sunt, those who are healthy; quod dixit, what he said)
      const free = !['NOUN', 'PROPN', 'PRON', 'ADJ', 'DET', 'NUM'].includes(wordById.get(w.head)?.upos) || freeRelative;
      const antecedent = free ? null : wordById.get(w.head);
      const head = antecedent ? String(await gloss(antecedent)).split(/[ -]/).pop() : '';
      const isPerson = !antecedent ? rel.feats.Gender !== 'Neut'
        : antecedent.upos === 'PROPN' || (antecedent.upos === 'PRON' && antecedent.feats.Gender !== 'Neut')
          || (antecedent.upos === 'NOUN' && Boolean(await deps.personNoun?.(head))) || (antecedent.upos === 'ADJ' && antecedent.feats.Gender !== 'Neut');
      const prep = kids(rel, 'case')[0];
      const base = rel.deprel.split(':')[0];
      if (prep) relText = `${PREPOSITIONS_BY_CASE[lemma(prep)]?.[rel.feats.Case] ?? PREPOSITIONS[lemma(prep)] ?? await gloss(prep)} ${isPerson ? 'whom' : 'which'}`;
      else if (base === 'nsubj') relText = isPerson ? 'who' : 'which';
      else if (rel.feats.Case === 'Dat' || base === 'iobj') relText = isPerson ? 'to whom' : 'to which';
      else relText = isPerson ? 'whom' : 'which';
      if (free) relText = !isPerson ? relText.replace(/\bwhich$/, 'what') : `${rel.feats.Number === 'Plur' ? 'those' : 'he'} ${relText}`;
      said.add(rel.id);
    }
    const impersonal = IMPERSONAL[lemma(w)];
    const mainPast = ['Past', 'Pqp'].includes(finite.feats.Tense);
    // with a copula between a name and a common noun, English makes the name the subject, whichever the Latin parse
    // made it (Quintus est filius: Quintus is the son)
    // (not where the noun is made definite by a clause of its own: rex qui Britannos regebat erat Cogidubnus, the king
    // who ruled the Britons was Cogidubnus)
    const nameFirst = cop && subj?.deprel.startsWith('nsubj') && subj.upos === 'NOUN' && w.upos === 'PROPN' && w.feats.Case !== 'Gen' && !kids(subj, 'acl').some((r) => r.deprel === 'acl:relcl' || kids(r).some((x) => ['qui', 'quis'].includes(lemma(x))));
    const madePredicate = predicateOf(w);
    if (madePredicate) predicates.add(madePredicate.id);
    // a copula with a name and a place but no subject: Caecilius est in horto. The name is the subject.
    let predicateIsSubject = false;
    if (cop && !subj && ['NOUN', 'PROPN'].includes(w.upos) && w.feats.Case === 'Nom' && Number(cop.feats.Person || 3) === 3 && (phrasesOf(w).some((o) => kids(o, 'case').length) || kids(w, 'advmod').length)) predicateIsSubject = true;

    // the subject, or the pronoun the verb's person stands for
    let subjectText = null;
    let person = Number(finite.feats.Person) || 3;
    let number = finite.feats.Number ?? 'Sing';
    let experiencer = null;
    if (impersonal) {
      // me paenitet stultitiae: I regret my foolishness
      experiencer = kids(w, 'obj')[0] ?? kids(w, 'obl:arg').find((o) => o.feats.Case === 'Acc');
      if (experiencer) {
        subjectText = await nounPhrase(experiencer, 'subject');
        person = Number(experiencer.feats.Person) || 3;
        number = experiencer.feats.Number ?? 'Sing';
      }
    } else if (predicateIsSubject) {
      subjectText = w.upos === 'PROPN' ? await gloss(w) : await nounPhrase(w, 'subject');
    } else if (subj && subj.deprel.startsWith('csubj') && ['Inf', 'Ger'].includes(subj.feats.VerbForm)) {
      subjectText = 'it';
    } else if (clausalSubject) {
      // a clause as the subject (orandum est ut sit mens sana: it must be prayed that there be a sound mind): it, and the
      // clause after the verb
      subjectText = 'it';
    } else if (nameFirst) {
      subjectText = await nounPhrase(w, 'subject');
    } else if (rel && subj === rel) {
      // (the verb agrees with the pronoun's own person: Pater noster, qui es in caelis, who are in heaven)
      subjectText = relText;
      number = rel.feats.Number ?? wordById.get(w.head)?.feats.Number ?? number;
      person = Number(finite.feats.Person) || person;
    } else if (freeSubject) {
      subjectText = await clause(subj, { embedded: true, relative: true, freeRelative: true });
      const r = (byHead.get(subj.id) ?? []).find((x) => ['PRON', 'DET'].includes(x.upos));
      number = r?.feats.Number ?? number;
      person = 3;
    } else if (subj && subj !== wh) {
      subjectText = await nounPhrase(subj, 'subject');
      if (subj.upos === 'PRON') person = Number(subj.feats.Person) || person;
      number = subj.feats.Number ?? number;
      // (everything, nothing: English says them in the singular, whatever the Latin's number: omnia parata sunt)
      if (/^(?:everything|everyone|everybody|nothing|no one|nobody|each|something|someone)$/.test(subjectText)) number = 'Sing';
      if (kids(subj, 'conj').length) number = 'Plur';
    } else if ((!relative || rel) && !(finite.feats.Mood === 'Imp') && finite.feats.VerbForm !== 'Inf') {
      subjectText = sharedSubject ? null : (PERSONAL[person]?.[number === 'Plur' ? 'Plur' : 'Sing']?.nom ?? 'it');
      // he, she or it, from the predicate adjective's gender
      // (a comparative or third-declension form says no gender: multo altior est, it is much taller)
      const genderless = w.feats.Degree === 'Cmp' || /(?:ior|is|ns|x)$/.test(plain(w.form).toLowerCase());
      if (person === 3 && number === 'Sing' && cop) subjectText = genderless ? 'it' : (({ Masc: 'he', Fem: 'she' })[(w.upos === 'ADJ' || w.feats.VerbForm === 'Part') ? w.feats.Gender : ''] ?? 'it');
      // (a verb the dictionary also gives an impersonal sense, "it is pleasing", with someone in the dative and no
      // subject, is said of "it": mihi placet, it pleases me)
      else if (person === 3 && number === 'Sing' && subjectText && kids(w, 'obl', 'iobj', 'obl:arg').some((o) => o.feats.Case === 'Dat') && await deps.impersonalSense?.(w)) subjectText = 'it';
    }

    // the predicate
    let verbWords;
    let complement = '';
    let objects = '';
    let jussive = false;
    let felt = null;
    const measured = new Set();
    if (impersonal) {
      verbWords = await verbPhrase(w, { subjectPerson: person, subjectNumber: number, negated, question, meaning: impersonal });
      // what is felt: whatever else the verb governs (the genitive, or an infinitive)
      felt = all.find((c) => c !== experiencer && ['obl', 'obl:arg', 'nmod', 'obj', 'xcomp', 'csubj'].includes(c.deprel)) ?? null;
      if (felt) objects = felt.feats.VerbForm === 'Inf' ? (await verbPhrase(felt, {})).join(' ').replace(/^to /, '') : await nounPhrase(felt, 'object');
    } else if (cop && isGerundive(w)) {
      verbWords = await gerundiveWords(w, cop, negated, Boolean(subj));
    } else if (cop) {
      verbWords = await verbPhrase(cop, { subjectPerson: person, subjectNumber: number, negated });
      if (!predicateIsSubject) {
        // a participle after the copula is said as one (paratae estis: you are prepared)
        complement = nameFirst ? await nounPhrase(subj, 'predicate')
          : w.upos === 'ADJ' ? await adjective(w)
          : (w.upos === 'VERB' || w.upos === 'AUX') ? (await verbPhrase(w, { passive: false })).join(' ')
            : kids(w, 'case').length ? await obliquePhrase(w)
              // a genitive or ablative of description (tantae molis erat: it was of such great effort; vir magna virtute
              // erat: the man was of great courage), or a predicative dative (magno usui fuit: it was of great use)
              : ['Gen', 'Abl', 'Dat'].includes(w.feats.Case) ? `of ${(await nounPhrase(w, 'object')).replace(/^the /, '')}`
                : await nounPhrase(w, 'predicate');
        // joined predicates: dulce et decorum, sweet and fitting
        for (const c of kids(w, 'conj')) {
          if ((c.upos === 'VERB' || c.upos === 'AUX') && !kids(c, 'cop').length && c.upos !== 'ADJ') continue;
          if (kids(c, 'nsubj').length || kids(c, 'cop').length) continue;
          complement += `${joinWord(c)}${c.upos === 'ADJ' ? await adjective(c) : await nounPhrase(c, 'predicate')}`;
        }
        if (w.upos === 'ADJ') {
          objects = await adjectiveArgs(w);
          // a measure in the accusative: murus decem pedes altus, ten feet high
          for (const m of [...kids(w, 'obj'), ...phrasesOf(w).filter((o) => o.feats.Case === 'Acc' && !kids(o, 'case').length)]) {
            complement = `${await nounPhrase(m, 'measure')} ${complement}`;
            measured.add(m.id);
          }
        }
      }
    } else if (auxPass && isGerundive(w)) {
      // haec nobis agenda sunt: these things must be done by us; orandum est: one must pray
      verbWords = await gerundiveWords(w, auxPass, negated, Boolean(subj));
      if (!subj) subjectText = 'one';
      objects = await objectsOf(w);
    } else if (auxPass && w.feats.VerbForm === 'Part') {
      // the Latin perfect passive: participle + sum -> was/were + participle
      const [verbHead, ...verbRest] = String(await gloss(w)).replace(/^to /, '').split(' ');
      const forms = await deps.verbForms(verbHead);
      const tail = verbRest.length ? ` ${verbRest.join(' ')}` : '';
      const tense = auxPass.feats.Tense ?? 'Pres';
      // (only a participle that governs nothing names a state: oblitus sum eum appellare, I forgot to call him, is a verb)
      const governs = kids(w, 'obj', 'iobj', 'xcomp', 'ccomp', 'obl:arg').length > 0;
      const state = deps.deponent?.(w) && !governs ? await deps.participleAdjective?.(w) : null;
      if (state) {
        // a deponent's participle the dictionary lists as an adjective names the state its perfect leaves, in sum's tense:
        // mortuus est, he is dead; iratus est, he is angry. Where the adjective is the English verb's own participle it
        // names the deed, past: natus est (be born), he was born
        const deed = state === forms.participle || (verbHead === 'be' && state === verbRest.join(' ') && /(?:ed|en|rn|wn)$/.test(state));
        const be = tense === 'Fut' ? 'will be' : tense === 'Past' ? (deed ? 'had been' : (person !== 2 && number === 'Sing') ? 'was' : 'were')
          : deed ? ((person !== 2 && number === 'Sing') ? 'was' : 'were') : (person === 1 && number === 'Sing') ? 'am' : (person !== 2 && number === 'Sing') ? 'is' : 'are';
        verbWords = [negated ? negate(be) : be, state];
      } else if (deps.deponent?.(w)) {
        // a deponent's perfect is active in meaning: oblitus sum, I forgot; mortuus est, he died
        verbWords = tense === 'Fut' ? ['will have', `${forms.participle}${tail}`]
          : tense === 'Past' ? ['had', `${forms.participle}${tail}`]
            : negated ? ["didn't", `${verbHead}${tail}`] : [`${verbHead === 'be' ? ((person !== 2 && number === 'Sing') ? 'was' : 'were') : forms.past}${tail}`];
        if (question && !negated && tense !== 'Fut' && tense !== 'Past') verbWords = ['did', `${verbHead}${tail}`];
      } else if (auxPass.id < w.id && !(await eventMarked(w))) {
        // sum before its participle is the copula with the participle as its predicate: the state the subject is in, in
        // the tense of sum (Gallia est omnis divisa: Gaul is divided; erat divisa: was divided). The participle before sum
        // is the perfect passive, an event (Roma uno die aedificata est: Rome was built), and so is any participle with
        // an agent or a time (a militibus, uno die)
        const be = tense === 'Fut' ? 'will be' : tense === 'Past' ? ((person !== 2 && number === 'Sing') ? 'was' : 'were') : person === 1 && number === 'Sing' ? 'am' : (person !== 2 && number === 'Sing') ? 'is' : 'are';
        verbWords = [negated ? negate(be) : be, `${forms.participle}${tail}`];
      } else {
        const be = tense === 'Fut' ? 'will have been' : tense === 'Past' ? 'had been' : ((person !== 2 && number === 'Sing') ? 'was' : 'were');
        verbWords = [negated ? negate(be) : be, `${forms.participle}${tail}`];
      }
      objects = await objectsOf(w, wh);
    } else if ((MODALS[lemma(w)] || lemma(w) === 'nolo') && kids(w, 'xcomp').length) {
      const x = kids(w, 'xcomp')[0];
      modalX = x;
      const inner = (await verbPhrase(x, { subjectPerson: person, subjectNumber: number })).join(' ').replace(/^to /, '');
      if (lemma(w) === 'nolo' && w.feats.Mood === 'Imp') verbWords = ["don't", inner]; // noli oblivisci: don't forget
      // (nolo with an infinitive: not wanting to, laborare nolunt, they do not want to work)
      else if (lemma(w) === 'nolo') {
        const t = w.feats.Tense;
        verbWords = [t === 'Fut' ? "won't want" : ['Past', 'Pqp'].includes(t) ? "didn't want" : person === 3 && number === 'Sing' ? "doesn't want" : "don't want", `to ${inner}`];
      }
      else {
        const modal = MODALS[lemma(w)][w.feats.Tense === 'Fut' ? 'Fut' : w.feats.Tense === 'Past' || w.feats.Tense === 'Pqp' ? 'Past' : 'Pres'];
        verbWords = [negated ? negate(modal) : modal, inner];
      }
      objects = await objectsOf(x);
    } else if (lemma(w) === 'sum' && subj && !embedded && ['NOUN'].includes(subj.upos) && !kids(w, 'xcomp').length) {
      // sum on its own: sunt lacrimae rerum, there are tears in things
      verbWords = await verbPhrase(w, { subjectPerson: 3, subjectNumber: number, negated, question });
      verbWords = ['there', ...verbWords];
      objects = subjectText;
      subjectText = null;
    } else {
      verbWords = await verbPhrase(w, { subjectPerson: person, subjectNumber: number, negated, question: question && !(wh && wh === subj) });
      objects = await objectsOf(w, wh);
      // a wish or command in the subjunctive: cedamus, let us give way; praeparet, let him prepare
      if (!mark && !relative && !reportedBy && ['root', 'conj', 'parataxis'].includes(w.deprel) && w.feats.Mood === 'Sub' && w.feats.Tense === 'Pres' && !(embedded && w.deprel === 'root')) {
        jussive = true;
        const base = String(await gloss(w)).replace(/^to /, '');
        // (let us: the pronoun after let is in its object form, though it is the Latin subject: nos cedamus)
        const who = subj && subj.upos !== 'PRON' ? subjectText : ({ 1: number === 'Plur' ? 'us' : 'me', 2: 'you', 3: number === 'Plur' ? 'them' : 'him' })[person];
        subjectText = `let ${who}`;
        verbWords = [negated ? `not ${base}` : base];
      }
    }

    const before = [];
    const after = [];
    const front = [];
    for (const a of kids(w, 'advmod')) {
      if (a === wh || lemma(a) === 'non') continue;
      if (cop && w.upos === 'ADJ') continue; // said with the adjective (multo altior: much taller)
      if (DEGREE[lemma(a)] && /^be /.test(String(await gloss(w))) && verbWords.length) {
        // multum valet: he is very strong (the degree inside the "be" meaning)
        const last = verbWords.length - 1;
        verbWords = [...verbWords.slice(0, last), verbWords[last].replace(/^(\S+)/, `${DEGREE[lemma(a)][0]} $1`)];
        continue;
      }
      const g = a.valueAdverb ?? (DEGREE[lemma(a)] ? DEGREE[lemma(a)][1] : null) ?? ADVERBS[lemma(a)] ?? await gloss(a);
      if (!g) continue;
      // (post and ante said with a time: paucis post diebus, a few days later)
      if (['post', 'ante'].includes(lemma(a)) && phrasesOf(w).some((o) => TIME_NOUN.test(String(o.form)) || ['dies', 'annus', 'hora', 'mensis', 'nox'].includes(lemma(o)))) continue;
      (BEFORE_VERB.has(g) ? before : after).push(g);
    }
    // an infinitive that is the subject (dulce est mori; tantae molis erat condere gentem): it, then the infinitive with
    // its own words after the predicate (it is sweet to die for the homeland)
    if (clausalSubject) {
      const m = kids(subj, 'mark')[0];
      after.push(`${m ? (['quod', 'ut', 'uti', 'quia'].includes(lemma(m)) ? 'that' : (SUBORDINATORS[lemma(m)] ?? 'that')) : 'that'} ${await clause(subj, { embedded: true })}`);
    }
    if (subj && subj.deprel.startsWith('csubj') && ['Inf', 'Ger'].includes(subj.feats.VerbForm)) {
      const objs = await objectsOf(subj);
      const phrases = [];
      for (const o of phrasesOf(subj)) phrases.push(await obliquePhrase(o, subj));
      after.push([(await verbPhrase(subj, {})).join(' '), objs, ...phrases].filter(Boolean).join(' '));
    }
    for (const o of phrasesOf(w)) {
      if (o === wh || o === experiencer || o === felt || measured.has(o.id)) continue;
      if (predicateIsSubject && o.head === w.id) { complement = [complement, await obliquePhrase(o, w)].filter(Boolean).join(' '); continue; }
      after.push(await obliquePhrase(o, w));
    }
    if (modalX) {
      for (const a of kids(modalX, 'advmod')) if (!['non', 'ne', 'haud'].includes(lemma(a))) after.push(ADVERBS[lemma(a)] ?? await gloss(a));
      for (const o of phrasesOf(modalX)) after.push(await obliquePhrase(o, modalX));
    }
    // a participle in the nominative said of the subject, with no subject or conjunction of its own (miles vulneratus
    // discessit): it describes the subject, never a clause of its own. A perfect passive alone stands before the noun
    // (the wounded soldier left); with words of its own it follows it (the soldier, wounded by the Gauls, left); with
    // no noun subject it opens the sentence (wounded, he left). A present participle is the subject doing it at the time
    // (the soldier, running, ...); a deponent's perfect is a deed done before (having encouraged the soldiers, he left).
    const describing = kids(w, 'advcl', 'xcomp').filter((c) => c.feats.VerbForm === 'Part' && c.feats.Case === 'Nom' && !c.deprel.includes('abs')
      && !kids(c, 'mark', 'nsubj', 'nsubj:pass').length && (!subj?.feats.Number || !c.feats.Number || subj.feats.Number === c.feats.Number));
    for (const c of describing) {
      const [head, ...rest] = String(await gloss(c)).replace(/^to /, '').split(' ');
      const forms = await deps.verbForms(head);
      const tail = rest.length ? ` ${rest.join(' ')}` : '';
      const own = [await objectsOf(c)];
      for (const o of phrasesOf(c)) own.push(await obliquePhrase(o, c));
      const words = own.filter(Boolean).join(' ');
      const done = c.feats.Aspect === 'Perf' || c.feats.Tense === 'Past';
      const deponent = deps.deponent?.(c);
      const phrase = done ? (deponent ? `having ${forms.participle}${tail}` : `${forms.participle}${tail}`) : `${forms.ing}${tail}`;
      const nounSubject = subj && !subj.deprel.startsWith('csubj') && ['NOUN', 'PROPN'].includes(subj.upos) && subjectText;
      if (done && !deponent && !words && !tail && nounSubject && subj.upos === 'NOUN') subjectText = /^(?:the|a|an) /.test(subjectText) ? subjectText.replace(/^(the|a|an) /, `$1 ${phrase} `) : `${phrase} ${subjectText}`;
      else if (nounSubject && !(done && deponent)) subjectText = `${subjectText}, ${[phrase, words].filter(Boolean).join(' ')},`;
      else front.push([phrase, words].filter(Boolean).join(' '));
    }
    // an indirect question: a clause with a question word and the subjunctive, by a verb of knowing or asking (or by its
    // infinitive: scire voluit ubi rex esset, he wanted to know where the king was), in English the question word and
    // the clause in a statement's order, the imperfect going on: why the boy was crying
    const questions = [];
    const asker = QUESTION_VERBS.has(lemma(w)) || kids(w, 'xcomp').some((x) => QUESTION_VERBS.has(lemma(x)));
    for (const c of asker ? kids(w, 'advcl', 'ccomp', 'parataxis', 'dep', 'csubj', 'obj') : []) {
      const copula = kids(c, 'cop')[0];
      // (the question word as the predicate, with its copula: quis sis, who you are; ubi sit, where he is)
      // (and a noun the parser made the copula's predicate, after a question word of place, time or reason, is the one
      // that is: ubi rex esset, where the king was)
      const adverbial = copula?.feats.Mood === 'Sub' && ['NOUN', 'PROPN', 'PRON'].includes(c.upos) && !kids(c, 'nsubj').length
        ? (byHead.get(c.id) ?? []).find((x) => ['ubi', 'cur', 'quando', 'quomodo', 'unde', 'quo'].includes(lemma(x))) : null;
      if (adverbial) {
        said.add(c.id);
        const past = ['Past', 'Pqp'].includes(copula.feats.Tense);
        const plural = c.feats.Number === 'Plur';
        questions.push(`${QUESTION_WORDS[lemma(adverbial)]} ${await nounPhrase(c, 'subject')} ${past ? (plural ? 'were' : 'was') : (plural ? 'are' : 'is')}`);
        continue;
      }
      if (QUESTION_WORDS[lemma(c)] && copula?.feats.Mood === 'Sub') {
        said.add(c.id);
        const s = kids(c, 'nsubj')[0];
        const person = Number(copula.feats.Person) || 3;
        const number = copula.feats.Number === 'Plur' ? 'Plur' : 'Sing';
        const who = s ? await nounPhrase(s, 'subject') : (PERSONAL[person]?.[number]?.nom ?? 'it');
        const past = ['Past', 'Pqp'].includes(copula.feats.Tense);
        const be = past ? (number === 'Sing' && person !== 2 ? 'was' : 'were') : person === 1 && number === 'Sing' ? 'am' : number === 'Sing' && person === 3 ? 'is' : 'are';
        questions.push(`${QUESTION_WORDS[lemma(c)]} ${who} ${be}`);
        continue;
      }
      if (!['VERB', 'AUX'].includes(c.upos) || c.feats.Mood !== 'Sub') continue;
      const q = (byHead.get(c.id) ?? []).find((x) => QUESTION_WORDS[lemma(x)] && !said.has(x.id));
      if (!q) continue;
      said.add(q.id);
      said.add(c.id);
      const imperfect = c.feats.Tense === 'Past' && c.feats.Aspect !== 'Perf' && !STATIVE.has(lemma(c)) && lemma(c) !== 'sum';
      const inner = await clause({ ...c, deprel: 'ccomp', feats: { ...c.feats, Mood: 'Ind', ...(imperfect ? { Aspect: 'Imp' } : {}) } }, { embedded: true });
      questions.push(`${QUESTION_WORDS[lemma(q)]} ${inner}`);
    }
    for (const x of kids(w, 'xcomp')) {
      if (describing.includes(x)) continue;
      if (MODALS[lemma(w)] || lemma(w) === 'nolo' || impersonal) continue;
      // (by a verb of commanding, the infinitive's accusative is the person ordered: iussit milites urbem oppugnare,
      // he ordered the soldiers to attack the city)
      if (ORDER_INFINITIVE_VERBS.has(lemma(w)) && x.feats.VerbForm === 'Inf') {
        const person = kids(x, 'nsubj').find((o) => o.feats.Case === 'Acc') ?? (!kids(w, 'obj').length ? kids(x, 'obj').find((o) => o.feats.Case === 'Acc' && o.id < x.id && kids(x, 'obj').length > 1) : null);
        if (person) {
          said.add(person.id);
          after.push(`${await nounPhrase(person, person.upos === 'PRON' ? 'object' : 'subject')} ${await infinitiveOf(x)}`);
          continue;
        }
      }
      const xo = await objectsOf(x);
      after.push([x.upos === 'ADJ' || (x.upos === 'DET' && !x.feats.VerbForm) ? await adjective(x) : (x.upos === 'NOUN' || x.upos === 'PROPN') ? await nounPhrase(x, 'predicate') : (await verbPhrase(x, {})).join(' '), xo].filter(Boolean).join(' '));
    }
    after.push(...questions);
    for (const c of kids(w, 'ccomp')) {
      // (an infinitive by a verb of commanding or wishing is what is ordered, said with its own subject as the person:
      // Salvius servos laborare iussit, Salvius ordered the slaves to work)
      // (the person is the infinitive's accusative subject; the parser may hang it on the infinitive as its object, and
      // the verb of ordering has then no object of its own: servos laborare iussit)
      if (ORDER_INFINITIVE_VERBS.has(lemma(w)) && c.feats.VerbForm === 'Inf') {
        const person = kids(c, 'nsubj')[0] ?? (!kids(w, 'obj').length ? kids(c, 'obj').find((o) => o.feats.Case === 'Acc' && o.id < c.id) : null);
        if (person) said.add(person.id);
        after.push([person ? await nounPhrase(person, person.upos === 'PRON' ? 'object' : 'subject') : null, await infinitiveOf(c)].filter(Boolean).join(' '));
        continue;
      }
      // (ut or ne by a verb of asking or commanding, whatever the parser called the clause: monuit ne fugerent, he warned
      // them not to flee)
      const cm = kids(c, 'mark')[0];
      if (cm && ['ut', 'uti', 'ne'].includes(lemma(cm)) && c.feats.Mood === 'Sub' && COMMAND_VERBS.has(lemma(w))) {
        after.push(`${lemma(cm) === 'ne' ? 'not ' : ''}${await infinitiveOf(c)}`);
        continue;
      }
      after.push(`that ${await clause(c, { embedded: true, reportedBy: w })}`);
    }
    for (const c of kids(w, 'advcl')) {
      if (describing.includes(c)) continue;
      const m = kids(c, 'mark')[0];
      const absoluteSubject = kids(c, 'nsubj')[0];
      let text;
      // (quam after a comparative, with no verb of its own, is "than" and the thing compared, in its case: Graeci sunt
      // callidiores quam Romani, the Greeks are cleverer than the Romans)
      const comparison = (c.deprel === 'advcl:cmp' || (m && lemma(m) === 'quam' && (w.feats.Degree === 'Cmp' || kids(w, 'advmod').some((a) => ['magis', 'minus', 'potius', 'plus'].includes(lemma(a))))))
        && !['VERB', 'AUX'].includes(c.upos) && !kids(c, 'cop').length;
      // (a demonstrative alone, in its noun's gender, stands for another of the same: haec villa est maior quam illa,
      // this house is bigger than that one)
      const sameKind = ['ille', 'iste', 'is', 'hic'].includes(lemma(c)) && !kids(c).some((x) => x.deprel !== 'punct' && x.deprel !== 'mark') && subj?.upos === 'NOUN' && subj.feats.Gender && subj.feats.Gender === c.feats.Gender;
      // (ut or ne with the subjunctive: a result after a word of degree, so tired that he slept; what is asked or ordered
      // after a verb of asking or commanding, ordered the soldiers to fight; else a purpose, to see the emperor where
      // the subject is the same, so that he could see where it is another)
      const purposeMark = m && ['ut', 'uti', 'ne'].includes(lemma(m)) && c.feats.Mood === 'Sub';
      const negativeMark = m && lemma(m) === 'ne';
      if (purposeMark && [...kids(w, 'advmod', 'amod', 'det'), ...(subj ? kids(subj, 'amod', 'det') : []), ...kids(c, 'advmod')].some((x) => RESULT_WORDS.has(lemma(x)) && x.id < c.id) && !negativeMark) text = `that ${await clause(c, { embedded: true })}`;
      else if (purposeMark && COMMAND_VERBS.has(lemma(w))) text = `${negativeMark ? 'not ' : ''}${await infinitiveOf(c)}`;
      else if (purposeMark && !kids(c, 'nsubj').length && (c.feats.Person ?? '3') === (finite.feats.Person ?? '3') && (c.feats.Number ?? 'Sing') === (finite.feats.Number ?? 'Sing')) text = `${negativeMark ? 'so as not ' : ''}${await infinitiveOf(c)}`;
      else if (purposeMark) {
        const cs = kids(c, 'nsubj')[0];
        const who = cs ? await nounPhrase(cs, 'subject') : (PERSONAL[Number(c.feats.Person) || 3]?.[c.feats.Number === 'Plur' ? 'Plur' : 'Sing']?.nom ?? 'it');
        if (cs) said.add(cs.id);
        const modal = mainPast ? (negativeMark ? "couldn't" : 'could') : (negativeMark ? "can't" : 'can');
        text = `so that ${who} ${modal} ${(await infinitiveOf(c)).replace(/^to /, '')}`;
      }
      else if (comparison && sameKind) text = `than ${lemma(c) === 'hic' ? (c.feats.Number === 'Plur' ? 'these' : 'this one') : (c.feats.Number === 'Plur' ? 'those' : 'that one')}`;
      else if (comparison) text = `than ${await nounPhrase(c, 'subject')}`;
      else if (!m && c.feats.VerbForm === 'Part' && (c.deprel === 'advcl:abs' || absoluteSubject)) text = await absolute(absoluteSubject, c, mainPast);
      else text = `${m ? (SUBORDINATORS[lemma(m)] ?? await gloss(m)) : ''} ${await clause(c, { embedded: true })}`.trim();
      // a clause that comes first in Latin comes first in English: urbe capta, Romani discesserunt (a comparison never:
      // plus pecuniae quam Caecilius habet, he has more money than Caecilius)
      (c.id < w.id && !comparison ? front : after).push(text);
    }
    const vocative = kids(w, 'vocative')[0];
    // a verb with no object says its meaning without a closing preposition (spero: I hope, never I hope for)
    // (the bare ablative or dative a verb governs is its object: urbe potiti sunt, they were masters of the city)
    const caseObject = (CASE_OBJECT_VERBS.has(lemma(w)) || GENITIVE_OBJECT_VERBS.has(lemma(w))) && kids(w, 'obl').some((o) => !kids(o, 'case').length);
    if (!objects && !complement && !caseObject && verbWords.length && TRAILING_PREPOSITION.test(verbWords[verbWords.length - 1]) && !kids(w, 'obj', 'obl:arg', 'ccomp', 'xcomp').length) verbWords = [...verbWords.slice(0, -1), verbWords[verbWords.length - 1].replace(TRAILING_PREPOSITION, '')];
    for (const d of kids(w, 'discourse')) if (INTERJECTIONS[lemma(d)]) front.unshift(INTERJECTIONS[lemma(d)]);

    // sum whose predicate is a dative: the one it is to has the subject, the dative of possession (A&G 373): Marco est
    // canis, Marcus has a dog. With nomen, the name is said as English says it: nomen mihi est Marcus, my name is Marcus
    const owner = cop && subj && ['NOUN', 'PROPN', 'PRON'].includes(w.upos) && w.feats.Case === 'Dat' && subj.feats.Case === 'Nom' ? w : null;
    const namedFor = cop && subj && lemma(subj) === 'nomen' ? [...kids(w, 'obl', 'iobj', 'nmod'), ...kids(subj, 'obl', 'iobj', 'nmod')].find((d) => d.feats.Case === 'Dat' && !kids(d, 'case').length) : null;
    if (namedFor && w !== namedFor) {
      said.add(namedFor.id);
      const whose = PERSONAL_POSSESSIVE[lemma(namedFor)] ?? `${await nounPhrase({ ...namedFor, feats: { ...namedFor.feats, Case: 'Nom' } }, 'subject')}'s`;
      const tense = cop.feats.Tense ?? 'Pres';
      return `${whose} name ${tense === 'Fut' ? 'will be' : ['Past', 'Pqp'].includes(tense) ? 'was' : 'is'} ${await nounPhrase(w, 'bare')}`;
    }
    if (owner) {
      const tense = cop.feats.Tense ?? 'Pres';
      const ownerText = await nounPhrase({ ...owner, feats: { ...owner.feats, Case: 'Nom' } }, 'subject');
      const ownerWord = owner.upos === 'PRON' ? (PERSONAL[Number(owner.feats.Person) || ({ ego: 1, nos: 1, tu: 2, vos: 2 }[lemma(owner)] ?? 3)]?.[owner.feats.Number === 'Plur' || ['nos', 'vos'].includes(lemma(owner)) ? 'Plur' : 'Sing']?.nom ?? ownerText) : ownerText;
      const has = ['I', 'you', 'we', 'they'].includes(ownerWord) || owner.feats.Number === 'Plur' ? 'have' : 'has';
      const have = tense === 'Fut' ? 'will have' : ['Past', 'Pqp'].includes(tense) ? 'had' : has;
      return `${ownerWord} ${negated ? (tense === 'Pres' ? `${has === 'has' ? "doesn't" : "don't"} have` : "didn't have") : have} ${await nounPhrase(subj, 'predicate')}`;
    }
    // sum with a counted noun (multi amici sunt: there are many friends) and another noun the dictionary can read as a
    // dative: that noun has them, the dative of possession (A&G 373): puellae multi amici sunt, the girl has many friends
    if (cop && w.upos === 'NOUN' && subj?.upos === 'NOUN' && kids(w, 'det', 'amod', 'nummod').some((d) => ['multus', 'paucus', 'plurimus', 'nullus', 'tot', 'aliquot', 'complures', 'quot'].includes(lemma(d)) || d.upos === 'NUM') && await deps.canBe?.(subj, 'dative')) {
      const datSing = await deps.canBeNumber?.(subj, 'dative', 'singular');
      const owner = await nounPhrase({ ...subj, feats: { ...subj.feats, Case: 'Dat', Number: datSing ? 'Sing' : 'Plur' } }, 'subject');
      const tense = cop.feats.Tense ?? 'Pres';
      const have = tense === 'Fut' ? 'will have' : ['Past', 'Pqp'].includes(tense) ? 'had' : datSing ? 'has' : 'have';
      return `${owner} ${negated ? (tense === 'Pres' ? (datSing ? "doesn't have" : "don't have") : "didn't have") : have} ${await nounPhrase(w, 'object')}`;
    }
    // a predicate of making or naming after the verb and its object: the people elected Cicero consul
    if (madePredicate) {
      const said = madePredicate.upos === 'ADJ' ? await adjective(madePredicate) : await nounPhrase(madePredicate, 'bare');
      if (objects) objects = `${objects} ${said}`; else complement = [complement, said].filter(Boolean).join(' ');
    }

    // (a question word inside the object fronts the whole object: quot servos habes? how many slaves do you have?)
    const whObject = question && !wh && !whHead ? kids(w, 'obj').find((o) => (byHead.get(o.id) ?? []).some((d) => ['quot', 'quantus', 'qualis', 'uter', 'quis', 'qui'].includes(lemma(d)) && ['det', 'amod', 'advmod'].includes(d.deprel.split(':')[0]))) : null;
    // (a noun with nothing to make it definite, said after the place it is in, is new to the telling: hodie in foro
    // magna turba est, today there is a large crowd in the forum; Caecilius est in horto keeps its subject first)
    const existential = cop && !question && !embedded && subj && subj.upos === 'NOUN' && !kids(subj, 'det', 'nmod').length && subj.id > w.id
      && kids(w, 'case').length > 0 && ['NOUN', 'PROPN'].includes(w.upos);
    // the clause in English order
    let text;
    if (existential) {
      const tense = cop.feats.Tense ?? 'Pres';
      const plural = subj.feats.Number === 'Plur';
      const be = tense === 'Fut' ? 'will be' : ['Past', 'Pqp'].includes(tense) ? (plural ? 'were' : 'was') : (plural ? 'are' : 'is');
      text = ['there', negated ? negate(be) : be, await nounPhrase(subj, 'predicate'), await obliquePhrase(w), ...after].filter(Boolean).join(' ');
    } else if (whObject) {
      const front = await nounPhrase(whObject, 'object');
      const rest = String(objects ?? '').replace(front, '').trim();
      const vw = (verbWords.length > 1 || cop) ? verbWords : await verbPhrase(w, { subjectPerson: person, subjectNumber: number, negated, question: true });
      text = [front, vw[0], subjectText, ...vw.slice(1), ...before, rest, complement, ...after].filter(Boolean).join(' ');
    } else if (whHead && cop) {
      // ubi est frater tuus? where is your brother?  quid est hoc? what is this?
      const whText = WH[lemma(w)] ?? (w.upos === 'PRON' ? pronoun(w, 'object') : (ADVERBS[lemma(w)] || await gloss(w)));
      text = [whText, verbWords[0], subjectText, ...verbWords.slice(1), ...after].filter(Boolean).join(' ');
    } else if (question && wh) {
      const whText = plain(wh.form).toLowerCase() === 'quid' ? 'what' : (wh.upos === 'PRON' ? pronoun(wh, wh === subj ? 'subject' : 'object') : (WH[lemma(wh)] ?? ADVERBS[lemma(wh)] ?? await gloss(wh)));
      if (wh === subj) text = [whText, ...verbWords, objects, complement, ...after].filter(Boolean).join(' ');
      else {
        const vw = (verbWords.length > 1 || cop) ? verbWords : await verbPhrase(w, { subjectPerson: person, subjectNumber: number, negated, question: true });
        text = [whText, vw[0], subjectText, ...vw.slice(1), ...before, objects, complement, ...after].filter(Boolean).join(' ');
      }
    } else if (question && !relative && !jussive) {
      const vw = cop || verbWords.length > 1 ? verbWords : await verbPhrase(w, { subjectPerson: person, subjectNumber: number, negated, question: true });
      text = [vw[0], subjectText, ...vw.slice(1), ...before, objects, complement, ...after].filter(Boolean).join(' ');
    } else if (verbWords[0] === 'there') {
      text = ['there', ...verbWords.slice(1), objects, ...after].filter(Boolean).join(' ');
    } else {
      // with a copula the predicate comes first, then what it governs: he is eager for glory
      text = [rel && subj !== rel ? relText : null, subjectText, ...before, ...verbWords, ...(cop ? [complement, objects] : [objects, complement]), ...after].filter(Boolean).join(' ');
    }
    if (front.length) text = `${front.join(', ')}, ${text}`;
    if (vocative) {
      const v = await vocativePhrase(vocative);
      text = vocative.id < w.id ? `${v}, ${text}` : `${text}, ${v}`;
    }

    // joined clauses: "... and ...", or a comma where Latin has no conjunction (veni, vidi, vici)
    for (const c of kids(w, 'conj')) {
      // (a participle with its auxiliary is a clause too: sed vere mortuus est, but he is dead)
      const verbal = ((c.upos === 'VERB' || c.upos === 'AUX') && !['Part', 'Inf', 'Ger'].includes(c.feats.VerbForm)) || kids(c, 'cop', 'aux').length || kids(c, 'nsubj').length;
      // a noun the parse joined to a verb is still said, never dropped (aurī sacra famēs: the sacred hunger for gold)
      if (!verbal) {
        if (['NOUN', 'PROPN', 'PRON'].includes(c.upos) && !kids(w, 'obj').includes(c)) text += `${kids(c, 'cc').length ? joinWord(c) : ', '}${await nounPhrase(c, 'object')}`;
        continue;
      }
      // (joined by a conjunction, with no subject of its own and the same person: the subject is not said again,
      // Romam rediit et domum festinavit, he returned to Rome and hurried home; veni, vidi, vici keeps its I)
      const shares = kids(c, 'cc').length > 0 && !kids(c, 'nsubj', 'nsubj:pass', 'csubj').length && (c.feats.Person ?? '3') === (finite.feats.Person ?? '3') && (c.feats.Number ?? 'Sing') === (finite.feats.Number ?? 'Sing') && !kids(c, 'cop').length;
      text += `${joinWord(c)}${await clause(c, { embedded: true, sharedSubject: shares })}`;
    }
    for (const p of kids(w, 'parataxis')) text += `, ${await clause(p, { embedded: true })}`;
    return text;
  }

  /** Whether a participle with sum is marked as an event: an agent (a militibus), a time (uno die, heri). */
  async function eventMarked(w) {
    for (const o of kids(w, 'obl', 'obl:agent', 'obl:tmod')) {
      if (kids(o, 'case').some((c) => ['a', 'ab', 'abs'].includes(lemma(c))) || o.deprel.includes('tmod') || TIME_NOUN.test(String(await gloss(o)))) return true;
    }
    return kids(w, 'advmod').some((a) => TIME_ADVERBS.has(lemma(a)));
  }

  /** The gerundive with sum: must be done (with a subject), must do (without one), in the tense of sum. */
  async function gerundiveWords(w, be, negated, hasSubject) {
    const t = be.feats.Tense ?? 'Pres';
    const must = t === 'Past' || t === 'Pqp' ? 'had to' : t === 'Fut' ? 'will have to' : 'must';
    const [verbHead, ...rest] = String(await gloss(w)).replace(/^to /, '').split(' ');
    const tail = rest.length ? ` ${rest.join(' ')}` : '';
    const forms = await deps.verbForms(verbHead);
    return [negated ? negate(must) : must, hasSubject ? `be ${forms.participle}${tail}` : `${verbHead}${tail}`];
  }

  /** A verb as an infinitive with its own objects, phrases and adverbs: to see the emperor; to buy food. */
  async function infinitiveOf(c) {
    const vp = (await verbPhrase({ ...c, feats: { ...c.feats, VerbForm: 'Inf', Mood: undefined, Tense: undefined, Aspect: undefined, Person: undefined } }, {})).join(' ').replace(/^to /, '');
    const parts = [await objectsOf(c)];
    for (const o of phrasesOf(c)) parts.push(await obliquePhrase(o, c));
    for (const a of kids(c, 'advmod')) if (!['non', 'ne', 'haud'].includes(lemma(a))) parts.push(ADVERBS[lemma(a)] ?? await gloss(a));
    return ['to', vp, ...parts].filter(Boolean).join(' ');
  }

  async function objectsOf(w, skip = null) {
    const out = [];
    const taken = reportedSubjectOf.get(w.id);
    // English verbs that take what they are about with of (I sing of arms and the man; he spoke of the war); what is
    // sung or told itself (a song, a story) is their plain object
    const verbHead = String(await gloss(w)).replace(/^to /, '').split(' ')[0];
    const ofTopic = TOPIC_OF.has(verbHead);
    // an infinitive completing a verb takes its subject from that verb, so an accusative hung on it as its subject is its
    // object (oblitus sum eum appellare: I forgot to call him)
    if (w.deprel === 'xcomp' && w.feats.VerbForm === 'Inf') for (const s of kids(w, 'nsubj')) if (s.feats.Case === 'Acc') out.push(await nounPhrase(s, 'object'));
    for (const o of kids(w, 'obj')) {
      if (o === skip || o === taken) continue;
      // where a verb of motion goes (Romam rediit: to Rome; domum festinavit: home)
      if (MOTION_VERBS_TO.has(lemma(w)) && o.feats.Case === 'Acc' && (o.upos === 'PROPN' || PLACE_FORMS[plain(o.form).toLowerCase()])) {
        out.push(PLACE_FORMS[plain(o.form).toLowerCase()] ?? `to ${await nounPhrase(o, 'object')}`);
        continue;
      }
      // how long, in the accusative of a time with its number (tres horas laborabat: for three hours)
      if (TIME_NOUN.test(String(await gloss(o))) && o.feats.Number === 'Plur' && kids(o, 'nummod', 'det', 'amod').length) {
        out.push(`for ${(await nounPhrase(o, 'object')).replace(/^the /, '')}`);
        continue;
      }
      let np = await nounPhrase(o, ofTopic ? 'topic' : 'object');
      // (asked of a person, the thing asked is theirs, A&G 396: me sententiam rogavit, he asked me my opinion)
      const asked = ['rogo', 'interrogo', 'posco', 'reposco', 'flagito', 'oro'].includes(lemma(w)) && o.upos === 'NOUN' && kids(w, 'obj').find((x) => x !== o && x.upos === 'PRON' && PERSONAL_POSSESSIVE[lemma(x)]);
      if (asked && /^the /.test(np)) np = np.replace(/^the /, `${PERSONAL_POSSESSIVE[lemma(asked)]} `);
      out.push(ofTopic && !SAID_THINGS.test(String(await gloss(o))) ? `of ${np}` : np);
    }
    for (const o of kids(w, 'iobj')) out.push(`to ${await nounPhrase(o, 'object')}`);
    for (const o of kids(w, 'obl:arg')) if (o !== taken) out.push(await obliquePhrase(o, w));
    // a genitive hung on a verb is never dropped: the charge (proditionis accusatus: accused of treason), or what is
    // forgotten or remembered (oblivisci mei: forget me)
    for (const g of kids(w, 'nmod', 'det')) {
      if (g === taken || (g.feats.Case !== 'Gen' && g.deprel !== 'det')) continue;
      const person = PERSON_OF_POSSESSIVE[lemma(g)];
      if (GENITIVE_OBJECT_VERBS.has(lemma(w)) || person) out.push(person ?? await nounPhrase(g, 'object'));
      else out.push(`of ${(await nounPhrase(g, 'object')).replace(/^the /, '')}`);
    }
    return out.join(' ');
  }

  /** A sentence with no verb (Fortasse ita, fortasse aliter; O tempora, o mores): its phrases, said as phrases. */
  async function fragment(w) {
    const head = kids(w, 'case').length && ['NOUN', 'PROPN', 'PRON', 'ADJ'].includes(w.upos) ? await obliquePhrase(w)
      : w.upos === 'ADV' ? (ADVERBS[lemma(w)] ?? await gloss(w))
      : w.upos === 'ADJ' ? await adjective(w)
        : w.upos === 'ADP' || w.upos === 'CCONJ' || w.upos === 'SCONJ' || w.upos === 'PART' ? (ADVERBS[lemma(w)] ?? await gloss(w))
          : await nounPhrase(w, w.feats.Case === 'Acc' ? 'exclaimed' : 'subject');
    const parts = [];
    for (const d of kids(w, 'cc')) if (d.id < w.id) parts.push(CONJUNCTIONS[lemma(d)] ?? 'and');
    for (const d of kids(w, 'discourse')) if (INTERJECTIONS[lemma(d)]) parts.push(INTERJECTIONS[lemma(d)]);
    for (const a of kids(w, 'advmod')) parts.push(ADVERBS[lemma(a)] ?? await gloss(a));
    parts.push(head);
    // a verbless wish (pax vobiscum, dominus tecum): peace be with you
    const withYou = phrasesOf(w).length === 1 && w.feats.Case === 'Nom' && ['NOUN', 'PROPN'].includes(w.upos) && phrasesOf(w)[0].upos === 'PRON'
      && (kids(phrasesOf(w)[0], 'case').some((c) => lemma(c) === 'cum') || /cum$/i.test(plain(phrasesOf(w)[0].form)));
    if (withYou) parts.push('be');
    for (const o of phrasesOf(w)) parts.push(await obliquePhrase(o, w));
    let text = parts.filter(Boolean).join(' ');
    for (const c of kids(w, 'conj')) if (w.upos === 'ADV' || w.upos === 'ADJ') text += `${joinWord(c)}${await fragment(c)}`;
    // every other phrase hanging on it (a subject, an object, a vocative) is said too, in the Latin order, never dropped
    // (arma virumque defixio: arms and the man, the enchantment)
    const pieces = [[w.id, text]];
    for (const d of kids(w, 'nsubj', 'obj', 'iobj', 'obl:arg', 'vocative', 'dep', 'xcomp', 'ccomp', 'advcl', 'appos')) {
      if (d.deprel === 'obl:arg' && phrasesOf(w).includes(d)) continue;
      const verbal = (d.upos === 'VERB' || d.upos === 'AUX') && d.feats.VerbForm === 'Fin';
      const m = kids(d, 'mark')[0];
      // a comparison with no verb (velut luna: like the moon)
      if (m && ['velut', 'veluti', 'sicut', 'tamquam', 'quasi', 'ut'].includes(lemma(m)) && !verbal) { pieces.push([d.id, `like ${await nounPhrase(d, 'object')}`]); continue; }
      if (d.deprel.startsWith('vocative')) { pieces.push([d.id, await vocativePhrase(d)]); continue; }
      pieces.push([d.id, verbal ? await clause(d, { embedded: true }) : await nounPhrase(d, 'object')]);
    }
    return pieces.sort((a, b) => a[0] - b[0]).map(([, t]) => t).filter(Boolean).join(', ');
  }

  const root = words.find((w) => w.head === 0);
  if (!root) return { english: '', words };
  // the accusative of exclamation (me miserum!: miserable me!): the adjective before its pronoun, in the object form
  const exclaimed = root.upos === 'ADJ' && root.feats.Case === 'Acc' && !kids(root, 'cop').length && kids(root, 'nsubj').find((s) => s.upos === 'PRON' && s.feats.Case === 'Acc');
  if (exclaimed) {
    const english = `${await adjective(root)} ${pronoun(exclaimed, 'object')}`;
    return { english: english[0].toUpperCase() + english.slice(1) + (deps.question ? '?' : (deps.exclaim ? '!' : '.')), words: await Promise.all(words.map(async (w) => ({ ...w, gloss: await gloss(w) }))) };
  }
  const verbal = root.upos === 'VERB' || root.upos === 'AUX' || kids(root, 'cop').length || kids(root, 'aux').length || kids(root, 'nsubj').length;
  let english = verbal ? await clause(root) : await fragment(root);
  english = english.replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/,\s*$/, '').replace(/\s+/g, ' ').trim();
  if (english) english = english[0].toUpperCase() + english.slice(1);
  const end = deps.question ? '?' : (deps.exclaim ? '!' : '.');
  return { english: english + end, words: await Promise.all(words.map(async (w) => ({ ...w, gloss: await gloss(w) }))) };
}

// --- a text: its sentences, checked against the dictionary, parsed and said in English -------------------------------
//
// services (passed in, so the site and the scorer run the same code with their own caches):
//   analyses(word)      -> Whitaker's Words' readings of a form (server/latin.js analyseQuietly)
//   parse(sentences)    -> a parse for each sentence (server/udpipe.js parseLatin)
//   verbForms, pluralOf, adjectiveForms, uncountable   (server/english-forms.js)

const POS = { NOUN: 'noun', PROPN: 'noun', VERB: 'verb', AUX: 'verb', ADJ: 'adjective', ADV: 'adverb', PRON: 'pronoun', DET: 'pronoun', ADP: 'preposition', CCONJ: 'conjunction', SCONJ: 'conjunction', NUM: 'numeral' };
const CASES = { nominative: 'Nom', genitive: 'Gen', dative: 'Dat', accusative: 'Acc', ablative: 'Abl', vocative: 'Voc', locative: 'Loc' };
const NUMBERS = { singular: 'Sing', plural: 'Plur' };
const GENDERS = { masculine: 'Masc', feminine: 'Fem', neuter: 'Neut' };
const MOODS = { indicative: 'Ind', subjunctive: 'Sub', imperative: 'Imp' };
const TENSES = { present: ['Pres', 'Imp'], imperfect: ['Past', 'Imp'], future: ['Fut', 'Imp'], perfect: ['Past', 'Perf'], pluperfect: ['Pqp', 'Perf'], 'future perfect': ['Fut', 'Perf'] };
const UPOS_OF = { noun: 'NOUN', verb: 'VERB', adjective: 'ADJ' };
/** Verbs with only perfect forms, meaning the present (odi, I hate; memini, I remember). */
// (coepi is not one: its perfect is a past, coepit, he began)
const PERFECT_ONLY = new Set(['odi', 'memini', 'novi']);
const lower = (s) => plain(s).toLowerCase();
const lookup = async (analyses, form) => ((await analyses(lower(form))) ?? []).filter((a) => String(a.definition ?? '').trim());
/**
 * The dictionary, reading comparatives and superlatives it misses (ferocissimus, which the service splits as fer- and
 * ocissimus, swiftest): a form ending as a superlative (-issimus, -errimus, -illimus) or a comparative (-ior-) that no
 * adjective reading spells whole is the adjective whose stem it is built on, as Latin builds it (feroc- + issimus:
 * ferox, ferocem; fort- + issimus: fortis; pulch- + errimus: pulcher; facil- + limus: facilis; laet- + ior: laetus).
 */
const DEGREE_ENDINGS = { us: ['nominative', 'singular', 'masculine'], a: ['nominative', 'singular', 'feminine'], um: ['accusative', 'singular', 'masculine'],
  i: ['nominative', 'plural', 'masculine'], ae: ['nominative', 'plural', 'feminine'], o: ['ablative', 'singular', 'masculine'], am: ['accusative', 'singular', 'feminine'],
  os: ['accusative', 'plural', 'masculine'], as: ['accusative', 'plural', 'feminine'], is: ['ablative', 'plural', 'masculine'], e: ['vocative', 'singular', 'masculine'],
  orum: ['genitive', 'plural', 'masculine'], arum: ['genitive', 'plural', 'feminine'] };
const COMPARATIVE_ENDINGS = { or: ['nominative', 'singular', 'masculine'], orem: ['accusative', 'singular', 'masculine'], oris: ['genitive', 'singular', 'masculine'],
  ori: ['dative', 'singular', 'masculine'], ore: ['ablative', 'singular', 'masculine'], ores: ['nominative', 'plural', 'masculine'], orum: ['genitive', 'plural', 'masculine'],
  oribus: ['ablative', 'plural', 'masculine'], us: ['nominative', 'singular', 'neuter'], ora: ['nominative', 'plural', 'neuter'] };
function withDegrees(analyses) {
  const cache = new Map();
  return async (form) => {
    const found = (await analyses(form)) ?? [];
    const key = lower(form);
    const sup = /^(.+?)(issim|errim|illim)(us|a|um|i|ae|o|am|os|as|is|e|orum|arum)$/.exec(key);
    const cmp = sup ? null : /^(.{3,}?)i(or|orem|oris|ori|ore|ores|orum|oribus|us|ora)$/.exec(key);
    const m = sup ?? cmp;
    if (!m) return found;
    const spells = (a) => (a.inflections ?? []).some((i) => lower(`${i.stem ?? ''}${i.suffix ?? ''}`) === key);
    if (found.some(spells)) return found;
    if (cache.has(key)) return cache.get(key);
    const stem = m[1];
    const bases = sup && m[2] === 'errim' ? [`${stem}er`, `${stem}erus`] : sup && m[2] === 'illim' ? [`${stem}ilis`] : [`${stem}us`, `${stem}is`, `${stem}em`, `${stem.replace(/r$/, 'er')}`];
    let out = found;
    for (const base of bases) {
      // (a reading that spells the base whole: caecilis is not caecus with an ending, so caecilius is no comparative)
      const adj = ((await analyses(base)) ?? []).find((a) => a.pos === 'adjective' && String(a.definition ?? '').trim() && (a.inflections ?? []).some((i) => lower(`${i.stem ?? ''}${i.suffix ?? ''}`) === base));
      if (!adj) continue;
      const ending = sup ? m[3] : m[2];
      const [kase, number, gender] = (sup ? DEGREE_ENDINGS : COMPARATIVE_ENDINGS)[ending];
      const stemOf = sup ? `${stem}${m[2]}` : `${stem}i`;
      out = [{ ...adj, inflections: [{ stem: stemOf, suffix: ending, pos: 'adjective', declension: adj.declension, conjugation: '', case: kase, number, gender, person: '', tense: '', mood: '', voice: '', degree: sup ? 'superlative' : 'comparative' }] }, ...found.filter((a) => a.pos !== 'adjective')];
      break;
    }
    cache.set(key, out);
    return out;
  };
}

/**
 * The first sense of a dictionary definition, cleaned: "see, look at; consider; (PASS) seem" -> "see". A slash offers
 * words for one slot ("be strong/powerful", "seize/pick/.../tear off"): the sense is everything before the first slash
 * (be strong, seize), never the first word with the last one's ending (seize off).
 */
const alternative = (s) => s.split('/')[0].trim();
/**
 * A definition's English without the dictionary's notes: [examples], (w/DAT) and other bracketed notes, and a
 * capitalised grammatical note with the words after it in its clause (any whatever and INDEF whoever it be: any
 * whatever). A preposition alone in brackets is part of the sense and stays (be in charge (of): be in charge of).
 */
function dictionaryText(definition) {
  return String(definition ?? '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((of|to|with|for|from|on|in|at|by|into|upon|about)\)/g, ' $1 ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(?:and |or )?(?:INDEF|PERS|REFLEX|DEMONS|INTERR|REL|ADJECT|POSS|PRON|ADJ|ADV|CONJ|PREP|ABL|DAT|GEN|ACC|NOM|VOC|LOC)\b[^;,]*/g, ' ')
    .replace(/\s+/g, ' ').replace(/\s+([;,])/g, '$1').trim();
}
export function firstSense(definition) {
  const clean = dictionaryText(definition);
  return alternative(clean.split(/[;,]|\.\s+/)[0] ?? '').replace(/[.!]$/, '');
}

/** A verb's sense: the first of its first sense, but a verb of its own over "be ..." where one is offered (vivo "be
 * alive, live": live), and of words for the same slot ("be strong/powerful") the first. */
export function verbSense(definition) {
  const clean = String(definition ?? '').replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const group = (clean.split(';')[0] ?? '').split(',').map((s) => alternative(s).replace(/^to\s+/, '').replace(/\.$/, '')).filter(Boolean);
  return group.find((s) => !/^be\b/.test(s) && !s.includes(' ')) ?? group[0] ?? '';
}

/** An adjective's sense: the first, unless it is a phrase in "of" and the definition offers a plain word (tantus "of such
 * size; so great": so great), which can stand before a noun. */
export function adjectiveSense(definition) {
  const clean = String(definition ?? '').replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const all = clean.split(/[;,]/).map((s) => alternative(s).replace(/\.$/, '')).filter(Boolean);
  return all.find((s) => !/^of\b/.test(s)) ?? all[0] ?? '';
}

/**
 * The English word for a Latin word, chosen among the dictionary's own: Whitaker lists a word's senses in groups (;) of
 * alternatives (, and /), its core sense first but not always its commonest English (magnus "large, great, big":
 * great; credo "trust, entrust; believe": believe; nascor "be produced spontaneously; be born": be born). Each
 * alternative is scored by how common its key word is in English (server/english-frequency.js, from film and television
 * subtitles), less how far into the definition it stands (by group and by place in its group) and how long it is; the
 * weights are fitted on the site's own Latin and English (scripts/translator/tune-senses.mjs).
 */
const BLOCKS_PARALLEL = !(typeof process !== 'undefined' && process.env?.BLOCKS_OFF);
export const SENSE_WEIGHTS = { group: 3, place: 0.75, phrase: 6, course: 10, wikiStep: 0.5, wikiMiss: 1, wikiCap: 2, wikiFirst: 3.5, freqFloor: 1000, block: 2, repeat: 1 };
if (typeof process !== 'undefined' && process.env?.SENSE_WIKI) [SENSE_WEIGHTS.wikiStep, SENSE_WEIGHTS.wikiMiss, SENSE_WEIGHTS.group, SENSE_WEIGHTS.place, SENSE_WEIGHTS.wikiCap, SENSE_WEIGHTS.wikiFirst, SENSE_WEIGHTS.freqFloor, SENSE_WEIGHTS.block, SENSE_WEIGHTS.repeat] = process.env.SENSE_WIKI.split(',').map(Number);
/** Wiktionary's order of a word's senses, as English key words (server/sense-order.js), or null. */
export const senseOrder = (lemma, pos) => SENSE_ORDER[`${String(lemma ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/j/g, 'i')} ${pos}`]?.split(' ') ?? null;
/** An English word's base, so the course's "sits" meets the dictionary's "sit". */
export function englishBase(word) {
  const w = String(word).toLowerCase();
  if (/ies$/.test(w)) return w.replace(/ies$/, 'y');
  if (/(?:ss|sh|ch|x|z|o)es$/.test(w)) return w.replace(/es$/, '');
  if (/(?:ous|us|is|ss|as)$/.test(w) || /^(?:always|sideways|nowadays)$/.test(w)) return w;
  if (/[^s]s$/.test(w)) return w.replace(/s$/, '');
  return w;
}
/** A sense the dictionary marks for the plural (castrum: "camp (pl.)"; asperum: "difficulties (esp. pl.)"), or null. */
export function pluralOnlySense(definition) {
  const d = String(definition ?? '').replace(/\[[^\]]*\]/g, ' ');
  const m = d.match(/(?:^|[;,]\s*)([^;,()]+?)\s*\((?:esp\.\s*)?pl\.\)/) ?? d.match(/\((?:esp\.\s*)?pl\.\)\s*([^;,()]+)/);
  return m ? m[1].trim().split('/')[0].trim() : null;
}
export function senseAlternatives(definition, proper = false) {
  const clean = dictionaryText(definition);
  const out = [];
  // (";," joins two of the dictionary's entries for the word, each with its own senses in order: deleo's "erase ...;,
  // annihilate ...;, destroy completely ..." are three entries, each one's first sense as much a first sense as the others)
  const groups = BLOCKS_PARALLEL ? clean.split(/;\s*,/).flatMap((block, b) => block.split(';').slice(0, 5).map((g, k) => [g, k, b])) : clean.split(';').slice(0, 5).map((g, k) => [g, k, 0]);
  groups.forEach(([group, g, block]) => {
    let place = 0;
    for (const raw of group.split(',')) {
      const alt = raw.trim().replace(/^to\s+/, '').replace(/[.!]$/, '').replace(/\s+(?:completely|utterly|thoroughly|entirely|totally|wholly|greatly|very much)$/, '');
      // (a capitalised meaning is a note or a name, kept only when asked for: a people's word, Latinus, Latin)
      if (!alt || /w\/|\d|\bpl\b|\bPASS\b|\bL\+S\b/.test(alt) || (!proper && /^[A-Z]/.test(alt))) continue;
      // a slash offers words for one slot, the words before the first and after the last shared by all: be
      // strong/powerful -> be strong, be powerful; be/become master of -> be master of, become master of; wipe/blot out
      const parts = alt.split('/').map((p) => p.trim()).filter(Boolean);
      const lead = parts[0].split(' ');
      const last = parts[parts.length - 1].split(' ');
      const prefix = parts.length > 1 ? lead.slice(0, -1).join(' ') : '';
      // (a particle closing the last word is its own: seize/pick/tear off is seize, pick, tear off; wipe/blot out alike)
      // (nor is the rest of a last part shared whose first word describes the rest, unlike the words before it:
      // letter/dispatch/written communication is letter, dispatch, written communication; set/put in order is shared)
      const describing = (w) => /(?:ed|en|ing|al|ive|ous|ful|ic|ary|ish|less)$/.test(w);
      const ownWhole = last.length > 1 && describing(last[0]) && parts.slice(0, -1).every((p) => p.split(' ').length === 1 && !describing(p));
      const suffix = parts.length > 1 && !ownWhole && !/^(?:off|out|up|away|down|back|over|around|forth|through|apart)$/.test(last.slice(1).join(' ')) ? last.slice(1).join(' ') : '';
      for (const [k, p] of parts.entries()) {
        let words = p.split(' ');
        if (k > 0 && prefix) words = [...prefix.split(' '), ...words];
        if (k < parts.length - 1 && suffix) words = [...words, ...suffix.split(' ')];
        const text = parts.length > 1 ? words.join(' ') : p;
        // (never "be" alone: it is no meaning)
        if (text && text !== 'be') out.push({ text, group: g, place: place++, block });
      }
    }
  });
  return out;
}
/** The word an alternative turns on, never a little word: be born -> born; trust in -> trust; game of dice -> game;
 * upper arm -> arm; come into being -> come. */
const LITTLE = new Set(['a', 'an', 'the', 'in', 'on', 'off', 'to', 'up', 'out', 'of', 'with', 'for', 'at', 'by', 'into', 'away', 'forth', 'down', 'over', 'from', 'about', 'upon', 'as', 'one', 'oneself', 'someone', 'something']);
function keyWord(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const content = words.filter((w) => !LITTLE.has(w));
  if (!content.length) return words[0] ?? '';
  if (content[0] === 'be' && content.length > 1) return content[1];
  const of = words.indexOf('of');
  if (of > 0 && !LITTLE.has(words[of - 1])) return words[of - 1];
  return content[0];
}
/** How many words an alternative really has: "be born" and a verb with its little word (trust in) count as one. */
const lengthOf = (text) => text.toLowerCase().split(/\s+/).filter((w) => w && !LITTLE.has(w) && w !== 'be').length;
// prefer: the English the site's course teaches for the word (data/stages-la.js, through server/course-senses.js), in its
// order: a sense the course teaches is chosen over one it does not (dominus: master, never owner; via: street)
// order: Wiktionary's order of the word's senses (senseOrder): an alternative that is its main sense is preferred, one it
// does not list at all is passed over (deleo: destroy, never erase; fugio: flee, never fly)
// exclude: alternatives the context rules out (a verb English cannot say without an object, where there is none)
export function chooseSense(definition, weights = SENSE_WEIGHTS, prefer = null, orderGiven = null, exclude = null, favour = null) {
  const alts = senseAlternatives(definition);
  if (!alts.length) return '';
  const order = prefer?.length ? null : orderGiven;
  // (Wiktionary's main sense among those Whitaker gives: discedo, leave, depart -> depart, Whitaker having no leave)
  const offered = new Set(alts.map((a) => englishBase(keyWord(a.text))));
  // (a meaning the dictionary gives in more than one of its entries is a main one: differo, postpone/delay/differ ...;
  // differ, disagree: differ)
  const times = new Map();
  for (const a of alts) times.set(a.text, (times.get(a.text) ?? 0) + 1);
  const mainSense = order?.find((k) => offered.has(k)) ?? null;
  let best = null;
  // (where something prefers meanings, only those are chosen among: the course's, or the one a construction needs)
  // (a meaning of two words counts as the course's when it is the course's whole meaning: triclinium, dining room; and a
  // meaning ruled out here is no choice, though the course teaches it: imperat with no one ordered, command, not order)
  // (and only where no one-word meaning of the course's is among the dictionary's: specto, watch, rather than look at)
  const oneWord = (prefer ?? []).some((p) => !/\s/.test(p) && alts.some((a) => englishBase(a.text.toLowerCase().replace(/^(?:to|be)\s+/, '')) === p));
  const preferredAt = (a) => { const b = a.text.toLowerCase().replace(/^(?:to|be)\s+/, ''); return /\s/.test(b) ? (oneWord ? -1 : prefer.indexOf(b)) : prefer.indexOf(englishBase(b)); };
  const isPreferred = (a) => preferredAt(a) >= 0 && !exclude?.has(a.text);
  const pool = prefer?.length && alts.some(isPreferred) ? alts.filter(isPreferred) : alts;
  for (const a of pool) {
    const words = Math.max(1, lengthOf(a.text));
    // (the course's word must be the whole alternative: capio's "take" is no reason to say "take hold")
    const taught = prefer ? preferredAt(a) : -1;
    const score = Math.log(Math.max(rankOf(keyWord(a.text)), taught >= 0 ? 1 : (weights.freqFloor ?? 1))) + weights.group * a.group + (weights.block ?? 0) * (a.block ?? 0) + weights.place * a.place + weights.phrase * (words - 1)
      - (taught >= 0 ? (weights.course ?? 0) : 0)
      + (order ? (order.indexOf(englishBase(keyWord(a.text))) >= 0 ? (weights.wikiStep ?? 0) * Math.min(order.indexOf(englishBase(keyWord(a.text))), weights.wikiCap ?? 9) : (weights.wikiMiss ?? 0)) : 0)
      - (mainSense && mainSense === englishBase(keyWord(a.text)) ? (weights.wikiFirst ?? 0) : 0)
      + (exclude?.has(a.text) ? 1000 : 0)
      - (favour?.has(a.text) ? 1.5 : 0)
      - (weights.repeat ?? 0) * ((times.get(a.text) ?? 1) - 1);
    if (!best || score < best.score) best = { ...a, score };
  }
  return best.text;
}

/** The sense Whitaker gives a verb in the passive ("see, look at; (PASS) seem, appear" -> "seem"), or null. */
export function passiveSense(definition) {
  const m = String(definition ?? '').match(/\(PASS\)\s*([^;,(]+)/);
  return m ? m[1].trim() : null;
}

/** Whitaker's reading of a parsed word: the one with the parser's lemma and part of speech, else its lemma, else its part
 * of speech, else the first. */
async function reading(w, analyses) {
  const all = await lookup(analyses, w.form);
  // (of the entries, those that can have the parse's case and number: castra, accusative plural, is castrum's, camp
  // (pl.), never the rare castra, castrae, whose castra is singular)
  const fits = w.feats.Case && w.feats.Number ? all.filter((a) => (a.inflections ?? []).some((i) => CASES[i.case] === w.feats.Case && NUMBERS[i.number] === w.feats.Number)) : [];
  const RANK = ['very frequent', 'frequent', 'common', 'lesser', 'uncommon', 'very rare'];
  const rankOfReading = (a) => { const i = RANK.indexOf(a.frequency); return i < 0 ? RANK.length : i; };
  const found = (fits.length ? fits : all).slice().sort((a, b) => rankOfReading(a) - rankOfReading(b));
  const lemma = lower(w.lemma).replace(/\d+$/, '');
  const same = (a) => lower(a.lemma) === lemma;
  // (the part of speech before the lemma: denariis is the coin, denarium, not the adjective denarius, worth ten)
  // (the parser's lemma, unless another entry of that part of speech is far commoner: castris is castrum's, a camp,
  // never the very rare castra, castrae)
  const ofKind = found.filter((a) => a.pos === POS[w.upos]);
  const sameKind = ofKind.find(same);
  const commonest = ofKind[0];
  if (sameKind && commonest && rankOfReading(sameKind) - rankOfReading(commonest) >= 3) return commonest;
  return sameKind ?? commonest ?? found.find(same) ?? found[0] ?? null;
}

/** A Whitaker inflection as the parser's features. */
function featsOf(inflection, pos) {
  const f = {};
  if (pos === 'verb') {
    const [tense, aspect] = TENSES[inflection.tense] ?? [];
    if (inflection.mood === 'infinitive') f.VerbForm = 'Inf';
    else if (inflection.mood === 'participle') { f.VerbForm = 'Part'; if (inflection.case) f.Case = CASES[inflection.case]; }
    else { f.VerbForm = 'Fin'; f.Mood = MOODS[inflection.mood]; }
    if (tense) { f.Tense = tense; f.Aspect = aspect; }
    if (inflection.person) f.Person = inflection.person.replace(/\D/g, '');
    if (inflection.voice) f.Voice = inflection.voice === 'passive' ? 'Pass' : 'Act';
  } else if (inflection.case) f.Case = CASES[inflection.case];
  if (inflection.number) f.Number = NUMBERS[inflection.number];
  if (inflection.gender && GENDERS[inflection.gender]) f.Gender = GENDERS[inflection.gender];
  // (and the degree: optimum is bonus's superlative, the best)
  if (pos === 'adjective' && inflection.degree === 'superlative') f.Degree = 'Sup';
  if (pos === 'adjective' && inflection.degree === 'comparative') f.Degree = 'Cmp';
  return f;
}

/**
 * The parser's reading of each word, checked against Whitaker's Words. Where the parser gives a lemma the dictionary does
 * not know for that form (carpe as carpus, an adjective), or a mood the form cannot have (odi as an imperative), the
 * dictionary's reading replaces it; a name the dictionary knows only as a common noun (a capitalised first word, Gladio)
 * becomes that noun. The tree is the parser's, held to two rules of Latin: a sentence with no verb whose root is also a
 * verb form has that verb (festina lente), and a subject is in the nominative.
 */
export async function reconcile(parse, analyses, typedOf = null) {
  const fixed = [];
  for (const w of parse) {
    if (!['NOUN', 'PROPN', 'VERB', 'AUX', 'ADJ'].includes(w.upos)) { fixed.push(w); continue; }
    const found = (await lookup(analyses, w.form)).filter((a) => UPOS_OF[a.pos]);
    const capital = /^\p{Lu}/u.test(w.form);
    const key = nameKey(w.form);
    const firstWord = w.id === parse.find((x) => x.upos !== 'PUNCT' && /\p{L}/u.test(x.form))?.id;
    // a capitalised name of the course's people mid-sentence is that name (cum Agricola advenisset: Agricola, never the
    // farmer); so is a capitalised word whose every common reading is a rare word (Caecilium, never caecilia, blind-worm)
    if (capital && !firstWord && ['NOUN', 'ADJ', 'PROPN', 'VERB'].includes(w.upos)
      && (COURSE_NAMES[key] || (['NOUN', 'PROPN'].includes(w.upos) && found.length && found.every((a) => a.pos === 'noun' && /^[a-z]/.test(a.lemma) && RARE.has(a.frequency))))) {
      fixed.push({ ...w, upos: 'PROPN', lemma: COURSE_NAMES[key] ?? w.lemma });
      continue;
    }
    // a capitalised adjective standing alone as the subject or object, that is a name (the course's or Wiktionary's), is
    // the name: Clemens in horto laborat, Clemens works in the garden, never the merciful one; Decens non venit
    if (capital && w.upos === 'ADJ' && !w.feats.VerbForm && w.feats.Number !== 'Plur' && (COURSE_NAMES[key] || NAME_FORMS.has(key)) && found.every((a) => /^[a-z]/.test(a.lemma))
      && ['nsubj', 'nsubj:pass', 'obj', 'iobj', 'vocative'].includes(w.deprel) && !parse.some((x) => x.head === w.id && ['amod', 'det', 'nmod'].includes(x.deprel))) {
      fixed.push({ ...w, upos: 'PROPN', lemma: COURSE_NAMES[key] ?? w.lemma });
      continue;
    }
    // a capitalised word the dictionary does not know is a name (Metella, Grumio), whatever the parser called it
    if (!found.length) { fixed.push(capital && ['NOUN', 'ADJ'].includes(w.upos) ? { ...w, upos: 'PROPN' } : w); continue; }
    const lemma = lower(w.lemma).replace(/\d+$/, '');
    const same = found.filter((a) => lower(a.lemma) === lemma);
    // a capitalised word mid-sentence that the dictionary reads only by taking a prefix off it (Appia as ap- + pius) is a
    // name: its readings belong to another word
    if (capital && w.id > 1 && ['NOUN', 'ADJ'].includes(w.upos) && found.every((a) => lower(a.lemma).slice(0, 2) !== lower(w.form).slice(0, 2))) { fixed.push({ ...w, upos: 'PROPN' }); continue; }
    // a capitalised word the dictionary knows only as a name is that name (Cerberus, whatever lemma the parser guessed)
    if (capital && ['NOUN', 'ADJ'].includes(w.upos) && found.every((a) => a.pos === 'noun' && /^[A-Z]/.test(a.lemma))) { fixed.push({ ...w, upos: 'PROPN', lemma: found[0].lemma }); continue; }
    // an adjective the dictionary reads only in one degree has it, though the parser left it out (optimum: the best)
    if (w.upos === 'ADJ' && !w.feats.Degree && same.length) {
      const degrees = same.filter((a) => a.pos === 'adjective').flatMap((a) => a.inflections ?? []).map((i) => i.degree);
      const only = ['superlative', 'comparative'].find((d) => degrees.length && degrees.every((x) => x === d));
      if (only) { fixed.push({ ...w, feats: { ...w.feats, Degree: only === 'superlative' ? 'Sup' : 'Cmp' } }); continue; }
    }
    // an "adjective" the dictionary knows only as a noun is that noun (coquus, cook: Grumio est coquus)
    if (w.upos === 'ADJ' && !w.feats.VerbForm && same.length && same.every((a) => a.pos === 'noun') && !found.some((a) => a.pos === 'adjective')) { fixed.push({ ...w, upos: 'NOUN' }); continue; }
    if (w.upos === 'PROPN') {
      const common = found.find((a) => a.pos === 'noun' && /^[a-z]/.test(a.lemma) && /\p{Ll}/u.test(a.definition));
      // a name written in small letters is not a name (spem, hope); a capitalised word is the common noun when the
      // dictionary's common noun is the parser's own lemma, capitalised by its place or as a title (Gladio pugnat;
      // Senatus Populusque Romanus: Populus is populus). A capitalised word with a lemma of its own stays a name, though
      // the dictionary lacks it (Herodias, Mattheum, Abrahae: never dia, mattea, abra)
      // (only where the capital tells nothing: a title-cased line, Senatus Populusque Romanus, or a sentence's first word
      // whose common noun is a frequent one, Gladio pugnat. A name that is also a rare word or an adjective stays a name:
      // Clemens, Felix, Quintus)
      const sameWord = common && lower(common.lemma).replace(/j/g, 'i') === lower(w.lemma).replace(/j/g, 'i').replace(/\d+$/, '');
      const words = parse.filter((x) => x.upos !== 'PUNCT' && /\p{L}/u.test(x.form));
      const titled = words.length > 1 && words.filter((x) => !['que', 've', 'ne'].includes(lower(x.form))).every((x) => /^\p{Lu}/u.test(x.form));
      const first = w.id === words[0]?.id;
      const frequent = ['very frequent', 'frequent', 'common'].includes(common?.frequency);
      // (a name entry: a capitalised headword. A frequent common noun first in the line outweighs an uncommon name the
      // dictionary files beside it: Leo ferocissimus erat, the lion, never Pope Leo)
      const nameEntry = found.some((a) => /^[A-Z]/.test(a.lemma) && !RARE.has(a.frequency)) || found.some((a) => a !== common && /^[A-Z]/.test(a.definition) && /^[a-z]/.test(a.lemma) && a.pos !== 'noun');
      // (a first word no name table knows is the common word, however rare: Senex filio pecuniam dedit, the old man)
      const named = NAME_FORMS.has(nameKey(w.form)) || Boolean(COURSE_NAMES[nameKey(w.form)]);
      if (common && (/^\p{Ll}/u.test(w.form) || (sameWord && (titled || (first && (frequent || !named))) && !nameEntry))) {
        const inf = common.inflections?.find((i) => CASES[i.case] === w.feats.Case) ?? common.inflections?.[0];
        fixed.push({ ...w, upos: 'NOUN', lemma: common.lemma, feats: { ...w.feats, ...(inf ? featsOf(inf, 'noun') : {}) } });
      } else fixed.push(w);
      continue;
    }
    // a finite verb whose every reading in the dictionary, under whatever lemma, has another tense or mood than the
    // parser gives it takes the dictionary's (coquit, which a parser files as a perfect of "coqui": coquo's present)
    if ((w.upos === 'VERB' || w.upos === 'AUX') && w.feats.VerbForm === 'Fin' && w.feats.Tense && !same.length) {
      const verbs = found.filter((a) => a.pos === 'verb').flatMap((a) => a.inflections ?? []).filter((i) => MOODS[i.mood] && TENSES[i.tense]);
      if (verbs.length && !verbs.some((i) => MOODS[i.mood] === w.feats.Mood && TENSES[i.tense][0] === w.feats.Tense)) {
        fixed.push({ ...w, feats: { ...w.feats, ...featsOf(verbs[0], 'verb') } });
        continue;
      }
    }
    if (!same.length) {
      // the parser's lemma is not the dictionary's for this form: the word is left as the parser read it. A change of kind
      // (carpe, an adjective, as the verb carpo) is the judge's to make among the proposals; a lemma the dictionary
      // spells or files differently (iudicium as judicium, propheta under prophetes) is not an error to correct, and
      // replacing it broke more readings on the gold than it mended. Its English comes from the dictionary's reading of
      // the same part of speech, found at gloss time.
      // But a lemma that is no headword of the dictionary at all, for a noun the dictionary reads under one lemma of its
      // own, is the parser's invention: the dictionary's noun, in the parser's case where it has it (scaena, which a
      // parser files as a plural of "scaenum": in scaena, on the stage)
      const nouns = found.filter((a) => a.pos === 'noun');
      if (w.upos === 'NOUN' && nouns.length && nouns.every((a) => lower(a.lemma) === lower(nouns[0].lemma)) && found.every((a) => a.pos === 'noun')) {
        const headwords = ((await analyses(lemma)) ?? []).map((a) => lemmaKeyOf(a.lemma));
        if (!headwords.includes(lemmaKeyOf(lemma))) {
          const inf = nouns[0].inflections?.find((i) => CASES[i.case] === w.feats.Case) ?? nouns[0].inflections?.[0];
          fixed.push({ ...w, lemma: nouns[0].lemma, feats: inf ? { ...w.feats, ...featsOf(inf, 'noun') } : w.feats });
          continue;
        }
      }
      if (true) { fixed.push(w); continue; }
      const a = found[0];
      const inf = a.inflections?.find((i) => !w.feats.Case || CASES[i.case] === w.feats.Case) ?? a.inflections?.[0];
      fixed.push({ ...w, upos: w.upos === 'AUX' && a.pos === 'verb' ? 'AUX' : UPOS_OF[a.pos], lemma: a.lemma, feats: inf ? featsOf(inf, a.pos) : w.feats });
      continue;
    }
    if ((w.upos === 'VERB' || w.upos === 'AUX') && w.feats.Mood) {
      const verbs = same.filter((a) => a.pos === 'verb').flatMap((a) => a.inflections ?? []).filter((i) => MOODS[i.mood]);
      if (verbs.length && !verbs.some((i) => MOODS[i.mood] === w.feats.Mood)) {
        fixed.push({ ...w, feats: { ...w.feats, ...featsOf(verbs[0], 'verb') } });
        continue;
      }
      // (and a tense the form cannot have in its mood: coquit is present, never cooked; the perfect is coxit)
      const inMood = verbs.filter((i) => MOODS[i.mood] === w.feats.Mood && TENSES[i.tense]);
      if (w.feats.Tense && inMood.length && !inMood.some((i) => TENSES[i.tense][0] === w.feats.Tense && (!w.feats.Aspect || TENSES[i.tense][1] === w.feats.Aspect))) {
        const [Tense, Aspect] = TENSES[inMood[0].tense];
        fixed.push({ ...w, feats: { ...w.feats, Tense, Aspect } });
        continue;
      }
    }
    fixed.push(w);
  }
  // Two corrections, each measured on the PROIEL gold and kept only as far as it mends more than it breaks:
  // - a verb the parser makes of a word whose lemma the dictionary knows only as a noun, adjective or pronoun takes the
  //   dictionary's reading (defixio is a noun, enchantment: never the verb "I enchantment"). Nouns, adjectives and pronouns
  //   count as one family here: the dictionary and the treebanks file nihil, nemo, unus differently, and correcting
  //   between them broke 142 readings on the gold for 95 mended;
  // - a pronoun's case the dictionary does not give its lemma becomes the nearest it does (tui is the genitive of tu or
  //   tuus, never a dative). Nouns' and adjectives' cases are left: the dictionary has gaps there.
  // A lemma the dictionary does not know for the form may be a gap in it (names, rare words): the parser's reading stands.
  // (Lemmas are compared with j as i and v as u, which the dictionary and the parsers spell differently.)
  const FAM = { NOUN: 'n', PROPN: 'n', PRON: 'n', DET: 'n', ADJ: 'n', NUM: 'n', VERB: 'v', AUX: 'v' };
  const lemmaKey = (s) => lower(s).replace(/\d+$/, '').replace(/j/g, 'i').replace(/v/g, 'u');
  for (const w of fixed) {
    if (!FAM[w.upos] || OFF_CORRECTION) continue;
    const ofLemma = readingsOf((await analyses(lower(w.form))) ?? [], w.form).filter((r) => FAM[r.upos] && lemmaKey(r.lemma) === lemmaKey(w.lemma));
    if (!ofLemma.length) continue;
    const fits = (r) => (r.feats.Case ?? '') === (w.feats.Case ?? '') && (!r.feats.Number || !w.feats.Number || r.feats.Number === w.feats.Number);
    const sameFamily = ofLemma.filter((r) => FAM[r.upos] === FAM[w.upos]);
    if (!sameFamily.length && FAM[w.upos] === 'v' && w.feats.VerbForm === 'Fin') {
      const near = ofLemma.find(fits) ?? ofLemma.find((r) => r.feats.Case === w.feats.Case) ?? ofLemma[0];
      const feats = { ...near.feats };
      delete feats.Deponent;
      if (near.genders?.length === 1) feats.Gender = near.genders[0];
      Object.assign(w, { upos: near.upos === 'AUX' ? 'AUX' : near.upos, feats });
      continue;
    }
    if (!sameFamily.length || !['PRON', 'DET'].includes(w.upos) || !w.feats?.Case || sameFamily.some(fits)) continue;
    const near = sameFamily.find((r) => r.feats.Number === w.feats.Number && r.feats.Case) ?? sameFamily.find((r) => r.feats.Case) ?? sameFamily[0];
    if (!near.feats.Case) continue;
    w.feats = { ...w.feats, Case: near.feats.Case, Number: near.feats.Number ?? w.feats.Number, ...(near.feats.Person ? { Person: near.feats.Person } : {}), ...(near.feats.PronType ? { PronType: near.feats.PronType } : {}) };
  }
  // every word carries the dictionary's lemma for a reading of its kind (lente as an adverb is lente, slowly, never the
  // parser's lens, lentil): the parser gives the structure, the dictionary the word
  const ADVERBIAL = { ADV: 'adverb', PART: 'adverb', CCONJ: 'conjunction', SCONJ: 'conjunction', ADP: 'preposition', INTJ: 'interjection' };
  for (const w of fixed) {
    const pos = ADVERBIAL[w.upos];
    if (!pos) continue;
    const found = (await lookup(analyses, w.form)).filter((a) => a.pos === pos || (pos === 'adverb' && a.pos === 'conjunction') || (pos === 'conjunction' && a.pos === 'adverb'));
    if (found.length && !found.some((a) => lower(a.lemma) === lower(w.lemma))) w.lemma = found[0].lemma;
  }
  // (a root adjective is never turned into a verb here: festina lente's verb is the judge's to find among the proposals,
  // and the turn broke real adjective predicates, exilis, inanis, grata, on the gold)
  // a "subject" in another case is a phrase (the ablative, where the form allows it) or, in the accusative of a finite
  // verb, its object. The subject of an infinitive (dicit puellam venire) or of a participle (urbe capta, the ablative
  // absolute) stays.
  for (const w of fixed) {
    if (!w.deprel.startsWith('nsubj') || !w.feats.Case || w.feats.Case === 'Nom' || !['NOUN', 'PROPN', 'ADJ'].includes(w.upos)) continue;
    const head = fixed.find((h) => h.id === w.head);
    if (['Inf', 'Part', 'Gdv', 'Ger'].includes(head?.feats.VerbForm)) continue;
    if (w.feats.Case === 'Acc') { if (head?.feats.VerbForm === 'Fin') w.deprel = 'obj'; continue; }
    if (w.feats.Case === 'Dat' || w.feats.Case === 'Abl') {
      const cases = (await lookup(analyses, w.form)).flatMap((a) => a.inflections ?? []).map((i) => CASES[i.case]);
      if (cases.includes('Abl')) w.feats = { ...w.feats, Case: 'Abl' };
    }
    w.deprel = 'obl';
  }
  // a name the dictionary cannot decline (Grumio, Metella: its ending says nothing sure of its case), standing without a
  // preposition by a finite verb that has no subject, is that verb's subject (Grumio in culina laborat: Grumio works). (After the rule above, which makes a "subject" the
  // parser gives an ablative into a phrase: a name's case is the parser's guess)
  for (const v of fixed) {
    if (!(['VERB', 'AUX'].includes(v.upos) && v.feats.VerbForm === 'Fin') || (v.feats.Person && v.feats.Person !== '3')) continue;
    if (fixed.some((x) => x.head === v.id && x.deprel.startsWith('nsubj'))) continue;
    const name = fixed.find((x) => x.head === v.id && x.upos === 'PROPN' && ['obl', 'obj', 'iobj', 'nmod', 'dep', 'vocative'].includes(x.deprel.split(':')[0])
      && !fixed.some((c) => c.head === x.id && c.deprel === 'case'));
    if (!name || (await lookup(analyses, name.form)).length) continue;
    name.deprel = 'nsubj';
    name.feats = { ...name.feats, Case: 'Nom', Number: v.feats.Number ?? 'Sing' };
  }
  const nominal = (x) => ['NOUN', 'PROPN', 'PRON'].includes(x?.upos);
  const byId = new Map(fixed.map((x) => [x.id, x]));
  // a noun's number, where the parser left it out, is the one every reading of the form in that case has (denariis:
  // plural, ten denarii)
  for (const w of fixed) {
    if (!['NOUN', 'PROPN', 'ADJ'].includes(w.upos) || w.feats.Number || !w.feats.Case) continue;
    const numbers = new Set((await lookup(analyses, w.form)).flatMap((a) => (a.inflections ?? []).filter((i) => CASES[i.case] === w.feats.Case).map((i) => NUMBERS[i.number])).filter(Boolean));
    if (numbers.size === 1) w.feats = { ...w.feats, Number: [...numbers][0] };
  }
  // a verb form with a case is a participle (or gerundive): the parser that left out its form still gave its case
  for (const w of fixed) {
    if (!['VERB', 'AUX'].includes(w.upos) || w.feats.VerbForm || !w.feats.Case) continue;
    const inf = (await lookup(analyses, w.form)).filter((a) => a.pos === 'verb').flatMap((a) => a.inflections ?? []).find((i) => i.mood === 'participle' && CASES[i.case] === w.feats.Case);
    w.feats = { ...w.feats, ...(inf ? featsOf(inf, 'verb') : { VerbForm: 'Part' }), Case: w.feats.Case };
  }
  for (const w of fixed) {
    const head = byId.get(w.head);
    // a noun with its preposition hung on a noun is that noun's phrase, whatever the parser called the link (deus ex
    // machina: the god from the machine)
    if (nominal(w) && nominal(head) && ['orphan', 'advcl', 'dep'].includes(w.deprel.split(':')[0]) && fixed.some((c) => c.head === w.id && c.deprel === 'case')
      && !fixed.some((c) => c.head === head.id && c.deprel === 'cop')) w.deprel = 'nmod';
  }
  // a copula's noun with no subject, and a "genitive" hung on it that the dictionary also reads as a nominative of the
  // copula's number: that word is the subject (Cerberus est canis: canis is the nominative, not "of the dog")
  for (const p of fixed) {
    const cop = fixed.find((c) => c.head === p.id && c.deprel === 'cop');
    if (!cop || !nominal(p) || p.feats.Case !== 'Nom' || fixed.some((x) => x.head === p.id && x.deprel.startsWith('nsubj'))) continue;
    const g = fixed.find((x) => x.head === p.id && ['nmod', 'appos'].includes(x.deprel) && x.upos === 'NOUN' && !fixed.some((c) => c.head === x.id && ['case', 'det', 'amod'].includes(c.deprel)));
    if (!g) continue;
    const number = cop.feats.Number ?? 'Sing';
    const nom = (await lookup(analyses, g.form)).some((a) => a.pos === 'noun' && lower(a.lemma) === lower(g.lemma) && (a.inflections ?? []).some((i) => i.case === 'nominative' && NUMBERS[i.number] === number));
    if (!nom) continue;
    g.deprel = 'nsubj';
    g.feats = { ...g.feats, Case: 'Nom', Number: number };
  }
  // a nominative participle hung on a verb as its clause, that cannot be said of the verb's subject (another number), by
  // a verb with no object, is the verb's object where the form can be accusative: a participle for people (audentes
  // fortuna iuvat: fortune helps the daring)
  for (const p of fixed) {
    if (p.feats.VerbForm !== 'Part' || p.feats.Case !== 'Nom' || p.deprel.split(':')[0] !== 'advcl' || fixed.some((c) => c.head === p.id && !['punct', 'advmod'].includes(c.deprel))) continue;
    const v = byId.get(p.head);
    const s = fixed.find((x) => x.head === v?.id && x.deprel.startsWith('nsubj'));
    if (!v || v.feats.VerbForm !== 'Fin' || !s || !s.feats.Number || s.feats.Number === p.feats.Number || fixed.some((x) => x.head === v.id && ['obj', 'ccomp', 'xcomp'].includes(x.deprel))) continue;
    const acc = (await lookup(analyses, p.form)).some((a) => (a.inflections ?? []).some((i) => i.case === 'accusative' && NUMBERS[i.number] === p.feats.Number));
    if (!acc) continue;
    p.deprel = 'obj';
    p.feats = { ...p.feats, Case: 'Acc' };
  }
  // a verb that governs a dative or an ablative (pareo, credo, utor) takes no infinitive: a bare infinitive hung on it
  // that the dictionary also reads as a noun in that case, with no object of its own, is that noun (milites duci parent:
  // duci is the dative of dux, they obey the leader)
  for (const v of fixed) {
    if (!CASE_OBJECT_VERBS.has(lower(v.lemma).replace(/\d+$/, ''))) continue;
    if (fixed.some((x) => x.head === v.id && x.deprel.startsWith('obl') && ['Dat', 'Abl'].includes(x.feats.Case) && !fixed.some((c) => c.head === x.id && c.deprel === 'case'))) continue;
    const inf = fixed.find((x) => x.head === v.id && ['xcomp', 'ccomp', 'advcl', 'csubj'].includes(x.deprel.split(':')[0]) && x.feats.VerbForm === 'Inf' && !fixed.some((c) => c.head === x.id && c.deprel !== 'punct'));
    if (!inf) continue;
    const noun = readingsOf((await analyses(lower(inf.form))) ?? [], inf.form).find((r) => r.upos === 'NOUN' && ['Dat', 'Abl'].includes(r.feats.Case));
    if (!noun) continue;
    inf.upos = 'NOUN';
    inf.lemma = noun.lemma;
    inf.feats = { Case: noun.feats.Case, Number: noun.feats.Number ?? 'Sing', ...(noun.genders?.length === 1 ? { Gender: noun.genders[0] } : {}) };
    inf.deprel = 'obl';
  }
  // a verb the parse makes of a word whose typed vowel lengths no form of that verb has is not that verb (milites duci
  // parent: ducī, short u, is dux's dative; the verb's is dūcī, long ū): the dictionary's other reading whose forms have
  // those lengths takes its place, a noun in its case (only where the text is written with macrons, and the verb's
  // lengths are the site's own, data/verbs-la.js)
  if (typedOf) {
    for (const w of fixed) {
      const t = typedOf(w);
      if (!t || !['VERB', 'AUX'].includes(w.upos)) continue;
      const forms = verbMacronForms(lower(w.lemma));
      if (!forms || forms.has(t) || ![...forms].some((f) => plain(f) === plain(t))) continue;
      const other = nominalReadingWithLengths((await analyses(lower(w.form))) ?? [], t);
      if (!other) continue;
      w.upos = other.upos;
      w.lemma = other.lemma;
      w.feats = other.feats;
      const base = w.deprel.split(':')[0];
      if (['xcomp', 'ccomp', 'advcl', 'csubj', 'dep', 'parataxis'].includes(base)) w.deprel = other.feats.Case === 'Nom' ? 'nsubj' : other.feats.Case === 'Acc' ? 'obj' : 'obl';
    }
  }
  return fixed;
}

/** Every form the site's conjugator gives a verb, with its macrons (data/verbs-la.js principal parts), or null. */
const VERB_FORMS = new Map();
function verbMacronForms(lemma) {
  if (VERB_FORMS.has(lemma)) return VERB_FORMS.get(lemma);
  const parts = [...COMMON_VERBS.map(([p]) => p), ...Object.values(MODEL_VERBS).map((m) => m.parts)].find((p) => plain(p.split(',')[0]).trim().toLowerCase() === lemma);
  let out = null;
  if (parts) {
    out = new Set();
    const walk = (x) => { if (typeof x === 'string') x.split(/[\s,/]+/).forEach((f) => f && out.add(f.toLowerCase())); else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
    try { walk(conjugate(parts).table); } catch { out = null; }
  }
  VERB_FORMS.set(lemma, out);
  return out;
}

/** The dictionary's noun or adjective reading of a word whose declined forms have the typed lengths (duci: dux, the
 * dative), with that case and number, or null. The endings' lengths are the decliner's; the stem is the typed one. */
function nominalReadingWithLengths(found, typed) {
  for (const a of found) {
    if (!['noun', 'adjective'].includes(a.pos)) continue;
    const parts = (a.principalParts ?? []).map((p) => String(p).split(' ')[0]);
    let r = null;
    try { r = a.pos === 'noun' ? declineNoun(parts[0], parts[1], a.gender) : declineAdjective(parts); } catch { r = null; }
    if (!r?.ok || !r.table) continue;
    const hits = [];
    const walk = (x, path) => { if (typeof x === 'string') { if (x.toLowerCase() === typed) hits.push(path); } else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, [...path, k]); };
    walk(r.table, []);
    if (!hits.length) continue;
    const path = hits[0];
    const kase = path.map((k) => CASES[k]).find(Boolean);
    const number = path.map((k) => NUMBERS[k]).find(Boolean);
    const gender = path.map((k) => GENDERS[k]).find(Boolean) ?? GENDERS[a.gender];
    return { upos: a.pos === 'noun' ? 'NOUN' : 'ADJ', lemma: a.lemma, feats: { ...(kase ? { Case: kase } : {}), ...(number ? { Number: number } : {}), ...(gender ? { Gender: gender } : {}) } };
  }
  return null;
}

const UPOS_IS = { NOUN: ['noun'], PROPN: ['noun'], VERB: ['verb'], AUX: ['verb'], ADJ: ['adjective', 'verb', 'numeral'], ADV: ['adverb'], PRON: ['pronoun'], DET: ['pronoun', 'adjective'], ADP: ['preposition'], CCONJ: ['conjunction'], SCONJ: ['conjunction', 'adverb'], NUM: ['numeral', 'adjective'], PART: ['adverb', 'conjunction', 'interjection'], INTJ: ['interjection'] };
/** How many of a parse's words have a lemma and part of speech Whitaker's Words gives for that form. */
export async function agreement(parse, analyses) {
  let score = 0;
  for (const w of parse) {
    if (w.upos === 'PUNCT') continue;
    const lemma = lower(w.lemma).replace(/\d+$/, '');
    if ((await lookup(analyses, w.form)).some((a) => lower(a.lemma) === lemma && (UPOS_IS[w.upos] ?? []).includes(a.pos))) score += 1;
  }
  return score;
}

/** The lookups the engine asks for, answered from Whitaker's Words and Wiktionary. */
function engineDeps(services, { question, exclaim }) {
  const activeMeaning = new Set();
  // a deponent known from the dictionary (its first principal part in -or: oblitus is obliviscor's), whatever lemma the
  // parser gave
  const deponents = new Set();
  const pluralSenses = new Set();
  const { analyses } = services;
  const taught = (r) => COURSE_SENSES[`${lower(r?.lemma ?? '')} ${r?.pos}`] ?? null;

  return {
    question,
    exclaim,
    async gloss(w, context = {}) {
      if (w.upos === 'PUNCT') return '';
      const r = await reading(w, analyses);
      // (an ordinal, which the dictionary gives as "3th - (ORD ...)": third)
      const ordinal = /^(\d+)th - \(ORD/.exec(String(r?.definition ?? ''));
      if (ordinal) return ordinalWord(Number(ordinal[1]));
      if (r?.pos === 'verb' && (/or$/.test(lower(r.lemma)) || /or$/.test(lower(r.principalParts?.[0] ?? '')))) deponents.add(w.id);
      // a name: the dictionary's English for it (Romae: Rome), else the name as written
      // (a capitalised common noun, personified, is its meaning with a capital: Amori, to Love; never the Latin form)
      if (w.upos === 'PROPN') {
        if (COURSE_NAMES[nameKey(w.form)]) return COURSE_NAMES[nameKey(w.form)];
        // (a name in the plural whose entry gives no plural sense is a town's plural name, said in Latin: Pompeiis,
        // at Pompeii; never the gens Pompeius)
        if (r && /^[A-Z]/.test(r.lemma) && w.feats.Number === 'Plur' && !/\(pl\.\)|\bpl\b/.test(r.definition)) {
          const l = plain(r.lemma);
          return /us$/.test(l) ? l.replace(/us$/, 'i') : /a$/.test(l) ? l.replace(/a$/, 'ae') : /um$/.test(l) ? l.replace(/um$/, 'a') : l;
        }
        if (r && /^[A-Z]/.test(r.definition)) return firstSense(r.definition);
        const common = r?.pos === 'noun' ? (chooseSense(r.definition, SENSE_WEIGHTS, taught(r), senseOrder(r.lemma, r.pos)) || firstSense(r.definition)) : '';
        // (only a noun the dictionary has no name for: Amori, to Love; Marcus stays a name, and Felix, an adjective)
        if (common && !(await lookup(analyses, w.form)).some((a) => /^[A-Z]/.test(a.lemma))) return common.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
        return nameNominative(w);
      }
      // a finite passive with a passive sense of its own is that sense, active: videtur, he seems
      if (w.feats.Voice === 'Pass' && w.feats.VerbForm === 'Fin' && passiveSense(r?.definition)) {
        activeMeaning.add(w.id);
        return passiveSense(r.definition).replace(/^to\s+/, '');
      }
      // a noun in the plural with a sense the dictionary gives for the plural: that sense (castra: camp)
      if (w.upos === 'NOUN' && w.feats.Number === 'Plur' && r?.pos === 'noun' && pluralOnlySense(r.definition)) {
        pluralSenses.add(w.id);
        return pluralOnlySense(r.definition).replace(/^to\s+/, '').replace(/^the\s+/, '');
      }
      // the course's own English for a word it teaches (server/course-senses.js: dominus, master; agit, does), the commonest
      // of its meanings; else the dictionary's own words, the commonest English for the sense it puts first (chooseSense)
      const content = ['NOUN', 'VERB', 'AUX', 'ADJ'].includes(w.upos) && ['noun', 'verb', 'adjective'].includes(r?.pos);
      // (a verb's first meaning in the course, where Whitaker's lacks it: agit, does; else the course's meanings that are
      // Whitaker's too, chosen among as Whitaker's are: magnus, great; via, road; sanus, healthy)
      // (a person as the object: no meaning said "for" something wanted, petivit furem, attacked the thief, never "begged
      // for the thief": Latin asks a person with ab)
      const personObject = content && r.pos === 'verb' && context.objectNoun && services.personNoun ? await services.personNoun(context.objectNoun) : false;
      const course = content ? (taught(r) ?? null)?.filter((c) => !(personObject && / for$/.test(c))) ?? null : null;
      if (course?.length && r.pos === 'verb' && !senseAlternatives(r.definition).some((a) => englishBase(a.text.toLowerCase().replace(/^(?:to|be)\s+/, '')) === englishBase(course[0]))) return course[0];
      // (a word with a capitalised headword, a people's or a place's, says its first capitalised meaning of one word, the
      // proper adjective or the people: Latinus, Latin, never "of Latin"; Pompeianus, Pompeian; Afer, African)
      if (content && /^[A-Z]/.test(r.lemma) && ['noun', 'adjective'].includes(r.pos)) {
        const proper = senseAlternatives(r.definition, true).map((a) => a.text).find((t) => /^\p{Lu}[\p{L}-]*$/u.test(t));
        if (proper) return proper;
      }
      // (a noun whose course meaning, first in the course, Whitaker gives as the head of a compound: that meaning, scaena,
      // "theater stage": stage)
      if (course?.length && r.pos === 'noun' && !/\s/.test(course[0]) && !senseAlternatives(r.definition).some((a) => englishBase(a.text.toLowerCase()) === englishBase(course[0]))
        && senseAlternatives(r.definition).some((a) => /\s/.test(a.text) && englishBase(a.text.toLowerCase().split(' ').pop()) === englishBase(course[0]))) return course[0];
      // (a noun or adjective none of whose course meanings is Whitaker's: the course's, tablinum, study)
      if (course?.length && r.pos !== 'verb' && !senseAlternatives(r.definition).some((a) => course.some((c) => englishBase(a.text.toLowerCase()) === englishBase(c)))) return course[0];
      // (a verb with no object: none of the senses English cannot say without one, inhabit; an adjective with its
      // complement: a sense English says with a preposition, worthy of, where there is one)
      let exclude = null;
      let prefer = course;
      // (a common noun never says the name the dictionary lists under it: leo, lion, never Leo)
      if (content && r.pos === 'noun') {
        const named = senseAlternatives(r.definition).map((a) => a.text).filter((t) => /^\p{Lu}/u.test(t) && nameKey(t) === nameKey(r.lemma));
        if (named.length && named.length < senseAlternatives(r.definition).length) exclude = new Set(named);
      }
      if (content && r.pos === 'verb' && context.object === false && services.transitiveOnly) {
        exclude = new Set();
        for (const a of senseAlternatives(r.definition)) if (await services.transitiveOnly(a.text.replace(/^(?:to|be)\s+/, '').split(' ')[0])) exclude.add(a.text);
        if (exclude.size === senseAlternatives(r.definition).length) exclude = null;
      }
      // (a verb with an object: none of the senses English cannot say with one, appear, unless a preposition carries it,
      // listen to; pareo duci, he obeys the leader)
      // (with an accusative object only a "be" meaning is ruled out, be alive: vitam vivit, he lives a life; with the
      // dative or ablative the verb governs, any verb English says mostly without an object too: pareo duci, he obeys)
      if (content && r.pos === 'verb' && context.object === true && !context.passive && services.intransitiveMostly) {
        exclude = new Set();
        for (const a of senseAlternatives(r.definition)) {
          const words = a.text.split(' ');
          if (TRAILING_PREPOSITION.test(a.text)) continue;
          if (words[0] === 'be' || (context.caseObject && await services.intransitiveMostly(words[0]))) exclude.add(a.text);
        }
        if (exclude.size === senseAlternatives(r.definition).length) exclude = null;
      }
      // (a verb whose dictionary senses are marked with a case it does not have here, and with no object, is used
      // absolutely: its meanings that need a complement drop out (strive, which is "strive after" with the dative;
      // be eager for; desire, which English says of something), and where none of the dictionary's is left, the sense
      // Wiktionary gives without the case is the meaning: Athenis studebat, he was studying at Athens; milites parent,
      // the soldiers obey, keeps obey, which English says alone)
      const marked = content && r.pos === 'verb' && !context.object && !context.passive ? CONSTRUCTIONS[plain(lower(r.lemma)).replace(/j/g, 'i')] : null;
      if (marked && !marked.some(([m]) => [...m].some((x) => context.cases?.includes(MARK_CASE[x])))) {
        const needsCase = new Set(marked.filter(([m]) => /[DAG]/.test(m)).flatMap(([, alts]) => alts.filter((a) => / (?:to|for|after|with|in|on|of|at|from)$/.test(a)).map((a) => englishBase(keyWord(a)))));
        const standsAlone = async (text) => !TRAILING_PREPOSITION.test(text) && !/ after$/.test(text) && !needsCase.has(englishBase(keyWord(text)))
          && !(services.transitiveMostly && await services.transitiveMostly(text.replace(/^(?:to|be)\s+/, '').split(' ')[0]) && !(services.intransitiveSense && await services.intransitiveSense(text.replace(/^(?:to|be)\s+/, '').split(' ')[0])));
        const own = [];
        for (const a of senseAlternatives(r.definition)) if (await standsAlone(a.text)) own.push(a.text);
        if (!own.length) {
          for (const late of [false, true]) {
            for (const [m, alts] of marked) {
              if (/[DAG]/.test(m) || m.includes('L') !== late) continue;
              for (const a of alts) if (await standsAlone(a)) return a;
            }
          }
        } else {
          exclude = new Set(senseAlternatives(r.definition).map((a) => a.text).filter((t) => !own.includes(t)));
          // (Whitaker's first meaning, where English says it alone, stays the meaning: milites parent, the soldiers obey)
          const first = senseAlternatives(r.definition)[0]?.text;
          if (first && own.includes(first)) return first;
        }
      }
      // (a verb with the case Wiktionary marks some of its senses for: those senses, as Whitaker words them where English
      // says that word with its object (placet mihi, it pleases me; paret duci, he obeys the leader), else Wiktionary's
      // first in its own words (litteris studet, he dedicates himself to literature: never "strives the letters")
      const withCase = content && r.pos === 'verb' && !context.passive ? CONSTRUCTIONS[plain(lower(r.lemma)).replace(/j/g, 'i')] : null;
      const markedHere = withCase?.filter(([m]) => [...m].some((x) => context.cases?.includes(MARK_CASE[x]))) ?? [];
      if (markedHere.length) {
        const markedAlts = markedHere.flatMap(([, alts]) => alts);
        const keys = new Set(markedAlts.map((a) => englishBase(keyWord(a))));
        const fit = [];
        // (a word of Whitaker's fits where Wiktionary's sense with that word is said as Whitaker says it: bare, please;
        // or with the same preposition. Whitaker's bare strive is not Wiktionary's "strive after")
        const prepOf = (t) => / (for|at|to|of|with|about|upon|on|in|into|after)$/.exec(t)?.[1] ?? null;
        for (const a of senseAlternatives(r.definition)) {
          const key = englishBase(keyWord(a.text));
          if (!keys.has(key)) continue;
          if (markedAlts.some((m) => englishBase(keyWord(m)) === key && prepOf(m) === prepOf(a.text))) fit.push(a.text);
        }
        if (fit.length) {
          prefer = fit.map((t) => (/\s/.test(t) ? t.toLowerCase() : englishBase(t.toLowerCase())));
          if (exclude) for (const t of fit) exclude.delete(t);
        } else {
          const own = markedAlts.find((a) => /^[a-z]/.test(a) && !/\b(?:or|someone|something)\b/.test(a));
          if (own) return own;
        }
      }
      // (Whitaker's own case note on a sense, where the verb has that case: egeo, "need (w/GEN/ABL)": non egent medico,
      // they do not need a doctor; never lack, a meaning English says of something missing)
      if (content && r.pos === 'verb' && !markedHere.length && context.cases?.length) {
        const NOTE = { GEN: 'Gen', ABL: 'Abl', DAT: 'Dat', ACC: 'Acc' };
        const noted = [];
        for (const m of String(r.definition).matchAll(/(?:^|[;,]\s*)([a-z][a-z' ]*?)\s*\(w\/((?:GEN|ABL|DAT|ACC)(?:\/(?:GEN|ABL|DAT|ACC))*)\)/g)) {
          if (m[2].split('/').some((c) => context.cases.includes(NOTE[c]))) noted.push(m[1].trim());
        }
        const offered = senseAlternatives(r.definition).map((a) => a.text);
        const fit = noted.filter((t) => offered.includes(t));
        if (fit.length) {
          prefer = fit.map((t) => (/\s/.test(t) ? t : englishBase(t)));
          if (exclude) for (const t of fit) exclude.delete(t);
        }
      }
      if (personObject) {
        const wanting = senseAlternatives(r.definition).map((a) => a.text).filter((t) => / for$/.test(t));
        if (wanting.length && wanting.length < senseAlternatives(r.definition).length) {
          exclude = new Set([...(exclude ?? []), ...wanting]);
          if (prefer) prefer = prefer.filter((p) => !wanting.some((t) => englishBase(t) === p || t === p));
          if (prefer && !prefer.length) prefer = null;
        }
      }
      // (make or do, where both are meanings: a noun object is made, iter facit, he makes the journey; a pronoun or no
      // object is done, quid facis? what are you doing)
      if (content && r.pos === 'verb' && context.makeOrDo) {
        const both = senseAlternatives(r.definition).map((a) => a.text);
        if (both.includes('make') && both.includes('do')) prefer = [context.makeOrDo];
      }
      // (a predicate wants an English verb that takes one: elected consul, never created consul)
      if (content && r.pos === 'verb' && context.predicate) {
        const naming = senseAlternatives(r.definition).map((a) => a.text).filter((t) => PREDICATE_VERBS.includes(t)).sort((a, b) => PREDICATE_VERBS.indexOf(a) - PREDICATE_VERBS.indexOf(b));
        if (naming.length) prefer = [naming[0]];
      }
      // (a genitive of the charge wants the English verb that takes it: accused of treason, never blamed of)
      if (content && r.pos === 'verb' && context.charge) {
        const charging = senseAlternatives(r.definition).map((a) => a.text).filter((t) => ['accuse', 'convict', 'acquit', 'condemn', 'charge'].includes(t));
        if (charging.length) prefer = charging;
      }
      // (a verb with no object: a meaning English says without one is preferred, differunt: they differ, not delay)
      let intransitive = null;
      if (content && r.pos === 'verb' && context.object === false && services.intransitiveMostly) {
        intransitive = new Set();
        for (const a of senseAlternatives(r.definition)) if (!/^be /.test(a.text) && await services.intransitiveMostly(a.text.split(' ')[0])) intransitive.add(a.text);
      }
      // (an adjective said of a noun: the meaning Wiktionary restricts to that noun, or to what it is: magna voce, in a
      // loud voice, loud being said of a sound and a voice being one)
      if (content && r.pos === 'adjective' && context.modifies && services.adjectiveDomain) {
        const kind = await services.nounKind?.(context.modifies);
        const words = senseAlternatives(r.definition).map((a) => a.text).filter((t) => !/\s/.test(t)).slice(0, 24);
        const domains = await Promise.all(words.map((t) => services.adjectiveDomain(t)));
        const fit = words.find((t, i) => domains[i] && (domains[i] === context.modifies || domains[i] === kind));
        if (fit) return fit;
      }
      if (content && r.pos === 'adjective' && context.complement && services.adjectivePreposition) {
        const withPrep = senseAlternatives(r.definition).map((a) => a.text).filter((t) => !/\s/.test(t) && services.adjectivePreposition(t));
        const both = prefer ? withPrep.filter((t) => prefer.includes(englishBase(t))) : withPrep;
        if (both.length) prefer = both;
      }
      const sense = content ? (chooseSense(r.definition, SENSE_WEIGHTS, prefer, senseOrder(r.lemma, r.pos), exclude, intransitive) || firstSense(r.definition))
        : (w.upos === 'DET' && r?.pos === 'adjective' ? adjectiveSense(r.definition) : firstSense(r?.definition));
      return sense ? sense.replace(/^to\s+/, '') : plain(w.form);
    },
    verbForms: services.verbForms,
    pluralOf: services.pluralOf,
    adjectiveForms: services.adjectiveForms,
    uncountable: services.uncountable,
    placePreposition: services.placePreposition,
    goalPreposition: services.goalPreposition,
    personNoun: services.personNoun,
    goesInto: services.goesInto,
    adjectiveDomain: services.adjectiveDomain,
    nounKind: services.nounKind,
    adjectivePreposition: services.adjectivePreposition,
    pluralSense: (w) => pluralSenses.has(w.id),
    /** Whether the dictionary reads the word in this case (castris: dative too). */
    canBe: async (w, kase) => (await lookup(analyses, w.form)).some((a) => (a.inflections ?? []).some((i) => i.case === kase)),
    canBeNumber: async (w, kase, number) => (await lookup(analyses, w.form)).some((a) => (a.inflections ?? []).some((i) => i.case === kase && i.number === number)),
    /** An adjective's noun sense, where the dictionary has one (Romanus: Roman; amicus: friend), or for a neuter its
     * neuter noun's (aspera: asperum, difficulties (esp. pl.)). */
    async nounSense(w) {
      const l = lower(w.lemma);
      const neuters = w.feats.Gender === 'Neut' ? [l.replace(/us$/, 'um'), l.replace(/er$/, 'erum'), l.replace(/er$/, 'rum'), l.replace(/is$/, 'e')] : [];
      const found = (await lookup(analyses, w.form)).filter((a) => a.pos === 'noun');
      const noun = found.find((a) => lower(a.lemma) === l) ?? found.find((a) => neuters.includes(lower(a.lemma)));
      if (!noun) return null;
      if (w.feats.Number === 'Plur' && pluralOnlySense(noun.definition)) { pluralSenses.add(w.id); return pluralOnlySense(noun.definition).replace(/^the\s+/, ''); }
      return firstSense(noun.definition).replace(/^the\s+/, '');
    },
    perfectIsPresent: (w) => PERFECT_ONLY.has(lower(w.lemma)),
    /** The adjective's meaning English says only after the verb (solus: alone), where it has one. */
    async predicativeSense(w) {
      const r = await reading(w, analyses);
      if (!r || r.pos !== 'adjective' || !services.predicativeOnly) return null;
      return senseAlternatives(r.definition).map((a) => a.text).find((t) => !/\s/.test(t) && services.predicativeOnly(t)) ?? null;
    },
    /** Whether the dictionary gives the verb a sense said of "it" (placeo: "it is pleasing"; licet: "it is permitted"). */
    async impersonalSense(w) {
      const r = await reading(w, analyses);
      return r?.pos === 'verb' && /(?:^|[;,]\s*)it (?:is|was|seems|pleases|happens)\b/.test(String(r.definition ?? ''));
    },
    /** The adjective the dictionary lists under a participle's own form (natus: born), or null. */
    async participleAdjective(w) {
      const nominative = /nt(?:es|is|i|em|e|ium|ibus|ia)$/.test(lower(w.form)) ? lower(w.form).replace(/nt(?:es|is|i|em|e|ium|ibus|ia)$/, 'ns') : lower(w.form).replace(/(a|um|i|ae|os|as|is|o|am)$/, 'us');
      const adj = (await lookup(analyses, w.form)).find((a) => a.pos === 'adjective' && [lower(w.form), nominative].includes(lower(a.lemma)));
      if (!adj) return null;
      const sense = chooseSense(adj.definition, SENSE_WEIGHTS, taught(adj), senseOrder(adj.lemma, 'adjective')) || firstSense(adj.definition);
      return sense && !/\s/.test(sense) ? sense : null;
    },
    // a deponent (its lemma in -or: loquor, sequor) is active in meaning in its passive forms
    deponent: (w) => activeMeaning.has(w.id) || deponents.has(w.id) || /r$/.test(lower(w.lemma)),
  };
}

/** The sentences of a text: "Unde venīs?" "Lūtētiā veniō." is two. Macrons are taken off (the parser reads plain letters). */
export function sentencesOf(text) {
  return plain(text).replace(/["“”«»„]/g, ' ').match(/[^.?!;]+[.?!;]*/g)?.map((s) => s.trim()).filter((s) => /\p{L}/u.test(s)) ?? [];
}

const ENCLITIC = /^(.{2,}?)(ne|que|ve)$/i;
const OFF_CORRECTION = typeof process !== 'undefined' && Boolean(process.env?.OFF_CORRECTION);
const GENERAL_OFF = typeof process !== 'undefined' && Boolean(process.env?.GENERAL_OFF);
export const GRAMMAR_MAX_WORDS = 12;
/**
 * A sentence's words and punctuation, with -que, -ve and -ne taken off as words of their own: where the dictionary
 * itself reads the word as stem and enclitic (virumque: virum + que; populusque), or where it knows the stem but not the
 * whole (habitasne: habitas + ne). A word the dictionary reads whole stays whole (itaque, neque, quoque, undique).
 * [{ form, punct, enclitic }]
 */
export async function tokenize(sentence, analyses) {
  const out = [];
  for (const piece of sentence.match(/[\p{L}\p{M}]+|[^\s\p{L}\p{M}]/gu) ?? []) {
    if (!/\p{L}/u.test(piece)) { out.push({ form: piece, punct: true }); continue; }
    const m = piece.match(ENCLITIC);
    if (m) {
      const whole = (await analyses(lower(piece))) ?? [];
      const tackon = whole.some((a) => lower(a.lemma) === lower(m[2]) && a.pos === 'conjunction');
      const unknown = !whole.some((a) => String(a.definition ?? '').trim());
      if (tackon || (unknown && (await lookup(analyses, m[1])).length)) {
        out.push({ form: m[1] }, { form: m[2], enclitic: true });
        continue;
      }
    }
    out.push({ form: piece });
  }
  await recase(out, analyses);
  // a line typed without its closing mark is read as written, with one: the parsers read a line differently without it.
  // (Whether it asks is decided from the parse: translateLatin)
  if (out.some((t) => !t.punct) && !out[out.length - 1].punct) out.push({ form: '.', punct: true, added: true });
  return out;
}

/**
 * (A name is an entry whose lemma has a capital: the dictionary's spes, hope, carries the goddess's definition.)
 * Capitals by what a word is, not by how it was typed: the same line typed in small letters, or in capitals, is read as
 * the written line. A word the dictionary knows only as a name (Marcus, Roma) or does not know at all (caecilius, grumio:
 * the course's people) is a name and takes its capital; a word in capitals throughout is lowered; the first word takes a
 * capital as a written sentence's does. A capital the typist gave any other word is kept (Aeneas, which the dictionary
 * knows only as aeneus, of copper). Where the typist gave no word but the first a capital, the capitals tell nothing, and
 * a name spelt like a common word that is not a frequent one takes its capital too (sum pius aeneas: Aeneas, not the
 * accusative of aeneus, of copper; latin-names.js, from Wiktionary).
 */
// (a common word that blocks the name: a frequent one, or a noun that is not rare: spem is hope, not the goddess Spes)
const FREQUENT = new Set(['very frequent', 'frequent']);
const RARE = new Set(['lesser', 'uncommon', 'rare', 'very rare', 'inscription', 'graffiti', 'pliny']);
async function recase(tokens, analyses) {
  const words = tokens.filter((t) => !t.punct);
  const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  for (const t of words) if (t.form.length > 1 && t.form === t.form.toUpperCase()) t.form = t.form.toLowerCase();
  const told = words.slice(1).some((t) => /^\p{Lu}/u.test(t.form));
  for (const [k, t] of words.entries()) {
    if (t.enclitic) continue;
    const raw = (await analyses(lower(t.form))) ?? [];
    const found = await lookup(analyses, t.form);
    const norm = (x) => lower(x).replace(/j/g, 'i').replace(/v/g, 'u');
    const key = norm(t.form);
    // (a reading is the dictionary's own reading of this word when its stem and ending make the word: erat is sum's
    // er+at; appia is read only as pi+a, pius with a prefix taken off, so the dictionary does not know Appia)
    // (u and v aside: the service writes abiit as abiv+it)
    const own = (a) => (a.inflections ?? []).some((i) => norm(`${i.stem ?? ''}${i.suffix ?? ''}`).replace(/u/g, '') === key.replace(/u/g, ''));
    // a word the dictionary does not know, nor the grammar's own tables (quae, quid: the pronouns), is a name; so is one
    // it reads only as nouns, verbs and adjectives none of which makes the word
    const content = found.filter((a) => ['noun', 'verb', 'adjective'].includes(a.pos));
    const unknown = !readingsOf(raw, t.form).length || (found.length > 0 && content.length === found.length && !found.some(own));
    // (an unknown word with a verb's ending or a comparative's is a form the dictionary misses, not a name: servasti,
    // introisset, utiliora)
    const looksInflected = /(?:isset|issent|issem|asti|isti|astis|istis|arunt|erunt|erint|averunt|abat|ebat|abant|ebant|avit|ivit|iora|iores|ioribus|issim\p{L}*|errim\p{L}*)$/u.test(key);
    const name = unknown ? /^\p{L}{3,}$/u.test(t.form) && !looksInflected
      : (found.length > 0 && found.every((a) => /^[A-Z]/.test(a.lemma)))
        || (!told && k > 0 && (NAME_FORMS.has(key) || COURSE_NAMES[nameKey(t.form)]) && !raw.some((a) => !/^[A-Z]/.test(a.lemma ?? '') && own(a) && (FREQUENT.has(a.frequency) || (a.pos === 'noun' && !RARE.has(a.frequency)))));
    if (name || k === 0) t.form = name ? capital(t.form) : t.form.charAt(0).toUpperCase() + t.form.slice(1);
  }
}
/** The words of a sentence as one line, the enclitics split off (the parsers' input). */
export async function splitEnclitics(sentence, analyses) {
  return (await tokenize(sentence, analyses)).map((t) => t.form).join(' ');
}

/** What a word is, spelled out for the page: "noun, ablative singular". */
const UPOS_NAMES = { NOUN: 'noun', PROPN: 'name', VERB: 'verb', AUX: 'verb', ADJ: 'adjective', ADV: 'adverb', PRON: 'pronoun', DET: 'pronoun', ADP: 'preposition', CCONJ: 'conjunction', SCONJ: 'conjunction', NUM: 'number', PART: 'particle', INTJ: 'interjection' };
const FEATURE_NAMES = {
  Case: { Nom: 'nominative', Gen: 'genitive', Dat: 'dative', Acc: 'accusative', Abl: 'ablative', Voc: 'vocative', Loc: 'locative' },
  Number: { Sing: 'singular', Plur: 'plural' },
  Mood: { Ind: 'indicative', Sub: 'subjunctive', Imp: 'imperative' },
  Voice: { Pass: 'passive' },
  VerbForm: { Inf: 'infinitive', Part: 'participle', Ger: 'gerund', Gdv: 'gerundive', Sup: 'supine' },
  Degree: { Cmp: 'comparative', Sup: 'superlative', Abs: 'superlative' },
};
const TENSE_NAMES = { 'Pres/Imp': 'present', 'Past/Imp': 'imperfect', 'Fut/Imp': 'future', 'Past/Perf': 'perfect', 'Pqp/Perf': 'pluperfect', 'Pqp/': 'pluperfect', 'Fut/Perf': 'future perfect', 'Pres/': 'present', 'Fut/': 'future', 'Past/': 'perfect' };
const ROLE_NAMES = { nsubj: 'subject', 'nsubj:pass': 'subject', csubj: 'subject', obj: 'object', iobj: 'indirect object', obl: 'phrase', 'obl:arg': 'object', 'obl:tmod': 'time', root: 'main verb', amod: 'describes', det: 'describes', nmod: 'of', advmod: 'adverb', 'advmod:neg': 'not', case: 'preposition', cc: 'joins', conj: 'joined', cop: 'is', 'aux:pass': 'helper', aux: 'helper', mark: 'introduces', xcomp: 'completes', ccomp: 'reported', advcl: 'clause', 'advcl:abs': 'ablative absolute', 'acl:relcl': 'relative clause', acl: 'describes', vocative: 'addressed', nummod: 'number', appos: 'same as', parataxis: 'clause' };
export function describeWord(w) {
  const f = w.feats ?? {};
  const parts = [UPOS_NAMES[w.upos] ?? w.upos.toLowerCase()];
  if (f.VerbForm && f.VerbForm !== 'Fin') parts.push(FEATURE_NAMES.VerbForm[f.VerbForm]);
  if (f.Tense) parts.push(TENSE_NAMES[`${f.Tense}/${f.Aspect ?? ''}`] ?? TENSE_NAMES[`${f.Tense}/`] ?? '');
  if (f.Mood && f.Mood !== 'Ind') parts.push(FEATURE_NAMES.Mood[f.Mood]);
  if (f.Voice === 'Pass') parts.push('passive');
  if (f.Person && f.VerbForm === 'Fin') parts.push(`${f.Person === '1' ? 'first' : f.Person === '2' ? 'second' : 'third'} person`);
  if (f.Case) parts.push(FEATURE_NAMES.Case[f.Case]);
  if (f.Number && (f.Case || f.VerbForm === 'Fin')) parts.push(FEATURE_NAMES.Number[f.Number]);
  if (f.Degree && FEATURE_NAMES.Degree[f.Degree]) parts.push(FEATURE_NAMES.Degree[f.Degree]);
  return parts.filter(Boolean).join(', ');
}

/**
 * The analysis of one sentence (server/latin-grammar.js): each parser's analysis, checked against the dictionary, and the
 * grammar's own, built from the dictionary's readings, are judged by the same grammar; the best formed wins.
 */
export async function analyseTokens(tokens, parses, analyses, { all = false } = {}) {
  const usable = parses.filter((p) => p && p.length === tokens.length);
  const dict = [];
  const candidates = [];
  for (let k = 0; k < tokens.length; k += 1) {
    if (tokens[k].punct) { dict.push([]); candidates.push([{ lemma: tokens[k].form, upos: 'PUNCT', feats: {}, genders: [], freq: 1 }]); continue; }
    const list = readingsOf((await analyses(lower(tokens[k].form))) ?? [], tokens[k].form);
    dict.push([...list]);
    if (!list.length && usable[0]) list.push(readingFromParse(usable[0][k]));
    // a capitalised word the parsers call a name keeps that reading, though the dictionary knows only a common word
    // spelt the same (Aeneas: aeneus, of copper)
    const nameVotes = usable.filter((p) => p[k]?.upos === 'PROPN').length;
    if (/^\p{Lu}/u.test(tokens[k].form) && nameVotes && !list.some((r) => r.upos === 'PROPN')) list.push({ ...readingFromParse(usable.find((p) => p[k]?.upos === 'PROPN')[k]), fromParser: false, name: true, freq: 0.6 });
    if (!list.length) list.push({ lemma: lower(tokens[k].form), upos: /^\p{Lu}/u.test(tokens[k].form) ? 'PROPN' : 'X', feats: {}, genders: ['Masc', 'Fem', 'Neut'], freq: 0.1 });
    candidates.push(list);
  }
  // (the grammar's own analysis for sentences of up to 12 words: it is sound, and its rules hold, only in short sentences
  // (rulesMaxWords, 10); past that its search costs much and it almost never wins)
  const grammar = tokens.filter((t) => !t.punct).length <= GRAMMAR_MAX_WORDS ? chooseReadings(tokens, candidates, usable) : null;
  const proposals = [];
  const exclaimed = tokens.some((t) => t.form === '!');
  const agreed = await Promise.all(usable.map((p) => agreement(p, analyses)));
  const chosen = agreed.indexOf(Math.max(...agreed));
  for (let m = 0; m < usable.length; m += 1) {
    const words = await reconcile(usable[m].map((w) => ({ ...w, feats: { ...w.feats } })), analyses, (w) => tokens[w.id - 1]?.typed ?? null);
    proposals.push({ name: `parse-${m}`, words, chosen: m === chosen });
    // the same tree, its words refitted from the dictionary where the grammar shows a reading wrong
    proposals.push({ name: `refit-${m}`, words: refitReadings(tokens, words, dict, undefined, { exclaim: exclaimed }, usable), chosen: m === chosen });
  }
  if (grammar) proposals.push({ name: 'grammar', words: toWords(tokens, grammar.readings, grammar) });
  const exclaim = tokens.some((t) => t.form === '!');
  const picked = pickAnalysis(tokens, proposals, dict, usable, undefined, { exclaim });
  return all ? { ...picked, winner: picked, all: picked.all } : picked;
}

/**
 * A participle agrees with the noun it describes in case, number and gender, so agreement says which noun that is
 * (milites captivum vulneratum viderunt: the wounded prisoner, never "they saw, wounded"). A participle the parser
 * hung on a verb (as its clause, its complement, a loose word) with no subject or conjunction of its own belongs to the
 * one noun in the sentence it agrees with: it becomes that noun's participle. Said of the verb's own subject it stays
 * where it is: it describes the subject (miles vulneratus discessit: the wounded soldier left).
 * (For the English only: the treebanks keep such a participle on the verb, as predicative, and the analysis judged
 * against them is left so.)
 */
async function attachParticiples(fixed, analyses) {
  const nominal = (x) => ['NOUN', 'PROPN', 'PRON'].includes(x?.upos);
  const byId = new Map(fixed.map((x) => [x.id, x]));
  const agreeWith = async (p, n) => {
    if (!n.feats.Case || n.feats.Case !== p.feats.Case) return false;
    if (n.feats.Number && p.feats.Number && n.feats.Number !== p.feats.Number) return false;
    // (a gender the parser guessed for a form of more than one, omnes, is checked against the dictionary: the form
    // agrees where any of its readings in that case and number has the noun's gender)
    if (n.feats.Gender && p.feats.Gender && n.feats.Gender !== p.feats.Gender) {
      const readings = readingsOf((await analyses(lower(p.form))) ?? [], p.form).filter((r) => r.feats.Case === p.feats.Case && (!r.feats.Number || r.feats.Number === (p.feats.Number ?? r.feats.Number)));
      return readings.some((r) => (r.genders ?? []).includes(n.feats.Gender) || r.feats.Gender === n.feats.Gender);
    }
    if (n.feats.Gender && p.feats.Gender) return true;
    const genders = (await lookup(analyses, n.form)).filter((a) => a.pos === 'noun' && a.gender).map((a) => GENDERS[a.gender]);
    return !p.feats.Gender || !genders.length || genders.includes(p.feats.Gender);
  };
  for (const p of fixed) {
    if (p.feats.VerbForm !== 'Part' || !p.feats.Case || !['advcl', 'xcomp', 'ccomp', 'dep', 'obj', 'obl', 'conj', 'orphan'].includes(p.deprel.split(':')[0]) || p.deprel.includes('abs')) continue;
    if (fixed.some((c) => c.head === p.id && /^(?:nsubj|mark)/.test(c.deprel))) continue;
    const verb = byId.get(p.head);
    const subject = fixed.find((x) => x.head === p.head && x.deprel.startsWith('nsubj'));
    if (subject && await agreeWith(p, subject)) continue;
    const below = new Set([p.id]);
    for (let grew = true; grew;) { grew = false; for (const x of fixed) if (below.has(x.head) && !below.has(x.id)) { below.add(x.id); grew = true; } }
    const nouns = [];
    for (const n of fixed) if (nominal(n) && !below.has(n.id) && n !== verb && await agreeWith(p, n)) nouns.push(n);
    if (nouns.length !== 1) continue;
    p.head = nouns[0].id;
    p.deprel = 'acl';
  }
  // An object of a verb Latin uses without one belongs to the participle beside it that can take one (milites hortatus
  // discessit: having encouraged the soldiers, he departed; never "he departed the soldiers")
  for (const v of fixed) {
    if (!INTRANSITIVE.has(lemmaKeyOf(v.lemma))) continue;
    const o = fixed.find((x) => x.head === v.id && x.deprel === 'obj' && x.feats.Case === 'Acc');
    const p = fixed.find((x) => x.head === v.id && x.feats.VerbForm === 'Part' && !INTRANSITIVE.has(lemmaKeyOf(x.lemma)) && !fixed.some((c) => c.head === x.id && c.deprel === 'obj'));
    if (!o || !p) continue;
    o.head = p.id;
  }
  // Two subjects of one verb that agree, not joined: the quantifier or adjective is said of the other (multi Pompeiani
  // favebant: many Pompeians; omnes cives fugiebant). The head is the noun, else the word that is no determiner
  for (const v of fixed) {
    const subjects = fixed.filter((x) => x.head === v.id && x.deprel.split(':')[0] === 'nsubj' && !fixed.some((c) => c.head === x.id && c.deprel === 'cc'));
    if (subjects.length !== 2) continue;
    const [a, b] = subjects;
    const modifier = (x) => ['DET', 'ADJ', 'NUM'].includes(x.upos) && !x.feats.VerbForm;
    const head = nominal(a) && modifier(b) ? a : nominal(b) && modifier(a) ? b : a.upos === 'DET' && b.upos === 'ADJ' ? b : b.upos === 'DET' && a.upos === 'ADJ' ? a : null;
    if (!head) continue;
    const mod = head === a ? b : a;
    if (!(await agreeWith(mod, head))) continue;
    mod.head = head.id;
    mod.deprel = mod.upos === 'DET' ? 'det' : mod.upos === 'NUM' ? 'nummod' : 'amod';
  }
  // The same holds for an adjective or determiner: one hung on a noun it does not agree with belongs to the noun it does
  // agree with (Hi omnes lingua... differunt: omnes is these, all of them, not "every tongue"); one that agrees with no
  // noun and is in the dative or ablative stands for people beside the verb (nostris: to our men). A genitive of value
  // on a noun of another case is the verb's (hunc librum magni aestimo: I value it highly).
  const clauseHead = (x) => { let h = byId.get(x.head); while (h && !['VERB', 'AUX'].includes(h.upos) && h.head && !fixed.some((c) => c.head === h.id && c.deprel === 'cop')) h = byId.get(h.head); return h; };
  for (const a of fixed) {
    if (!['ADJ', 'DET'].includes(a.upos) || !['amod', 'det'].includes(a.deprel) || !a.feats.Case) continue;
    const head = byId.get(a.head);
    if (!head?.feats.Case || !['NOUN', 'PROPN', 'PRON', 'DET'].includes(head.upos)) continue;
    const sameCase = head.feats.Case === a.feats.Case;
    const sameNumber = !head.feats.Number || !a.feats.Number || head.feats.Number === a.feats.Number;
    if (sameCase && sameNumber) continue;
    const verb = clauseHead(a);
    if (a.feats.Case === 'Gen' && verb && VALUE_VERBS.has(lower(verb.lemma).replace(/\d+$/, '')) && VALUE_GENITIVES[lower(a.lemma)]) {
      Object.assign(a, { head: verb.id, deprel: 'advmod', upos: 'ADV', valueAdverb: VALUE_GENITIVES[lower(a.lemma)] });
      continue;
    }
    const others = [];
    for (const n of fixed) if (n !== a && n !== head && ['NOUN', 'PROPN', 'PRON', 'DET'].includes(n.upos) && !['amod', 'det'].includes(n.deprel) && await agreeWith(a, n)) others.push(n);
    if (others.length === 1) { Object.assign(a, { head: others[0].id, deprel: a.upos === 'DET' ? 'det' : 'amod' }); continue; }
    if (!others.length && ['Dat', 'Abl'].includes(a.feats.Case) && verb) Object.assign(a, { head: verb.id, deprel: 'obl' });
  }
  // a common noun cannot be in the locative (only towns, domus, rus, humus): the parser's locative is the dative; and a
  // dative hung on a noun is the verb's (militi scutum detraxit: he took the shield from the soldier, never "of")
  for (const n of fixed) {
    if (n.upos === 'NOUN' && n.feats.Case === 'Loc' && !PLACE_FORMS[plain(n.form).toLowerCase()]) n.feats = { ...n.feats, Case: 'Dat' };
    const head = byId.get(n.head);
    if (n.feats.Case !== 'Dat' || n.deprel !== 'nmod' || !['NOUN', 'PROPN', 'PRON'].includes(head?.upos) || fixed.some((c) => c.head === n.id && c.deprel === 'case')) continue;
    const verb = clauseHead(n);
    if (verb) Object.assign(n, { head: verb.id, deprel: 'obl' });
  }
  // An adjective said of the subject but set apart from it, just before the verb, is said of it through the verb, its
  // predicate (femina in villa sola erat: the woman was alone in the house; A&G 290)
  for (const a of fixed) {
    if (!['ADJ', 'DET'].includes(a.upos) || a.feats.VerbForm || !['amod', 'det'].includes(a.deprel)) continue;
    const s = byId.get(a.head);
    if (!s || !s.deprel.startsWith('nsubj')) continue;
    const h = byId.get(s.head);
    // (only by a predicate of place or a verb of its own: never inside a predicate, Gallia est omnis divisa)
    const placed = h && fixed.some((x) => x.head === h.id && x.deprel === 'case') && ['NOUN', 'PROPN', 'PRON'].includes(h.upos);
    const verb = h && (placed ? fixed.find((x) => x.head === h.id && x.deprel === 'cop') : (['VERB', 'AUX'].includes(h.upos) && h.feats.VerbForm === 'Fin' ? h : null));
    if (!verb || verb.id !== a.id + 1 || Math.abs(a.id - s.id) < 2) continue;
    const between = fixed.filter((x) => x.id > Math.min(a.id, s.id) && x.id < Math.max(a.id, s.id) && x.upos !== 'PUNCT');
    if (!between.length || between.every((x) => x.head === s.id)) continue;
    a.head = h.id;
    a.deprel = 'xcomp';
  }
  // A noun of the subject's case just before the adjective said of it, which it agrees with, is the predicate with that
  // adjective (Salvius vir crudelis est: Salvius is a cruel man; never "Salvius, a man, is cruel")
  for (const h of fixed) {
    const cop = fixed.find((x) => x.head === h.id && x.deprel === 'cop');
    if (!cop || h.upos !== 'ADJ') continue;
    const subjects = fixed.filter((x) => x.head === h.id && x.deprel.startsWith('nsubj'));
    const noun = fixed.find((x) => x.id === h.id - 1 && x.upos === 'NOUN' && x.feats.Case === 'Nom' && (subjects.includes(x) || subjects.some((s) => x.head === s.id && x.deprel === 'appos')));
    const other = subjects.find((x) => x !== noun);
    if (!noun || !other || !(await agreeWith(h, noun))) continue;
    noun.head = h.head;
    noun.deprel = h.deprel;
    for (const c of fixed) if (c.head === h.id && c !== noun && ['cop', 'nsubj', 'nsubj:pass', 'punct'].includes(c.deprel)) c.head = noun.id;
    other.head = noun.id;
    other.deprel = 'nsubj';
    h.head = noun.id;
    h.deprel = 'amod';
  }
  // A relative clause whose pronoun follows a noun of its gender and number belongs to that noun, wherever the parser hung
  // it (on a verb, as though it had none: vir quem amo abiit, the man whom I love left; on another noun: puella quam
  // vidisti est soror mea, the girl whom you saw is my sister)
  for (const c of fixed) {
    if (!/:relcl$/.test(c.deprel)) continue;
    const rel = fixed.find((x) => x.head === c.id && ['PRON', 'DET'].includes(x.upos) && /^(?:qui|quae|quod|quem|quam|cuius|cui|quo|qua|quos|quas|quorum|quarum|quibus)$/.test(plain(x.form).toLowerCase()));
    if (!rel) continue;
    const before = fixed.filter((x) => x.id < rel.id && x.upos !== 'PUNCT').pop();
    if (!before || !['NOUN', 'PROPN', 'PRON'].includes(before.upos)) continue;
    if (before.feats.Number && rel.feats.Number && before.feats.Number !== rel.feats.Number) continue;
    if (before.feats.Gender && rel.feats.Gender && before.feats.Gender !== rel.feats.Gender) continue;
    if (before.id === c.head) continue;
    c.head = before.id;
    c.deprel = 'acl:relcl';
  }
  // The "object" of a verb that takes none, in a clause with no subject, that can be a nominative of the verb's number,
  // is its subject (milites, quos dux miserat, in castra redierunt: the soldiers whom the leader had sent returned)
  for (const v of fixed) {
    if (!INTRANSITIVE.has(lemmaKeyOf(v.lemma)) || fixed.some((x) => x.head === v.id && x.deprel.startsWith('nsubj'))) continue;
    const o = fixed.find((x) => x.head === v.id && x.deprel === 'obj' && ['NOUN', 'PROPN', 'PRON'].includes(x.upos));
    if (!o || (v.feats.Number && o.feats.Number && v.feats.Number !== o.feats.Number)) continue;
    const nominative = (await lookup(analyses, o.form)).some((a) => (a.inflections ?? []).some((i) => i.case === 'nominative' && (!v.feats.Number || NUMBERS[i.number] === v.feats.Number)));
    if (!nominative) continue;
    o.deprel = 'nsubj';
    o.feats = { ...o.feats, Case: 'Nom' };
  }
  // A nominative after quam that the parser made a second subject is the thing compared (mercator plus pecuniae quam
  // Caecilius habet: the merchant has more money than Caecilius)
  for (const v of fixed) {
    const subjects = fixed.filter((x) => x.head === v.id && x.deprel.startsWith('nsubj'));
    if (subjects.length < 2) continue;
    for (const x of subjects) {
      const before = fixed.filter((y) => y.id < x.id && y.upos !== 'PUNCT').pop();
      if (!before || lemmaKeyOf(before.lemma) !== 'quam' && plain(before.form).toLowerCase() !== 'quam') continue;
      x.deprel = 'advcl:cmp';
      before.head = x.id;
      before.deprel = 'mark';
    }
  }
}

/**
 * Present or perfect, where only the vowel's length tells them apart (legit, he reads; lēgit, he read; fugit, fūgit) and
 * the text is written with macrons: a stem typed with the perfect's long vowel is the perfect, a stem typed short is the
 * present. The lengths are the site's own (data/verbs-la.js principal parts); a verb whose two stems are spelt alike
 * (vertit) is left to the parse.
 */
const MACRON_PARTS = new Map(COMMON_VERBS.map(([parts]) => { const p = parts.split(',').map((x) => x.trim().toLowerCase()); return [plain(p[0]).toLowerCase(), p]; }));
function macronTenses(parse, typed) {
  // a first-declension -a typed long is the ablative (Rōmā, from Rome; Rōma, Rome): never the subject
  for (const w of parse) {
    const t = typed.get(lower(w.form));
    if (!t || !/ā$/.test(t) || !['NOUN', 'PROPN', 'ADJ', 'DET'].includes(w.upos) || !['Nom', 'Voc'].includes(w.feats.Case)) continue;
    w.feats = { ...w.feats, Case: 'Abl' };
    if (w.deprel.startsWith('nsubj') || w.deprel === 'vocative') w.deprel = 'obl';
  }
  // and a word typed with its lengths marked whose -a is short is no ablative (sōla, alone, said of the woman; sōlā would
  // be with the house): the nominative, where the dictionary reads it so
  for (const w of parse) {
    const t = typed.get(lower(w.form));
    if (!t || !/[āēīōūȳ]/.test(t) || !/[^āa]a$/.test(t) || w.feats.Case !== 'Abl' || !['ADJ', 'DET', 'NOUN'].includes(w.upos)) continue;
    w.feats = { ...w.feats, Case: 'Nom' };
  }
  for (const w of parse) {
    if (!['VERB', 'AUX'].includes(w.upos) || w.feats.VerbForm !== 'Fin' || w.feats.Mood !== 'Ind') continue;
    const t = typed.get(lower(w.form));
    const parts = MACRON_PARTS.get(lower(w.lemma));
    if (!t || !parts || parts.length < 3) continue;
    const perfect = parts[2].replace(/ī$/, '');
    const present = parts[1].replace(/(?:āre|ēre|ere|īre|re)$/, '');
    if (!perfect || !present || plain(perfect) !== plain(present) || perfect === present) continue;
    const isPerfect = w.feats.Aspect === 'Perf' && w.feats.Tense === 'Past';
    if (t.startsWith(perfect) && !isPerfect && w.feats.Tense === 'Pres') w.feats = { ...w.feats, Tense: 'Past', Aspect: 'Perf' };
    else if (t.startsWith(present) && !t.startsWith(perfect) && isPerfect) w.feats = { ...w.feats, Tense: 'Pres', Aspect: 'Imp' };
  }
}

/**
 * The recipient: a noun the parser hung on an object as its genitive, by a verb whose English takes a recipient beside
 * its object (give, show, hand over, tell: counted in the English treebanks), is the dative of the one it is given to
 * where the form can be dative (mercator feminae togam ostendit: showed the woman the toga, not the woman's toga;
 * servus Metellae epistulam tradidit). A form that can only be genitive stays one (filius mercatoris pecuniam amisit).
 */
async function recipients(parse, analyses, glossOf, takesRecipient) {
  if (!takesRecipient) return;
  for (const v of parse) {
    if (!['VERB', 'AUX'].includes(v.upos)) continue;
    const obj = parse.find((x) => x.head === v.id && x.deprel === 'obj');
    if (!obj || parse.some((x) => x.head === v.id && (x.deprel === 'iobj' || (x.feats.Case === 'Dat' && !parse.some((c) => c.head === x.id && c.deprel === 'case'))))) continue;
    const g = parse.find((x) => x.head === obj.id && x.deprel === 'nmod' && x.feats.Case === 'Gen' && ['NOUN', 'PROPN', 'PRON'].includes(x.upos) && !parse.some((c) => c.head === x.id && c.deprel === 'case'));
    if (!g) continue;
    const readings = await lookup(analyses, g.form);
    const dative = readings.length ? readings.some((a) => (a.inflections ?? []).some((i) => i.case === 'dative' && (!g.feats.Number || NUMBERS[i.number] === g.feats.Number)))
      : g.upos === 'PROPN' && /(?:ae|o|i)$/.test(plain(g.form).toLowerCase());
    if (!dative) continue;
    const verb = String(await glossOf(v)).replace(/^to /, '').split(' ')[0];
    if (!takesRecipient(verb)) continue;
    g.head = v.id;
    g.deprel = 'iobj';
    g.feats = { ...g.feats, Case: 'Dat' };
  }
}

/** The famous line (famous-lines.js) or the dictionary's set phrase (latin-phrases.js) for these words, or undefined. An i-stem's accusative plural is written -es or -is
 * (fortes, fortis): both spellings are tried. */
const FAMOUS = new Map(FAMOUS_LINES.map(([latin, english]) => [phraseKey(latin), english]));
const NO_TABLES = typeof process !== 'undefined' && Boolean(process.env?.NO_TABLES);
function phraseOf(forms, vocative = null) {
  if (NO_TABLES) return undefined;
  // (a line with a name spoken to at its end is the line, then the name: Quid agis, Marce? How are you, Marcus?)
  if (vocative) {
    const found = phraseOf(forms.slice(0, -1));
    if (found) return `${found.replace(/[.!?]$/, '')}, ${vocative}`;
  }
  const key = phraseKey(forms.join(' '));
  if (FAMOUS.has(key)) return FAMOUS.get(key);
  if (PHRASES[key]) return PHRASES[key];
  const words = key.split(' ');
  const open = words.map((w, k) => (/(?:es|is)$/.test(w) ? k : -1)).filter((k) => k >= 0).slice(0, 4);
  for (let mask = 1; mask < 1 << open.length; mask += 1) {
    const variant = words.map((w, k) => (open.includes(k) && mask & (1 << open.indexOf(k)) ? w.replace(/es$/, 'IS').replace(/is$/, 'es').replace(/IS$/, 'is') : w));
    if (PHRASES[variant.join(' ')]) return PHRASES[variant.join(' ')];
  }
  return undefined;
}

/**
 * Latin to English, for a whole text: { english, sentences: [{ latin, english, words: [{ form, lemma, what, role, gloss }] }] }.
 */
export async function translateLatin(text, services) {
  services = { ...services, analyses: withDegrees(services.analyses) };
  const { analyses } = services;
  const sentences = [];
  for (const s of sentencesOf(text)) sentences.push(await tokenize(s, analyses));
  // the words as typed, with their macrons, where the text has any (each plain spelling to its typed form)
  const typed = new Map();
  if (/[āēīōūȳĀĒĪŌŪȲ]/.test(String(text).normalize('NFC'))) for (const word of String(text).normalize('NFC').match(/\p{L}+/gu) ?? []) typed.set(lower(word), word.toLowerCase());
  // (each word carries its typed form, for the analysis: the vowels' lengths rule readings out)
  if (typed.size) for (const sentence of sentences) for (const t of sentence) if (!t.punct) t.typed = typed.get(lower(t.form)) ?? null;
  if (!sentences.length) return { english: '', sentences: [] };
  // the parsers read exactly these words (one space between each), so every analysis lines up word for word
  const byModel = await services.parse(sentences.map((t) => t.map((x) => x.form).join(' ')));
  const out = [];
  for (let i = 0; i < sentences.length; i += 1) {
    const picked = await analyseTokens(sentences[i], byModel.map((m) => m[i]), analyses);
    const parse = picked.words;
    if (typed.size) macronTenses(parse, typed);
    await attachParticiples(parse, analyses);
    const glosser = engineDeps(services, {});
    await recipients(parse, analyses, (w) => glosser.gloss(w), services.takesRecipient);
    const s = sentences[i].map((t) => t.form).join(' ');
    // a set phrase or proverb the dictionary lists (Wiktionary's Latin phrase entries) is said as it gives it: its English
    // is not built word by word (iacta alea est: the die is cast)
    // (the words as written: an enclitic joined again to its word, virum que as virumque)
    const written = sentences[i].filter((t) => !t.punct).reduce((out, t) => (t.enclitic && out.length ? [...out.slice(0, -1), out[out.length - 1] + t.form] : [...out, t.form]), []);
    const lastWord = parse.filter((w) => w.upos !== 'PUNCT').pop();
    const spokenTo = lastWord && lastWord.deprel.startsWith('vocative') && sentences[i].some((t, k) => t.form === ',' && k === sentences[i].length - 3) ? (await engineDeps(services, {}).gloss(lastWord)) : null;
    const phrase = phraseOf(written) ?? (spokenTo ? phraseOf(written, spokenTo) : undefined);
    // a line typed without its mark asks when it opens with a question word that heads no clause of its own (quo vadis;
    // never ubi solitudinem faciunt, pacem appellant, where ubi introduces a clause)
    const first = parse.find((w) => w.upos !== 'PUNCT');
    const head = parse.find((w) => w.id === first?.head);
    const asksUnmarked = sentences[i][sentences[i].length - 1].added && first && (INTERROGATIVES.has(lower(first.form)) || ['num', 'nonne'].includes(lower(first.form)))
      && first.deprel !== 'mark' && (first.head === 0 || head?.head === 0) && !(head && /^(?:advcl|acl|csubj|ccomp)/.test(head.deprel));
    const question = /\?\s*$/.test(s) || asksUnmarked || parse.some((w) => lower(w.lemma) === 'ne' && w.upos === 'PART');
    const { english: built, words } = await translateParse(parse, engineDeps(services, { question, exclaim: /!\s*$/.test(s) }));
    const end = question ? '?' : (/!\s*$/.test(s) ? '!' : '.');
    const english = phrase ? `${phrase[0].toUpperCase()}${phrase.slice(1).replace(/[.!?]$/, '')}${end}` : built;
    out.push({
      latin: s,
      english,
      ...(phrase ? { phrase: true } : {}),
      words: words.filter((w) => w.upos !== 'PUNCT').map((w) => ({
        form: w.form, lemma: w.lemma, what: describeWord(w), // (a participle said of a noun describes it, whatever link the parse gave it: miles vulneratus, the wounded soldier)
        role: w.feats.VerbForm === 'Part' && ['advcl', 'xcomp', 'acl'].includes(w.deprel.split(':')[0]) && !words.some((x) => x.head === w.id && /^(?:mark|nsubj)/.test(x.deprel)) ? ROLE_NAMES.amod : (ROLE_NAMES[w.deprel] ?? ROLE_NAMES[w.deprel.split(':')[0]] ?? ''), gloss: w.gloss,
      })),
    });
  }
  return { english: out.map((s) => s.english).join(' '), sentences: out };
}
