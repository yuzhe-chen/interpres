/**
 * Reading a Latin sentence: which of each word's possible forms it is, and how the words hang together.
 *
 * The forms come from the dictionary (Whitaker's Words), complete: every reading of every word. Which reading each word
 * has in this sentence, and what it depends on, is decided by Latin grammar: a clause has a predicate; an adjective agrees
 * with a noun in case, number and gender; a preposition governs a case; a subject is nominative and agrees with its verb;
 * an accusative is an object, a dative an indirect object; a word joined by et or -que is like the word it is joined to;
 * a subordinate clause begins with its conjunction or relative pronoun and has its own verb. The parsers (UDPipe's three
 * Latin models) are evidence, never the authority: their readings and attachments break ties between grammatical
 * analyses, and count for nothing against the grammar.
 *
 * analyseSentence(words, parses, options) -> { words: [{ id, form, lemma, upos, feats, head, deprel }], score, problems }
 * The output keeps the Universal Dependencies conventions, so the English realiser (translate-la.js) reads it as before,
 * and it is measured against the UD Latin treebanks (scripts/translator/eval-analysis.mjs).
 */

import { INTRANSITIVE } from './latin-intransitive.js';
import { declineAdjective } from '../public/js/lib/decliner-la.js';

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̄̆]/g, '').normalize('NFC');
const low = (s) => plain(s).toLowerCase().replace(/j/g, 'i');

// --- knowledge -------------------------------------------------------------------------------------------------------

/** Prepositions and the cases they govern. */
export const PREPOSITIONS = {
  a: ['Abl'], ab: ['Abl'], abs: ['Abl'], ad: ['Acc'], adversus: ['Acc'], adversum: ['Acc'], ante: ['Acc'], apud: ['Acc'],
  circa: ['Acc'], circiter: ['Acc'], circum: ['Acc'], cis: ['Acc'], citra: ['Acc'], contra: ['Acc'], coram: ['Abl'],
  cum: ['Abl'], de: ['Abl'], e: ['Abl'], ex: ['Abl'], erga: ['Acc'], extra: ['Acc'], in: ['Acc', 'Abl'], infra: ['Acc'],
  inter: ['Acc'], intra: ['Acc'], iuxta: ['Acc'], ob: ['Acc'], palam: ['Abl'], penes: ['Acc'], per: ['Acc'],
  pone: ['Acc'], post: ['Acc'], prae: ['Abl'], praeter: ['Acc'], pro: ['Abl'], procul: ['Abl'], prope: ['Acc'],
  propter: ['Acc'], secundum: ['Acc'], sine: ['Abl'], sub: ['Acc', 'Abl'], subter: ['Acc', 'Abl'], super: ['Acc', 'Abl'],
  supra: ['Acc'], tenus: ['Abl', 'Gen'], trans: ['Acc'], ultra: ['Acc'], usque: ['Acc'], versus: ['Acc'], absque: ['Abl'],
};
/** Conjunctions that join like with like. */
export const COORDINATORS = new Set(['et', 'atque', 'ac', 'que', 'sed', 'aut', 'vel', 've', 'nec', 'neque', 'at', 'verum', 'sive', 'seu', 'an']);
/** Words that sit second in their clause and join it to what went before. */
const POSTPOSITIVE = new Set(['autem', 'enim', 'vero', 'quoque', 'tamen', 'igitur', 'ergo', 'quidem', 'nam', 'namque', 'itaque', 'etiam']);
/** Conjunctions that open a subordinate clause. */
export const SUBORDINATORS = new Set(['ut', 'uti', 'ne', 'cum', 'quom', 'si', 'nisi', 'ni', 'quod', 'quia', 'quoniam', 'postquam', 'posteaquam',
  'antequam', 'priusquam', 'dum', 'donec', 'quamquam', 'etsi', 'etiamsi', 'tametsi', 'quamvis', 'ubi', 'simul', 'simulac',
  'sicut', 'sicuti', 'velut', 'veluti', 'quasi', 'tamquam', 'quando', 'quotiens', 'quin', 'quominus', 'utrum', 'num', 'quo', 'ceu', 'licet', 'quatenus']);
/** The relative pronoun's forms. */
const RELATIVE_FORMS = new Set(['qui', 'quae', 'quod', 'cuius', 'cui', 'quem', 'quam', 'quo', 'qua', 'quos', 'quas', 'quibus', 'quorum', 'quarum', 'quis']);
/** Verbs that take an accusative and infinitive (reported speech and thought). */
export const SAYING = new Set(['dico', 'aio', 'nego', 'puto', 'credo', 'existimo', 'arbitror', 'reor', 'scio', 'nescio', 'sentio', 'intellego',
  'video', 'audio', 'cognosco', 'spero', 'promitto', 'polliceor', 'nuntio', 'respondeo', 'ostendo', 'demonstro', 'narro', 'trado',
  'scribo', 'memini', 'iuro', 'censeo', 'iudico', 'confido', 'constat', 'fero', 'simulo', 'dissimulo', 'confirmo', 'affirmo', 'doceo',
  'comperio', 'suspicor', 'opinor', 'gaudeo', 'doleo', 'miror', 'queror', 'iubeo', 'veto', 'sino', 'patior', 'volo', 'nolo', 'malo', 'cupio']);
/** Verbs completed by an infinitive (I can go, I want to go). */
export const COMPLEMENTARY = new Set(['possum', 'volo', 'nolo', 'malo', 'debeo', 'soleo', 'coepi', 'incipio', 'desino', 'conor', 'audeo',
  'cupio', 'studeo', 'statuo', 'constituo', 'decerno', 'iubeo', 'veto', 'sino', 'patior', 'cogo', 'doceo', 'disco', 'scio', 'nescio',
  'dubito', 'timeo', 'vereor', 'festino', 'propero', 'paro', 'dignor', 'licet', 'oportet', 'necesse', 'pergo', 'videor', 'nequeo',
  'queo', 'opto', 'cesso', 'desisto', 'omitto', 'contendo', 'mereor', 'appeto', 'possum']);
/** Adverbs that qualify the next adjective or adverb (very, so, much). */
const INTENSIFIERS = new Set(['valde', 'tam', 'multo', 'magis', 'maxime', 'minus', 'minime', 'nimis', 'satis', 'paene', 'admodum',
  'plus', 'tantum', 'vix', 'perquam', 'quam', 'longe', 'paulo', 'tanto', 'quanto', 'aeque', 'parum', 'nimium']);
const NEGATION = new Set(['non', 'haud', 'nec', 'neque']);
/** Verbs whose object is in the genitive or the dative. */
const GENITIVE_VERBS = new Set(['obliviscor', 'memini', 'reminiscor', 'misereor', 'potior', 'egeo', 'indigeo', 'paeniteo', 'miseret', 'piget', 'pudet', 'taedet', 'accuso', 'damno', 'condemno', 'absolvo']);
const DATIVE_VERBS = new Set(['careo', 'credo', 'faveo', 'pareo', 'noceo', 'placeo', 'displiceo', 'studeo', 'resisto', 'persuadeo', 'impero',
  'ignosco', 'invideo', 'servio', 'subvenio', 'succurro', 'obsto', 'occurro', 'appropinquo', 'confido', 'diffido', 'nubo', 'praesum',
  'adsum', 'desum', 'obsum', 'prosum', 'intersum', 'cedo', 'obtempero', 'obsequor', 'irascor', 'minor', 'do', 'dono', 'mitto', 'dico',
  'ostendo', 'trado', 'reddo', 'committo', 'mando', 'nuntio', 'scribo', 'respondeo', 'praeficio', 'impono', 'occurro', 'suadeo', 'licet']);
/** Verbs that take a second accusative or nominative naming what the first is or becomes (call, make, elect, be called). */
const NAMING = new Set(['voco', 'appello', 'nomino', 'dico', 'creo', 'facio', 'reddo', 'habeo', 'puto', 'existimo', 'iudico', 'eligo', 'declaro', 'fio', 'videor', 'nascor', 'evado', 'maneo']);
/** Verbs that are linked to a predicate like sum (he becomes, seems, is called...). */
const COPULAR = new Set(['sum', 'fio', 'videor', 'maneo', 'evado', 'nascor', 'appellor', 'vocor', 'nominor', 'dicor', 'creor', 'habeor', 'existimor', 'putor', 'iudicor']);
/** Words that are personal pronouns, with their person. */
const PERSON = { ego: 1, nos: 1, tu: 2, vos: 2 };
const POSSESSIVE = new Set(['meus', 'tuus', 'suus', 'noster', 'vester']);
const DEMONSTRATIVE = new Set(['hic', 'ille', 'iste', 'is', 'idem', 'ipse']);
const INDEFINITE = new Set(['aliquis', 'quidam', 'quisque', 'quisquam', 'nemo', 'nihil', 'nil', 'nullus', 'ullus', 'alius', 'alter', 'uterque', 'omnis', 'totus', 'solus', 'unus', 'ceterus', 'quilibet', 'quivis', 'aliqui', 'neuter', 'uter']);

// --- the pronouns the dictionary service does not return -------------------------------------------------------------
//
// Whitaker's Words as the Alpheios service gives it has no qui, quae, quod (quem, quibus, quorum... come back empty, qui
// and quod only as an adverb and a conjunction), nor quis, quid, aliquis, and only fragments of quidam, quisque, idem.
// Their paradigms, from the standard grammar tables (Allen and Greenough 146-151), cell by cell: [case, number, genders].

const CASE_OF = { nominative: 'Nom', genitive: 'Gen', dative: 'Dat', accusative: 'Acc', ablative: 'Abl', vocative: 'Voc', locative: 'Loc' };
const PRONOUN_TABLES = {
  qui: { type: 'Rel', cells: {
    qui: [['Nom', 'Sing', 'M'], ['Nom', 'Plur', 'M']], quae: [['Nom', 'Sing', 'F'], ['Nom', 'Plur', 'F'], ['Nom', 'Plur', 'N'], ['Acc', 'Plur', 'N']],
    quod: [['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N']], cuius: [['Gen', 'Sing', 'MFN']], cui: [['Dat', 'Sing', 'MFN']],
    quem: [['Acc', 'Sing', 'M']], quam: [['Acc', 'Sing', 'F']], quo: [['Abl', 'Sing', 'MN']], qua: [['Abl', 'Sing', 'F']],
    quorum: [['Gen', 'Plur', 'MN']], quarum: [['Gen', 'Plur', 'F']], quibus: [['Dat', 'Plur', 'MFN'], ['Abl', 'Plur', 'MFN']],
    quis: [['Dat', 'Plur', 'MFN'], ['Abl', 'Plur', 'MFN']], quos: [['Acc', 'Plur', 'M']], quas: [['Acc', 'Plur', 'F']] } },
  quis: { type: 'Int', cells: {
    quis: [['Nom', 'Sing', 'MF']], quid: [['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N']], cuius: [['Gen', 'Sing', 'MFN']], cui: [['Dat', 'Sing', 'MFN']],
    quem: [['Acc', 'Sing', 'MF']], quo: [['Abl', 'Sing', 'MFN']] } },
  aliquis: { type: 'Ind', cells: {
    aliquis: [['Nom', 'Sing', 'MF']], aliquid: [['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N']], alicuius: [['Gen', 'Sing', 'MFN']],
    alicui: [['Dat', 'Sing', 'MFN']], aliquem: [['Acc', 'Sing', 'MF']], aliquo: [['Abl', 'Sing', 'MN']], aliqua: [['Abl', 'Sing', 'F'], ['Nom', 'Plur', 'N'], ['Acc', 'Plur', 'N'], ['Nom', 'Sing', 'F']],
    aliqui: [['Nom', 'Plur', 'M']], aliquae: [['Nom', 'Plur', 'F']], aliquorum: [['Gen', 'Plur', 'MN']], aliquarum: [['Gen', 'Plur', 'F']],
    aliquibus: [['Dat', 'Plur', 'MFN'], ['Abl', 'Plur', 'MFN']], aliquos: [['Acc', 'Plur', 'M']], aliquas: [['Acc', 'Plur', 'F']] } },
  quidam: { type: 'Ind', cells: {
    quidam: [['Nom', 'Sing', 'M'], ['Nom', 'Plur', 'M']], quaedam: [['Nom', 'Sing', 'F'], ['Nom', 'Plur', 'F'], ['Nom', 'Plur', 'N'], ['Acc', 'Plur', 'N']],
    quoddam: [['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N']], quiddam: [['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N']], cuiusdam: [['Gen', 'Sing', 'MFN']],
    cuidam: [['Dat', 'Sing', 'MFN']], quendam: [['Acc', 'Sing', 'M']], quandam: [['Acc', 'Sing', 'F']], quodam: [['Abl', 'Sing', 'MN']],
    quadam: [['Abl', 'Sing', 'F']], quorundam: [['Gen', 'Plur', 'MN']], quarundam: [['Gen', 'Plur', 'F']], quibusdam: [['Dat', 'Plur', 'MFN'], ['Abl', 'Plur', 'MFN']],
    quosdam: [['Acc', 'Plur', 'M']], quasdam: [['Acc', 'Plur', 'F']] } },
  quisque: { type: 'Ind', cells: {
    quisque: [['Nom', 'Sing', 'MF']], quaeque: [['Nom', 'Sing', 'F'], ['Nom', 'Plur', 'N'], ['Acc', 'Plur', 'N']], quidque: [['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N']],
    quodque: [['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N']], cuiusque: [['Gen', 'Sing', 'MFN']], cuique: [['Dat', 'Sing', 'MFN']], quemque: [['Acc', 'Sing', 'M']],
    quamque: [['Acc', 'Sing', 'F']], quoque: [['Abl', 'Sing', 'MN']], quaque: [['Abl', 'Sing', 'F']] } },
  idem: { type: 'Dem', cells: {
    idem: [['Nom', 'Sing', 'M'], ['Nom', 'Sing', 'N'], ['Acc', 'Sing', 'N'], ['Nom', 'Plur', 'M']], eadem: [['Nom', 'Sing', 'F'], ['Abl', 'Sing', 'F'], ['Nom', 'Plur', 'N'], ['Acc', 'Plur', 'N']],
    eiusdem: [['Gen', 'Sing', 'MFN']], eidem: [['Dat', 'Sing', 'MFN'], ['Nom', 'Plur', 'M']], eundem: [['Acc', 'Sing', 'M']], eandem: [['Acc', 'Sing', 'F']],
    eodem: [['Abl', 'Sing', 'MN']], eaedem: [['Nom', 'Plur', 'F']], eorundem: [['Gen', 'Plur', 'MN']], earundem: [['Gen', 'Plur', 'F']],
    eisdem: [['Dat', 'Plur', 'MFN'], ['Abl', 'Plur', 'MFN']], isdem: [['Dat', 'Plur', 'MFN'], ['Abl', 'Plur', 'MFN']], eosdem: [['Acc', 'Plur', 'M']], easdem: [['Acc', 'Plur', 'F']] } },
};
/**
 * The demonstratives, every cell (the service has gaps here too: illa comes back only as a nominative, never ille's
 * ablative feminine). Each row: singular nom m f n, gen, dat, acc m f n, abl m f n; plural nom m f n, gen m f n, dat,
 * acc m f n, abl (Allen and Greenough 146).
 */
const DEMONSTRATIVE_ROWS = {
  ille: 'ille illa illud illius illi illum illam illud illo illa illo | illi illae illa illorum illarum illorum illis illos illas illa illis',
  iste: 'iste ista istud istius isti istum istam istud isto ista isto | isti istae ista istorum istarum istorum istis istos istas ista istis',
  ipse: 'ipse ipsa ipsum ipsius ipsi ipsum ipsam ipsum ipso ipsa ipso | ipsi ipsae ipsa ipsorum ipsarum ipsorum ipsis ipsos ipsas ipsa ipsis',
  hic: 'hic haec hoc huius huic hunc hanc hoc hoc hac hoc | hi hae haec horum harum horum his hos has haec his',
  is: 'is ea id eius ei eum eam id eo ea eo | ei eae ea eorum earum eorum eis eos eas ea eis',
};
for (const [lemma, row] of Object.entries(DEMONSTRATIVE_ROWS)) {
  const [sing, plur] = row.split(' | ').map((x) => x.split(' '));
  const cells = {};
  const put = (form, c, num, g) => { (cells[form] || (cells[form] = [])).push([c, num, g]); };
  const lay = (forms, num) => {
    const [nm, nf, nn, gen, dat, am, af, an, bm, bf, bn] = forms;
    put(nm, 'Nom', num, 'M'); put(nf, 'Nom', num, 'F'); put(nn, 'Nom', num, 'N');
    put(gen, 'Gen', num, num === 'Sing' ? 'MFN' : 'MN');
    if (num === 'Sing') { put(dat, 'Dat', num, 'MFN'); put(am, 'Acc', num, 'M'); put(af, 'Acc', num, 'F'); put(an, 'Acc', num, 'N'); put(bm, 'Abl', num, 'M'); put(bf, 'Abl', num, 'F'); put(bn, 'Abl', num, 'N'); }
  };
  lay(sing, 'Sing');
  // plural: nom m f n, gen m f n, dat, acc m f n, abl
  const [pnm, pnf, pnn, pgm, pgf, pgn, pdat, pam, paf, pan, pabl] = plur;
  put(pnm, 'Nom', 'Plur', 'M'); put(pnf, 'Nom', 'Plur', 'F'); put(pnn, 'Nom', 'Plur', 'N');
  put(pgm, 'Gen', 'Plur', 'M'); put(pgf, 'Gen', 'Plur', 'F'); put(pgn, 'Gen', 'Plur', 'N');
  put(pdat, 'Dat', 'Plur', 'MFN'); put(pam, 'Acc', 'Plur', 'M'); put(paf, 'Acc', 'Plur', 'F'); put(pan, 'Acc', 'Plur', 'N'); put(pabl, 'Abl', 'Plur', 'MFN');
  if (lemma === 'is') { put('ii', 'Nom', 'Plur', 'M'); put('iis', 'Dat', 'Plur', 'MFN'); put('iis', 'Abl', 'Plur', 'MFN'); }
  PRONOUN_TABLES[lemma] = { type: lemma === 'is' ? 'Prs' : 'Dem', cells };
}
const G = { M: 'Masc', F: 'Fem', N: 'Neut' };
/**
 * The possessives, every cell, from the site's own decliner (the service lacks some: vestrum and nostrum come back only
 * as the genitives of vos and nos, never as vester's and noster's accusatives).
 */
let possessiveCells = null;
function possessiveCellsOf(form) {
  if (!possessiveCells) {
    possessiveCells = new Map();
    for (const parts of ['meus, mea, meum', 'tuus, tua, tuum', 'suus, sua, suum', 'noster, nostra, nostrum', 'vester, vestra, vestrum']) {
      const r = declineAdjective(parts);
      if (!r.ok) continue;
      const lemma = parts.split(',')[0];
      for (const [gender, byNumber] of Object.entries(r.table)) for (const [number, byCase] of Object.entries(byNumber)) for (const [kase, cell] of Object.entries(byCase)) {
        const f = low(cell);
        if (!possessiveCells.has(f)) possessiveCells.set(f, []);
        possessiveCells.get(f).push({ lemma, Case: CASE_OF[kase], Number: number === 'singular' ? 'Sing' : 'Plur', gender: { masculine: 'Masc', feminine: 'Fem', neuter: 'Neut' }[gender] });
      }
    }
  }
  return possessiveCells.get(form) ?? [];
}
/** The pronoun readings of a form from the tables above, and the possessives'. */
function pronounReadings(form) {
  const out = [];
  for (const c of possessiveCellsOf(form)) {
    const same = out.find((r) => r.lemma === c.lemma && r.feats.Case === c.Case && r.feats.Number === c.Number);
    if (same) { if (!same.genders.includes(c.gender)) same.genders.push(c.gender); continue; }
    out.push({ lemma: c.lemma, upos: 'DET', feats: { Case: c.Case, Number: c.Number, Poss: 'Yes' }, genders: [c.gender], def: '', freq: 1, governs: null });
  }
  for (const [lemma, table] of Object.entries(PRONOUN_TABLES)) {
    for (const [c, num, g] of table.cells[form] ?? []) {
      out.push({ lemma, upos: 'PRON', feats: { Case: c, Number: num, PronType: table.type }, genders: [...g].map((x) => G[x]), def: '', freq: 1, governs: null });
    }
  }
  return out;
}

// --- the dictionary's readings ---------------------------------------------------------------------------------------

const CASES = { nominative: 'Nom', genitive: 'Gen', dative: 'Dat', accusative: 'Acc', ablative: 'Abl', vocative: 'Voc', locative: 'Loc' };
const NUMBERS = { singular: 'Sing', plural: 'Plur' };
const MOODS = { indicative: 'Ind', subjunctive: 'Sub', imperative: 'Imp' };
const TENSES = { present: ['Pres', 'Imp'], imperfect: ['Past', 'Imp'], future: ['Fut', 'Imp'], perfect: ['Past', 'Perf'], pluperfect: ['Pqp', 'Perf'], 'future perfect': ['Fut', 'Perf'] };
const FREQUENCY = { 'very frequent': 1, frequent: 0.8, common: 0.6, lesser: 0.4, uncommon: 0.25, 'very rare': 0.1, rare: 0.1, inscription: 0.05, graffiti: 0.05, pliny: 0.05 };

const ALL_GENDERS = ['Masc', 'Fem', 'Neut'];
function gendersOf(g) {
  if (g === 'masculine') return ['Masc'];
  if (g === 'feminine') return ['Fem'];
  if (g === 'neuter') return ['Neut'];
  if (g === 'common' || g === 'c') return ['Masc', 'Fem'];
  return ALL_GENDERS; // all, or not given
}

/** Every reading of a form, from Whitaker's Words' analyses: [{ lemma, upos, feats, genders, def, freq, governs }]. */
export function readingsOf(found, form) {
  const out = [];
  const seen = new Set();
  const f = low(form);
  const add = (r) => {
    const key = `${r.lemma}|${r.upos}|${JSON.stringify(r.feats)}|${r.genders.join()}`;
    if (!seen.has(key)) { seen.add(key); out.push(r); }
  };
  for (const a of found ?? []) {
    const def = String(a.definition ?? '');
    const lemma = low(a.lemma);
    if (['que', 've', 'ne'].includes(lemma) && f !== lemma) continue; // a tackon read off the end: split as a word of its own
    const freq = FREQUENCY[a.frequency] ?? 0.3;
    const infls = a.inflections?.length ? a.inflections : [{}];
    for (const inf of infls) {
      // Whitaker files a participle as "verb participle", a supine as "verb supine"
      const rawPos = inf.pos || a.pos;
      const pos = /participle/.test(rawPos) ? 'participle' : /supine/.test(rawPos) ? 'supine' : /gerund/.test(rawPos) ? 'verb' : rawPos === 'packon' ? 'pronoun' : rawPos;
      const feats = {};
      let upos;
      let genders = gendersOf(inf.gender || a.gender);
      if (inf.case) feats.Case = CASES[inf.case];
      if (inf.number) feats.Number = NUMBERS[inf.number];
      if (pos === 'noun') {
        upos = /^[A-Z]/.test(def.trim()) ? 'PROPN' : 'NOUN';
        genders = gendersOf(a.gender || inf.gender);
      } else if (pos === 'verb' || pos === 'participle' || pos === 'supine') {
        upos = lemma === 'sum' ? 'AUX' : 'VERB';
        const [tense, aspect] = TENSES[inf.tense] ?? [];
        if (inf.mood === 'infinitive') feats.VerbForm = 'Inf';
        else if (inf.mood === 'participle' || pos === 'participle') {
          feats.VerbForm = inf.tense === 'future' && inf.voice === 'passive' ? 'Gdv' : 'Part';
        } else if (inf.mood === 'gerund') feats.VerbForm = 'Ger';
        else if (inf.mood === 'supine' || pos === 'supine') feats.VerbForm = 'Sup';
        else if (MOODS[inf.mood]) { feats.VerbForm = 'Fin'; feats.Mood = MOODS[inf.mood]; }
        if (tense) { feats.Tense = tense; feats.Aspect = aspect; }
        if (feats.VerbForm === 'Part' && inf.tense === 'future') { feats.Tense = 'Fut'; feats.Aspect = 'Prosp'; }
        if (inf.person) feats.Person = inf.person.replace(/\D/g, '');
        if (inf.voice) feats.Voice = inf.voice === 'passive' ? 'Pass' : 'Act';
        // a deponent's passive forms are active (its dictionary form is in -or)
        if (/or$/.test(lemma) || (a.principalParts?.[0] && /or$/.test(low(a.principalParts[0])))) feats.Deponent = 'Yes';
      } else if (pos === 'adjective') {
        upos = POSSESSIVE.has(lemma) || DEMONSTRATIVE.has(lemma) || INDEFINITE.has(lemma) ? 'DET' : 'ADJ';
        if (inf.degree === 'comparative') feats.Degree = 'Cmp';
        if (inf.degree === 'superlative') feats.Degree = 'Sup';
        if (POSSESSIVE.has(lemma)) feats.Poss = 'Yes';
      } else if (pos === 'pronoun') {
        upos = 'PRON';
        if (PERSON[lemma] || lemma === 'sui' || lemma === 'se') { feats.PronType = 'Prs'; feats.Person = String(PERSON[lemma] ?? 3); }
        else if (lemma === 'qui' && RELATIVE_FORMS.has(f)) feats.PronType = 'Rel';
        else if (lemma === 'quis') feats.PronType = 'Int';
        else if (DEMONSTRATIVE.has(lemma)) feats.PronType = 'Dem';
        else feats.PronType = 'Ind';
        if (lemma === 'is') feats.PronType = 'Prs';
      } else if (pos === 'preposition') {
        upos = 'ADP';
        delete feats.Case; delete feats.Number;
      } else if (pos === 'conjunction') {
        upos = SUBORDINATORS.has(lemma) && !COORDINATORS.has(lemma) ? 'SCONJ' : 'CCONJ';
        delete feats.Case; delete feats.Number;
      } else if (pos === 'adverb') {
        upos = NEGATION.has(lemma) && lemma !== 'nec' && lemma !== 'neque' ? 'PART' : 'ADV';
        if (inf.degree === 'comparative') feats.Degree = 'Cmp';
        if (inf.degree === 'superlative') feats.Degree = 'Sup';
        delete feats.Case; delete feats.Number;
      } else if (pos === 'interjection') upos = 'INTJ';
      else if (pos === 'numeral') upos = 'NUM';
      else upos = 'X';
      const r = { lemma, upos, feats, genders, def, freq, governs: upos === 'ADP' ? (PREPOSITIONS[lemma] ?? (inf.case ? [CASES[inf.case]] : ['Acc', 'Abl'])) : null };
      add(r);
    }
  }
  // the pronouns the service lacks, and the closed classes it may file under another heading
  for (const r of pronounReadings(f)) add(r);
  if (PREPOSITIONS[f] && !out.some((r) => r.upos === 'ADP')) add({ lemma: f, upos: 'ADP', feats: {}, genders: ALL_GENDERS, def: '', freq: 0.8, governs: PREPOSITIONS[f] });
  if (SUBORDINATORS.has(f) && !out.some((r) => r.upos === 'SCONJ')) add({ lemma: f, upos: 'SCONJ', feats: {}, genders: ALL_GENDERS, def: '', freq: 0.6, governs: null });
  if (COORDINATORS.has(f) && !out.some((r) => r.upos === 'CCONJ')) add({ lemma: f, upos: 'CCONJ', feats: {}, genders: ALL_GENDERS, def: '', freq: 0.9, governs: null });
  return out;
}

/** A reading from a parser's analysis, for a word the dictionary does not know. */
export function readingFromParse(p) {
  const feats = { ...p.feats };
  const genders = feats.Gender ? feats.Gender.split(',').filter((g) => ALL_GENDERS.includes(g)) : ALL_GENDERS;
  delete feats.Gender;
  for (const k of Object.keys(feats)) if (!['Case', 'Number', 'Person', 'Tense', 'Aspect', 'Mood', 'VerbForm', 'Voice', 'Degree', 'PronType', 'Poss'].includes(k)) delete feats[k];
  return { lemma: low(p.lemma).replace(/\d+$/, ''), upos: p.upos, feats, genders: genders.length ? genders : ALL_GENDERS, def: '', freq: 0.2, governs: p.upos === 'ADP' ? (PREPOSITIONS[low(p.lemma)] ?? ['Acc', 'Abl']) : null, fromParser: true };
}

// --- classes of reading ----------------------------------------------------------------------------------------------

const isFinite = (r) => (r.upos === 'VERB' || r.upos === 'AUX') && r.feats.VerbForm === 'Fin';
const isInfinitive = (r) => (r.upos === 'VERB' || r.upos === 'AUX') && r.feats.VerbForm === 'Inf';
const isParticiple = (r) => (r.upos === 'VERB' || r.upos === 'AUX') && (r.feats.VerbForm === 'Part' || r.feats.VerbForm === 'Gdv');
const isNominal = (r) => r.upos === 'NOUN' || r.upos === 'PROPN' || (r.upos === 'PRON' && r.feats.PronType !== 'Rel') || r.upos === 'NUM';
const isModifier = (r) => r.upos === 'ADJ' || r.upos === 'DET' || isParticiple(r) || (r.upos === 'NUM' && r.feats.Case);
const isRelative = (r) => r.upos === 'PRON' && r.feats.PronType === 'Rel';
const isCopula = (r) => isFinite(r) && COPULAR.has(r.lemma);
const hasCase = (r) => Boolean(r.feats.Case);

/** A modifier agrees with a head in case, number and gender. */
export function agrees(m, h) {
  if (!m.feats.Case || !h.feats.Case || m.feats.Case !== h.feats.Case) return false;
  if (m.feats.Number && h.feats.Number && m.feats.Number !== h.feats.Number) return false;
  return m.genders.some((g) => h.genders.includes(g));
}
/** A nominative subject agrees with its verb in person and number. */
function subjectAgrees(s, v) {
  if (s.feats.Case !== 'Nom') return false;
  const person = s.upos === 'PRON' && s.feats.Person ? s.feats.Person : '3';
  if (v.feats.Person && v.feats.Person !== person) return false;
  if (v.feats.Number && s.feats.Number && v.feats.Number !== s.feats.Number) return false;
  return true;
}

// --- the structure ---------------------------------------------------------------------------------------------------

/**
 * The tree for one choice of readings, by Latin grammar, and how well formed it is.
 * tokens: [{ form, punct }]; R: the reading of each; hint(k): the parsers' head for token k (or null).
 */
export function buildTree(tokens, R, hint = () => null, W = DEFAULT_WEIGHTS, context = {}) {
  const n = tokens.length;
  const head = new Array(n).fill(-2); // -2: not attached yet; -1: the root
  const rel = new Array(n).fill('');
  const problems = [];
  let penalty = 0;
  const flaw = (w, why) => { penalty += w; problems.push(why); };
  const attach = (k, h, r) => { head[k] = h; rel[k] = r; };
  const words = tokens.map((t, k) => ({ k, t, r: R[k] }));
  const content = words.filter((w) => !w.t.punct);

  // 1. clauses: a subordinate clause opens at its conjunction or relative pronoun and closes at its verb
  const clauseOf = new Array(n).fill(0);
  const clauses = [{ id: 0, opener: null, verb: null, type: 'main', parent: null, members: [] }];
  const stack = [];
  let main = clauses[0];
  for (const w of words) {
    const { k, r } = w;
    if (w.t.punct) { clauseOf[k] = (stack.at(-1) ?? main).id; continue; }
    const opener = r.upos === 'SCONJ' || isRelative(r);
    if (opener) {
      const c = { id: clauses.length, opener: k, verb: null, type: isRelative(r) ? 'rel' : 'sub', parent: (stack.at(-1) ?? main).id, members: [] };
      clauses.push(c);
      stack.push(c);
      clauseOf[k] = c.id;
      continue;
    }
    let current = stack.at(-1) ?? main;
    if (isFinite(r)) {
      if (current.verb !== null) {
        if (current.type !== 'main') { stack.pop(); current = stack.at(-1) ?? main; }
        if (current.verb !== null && current.type === 'main') {
          const next = { id: clauses.length, opener: null, verb: null, type: 'main', parent: null, coordOf: main.id, members: [] };
          clauses.push(next);
          main = next;
          current = next;
        } else if (current.verb !== null) {
          flaw(W.twoVerbs, `two verbs in one clause (${w.t.form})`);
        }
      }
      current.verb = k;
      clauseOf[k] = current.id;
      if (current.type !== 'main') stack.pop();
      continue;
    }
    clauseOf[k] = current.id;
  }
  // a word after a closed subordinate clause's verb, which the parsers put in that clause, stays in it (si vis pacem)
  for (const w of content) {
    const c = clauses[clauseOf[w.k]];
    const h = hint(w.k);
    if (h === null || h < 0 || isFinite(w.r) || w.r.upos === 'SCONJ' || isRelative(w.r)) continue;
    let a = h;
    for (let guard = 0; guard < n && a >= 0; guard += 1) {
      const target = clauses.find((x) => x.verb === a);
      if (target) { if (target.id !== c.id) clauseOf[w.k] = target.id; break; }
      a = hint(a);
      if (a === null) break;
    }
  }
  for (const w of words) clauses[clauseOf[w.k]].members.push(w.k);

  // 2. coordination: et, -que, atque... join the nearest like items
  const conjOf = new Array(n).fill(-1);
  const kindOf = (r) => (isFinite(r) ? 'fin' : isInfinitive(r) ? 'inf' : hasCase(r) && (isNominal(r) || isModifier(r)) ? `case:${r.feats.Case}:${isNominal(r) ? 'n' : 'm'}` : r.upos === 'ADV' ? 'adv' : r.upos);
  const like = (a, b) => {
    const ka = kindOf(R[a]); const kb = kindOf(R[b]);
    if (ka === kb) return true;
    // a noun and a substantive adjective in the same case are alike (boni et mali; arma virumque)
    return ka.startsWith('case:') && kb.startsWith('case:') && ka.split(':')[1] === kb.split(':')[1];
  };
  for (const w of content) {
    if (w.r.upos !== 'CCONJ') continue;
    const enclitic = ['que', 've'].includes(w.r.lemma) && w.t.enclitic;
    let b = -1;
    if (enclitic) b = w.k - 1;
    else for (let j = w.k + 1; j < n; j += 1) { if (tokens[j].punct) break; const r = R[j]; if (r.upos === 'CCONJ' || r.upos === 'ADP') continue; b = j; break; }
    if (b < 0 || tokens[b].punct) { flaw(W.loose, `nothing joined by ${w.t.form}`); continue; }
    // the head of b's phrase: a modifier joined is its noun's (bonum et magnum ... is fine), keep b
    let a = -1;
    for (let j = (enclitic ? b : w.k) - 1; j >= 0; j -= 1) {
      if (tokens[j].punct && R[b].upos !== 'VERB' && !isFinite(R[b])) continue;
      if (like(j, b) && conjOf[j] < 0 && j !== b) { a = j; break; }
    }
    if (a < 0) {
      // a sentence-initial et joins this clause to what went before; -que and a coordinator inside the sentence join two
      // like things, and finding none is a misreading (arma virumque: virum is accusative, so arma must be too)
      if (enclitic || w.k > 0) flaw(W.unlikeJoin, `nothing like ${tokens[b].form} for ${w.t.form} to join it to`);
      attach(w.k, b, 'cc');
      continue;
    }
    attach(w.k, b, 'cc');
    if (!(isFinite(R[a]) && isFinite(R[b]))) { conjOf[b] = a; }
  }

  // 3. the predicate of each clause: the verb, or with sum (and the like) the word it says the subject is
  const predOf = new Map(); // clause id -> token index heading it
  for (const c of clauses) {
    const members = c.members.filter((k) => !tokens[k].punct);
    if (c.verb !== null) {
      const v = R[c.verb];
      if (isCopula(v) || (v.upos === 'AUX' && v.lemma === 'sum')) {
        // the perfect passive (captus est) and the gerundive (agendum est): the participle heads, sum is its helper
        const part = members.find((k) => k !== c.verb && isParticiple(R[k]) && (R[k].feats.Case === 'Nom' || !R[k].feats.Case) && conjOf[k] < 0
          && ((R[k].feats.Aspect === 'Perf' && R[k].feats.Voice === 'Pass') || R[k].feats.VerbForm === 'Gdv' || R[k].feats.Aspect === 'Prosp')
          && (!R[k].feats.Number || !v.feats.Number || R[k].feats.Number === v.feats.Number));
        if (part !== undefined && v.lemma === 'sum') {
          attach(c.verb, part, 'aux:pass');
          predOf.set(c.id, part);
          continue;
        }
        // a predicate: a nominative adjective or noun that is not the subject, or a phrase saying where
        const noms = members.filter((k) => k !== c.verb && R[k].feats.Case === 'Nom' && (isNominal(R[k]) || isModifier(R[k])) && conjOf[k] < 0);
        const adjs = noms.filter((k) => isModifier(R[k]));
        const nouns = noms.filter((k) => isNominal(R[k]));
        let pred = null;
        // with I am, you are, the noun says who: sum pius Aeneas, I am dutiful Aeneas (pius agrees with Aeneas)
        if (v.feats.Person && v.feats.Person !== '3') pred = nouns.find((k) => ['NOUN', 'PROPN'].includes(R[k].upos)) ?? null;
        if (pred !== null) { attach(c.verb, pred, 'cop'); predOf.set(c.id, pred); continue; }
        if (adjs.length && (nouns.length >= 1 || v.feats.Person !== '3' || !nouns.length)) {
          // an adjective that does not stand beside a noun it agrees with (vir bonus est: bonus is said of vir)
          pred = adjs.find((a) => !nouns.some((m) => Math.abs(m - a) === 1 && agrees(R[a], R[m]) && hint(a) === m)) ?? null;
          if (pred === null && adjs.length && nouns.length === 1 && !nouns.some((m) => hint(adjs[0]) === m)) pred = adjs[0];
          if (pred === null && adjs.length && !nouns.length) pred = adjs[0];
        }
        if (pred === null && nouns.length >= 2) {
          // two nominatives: the subject is a name or pronoun, or the first; the other is what it is
          const subj = nouns.find((k) => R[k].upos === 'PROPN' || R[k].upos === 'PRON') ?? nouns[0];
          pred = nouns.find((k) => k !== subj);
        }
        if (pred === null && nouns.length === 1 && v.feats.Person && v.feats.Person !== '3') pred = nouns[0]; // homo sum
        if (pred === null) {
          // a place: in horto est
          const pp = members.find((k) => R[k].upos === 'ADP');
          if (pp !== undefined && nouns.length) {
            const obj = members.find((k) => k > pp && hasCase(R[k]) && R[pp].governs?.includes(R[k].feats.Case) && isNominal(R[k]));
            if (obj !== undefined) pred = obj;
          }
        }
        if (pred !== null) {
          attach(c.verb, pred, 'cop');
          predOf.set(c.id, pred);
          continue;
        }
      }
      predOf.set(c.id, c.verb);
    } else if (members.length) {
      // no verb: a phrase standing alone (O tempora; panem et circenses) or a clause without its verb
      const pick = members.find((k) => isNominal(R[k]) && (R[k].feats.Case === 'Nom' || R[k].feats.Case === 'Acc' || R[k].feats.Case === 'Voc'))
        ?? members.find((k) => isNominal(R[k]) || isModifier(R[k]) || isInfinitive(R[k]) || isParticiple(R[k]))
        ?? members.find((k) => R[k].upos !== 'SCONJ' && R[k].upos !== 'CCONJ' && !isRelative(R[k]))
        ?? members[0];
      predOf.set(c.id, pick);
      if (c.type !== 'main' || clauses.length === 1) flaw(c.type === 'main' ? W.noVerbMain : W.noVerbSub, `a clause with no verb (${tokens[pick].form})`);
    }
  }

  // 4. noun phrases: prepositions with their nouns, modifiers with the noun they agree with, genitives with their noun
  const governedBy = new Array(n).fill(-1);
  for (const w of content) {
    if (w.r.upos !== 'ADP') continue;
    let obj = -1;
    for (let j = w.k + 1; j < n && j <= w.k + 6; j += 1) {
      if (tokens[j].punct) break;
      const r = R[j];
      if (hasCase(r) && w.r.governs?.includes(r.feats.Case) && (isNominal(r) || isModifier(r) || r.feats.VerbForm === 'Ger' || isRelative(r))) {
        // prefer the noun of a phrase over its adjective: in magna urbe -> urbe
        obj = j;
        if (isNominal(r) || r.feats.VerbForm === 'Ger' || isRelative(r)) break;
        const nounAfter = R.findIndex((x, i) => i > j && i <= w.k + 6 && !tokens[i].punct && isNominal(x) && agrees(r, x));
        if (nounAfter > j) { obj = nounAfter; break; }
        break;
      }
      if (isFinite(r)) break;
    }
    if (obj < 0) { flaw(W.prepNoObject, `preposition ${w.t.form} with nothing in its case`); continue; }
    attach(w.k, obj, 'case');
    governedBy[obj] = w.k;
  }

  const nounHeads = (k) => content.map((x) => x.k).filter((j) => j !== k && (isNominal(R[j]) || (isRelative(R[j]))) && head[j] !== k);
  for (const w of content) {
    const r = w.r;
    if (head[w.k] !== -2 || conjOf[w.k] >= 0) continue;
    if (!isModifier(r) || predOf.get(clauseOf[w.k]) === w.k) continue;
    // participle + noun in the ablative, neither governed by a preposition: the ablative absolute
    const candidates = nounHeads(w.k).filter((j) => agrees(r, R[j]));
    if (!candidates.length) continue; // standing for a noun (omnia, boni, Romani): placed as a noun below
    const h = hint(w.k);
    let pick = candidates.includes(h) ? h : null;
    if (pick === null) {
      const sameClause = candidates.filter((j) => clauseOf[j] === clauseOf[w.k]);
      const pool = sameClause.length ? sameClause : candidates;
      pick = pool.reduce((best, j) => (Math.abs(j - w.k) < Math.abs(best - w.k) ? j : best), pool[0]);
    }
    if (isParticiple(r) && r.feats.Case === 'Abl' && governedBy[pick] < 0 && governedBy[w.k] < 0 && !isRelative(R[pick])) {
      // urbe capta: the participle heads, the noun is its subject; the whole is a clause of the verb
      attach(pick, w.k, r.feats.Voice === 'Pass' ? 'nsubj:pass' : 'nsubj');
      attach(w.k, -3, 'advcl:abs'); // its head is the clause's predicate, set below
      continue;
    }
    attach(w.k, pick, r.upos === 'DET' ? 'det' : r.upos === 'NUM' ? 'nummod' : isParticiple(r) ? 'acl' : 'amod');
  }
  // genitives: of the noun beside them (the parsers' choice where it is a noun), else of the verb
  for (const w of content) {
    const r = w.r;
    // (only a noun or pronoun hangs on a noun in the genitive; a genitive adjective agrees with one, or stands for a noun)
    if (head[w.k] !== -2 || conjOf[w.k] >= 0 || r.feats.Case !== 'Gen' || !isNominal(r) || governedBy[w.k] >= 0) continue;
    const v = R[clauses[clauseOf[w.k]].verb ?? -1];
    if (v && GENITIVE_VERBS.has(v.lemma)) continue; // the verb's object, placed below
    const nouns = nounHeads(w.k).filter((j) => R[j].feats.Case !== 'Gen' || j === hint(w.k));
    const h = hint(w.k);
    let pick = nouns.includes(h) ? h : null;
    if (pick === null) {
      const near = nouns.filter((j) => clauseOf[j] === clauseOf[w.k] && Math.abs(j - w.k) <= 3);
      if (near.length) pick = near.reduce((best, j) => (Math.abs(j - w.k) < Math.abs(best - w.k) || (Math.abs(j - w.k) === Math.abs(best - w.k) && j < w.k) ? j : best), near[0]);
    }
    if (pick === null) {
      // a predicate adjective's genitive (cupidus gloriae)
      const pred = predOf.get(clauseOf[w.k]);
      if (pred !== undefined && R[pred].upos === 'ADJ') pick = pred;
    }
    if (pick !== null) attach(w.k, pick, 'nmod');
  }

  // 5. roles in each clause, by case
  const clauseHead = (k) => predOf.get(clauseOf[k]);
  const infinitives = content.filter((w) => isInfinitive(w.r) && conjOf[w.k] < 0 && head[w.k] === -2);
  // an infinitive: completes its verb (possum ire), reports (dicit eum venire), or is the subject (dulce est mori)
  const infHead = new Map();
  for (const w of infinitives) {
    const c = clauses[clauseOf[w.k]];
    const v = c.verb !== null ? R[c.verb] : null;
    const pred = predOf.get(c.id);
    if (v && SAYING.has(v.lemma) && !COMPLEMENTARY.has(v.lemma)) { attach(w.k, pred, 'ccomp'); infHead.set(w.k, 'report'); }
    else if (v && v.lemma === 'sum' && pred !== c.verb && pred !== undefined) { attach(w.k, pred, 'csubj'); infHead.set(w.k, 'subject'); }
    else if (v && (COMPLEMENTARY.has(v.lemma) || SAYING.has(v.lemma))) { attach(w.k, pred, 'xcomp'); infHead.set(w.k, SAYING.has(v.lemma) ? 'report' : 'complement'); }
    else if (pred !== undefined && pred !== w.k) { attach(w.k, pred, 'xcomp'); infHead.set(w.k, 'complement'); }
  }
  const reported = [...infHead.entries()].filter(([, kind]) => kind === 'report').map(([k]) => k);

  for (const c of clauses) {
    const pred = predOf.get(c.id);
    if (pred === undefined) continue;
    const verb = c.verb !== null ? c.verb : null;
    const v = verb !== null ? R[verb] : null;
    const heads = c.members.filter((k) => !tokens[k].punct && head[k] === -2 && k !== pred && conjOf[k] < 0
      && (isNominal(R[k]) || isModifier(R[k]) || isRelative(R[k]) || (R[k].feats.VerbForm === 'Ger')));
    let subject = c.members.find((k) => head[k] === pred && rel[k].startsWith('nsubj')) ?? null;
    let object = null;
    for (const k of heads.sort((a, b) => a - b)) {
      const r = R[k];
      const kase = r.feats.Case;
      if (governedBy[k] >= 0) { attach(k, pred, 'obl'); continue; }
      // the reported infinitive's own subject and object are accusatives (dicit puellam venire)
      const inf = reported.find((i) => clauseOf[i] === c.id);
      if (inf !== undefined && kase === 'Acc') {
        if (!c.members.some((j) => head[j] === inf && rel[j] === 'nsubj')) attach(k, inf, 'nsubj');
        else attach(k, inf, 'obj');
        continue;
      }
      if (kase === 'Nom') {
        // with sum, a predicate that is a participle or adjective agrees with its subject in gender and number too
        // (orandum est ut sit mens sana: mens, feminine, is not orandum's subject, so it belongs to sit)
        const predRead = R[pred];
        const predAgrees = !(isModifier(predRead) && predRead !== v && hasCase(predRead)) || agrees(predRead, { ...r, feats: { ...r.feats, Case: predRead.feats.Case } });
        if (!predAgrees) {
          const other = clauses.find((x) => x.id !== c.id && x.verb !== null && subjectAgrees(r, R[x.verb]) && !x.members.some((j) => head[j] === predOf.get(x.id) && rel[j].startsWith('nsubj')));
          if (other) { attach(k, predOf.get(other.id), 'nsubj'); continue; }
        }
        if (subject === null && v && subjectAgrees(r, v) && predAgrees) { attach(k, pred, R[pred] && R[pred].feats.Voice === 'Pass' && !R[pred].feats.Deponent ? 'nsubj:pass' : 'nsubj'); subject = k; }
        else if (subject === null && !v) { attach(k, pred, 'nsubj'); subject = k; }
        else if (subject !== null && isNominal(r) && isNominal(R[subject]) && Math.abs(k - subject) <= 2) attach(k, subject, 'appos');
        else if (v && NAMING.has(v.lemma)) attach(k, pred, 'xcomp');
        else { attach(k, pred, 'nsubj'); flaw(W.badSubject, `a nominative that is not the verb's subject (${tokens[k].form})`); }
      } else if (kase === 'Acc') {
        const passive = R[pred] && (R[pred].feats.Voice === 'Pass' || R[pred].feats.VerbForm === 'Gdv') && !R[pred].feats.Deponent;
        if (passive) flaw(W.badObject, `${tokens[k].form} is the object of a passive`);
        if (!v && !c.verb) attach(k, pred, 'obj');
        else if (object === null) { attach(k, pred, 'obj'); object = k; }
        else if (v && NAMING.has(v.lemma)) attach(k, pred, 'xcomp');
        else attach(k, pred, 'obj');
      } else if (kase === 'Dat') attach(k, pred, object !== null ? 'iobj' : 'obl:arg');
      else if (kase === 'Gen') attach(k, pred, v && GENITIVE_VERBS.has(v.lemma) ? 'obl:arg' : 'obl');
      else if (kase === 'Voc') attach(k, pred, 'vocative');
      else if (kase === 'Abl' || kase === 'Loc') attach(k, pred, 'obl');
      else attach(k, pred, 'dep');
    }
    // the subject a finite verb's person stands for is no flaw; a nominative that agrees with no verb is (counted above)
  }

  // 6. the little words: adverbs, negation, conjunctions, relative pronouns, interjections
  for (const w of content) {
    const { k, r } = w;
    if (head[k] !== -2) continue;
    const pred = clauseHead(k);
    if (r.upos === 'ADV' || r.upos === 'PART') {
      const next = k + 1 < n && !tokens[k + 1].punct ? k + 1 : -1;
      if (NEGATION.has(r.lemma)) {
        const target = next >= 0 && (isFinite(R[next]) || isModifier(R[next]) || R[next].upos === 'ADV' || isInfinitive(R[next])) ? (head[next] === -2 && !isFinite(R[next]) ? next : (isFinite(R[next]) ? clauseHead(next) : next)) : pred;
        attach(k, target ?? pred, 'advmod:neg');
      } else if (INTENSIFIERS.has(r.lemma) && next >= 0 && (R[next].upos === 'ADJ' || R[next].upos === 'ADV' || R[next].feats.Degree)) attach(k, next, 'advmod');
      else attach(k, pred, 'advmod');
    } else if (r.upos === 'SCONJ') {
      const c = clauses[clauseOf[k]];
      if (c.opener === k) attach(k, predOf.get(c.id) ?? pred, 'mark');
      else attach(k, pred, 'mark');
    } else if (r.upos === 'CCONJ') attach(k, pred, POSTPOSITIVE.has(r.lemma) ? 'advmod' : 'cc');
    else if (r.upos === 'INTJ') attach(k, pred, 'discourse');
    else if (isRelative(r)) {
      const c = clauses[clauseOf[k]];
      const p = predOf.get(c.id);
      const kase = r.feats.Case;
      attach(k, p, kase === 'Nom' ? 'nsubj' : kase === 'Acc' ? 'obj' : kase === 'Dat' ? 'obl:arg' : kase === 'Gen' ? 'nmod' : 'obl');
    }
  }

  // 7. clauses to each other: the main clause is the root; others hang on the clause they sit in
  let root = null;
  for (const c of clauses) {
    const p = predOf.get(c.id);
    if (p === undefined) continue;
    if (c.type === 'main') {
      if (root === null) { attach(p, -1, 'root'); root = p; }
      else attach(p, root, head[p] === -2 || rel[p] === '' ? (c.members.some((k) => R[k].upos === 'CCONJ' && head[k] === p) ? 'conj' : 'parataxis') : rel[p]);
      if (head[p] !== -1 && rel[p] !== 'conj' && rel[p] !== 'parataxis') attach(p, root, 'conj');
    }
  }
  if (root === null) {
    // every clause is subordinate (the main verb is missing): the first clause's head is the root
    const p = predOf.get(clauses.find((c) => predOf.has(c.id))?.id);
    if (p !== undefined) { attach(p, -1, 'root'); root = p; }
  }
  for (const c of clauses) {
    const p = predOf.get(c.id);
    if (p === undefined || c.type === 'main' || p === root) continue;
    const parentPred = predOf.get(c.parent ?? 0) ?? root;
    if (c.type === 'rel') {
      // a relative clause belongs to the noun before it that the pronoun agrees with (gender, number)
      const pron = R[c.opener];
      let ante = null;
      for (let j = c.opener - 1; j >= 0; j -= 1) {
        if (!(isNominal(R[j]) || (isModifier(R[j]) && head[j] < 0))) continue;
        if ((!pron.feats.Number || !R[j].feats.Number || pron.feats.Number === R[j].feats.Number) && pron.genders.some((g) => R[j].genders.includes(g))) { ante = j; break; }
      }
      if (ante !== null) attach(p, ante, 'acl:relcl');
      else attach(p, parentPred, 'advcl'); // qui ... praeparet: the relative clause stands for the subject
    } else {
      const v = clauses[c.parent ?? 0]?.verb;
      attach(p, parentPred === p ? root : parentPred, v != null && SAYING.has(R[v]?.lemma) && ['ut', 'ne', 'quod', 'quin', 'num', 'utrum'].includes(R[c.opener]?.lemma) ? 'ccomp' : 'advcl');
    }
  }
  // the ablative absolute and other clause-level pieces placed before their clause's head was known
  for (const w of content) if (head[w.k] === -3) attach(w.k, clauseHead(w.k) === w.k ? root : clauseHead(w.k), 'advcl:abs');

  // 8. joined words take their partner's head and role; anything left hangs on its clause's head
  for (const w of content) {
    if (conjOf[w.k] >= 0) attach(w.k, conjOf[w.k], 'conj');
  }
  for (const w of words) {
    if (head[w.k] !== -2) continue;
    if (w.t.punct) { attach(w.k, root ?? -1, 'punct'); continue; }
    const p = clauseHead(w.k);
    if (p !== undefined && p !== w.k) {
      // a modifier standing for a noun (omnia, Romani, audentes): placed by its case like a noun
      const r = w.r;
      const kase = r.feats.Case;
      const v = clauses[clauseOf[w.k]].verb;
      const role = kase === 'Nom' ? 'nsubj' : kase === 'Acc' ? 'obj' : kase === 'Dat' ? 'obl:arg' : kase === 'Voc' ? 'vocative' : kase ? 'obl' : 'dep';
      if (kase === 'Nom' && v !== null && !subjectAgrees(r, R[v])) flaw(W.badSubject, `a nominative that is not the verb's subject (${w.t.form})`);
      attach(w.k, p, role);
      if (isModifier(r)) flaw(W.substantive, `${w.t.form} stands for a noun`);
      if (role === 'dep') flaw(W.loose, `${w.t.form} hangs on nothing`);
    } else if (root !== null && w.k !== root) attach(w.k, root, 'dep');
    else attach(w.k, -1, 'root');
  }
  // a cycle can only come from a confused parse: break it at the root
  for (const w of words) {
    let a = head[w.k];
    for (let guard = 0; guard < n && a >= 0; guard += 1) { if (a === w.k) { attach(w.k, root ?? -1, 'dep'); flaw(W.loose, 'cycle'); break; } a = head[a]; }
  }

  // well-formedness over the whole sentence
  // a sentence needs a verb, unless it is an exclamation (o tempora, o mores!; me miserum!), which needs none
  const finite = content.filter((w) => isFinite(w.r));
  if (!finite.length && content.length > 2 && !isExclamation(tokens, R, context)) flaw(W.noVerbMain, 'no verb in the sentence');
  // a dative needs something that takes one: a verb or adjective of that kind, or an object beside it (he gave the book to
  // the slave); an ablative of means needs nothing (gladio pugnat: with a sword)
  for (const w of content) {
    if (w.r.feats.Case !== 'Dat' || governedBy[w.k] >= 0 || !['obl:arg', 'iobj', 'obl'].includes(rel[w.k])) continue;
    const h = head[w.k] >= 0 ? R[head[w.k]] : null;
    const licensed = h && (DATIVE_VERBS.has(h.lemma) || h.upos === 'ADJ' || h.feats.VerbForm === 'Gdv' || h.lemma === 'sum' || content.some((x) => head[x.k] === head[w.k] && rel[x.k] === 'obj'));
    if (!licensed) flaw(W.freeDative, `${w.t.form} is a dative nothing takes`);
  }
  // a possessive (meus, tuus) agrees with a noun; standing alone in the genitive singular, mei and tui are the genitives
  // of ego and tu (miseret me tui: I pity you). Standing alone in the plural it is the people or things (nostri, our men)
  for (const w of content) if (lonePossessive(w.r, rel[w.k], w.t.form)) flaw(W.orphanPossessive, `${w.t.form} possesses nothing`);
  for (const w of content) {
    const r = w.r;
    if (r.upos === 'VERB' && r.feats.Mood === 'Imp' && content.some((x) => head[x.k] === w.k && rel[x.k] === 'nsubj' && x.r.upos !== 'PRON')) flaw(W.badSubject, 'an imperative with a subject');
    if (r.fromParser) flaw(W.notInDictionary, `${w.t.form} read as the dictionary never reads it`);
  }
  return { head, rel, penalty, problems };
}

/** A possessive standing alone in the genitive singular where the personal pronoun's genitive is the same word. */
const PRONOUN_GENITIVES = new Set(['mei', 'tui', 'sui', 'nostri', 'vestri', 'nostrum', 'vestrum']);
function lonePossessive(r, relation, form) {
  return (Boolean(r.feats?.Poss) || POSSESSIVE.has(low(r.lemma ?? ''))) && !['det', 'amod'].includes(relation) && r.feats.Case === 'Gen' && r.feats.Number !== 'Plur' && PRONOUN_GENITIVES.has(low(form));
}

/** An exclamation: it ends in !, or opens with an interjection (o, heu, ecce, en, vae). */
function isExclamation(tokens, R, context = {}) {
  if (context.exclaim || tokens.some((t) => t.form === '!')) return true;
  const first = tokens.findIndex((t) => !t.punct);
  return first >= 0 && (R[first].upos === 'INTJ' || ['o', 'heu', 'ecce', 'en', 'vae', 'eheu'].includes(low(tokens[first].form)));
}

/**
 * What each flaw costs, and how much the parsers' agreement counts. The judge's weights (evidence, notInDictionary,
 * badSubject, prepNoObject...) are tuned on the UD PROIEL dev sample by scripts/translator/tune.mjs and reported on the
 * test samples, which the tuning never sees.
 */
export const DEFAULT_WEIGHTS = {
  noVerbMain: 12, noVerbSub: 2, twoVerbs: 2, prepNoObject: 4.5, badSubject: 3.75, substantive: 0.6, loose: 1.2, notInDictionary: 0,
  parser: 1.0, frequency: 0.6, parserLemma: 0.4, freeDative: 0.8, orphanPossessive: 2,
};

// --- choosing the readings -------------------------------------------------------------------------------------------

const FAMILY = { NOUN: 'N', PROPN: 'N', PRON: 'P', DET: 'P', ADJ: 'A', NUM: 'A', VERB: 'V', AUX: 'V', ADV: 'D', PART: 'D', ADP: 'R', CCONJ: 'C', SCONJ: 'C', INTJ: 'I', X: 'X', PUNCT: 'U' };
/** How far a reading matches what one parser said of the word (0..1). */
function parserMatch(r, p) {
  if (!p) return 0;
  let s = 0;
  if (FAMILY[r.upos] === FAMILY[p.upos]) s += 0.5;
  if (r.feats.Case && r.feats.Case === p.feats?.Case) s += 0.2;
  if (r.feats.VerbForm && r.feats.VerbForm === p.feats?.VerbForm) s += 0.1;
  if (r.feats.Mood && r.feats.Mood === p.feats?.Mood) s += 0.1;
  if (low(r.lemma) === low(p.lemma).replace(/\d+$/, '')) s += 0.1;
  return s;
}

/**
 * The analysis of a sentence: the readings, of all the dictionary offers, whose sentence is best formed by the grammar,
 * the parsers breaking ties; and the tree that grammar builds for them.
 * tokens: [{ form, punct, enclitic }]; candidates[k]: readings of token k; parses: each model's analysis, aligned.
 */
export function chooseReadings(tokens, candidates, parses, W = DEFAULT_WEIGHTS) {
  const n = tokens.length;
  const hintHead = (k) => {
    // the head most models agree on
    const votes = new Map();
    for (const p of parses) { const h = p?.[k]?.head; if (h === undefined) continue; votes.set(h, (votes.get(h) ?? 0) + 1); }
    let best = null; let count = 0;
    for (const [h, c] of votes) if (c > count) { best = h; count = c; }
    return best === null ? null : best - 1; // parser ids are 1-based, 0 the root
  };
  const local = (k, r) => {
    let s = 0;
    for (const p of parses) s += W.parser * parserMatch(r, p?.[k]);
    s += W.frequency * (r.freq ?? 0.3);
    return s;
  };
  // start from what the parsers say, and from each word that could be the main verb read as one, then improve a word at a
  // time while the sentence gets better formed (one start is not enough: arma virumque cano needs arma and cano to change
  // together, arma from the verb "equip!" to "arms", cano from "grey hairs" to "I sing")
  const favoured = candidates.map((list, k) => list.reduce((best, r) => (local(k, r) > local(k, best) ? r : best), list[0]));
  const starts = [favoured];
  candidates.forEach((list, k) => {
    const verbs = list.filter(isFinite);
    if (!verbs.length || isFinite(favoured[k])) return;
    const start = [...favoured];
    start[k] = verbs.reduce((best, r) => (local(k, r) > local(k, best) ? r : best), verbs[0]);
    // the other words keep their best reading that is not a finite verb, where they have one
    candidates.forEach((other, j) => {
      if (j === k || !isFinite(start[j])) return;
      const rest = other.filter((r) => !isFinite(r));
      if (rest.length) start[j] = rest.reduce((best, r) => (local(j, r) > local(j, best) ? r : best), rest[0]);
    });
    starts.push(start);
  });
  const total = (R) => {
    const t = buildTree(tokens, R, hintHead, W);
    let s = -t.penalty;
    R.forEach((r, k) => { s += local(k, r); });
    // the parsers' attachments where the grammar left the choice open
    for (let k = 0; k < n; k += 1) if (!tokens[k].punct && hintHead(k) === t.head[k]) s += 0.15;
    return { s, t };
  };
  let overall = null;
  for (const start of starts.slice(0, 6)) {
    const choice = [...start];
    let best = total(choice);
    for (let pass = 0; pass < 4; pass += 1) {
      let improved = false;
      for (let k = 0; k < n; k += 1) {
        if (candidates[k].length < 2) continue;
        for (const r of candidates[k]) {
          if (r === choice[k]) continue;
          const old = choice[k];
          choice[k] = r;
          const t = total(choice);
          if (t.s > best.s + 1e-9) { best = t; improved = true; } else choice[k] = old;
        }
      }
      if (!improved) break;
    }
    if (!overall || best.s > overall.score) overall = { readings: [...choice], ...best.t, score: best.s };
  }
  return overall;
}

/** The analysis as UD words, for the realiser and the evaluation. */
export function toWords(tokens, readings, tree) {
  return tokens.map((t, k) => {
    const r = readings[k];
    const feats = { ...r.feats };
    if (r.genders.length === 1) feats.Gender = r.genders[0];
    else if (r.genders.length === 2 && !r.genders.includes('Neut')) feats.Gender = 'Masc';
    delete feats.Deponent;
    let upos = t.punct ? 'PUNCT' : r.upos;
    // a pronoun beside the noun it agrees with is a determiner (hic liber)
    if (upos === 'PRON' && ['det', 'amod'].includes(tree.rel[k])) upos = 'DET';
    if (upos === 'DET' && !['det', 'amod', 'nummod'].includes(tree.rel[k]) && r.feats.PronType) upos = 'PRON';
    return { id: k + 1, form: t.form, lemma: r.lemma, upos, feats, head: tree.head[k] + 1, deprel: tree.rel[k] === 'amod' && r.upos === 'DET' ? 'det' : tree.rel[k], deponent: Boolean(r.feats.Deponent) };
  });
}

// --- the judge: how well formed an analysis is, whoever proposed it ----------------------------------------------------

const CLAUSE_RELATIONS = new Set(['root', 'conj', 'dislocated', 'reparandum', 'advcl', 'ccomp', 'acl', 'parataxis', 'csubj', 'xcomp', 'dep', 'orphan', 'list', 'appos', 'vocative', 'discourse', 'obl', 'nsubj', 'obj']);
// for the dictionary check, a noun, pronoun or adjective is one family (nemo, quanta, cetera are filed either way), and
// the gerund and gerundive one form (ad sanandum)
const CHECK_FAMILY = { N: 'n', P: 'n', A: 'n', V: 'v' };
const CHECK_FORM = { Ger: 'G', Gdv: 'G' };
// (a gerundive is a future passive participle in one treebank's terms, a gerundive in the other's: one form)
const verbFormOf = (f) => (f?.VerbForm === 'Part' && f.Aspect === 'Prosp' && f.Voice === 'Pass' ? 'Gdv' : f?.VerbForm);
const readingKey = (r) => `${CHECK_FAMILY[FAMILY[r.upos]] ?? FAMILY[r.upos]}|${r.feats?.Case ?? ''}|${CHECK_FORM[verbFormOf(r.feats)] ?? verbFormOf(r.feats) ?? ''}|${r.feats?.VerbForm === 'Fin' ? (r.feats?.Mood ?? '') : ''}`;
/** The pronouns whose genitive stands beside a noun as its possessor without agreeing (pedes eorum, liber eius). */
const POSSESSOR_PRONOUNS = new Set(['is', 'ille', 'hic', 'iste', 'ipse', 'idem', 'qui', 'quis', 'ego', 'tu', 'nos', 'vos', 'sui', 'se', 'nemo', 'aliquis', 'quisque', 'quidam']);

/** The dictionary reading a proposed word matches (same lemma or same kind of form), or null. */
function inDictionary(w, dict) {
  if (!dict?.length) return { genders: w.feats?.Gender ? w.feats.Gender.split(',') : ALL_GENDERS };
  const key = readingKey(w);
  const lemma = low(w.lemma).replace(/\d+$/, '');
  return dict.find((r) => readingKey(r) === key && low(r.lemma) === lemma)
    ?? dict.find((r) => readingKey(r) === key)
    ?? null;
}

/**
 * The flaws of an analysis (UD words, 1-based heads) by Latin grammar, the same test for every proposal: a sentence has
 * a predicate when any word could be one; a modifier agrees with its noun; a preposition governs its noun's case; a
 * subject is nominative and agrees with its verb; an object is accusative; a finite verb heads a clause; every reading is
 * one the dictionary gives the form.
 */
export function judge(tokens, words, dict, W = DEFAULT_WEIGHTS, context = {}) {
  let penalty = 0;
  const problems = [];
  const kinds = [];
  const flawK = (kind, why) => { penalty += W[kind]; problems.push(why); kinds.push(kind); };
  const byId = new Map(words.map((w) => [w.id, w]));
  // each word's dependents, built once (the refit calls the judge hundreds of times a sentence)
  const childrenOf = new Map();
  for (const x of words) { if (!childrenOf.has(x.head)) childrenOf.set(x.head, []); childrenOf.get(x.head).push(x); }
  const kids = (w) => childrenOf.get(w.id) ?? [];
  const readingOf = new Map();
  words.forEach((w, k) => {
    if (tokens[k]?.punct || w.upos === 'PUNCT') return;
    const m = inDictionary(w, dict[k]);
    // particles (autem, et "also", cum, ne) are filed differently by different traditions; only forms are checked
    const inflected = ['N', 'V', 'A', 'P'].includes(FAMILY[w.upos]);
    // a name the dictionary does not know as a name is not held against the analysis
    const unknownName = w.upos === 'PROPN' && !(dict[k] ?? []).some((r) => r.upos === 'PROPN');
    if (!m && inflected && !unknownName) flawK('notInDictionary', `${w.form} read as the dictionary never reads it`);
    readingOf.set(w.id, { lemma: w.lemma, upos: w.upos, feats: w.feats ?? {}, genders: w.feats?.Gender ? w.feats.Gender.split(',') : (m?.genders ?? ALL_GENDERS) });
  });
  const R = (w) => readingOf.get(w.id) ?? { lemma: w.lemma, upos: w.upos, feats: w.feats ?? {}, genders: ALL_GENDERS };

  // a sentence with no verb anywhere, when a word could be one, is misread (arma virumque cano read as nouns); a sentence
  // whose head is not a verb but which has one in a clause is an ellipsis, as Latin writes them
  const anyFinitePossible = dict.some((list, k) => !tokens[k]?.punct && list.some(isFinite));
  // (reported speech heads a sentence with an infinitive: horum milia Rhenum transisse)
  const anyFinite = words.some((w, k) => !tokens[k]?.punct && (isFinite(R(w)) || (w.head === 0 && isInfinitive(R(w)))));
  if (!anyFinite && anyFinitePossible && !isExclamation(tokens, words.map((w) => ({ upos: w.upos })), context)) flawK('noVerbMain', `no verb in the sentence (${words.find((w) => w.head === 0)?.form ?? ''})`);
  for (const w of words) {
    if (w.upos === 'PUNCT') continue;
    const r = R(w);
    const h = byId.get(w.head);
    const hr = h ? R(h) : null;
    const d = w.deprel ?? '';
    const base = d.split(':')[0];
    if (isFinite(r) && !CLAUSE_RELATIONS.has(base) && !['cop', 'aux'].includes(base)) flawK('twoVerbs', `a verb that heads no clause (${w.form} as ${d})`);
    // a participle in the vocative is said of the one spoken to; as the main word with no one it agrees with, it is the
    // imperative its form also is (festinate, servi: hurry, slaves; never "hastened one")
    if (d === 'root' && isParticiple(r) && r.feats.Case === 'Voc' && !words.some((x) => x !== w && hasCase(R(x)) && (isNominal(R(x)) || R(x).upos === 'PROPN') && agrees(r, R(x)))) flawK('vocativeRoot', `${w.form}, a vocative participle, as the main word with no one to agree with`);
    if (!hr) continue;
    // (a genitive pronoun beside a noun is a possessor, not an agreeing modifier: pedes eorum)
    if ((base === 'amod' || base === 'det') && hasCase(r) && hasCase(hr) && (isNominal(hr) || isModifier(hr)) && !(r.feats.Case === 'Gen' && hr.feats.Case !== 'Gen' && POSSESSOR_PRONOUNS.has(low(w.lemma)))) {
      if (!agrees(r, hr)) flawK('badAgreement', `${w.form} does not agree with ${h.form}`);
    }
    if (base === 'case' && r.upos === 'ADP') {
      const governs = PREPOSITIONS[low(w.lemma)] ?? PREPOSITIONS[low(w.form)];
      if (governs && hr.feats.Case && !governs.includes(hr.feats.Case)) flawK('prepNoObject', `${w.form} does not govern the ${hr.feats.Case} of ${h.form}`);
    }
    // a preposition hung on a word as anything but its case-marker, with nothing of its own, governs nothing (per as the
    // "dep" of a verb: Per aspera ad astra is a phrase, not the verb aspero)
    // (only the prepositions that are never adverbs: ante, post, contra and the like stand alone as adverbs)
    if (r.upos === 'ADP' && !['case', 'fixed', 'flat', 'conj', 'compound'].includes(base) && ONLY_PREPOSITIONS.has(low(w.lemma)) && !words.some((x) => x.head === w.id && x.deprel !== 'punct')) flawK('prepNoObject', `preposition ${w.form} with nothing in its case`);
    // a subject of a finite verb is nominative and agrees with it; an infinitive's subject is accusative (me esse legatum)
    if (base === 'nsubj' && hasCase(r)) {
      // (a noun is never the subject of a first or second person verb: sum Aeneas, I am Aeneas, the noun says who I am)
      if (isFinite(hr) && hr.feats.Person && hr.feats.Person !== '3' && ['NOUN', 'PROPN'].includes(r.upos) && r.feats.Case === 'Nom') flawK('personSubject', `${w.form}, a noun, as the subject of a ${hr.feats.Person === '1' ? 'first' : 'second'} person verb`);
      else if (isFinite(hr) && !subjectAgrees(r, hr)) flawK('badSubject', `${w.form} is not ${h.form}'s subject`);
      const cop = kids(h).find((x) => ['cop', 'aux:pass'].includes(x.deprel));
      if (cop && isFinite(R(cop)) && R(cop).feats.Person && R(cop).feats.Person !== '3' && ['NOUN', 'PROPN'].includes(r.upos) && r.feats.Case === 'Nom') flawK('personSubject', `${w.form}, a noun, as the subject of ${R(cop).feats.Person === '1' ? 'I' : 'you'} am`);
      else if (cop && isFinite(R(cop)) && !subjectAgrees(r, R(cop))) flawK('badSubject', `${w.form} is not the subject`);
    }
    // a passive form takes no object (haec agenda sunt: haec is the subject)
    if (base === 'obj' && (hr.feats.Voice === 'Pass' || verbFormOf(hr.feats) === 'Gdv') && !hr.feats.Deponent && !DEPONENT_LEMMA.test(low(hr.lemma))) flawK('badObject', `${w.form} is the object of a passive`);
    // a participle or gerundive agrees with a noun (pacis petendae), or is a predicate, an ablative absolute, or stands
    // for a noun; it does not hang on a verb as a clause of its own while a noun it agrees with stands beside it
    // (a nominative participle beside its subject is a conjunct participle; the noun of an ablative absolute is the
    // participle's own subject: neither hangs apart)
    if (isParticiple(r) && hasCase(r) && r.feats.Case !== 'Nom' && ['ccomp', 'advcl', 'nmod', 'obl', 'xcomp'].includes(base) && d !== 'advcl:abs') {
      const partner = words.find((x) => x !== w && x.head !== w.id && Math.abs(x.id - w.id) <= 2 && (isNominal(R(x)) || R(x).upos === 'PROPN') && agrees(r, R(x)));
      if (partner) flawK('participleApart', `${w.form} hangs apart from ${partner.form}, which it agrees with`);
    }
    // the supine in -um says purpose only after a verb of motion (spectatum veniunt: they come to watch; Allen and
    // Greenough 509); anywhere else the form is the participle (captivum vulneratum viderunt)
    if (r.feats.VerbForm === 'Sup' && r.feats.Case !== 'Abl' && !MOTION_VERBS.has(low(hr.lemma))) flawK('supineNoMotion', `${w.form} as a supine without a verb of motion`);
    // the kinds of word each relation takes (the annotation scheme's own rules, which the gold keeps): a clausal subject or
    // complement is a verb or a predicate with its copula; a noun on a noun is genitive (or a phrase in another oblique
    // case), never nominative or accusative; a finite verb is never an object; a preposition marks a noun
    const clausal = isFinite(r) || isInfinitive(r) || isParticiple(r) || r.feats.VerbForm === 'Ger' || kids(w).some((x) => ['cop', 'aux', 'aux:pass', 'mark'].includes(x.deprel));
    if (['csubj', 'ccomp'].includes(base) && !clausal) flawK('badRelation', `${w.form} is a clause's place but not a clause`);
    if (base === 'nmod' && hasCase(r) && ['Nom', 'Acc', 'Voc'].includes(r.feats.Case) && hasCase(hr) && hr.feats.Case !== r.feats.Case) flawK('badRelation', `${w.form}, ${r.feats.Case.toLowerCase()}, hangs on the noun ${h.form}`);
    // (a free relative's verb takes the role: quos vult, those whom he wills)
    if (['obj', 'iobj', 'nsubj'].includes(base) && isFinite(r) && !kids(w).some((x) => (x.deprel === 'mark' || R(x).feats.PronType === 'Rel' || ['qui', 'quis', 'quisquis', 'quicumque'].includes(low(x.lemma))))) flawK('badRelation', `${w.form}, a finite verb, as ${base}`);
    // a word with a copula is a clause's predicate, and heads a clause; never a phrase, object or subject of another word
    // (a free relative fills a noun's role: qui sani sunt, those who are well; quod devorandum est)
    const freeRelative = kids(w).some((x) => (R(x).feats.PronType === 'Rel' || ['qui', 'quis', 'quicumque', 'quisquis'].includes(low(x.lemma)) || x.deprel === 'mark'));
    if (kids(w).some((x) => x.deprel === 'cop') && !CLAUSE_HEADS.has(base) && !freeRelative) flawK('copulaOutOfPlace', `${w.form}, a predicate with its copula, is only a ${base} of ${h.form}`);
    if (base === 'case' && !['ADP', 'ADV', 'PART'].includes(r.upos)) flawK('badRelation', `${w.form} marks a case but is not a preposition`);
    // a participle hanging as a clause predicates something: a noun it agrees with somewhere in the sentence
    // (a nominative participle agrees with the verb's subject, stated or implied: videns turbas ascendit, seeing, he went up)
    if (isParticiple(r) && hasCase(r) && r.feats.Case !== 'Nom' && ['advcl', 'ccomp', 'xcomp'].includes(base) && d !== 'advcl:abs' && !words.some((x) => x !== w && hasCase(R(x)) && (isNominal(R(x)) || R(x).upos === 'PROPN') && agrees(r, R(x)))) flawK('badAgreement', `${w.form} agrees with nothing`);
    // an object belongs to a verb (or a verbal noun or adjective: a participle, an infinitive, a gerund), never to an
    // adjective or a noun
    if (['obj', 'iobj'].includes(base) && !['VERB', 'AUX'].includes(hr.upos) && !kids(h).some((x) => ['cop'].includes(x.deprel)) && !hr.feats.VerbForm) flawK('badRelation', `${w.form} is the object of ${h.form}, which is not a verb`);
    if (base === 'obj' && hasCase(r) && r.feats.Case !== 'Acc' && !(r.feats.Case === 'Gen' && GENITIVE_VERBS.has(hr.lemma)) && !(r.feats.Case === 'Dat' && DATIVE_VERBS.has(hr.lemma))) flawK('badObject', `${w.form} is an object but not accusative`);
    if (lonePossessive(r, base, w.form)) flawK('orphanPossessive', `${w.form} possesses nothing`);
    if (base === 'nsubj' && hasCase(r) && isModifier(hr) && hasCase(hr) && !isFinite(hr) && r.feats.Case === 'Nom' && !agrees(hr, { ...r, feats: { ...r.feats, Case: hr.feats.Case } })) flawK('predicateDisagrees', `${w.form} does not agree with its predicate ${h.form}`);
    // -que and -ve belong to the noun they are written onto (Populusque: que joins populus): the gold never hangs them
    // elsewhere when the host is a noun or pronoun
    if (base === 'cc' && ['que', 've'].includes(low(w.form))) {
      const host = byId.get(w.id - 1);
      if (host && ['NOUN', 'PROPN', 'PRON'].includes(host.upos) && w.head !== host.id) flawK('encliticOffHost', `${w.form} hangs on ${h.form}, not on ${host.form}, which it is written onto`);
    }
    // an adjective is not a noun's fellow in a list (Senatus Populusque Romanus: Romanus is said of populus); short gold
    // sentences show it in 0.34%, adjectives standing for people (paralytici et claudi)
    if (base === 'conj' && hr && ['ADJ', 'DET'].includes(w.upos) && ['NOUN', 'PROPN'].includes(hr.upos)) flawK('adjectiveConjunct', `${w.form}, an adjective, joined to the noun ${h.form} as its fellow`);
    // one object to a verb, save the verbs that take two accusatives (doceo pueros grammaticam; rogo te sententiam): the
    // gold has a verb with two objects in 0.05% of short sentences (milites gladios habent: milites is the subject)
    if (base === 'obj' && !DOUBLE_ACCUSATIVE.has(low(hr.lemma)) && words.some((x) => x !== w && x.head === w.head && x.deprel === 'obj' && x.id < w.id)) flawK('twoObjects', `${h.form} has two objects`);
    // a verb Latin uses without an object takes none (ante templum stabat: ante is the preposition, never "he stood the
    // temple"; milites hortatus discessit: milites is the participle's): counted in the treebanks' training sets
    // (a town's name or home is where to, Romam venit; an infinitive's accusative is its subject, dicit puellam venire)
    if (base === 'obj' && hasCase(r) && r.feats.Case === 'Acc' && !['domus', 'rus'].includes(low(r.lemma)) && r.upos !== 'PROPN' && hr.feats.VerbForm !== 'Inf' && INTRANSITIVE.has(low(hr.lemma).replace(/j/g, 'i').replace(/v/g, 'u'))) flawK('objectIntransitive', `${h.form} takes no object, but has ${w.form}`);
    // a word that can be a preposition, read as an adverb just before a noun in the case it governs that is left to the
    // verb as its object, is that noun's preposition (prope portam sedet: near the gate; ante templum stabat)
    if (r.upos === 'ADV' && PREPOSITIONS[low(w.lemma)]) {
      const next = words.find((x) => x.id === w.id + 1);
      const nr = next ? R(next) : null;
      if (nr && hasCase(nr) && PREPOSITIONS[low(w.lemma)].includes(nr.feats.Case) && next.deprel.split(':')[0] === 'obj') flawK('prepositionAsAdverb', `${w.form}, before ${next.form}, read as an adverb`);
    }
    // one subject to a verb: two subjects are joined (multi Pompeiani favebant: multi is said of Pompeiani)
    if (base === 'nsubj' && words.some((x) => x !== w && x.head === w.head && x.deprel.split(':')[0] === 'nsubj' && x.id < w.id)) flawK('twoSubjects', `${h.form} has two subjects`);
    if (base === 'conj' && hr && !likeReadings(r, hr)) flawK('unlikeJoin', `${w.form} joined to ${h.form}, which is not like it`);
    // a noun in apposition is in its noun's case (Allen and Greenough 282: Quintus amicum spectat, amicum is no appositive
    // of Quintus but the object)
    if (base === 'appos' && hasCase(r) && hasCase(hr) && (isNominal(r) || r.upos === 'PROPN') && (isNominal(hr) || hr.upos === 'PROPN') && r.feats.Case !== hr.feats.Case) flawK('apposCase', `${w.form}, ${r.feats.Case.toLowerCase()}, in apposition to ${h.form}, ${hr.feats.Case.toLowerCase()}`);
    if (base === 'mark' && r.upos === 'SCONJ' && !(isFinite(hr) || kids(h).some((x) => ['cop', 'aux:pass'].includes(x.deprel)) || isInfinitive(hr) || isParticiple(hr))) flawK('markNoClause', `${w.form} introduces no clause`);
  }
  return { penalty, problems, kinds };
}
DEFAULT_WEIGHTS.badAgreement = 3;
DEFAULT_WEIGHTS.unlikeJoin = 3;
DEFAULT_WEIGHTS.badRelation = 3;
DEFAULT_WEIGHTS.participleApart = 2;
DEFAULT_WEIGHTS.supineNoMotion = 3;
DEFAULT_WEIGHTS.markNoClause = 1.2;
DEFAULT_WEIGHTS.predicateDisagrees = 3.75;
DEFAULT_WEIGHTS.copulaOutOfPlace = 3;
DEFAULT_WEIGHTS.personSubject = 3.75;
DEFAULT_WEIGHTS.encliticOffHost = 3;
DEFAULT_WEIGHTS.adjectiveConjunct = 3;
DEFAULT_WEIGHTS.twoObjects = 3;
DEFAULT_WEIGHTS.apposCase = 3;
DEFAULT_WEIGHTS.twoSubjects = 3;
DEFAULT_WEIGHTS.objectIntransitive = 3;
DEFAULT_WEIGHTS.prepositionAsAdverb = 3;
DEFAULT_WEIGHTS.vocativeRoot = 3;
const DOUBLE_ACCUSATIVE = new Set(['doceo', 'edoceo', 'rogo', 'interrogo', 'oro', 'posco', 'reposco', 'flagito', 'celo', 'moneo', 'admoneo']);
const CLAUSE_HEADS = new Set(['root', 'conj', 'advcl', 'ccomp', 'csubj', 'acl', 'xcomp', 'parataxis', 'dislocated', 'orphan', 'list', 'appos', 'reparandum', 'dep']);
const DEPONENT_LEMMA = /or$/;
/** Two words joined by a conjunction are alike: two verbs (or predicates), two words in the same case, two adverbs. */
function likeReadings(a, b) {
  // two words with case joined are in the same case: nouns, pronouns, adjectives, participles (arma virumque: virum is
  // accusative, so arma is too; cano read as an adjective in the ablative cannot be joined to them). Short gold sentences
  // break this in 0.48% (2,083 of up to 10 words); what else a conjunction joins (clauses, predicates of different kinds)
  // is not held against it
  if (hasCase(a) && hasCase(b)) return a.feats.Case === b.feats.Case;
  return true;
}
DEFAULT_WEIGHTS.badObject = 3.375;

/** How many of a word's links agree: modifier links (to its head, from its dependents) in case, number and gender, and
 * a noun joined to a noun, in case (o tempora, o mores: mores accusative, like tempora). */
function agreeingLinks(words, k, dict) {
  const w = words[k];
  const gendersOf = (x, j) => (x.feats.Gender ? x.feats.Gender.split(',') : (dict?.[j]?.find((r) => r.lemma === low(x.lemma) && r.feats.Case === x.feats.Case)?.genders ?? ALL_GENDERS));
  const reading = (x, j) => ({ feats: x.feats ?? {}, genders: gendersOf(x, j) });
  let n = 0;
  const h = words.findIndex((x) => x.id === w.head);
  if (h >= 0 && ['amod', 'det', 'acl', 'nmod'].includes((w.deprel ?? '').split(':')[0]) && agrees(reading(w, k), reading(words[h], h))) n += 1;
  words.forEach((x, j) => { if (x.head === w.id && ['amod', 'det', 'acl'].includes((x.deprel ?? '').split(':')[0]) && agrees(reading(x, j), reading(w, k))) n += 1; });
  const sameCase = (a, b) => a.feats?.Case && a.feats.Case === b.feats?.Case;
  if ((w.deprel ?? '').startsWith('conj') && h >= 0 && sameCase(w, words[h])) n += 1;
  words.forEach((x) => { if (x.head === w.id && (x.deprel ?? '').startsWith('conj') && sameCase(x, w)) n += 1; });
  return n;
}

/** A dictionary reading as a UD word in a given place in a tree. */
function asWord(w, r) {
  const feats = { ...r.feats };
  if (r.genders?.length === 1) feats.Gender = r.genders[0];
  delete feats.Deponent;
  return { ...w, lemma: r.lemma, upos: r.upos === 'PRON' && ['det', 'amod'].includes(w.deprel) ? 'DET' : r.upos, feats };
}

/**
 * A parser's tree with its readings refitted from the dictionary: each word takes, of the dictionary's readings, the
 * one that best fits the tree by the grammar (Tantae molis: the tree is right, and molis is moles, genitive, agreeing
 * with Tantae, not mola, millstones, in the ablative). The structure is the parser's; the words are the dictionary's.
 */
export function refitReadings(tokens, words, dict, W = DEFAULT_WEIGHTS, context = {}, parses = []) {
  // the same measure as the final choice: well formed by the grammar, and close to what the parsers saw (so a reading
  // is never changed to slip a rule, petendae from the genitive all three parsers saw into a dative no rule covers)
  const cost = (ws) => judge(tokens, ws, dict, W, context).penalty - W.evidence * evidenceOf(tokens, ws, parses);
  let current = words.map((w) => ({ ...w, feats: { ...w.feats } }));
  let best = cost(current);
  for (let pass = 0; pass < 3; pass += 1) {
    let improved = false;
    for (let k = 0; k < current.length; k += 1) {
      if (tokens[k]?.punct || !dict[k]?.length) continue;
      const same = (r) => FAMILY[r.upos] === FAMILY[current[k].upos];
      for (const r of dict[k].filter(same)) {
        const trial = current.slice();
        trial[k] = asWord(current[k], r);
        // a new case must satisfy agreement, never just slip a rule's reach: molis becomes genitive because Tantae
        // then agrees with it; petendae does not become dative, where it would agree with nothing
        if ((trial[k].feats.Case ?? '') !== (current[k].feats.Case ?? '') && agreeingLinks(trial, k, dict) <= agreeingLinks(current, k, dict)) continue;
        // nor a far rarer word in place of the one read, to slip a rule: sedet stays sedeo's, he sits, never the lesser
        // sedo's subjunctive, so that portam may be its object
        const was = dict[k].find((x) => low(x.lemma) === low(current[k].lemma) && FAMILY[x.upos] === FAMILY[current[k].upos]);
        if (was && low(r.lemma) !== low(was.lemma) && (r.freq ?? 0.3) < (was.freq ?? 0.3) - 0.5) continue;
        const p = cost(trial);
        if (p < best - 1e-9) { best = p; current = trial; improved = true; }
      }
    }
    if (!improved) break;
  }
  return current;
}

/**
 * The analysis of a sentence: the proposals (each parser's analysis, and the grammar's own from the dictionary's readings)
 * judged by the same grammar, the parsers' agreement counting as evidence; the best formed wins.
 * proposals: [{ name, words }] (UD words); dict[k]: the dictionary's readings of token k; parses: the raw parses.
 */
/** How close an analysis is to what the parsers saw: their parts of speech, cases and attachments. */
export function evidenceOf(tokens, words, parses) {
  let evidence = 0;
  words.forEach((w, k) => {
    if (tokens[k]?.punct) return;
    for (const q of parses) {
      const g = q?.[k];
      if (!g) continue;
      if (FAMILY[g.upos] === FAMILY[w.upos]) evidence += 0.3;
      if (g.feats?.Case && g.feats.Case === w.feats?.Case) evidence += 0.1;
      if (g.head === w.head) evidence += 0.25;
    }
  });
  return evidence;
}

export function pickAnalysis(tokens, proposals, dict, parses, W = DEFAULT_WEIGHTS, context = {}) {
  const scored = proposals.map((p) => {
    const j = judge(tokens, p.words, dict, W, context);
    const evidence = evidenceOf(tokens, p.words, parses);
    // each proposer's record: the classical model's parse first (the best measured), the refit and the grammar by theirs
    const [kind, m] = p.name.split('-');
    // (and the parse the dictionary agrees with most, the translator's choice before the judge, keeps its standing)
    const prior = kind === 'grammar' ? W.priorGrammar : (Number(m) === 0 ? W.priorFirstModel : 0) + (kind === 'refit' ? W.priorRefit : 0) + (p.chosen ? W.priorChosen : 0);
    // the rules rule an analysis out only in a sentence short enough for the grammar's own analysis, the one left when
    // every parse breaks a rule, to be sound (W.rulesMaxWords, chosen on the dev set)
    const rules = W.rules ? new Set(W.rules) : RULES_OF_LATIN;
    const words = tokens.filter((t) => !t.punct).length;
    const broken = words <= (W.rulesMaxWords ?? Infinity) ? j.kinds.filter((k) => rules.has(k)).length : 0;
    return { ...p, penalty: j.penalty, problems: j.problems, kinds: j.kinds, broken, evidence, score: W.evidence * evidence - j.penalty + prior };
  });
  // an analysis that breaks a rule of Latin is out while another keeps them all; the preferences decide among the rest
  const fewest = Math.min(...scored.map((p) => p.broken));
  const best = scored.filter((p) => p.broken === fewest).reduce((b, p) => (p.score > b.score ? p : b));
  return { ...best, all: scored };
}

/**
 * The rules of Latin, as against preferences: the kinds of flaw the scholars' own analyses break in under 1% of
 * sentences (all 3,432 gold sentences of the UD PROIEL dev and test and Perseus test sets, the exceptions elliptical or
 * proverbial: vetus melius est, si pinguis bina). Two nouns joined in different cases 0.84%; a conjunction introducing no
 * clause 0.90%; a subject disagreeing with its participle or adjective predicate 0.76%; a predicate with its copula that
 * heads no clause (only a phrase of another word, not a free relative) 0.70%; a noun as the subject of a first or
 * second person verb (sum Aeneas: the noun says who I am) 0.12%; -que on another word than the noun it is written onto
 * (0 of 51 in short gold sentences); an adjective joined to a noun as its fellow 0.34%; a verb with two objects (save
 * doceo, rogo, celo and their like) 0.05%; two verbs in one clause 0.17%; a
 * preposition with a case it does not govern 0.15%. Every other kind is a preference, weighed: no verb 1.81%, a word in
 * the wrong kind of relation 2.21%, a participle apart from its noun 2.62%, a subject 3.29%, an object 3.44%, agreement
 * 4.87%, a reading the dictionary lacks 7.49%.
 */
const ONLY_PREPOSITIONS = new Set(['per', 'ad', 'in', 'ex', 'e', 'a', 'ab', 'abs', 'de', 'cum', 'sine', 'pro', 'prae', 'sub', 'ob', 'trans', 'apud', 'inter', 'erga']);
const MOTION_VERBS = new Set(['eo', 'abeo', 'adeo', 'exeo', 'redeo', 'venio', 'advenio', 'convenio', 'pervenio', 'mitto', 'dimitto', 'proficiscor', 'curro', 'propero', 'festino', 'vado', 'contendo', 'ruo', 'cedo', 'discedo', 'accedo', 'revertor', 'fugio', 'nuntio', 'voco']);
export const RULES_OF_LATIN = new Set(['vocativeRoot', 'apposCase', 'unlikeJoin', 'markNoClause', 'predicateDisagrees', 'copulaOutOfPlace', 'personSubject', 'encliticOffHost', 'adjectiveConjunct', 'twoObjects', 'twoVerbs', 'prepNoObject']);
DEFAULT_WEIGHTS.evidence = 3;
// tuned on the full UD PROIEL dev set (1,233 sentences, 13,917 words): see scripts/translator/tune.mjs
DEFAULT_WEIGHTS.priorFirstModel = 6;
DEFAULT_WEIGHTS.priorRefit = -1;
DEFAULT_WEIGHTS.priorGrammar = -2;
DEFAULT_WEIGHTS.priorChosen = 1;
// the rules rule out analyses in sentences of up to 10 words: there the grammar's own analysis is sound, and holding them
// costs 0.19 attachment points on the full dev set, against 1.44 for holding them in sentences of every length
DEFAULT_WEIGHTS.rulesMaxWords = 10;

// for experiments from the scripts only: JUDGE_WEIGHTS='{"priorFirstModel":2}' overrides the weights above
if (typeof process !== 'undefined' && process.env?.JUDGE_WEIGHTS) Object.assign(DEFAULT_WEIGHTS, JSON.parse(process.env.JUDGE_WEIGHTS));
