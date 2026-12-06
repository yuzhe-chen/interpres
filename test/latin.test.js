/**
 * The Latin engines: declension and conjugation.
 *
 * Reference forms checked against the standard paradigms — Kennedy's tables for
 * the nouns, the Bescherelle-equivalent Latin ones for the verbs. Offline.
 */
import { declineNoun, declineAdjective, isIStem, formOf } from '../public/js/lib/decliner-la.js';
import { conjugate, PERSONS, classify, parseParts, irregularCells } from '../public/js/lib/conjugator-la.js';

let checked = 0;
const failures = [];

// An expected form written with macrons is compared exactly; one written without is compared letter for letter, the
// macrons aside (most checks below test the forms, and the macron block near the end tests the lengths).
const bare = (s) => String(s ?? '').normalize('NFD').replace(/[\u0304\u0306]/g, '').normalize('NFC');
const same = (got, want) => (/[āēīōūȳ]/.test(want) ? got === want : bare(got) === want);

function ok(name, condition, detail = '') {
  checked += 1;
  if (!condition) failures.push(`${name}${detail ? `\n    ${detail}` : ''}`);
}

/** A whole row of a declension: singular then plural, in the order taught. */
function noun(parts, gender, number, expected) {
  const [nom, gen] = parts.split(/,\s*/);
  const result = declineNoun(nom, gen, gender);
  checked += 1;
  if (!result.ok) { failures.push(`${parts}: ${result.error}`); return; }
  const got = ['nominative', 'vocative', 'accusative', 'genitive', 'dative', 'ablative']
    .map((c) => result.table[number][c]).join(', ');
  if (!same(got, expected.join(', '))) {
    failures.push(`${parts} ${number}\n    expected: ${expected.join(', ')}\n    actual:   ${got}`);
  }
}

function verb(parts, path, expected) {
  const result = conjugate(parts);
  checked += 1;
  if (!result.ok) { failures.push(`${parts} ${path}: ${result.error}`); return; }
  const cell = path.split('.').reduce((node, key) => node?.[key], result.table);
  const got = Array.isArray(expected) ? PERSONS.map((p) => cell?.[p]).join(', ') : cell;
  const want = Array.isArray(expected) ? expected.join(', ') : expected;
  if (!same(got, want)) failures.push(`${parts} ${path}\n    expected: ${want}\n    actual:   ${got}`);
}

// === DECLENSIONS ===========================================================

// --- first ------------------------------------------------------------------
noun('puella, puellae', 'feminine', 'singular', ['puella', 'puella', 'puellam', 'puellae', 'puellae', 'puella']);
noun('puella, puellae', 'feminine', 'plural', ['puellae', 'puellae', 'puellas', 'puellarum', 'puellis', 'puellis']);

// --- second -----------------------------------------------------------------
noun('dominus, domini', 'masculine', 'singular', ['dominus', 'domine', 'dominum', 'domini', 'domino', 'domino']);
noun('dominus, domini', 'masculine', 'plural', ['domini', 'domini', 'dominos', 'dominorum', 'dominis', 'dominis']);
noun('bellum, belli', 'neuter', 'singular', ['bellum', 'bellum', 'bellum', 'belli', 'bello', 'bello']);
noun('bellum, belli', 'neuter', 'plural', ['bella', 'bella', 'bella', 'bellorum', 'bellis', 'bellis']);
// -er keeps its nominative in the vocative; -ius contracts it.
noun('puer, pueri', 'masculine', 'singular', ['puer', 'puer', 'puerum', 'pueri', 'puero', 'puero']);
noun('ager, agri', 'masculine', 'singular', ['ager', 'ager', 'agrum', 'agri', 'agro', 'agro']);
noun('filius, filii', 'masculine', 'singular', ['filius', 'fili', 'filium', 'filii', 'filio', 'filio']);

// --- third, consonant stem --------------------------------------------------
noun('rex, regis', 'masculine', 'singular', ['rex', 'rex', 'regem', 'regis', 'regi', 'rege']);
noun('rex, regis', 'masculine', 'plural', ['reges', 'reges', 'reges', 'regum', 'regibus', 'regibus']);
noun('nomen, nominis', 'neuter', 'singular', ['nomen', 'nomen', 'nomen', 'nominis', 'nomini', 'nomine']);
noun('nomen, nominis', 'neuter', 'plural', ['nomina', 'nomina', 'nomina', 'nominum', 'nominibus', 'nominibus']);

// --- third, i-stem ----------------------------------------------------------
noun('urbs, urbis', 'feminine', 'plural', ['urbes', 'urbes', 'urbes', 'urbium', 'urbibus', 'urbibus']);
noun('civis, civis', 'masculine', 'plural', ['cives', 'cives', 'cives', 'civium', 'civibus', 'civibus']);
noun('mare, maris', 'neuter', 'singular', ['mare', 'mare', 'mare', 'maris', 'mari', 'mari']);
noun('mare, maris', 'neuter', 'plural', ['maria', 'maria', 'maria', 'marium', 'maribus', 'maribus']);
noun('animal, animalis', 'neuter', 'plural', ['animalia', 'animalia', 'animalia', 'animalium', 'animalibus', 'animalibus']);

ok('urbs is an i-stem (two consonants close the stem)', isIStem('urbs', 'urb'));
ok('civis is an i-stem (parisyllabic)', isIStem('civis', 'civ'));
ok('mare is an i-stem (neuter in -e)', isIStem('mare', 'mar', 'neuter'));
ok('rex is not an i-stem', !isIStem('rex', 'reg'));
ok('nomen is not an i-stem', !isIStem('nomen', 'nomin', 'neuter'));
// Caesar and consul end like the neuter rule but are masculine consonant stems.
ok('Caesar is not an i-stem', !isIStem('caesar', 'caesar', 'masculine'));
ok('consul is not an i-stem', !isIStem('consul', 'consul', 'masculine'));

// --- fourth and fifth -------------------------------------------------------
noun('manus, manus', 'feminine', 'singular', ['manus', 'manus', 'manum', 'manus', 'manui', 'manu']);
noun('manus, manus', 'feminine', 'plural', ['manus', 'manus', 'manus', 'manuum', 'manibus', 'manibus']);
noun('cornu, cornus', 'neuter', 'plural', ['cornua', 'cornua', 'cornua', 'cornuum', 'cornibus', 'cornibus']);
noun('dies, diei', 'masculine', 'singular', ['dies', 'dies', 'diem', 'diei', 'diei', 'die']);
noun('res, rei', 'feminine', 'plural', ['res', 'res', 'res', 'rerum', 'rebus', 'rebus']);

// --- adjectives -------------------------------------------------------------
const bonus = declineAdjective('bonus, bona, bonum');
ok('bonus is first/second declension', bonus.family === '1st/2nd');
ok('bonus m. acc. sg.', bonus.table.masculine.singular.accusative === 'bonum');
ok('bonus f. gen. sg.', bonus.table.feminine.singular.genitive === 'bonae');
ok('bonus n. nom. pl.', bonus.table.neuter.plural.nominative === 'bona');

// The family comes from the dictionary form's shape, however much of it is typed: bonus, bona is 1st/2nd with three
// terminations and the stem bon- (it was read as a 3rd declension adjective of two terminations, stem bonu-).
for (const typed of ['bonus, bona', 'bonus, bona, bonum', 'bonus, bonum', 'bonus']) {
  const r = declineAdjective(typed);
  ok(`${typed}: 1st/2nd declension`, r.family === '1st/2nd', r.family);
  ok(`${typed}: three terminations`, r.terminations === 3, String(r.terminations));
  ok(`${typed}: stem bon-`, r.stem === 'bon', r.stem);
  ok(`${typed}: f. nom. sg. bona, n. nom. sg. bonum`, r.table.feminine.singular.nominative === 'bona' && r.table.neuter.singular.nominative === 'bonum');
  ok(`${typed}: m. gen. sg. boni`, bare(r.table.masculine.singular.genitive) === 'boni');
}
for (const typed of ['fortis, forte', 'fortis']) {
  const r = declineAdjective(typed);
  ok(`${typed}: 3rd declension, two terminations`, r.family === '3rd' && r.terminations === 2, `${r.family} ${r.terminations}`);
  ok(`${typed}: stem fort-`, r.stem === 'fort', r.stem);
  ok(`${typed}: n. nom. sg. forte`, r.table.neuter.singular.nominative === 'forte');
}
ok('miser, misera: stem miser-', declineAdjective('miser, misera').stem === 'miser');
ok('pulcher, pulchra: stem pulchr-', declineAdjective('pulcher, pulchra').stem === 'pulchr');
ok('vetus, veteris stays 3rd', declineAdjective('vetus, veteris').family === '3rd');
// alius, alia, aliud is 1st/2nd too, its neuter in -ud (it was declined as a 3rd declension stem alia-: aliais)
const alius = declineAdjective('alius, alia, aliud');
ok('alius: 1st/2nd, stem ali-', alius.family === '1st/2nd' && alius.stem === 'ali', `${alius.family} ${alius.stem}`);
ok('alius: gen. sg. alīus, dat. sg. aliī', alius.table.masculine.singular.genitive === 'alīus' && alius.table.masculine.singular.dative === 'aliī', alius.table.masculine.singular.genitive);
ok('alius: n. nom. sg. aliud, f. gen. pl. aliarum', alius.table.neuter.singular.nominative === 'aliud' && bare(alius.table.feminine.plural.genitive) === 'aliarum');

const fortis = declineAdjective('fortis, forte');
ok('fortis has two terminations', fortis.terminations === 2, String(fortis.terminations));
ok('fortis n. nom. sg. is forte', fortis.table.neuter.singular.nominative === 'forte');
ok('fortis abl. sg. is forti', bare(fortis.table.masculine.singular.ablative) === 'forti');
ok('fortis gen. pl. is fortium', fortis.table.masculine.plural.genitive === 'fortium');

const acer = declineAdjective('acer, acris, acre');
ok('acer has three terminations', acer.terminations === 3);
ok('acer m. nom. is acer', bare(acer.table.masculine.singular.nominative) === 'acer');
ok('acer f. nom. is acris', bare(acer.table.feminine.singular.nominative) === 'acris');
ok('acer n. nom. is acre', bare(acer.table.neuter.singular.nominative) === 'acre');

// One termination: the second part quoted is the genitive, and every gender
// shares the nominative — ingens, not "ingente".
const ingens = declineAdjective('ingens, ingentis');
ok('ingens has one termination', ingens.terminations === 1);
ok('ingens n. nom. sg. is ingens', bare(ingens.table.neuter.singular.nominative) === 'ingens', ingens.table.neuter.singular.nominative);
ok('ingens n. nom. pl. is ingentia', ingens.table.neuter.plural.nominative === 'ingentia');

// The -er kind, both ways: miser keeps its e and pulcher drops it. These are
// the models behind the 1st/2nd adjectives tab.
const miser = declineAdjective('miser, misera, miserum');
ok('miser m. gen. sg. is miseri', bare(miser.table.masculine.singular.genitive) === 'miseri');
ok('miser f. nom. sg. is misera', miser.table.feminine.singular.nominative === 'misera');
ok('miser m. voc. sg. is miser', miser.table.masculine.singular.vocative === 'miser');
const pulcher = declineAdjective('pulcher, pulchra, pulchrum');
ok('pulcher m. gen. sg. is pulchri', bare(pulcher.table.masculine.singular.genitive) === 'pulchri');
ok('pulcher m. acc. sg. is pulchrum', pulcher.table.masculine.singular.accusative === 'pulchrum');
ok('pulcher n. nom. pl. is pulchra', pulcher.table.neuter.plural.nominative === 'pulchra');
ok('acer n. nom. pl. is acria', bare(acer.table.neuter.plural.nominative) === 'acria');
ok('acer gen. pl. is acrium', bare(acer.table.masculine.plural.genitive) === 'acrium');
ok('ingens m. acc. sg. is ingentem', ingens.table.masculine.singular.accusative === 'ingentem');
ok('ingens n. acc. sg. is ingens', bare(ingens.table.neuter.singular.accusative) === 'ingens');

// --- building one form, which is what the translator needs -----------------
ok('formOf gives the nominative of canis', formOf('canis', 'canis', 'common', 'nominative') === 'canis');
ok('formOf gives the genitive of puella', formOf('puella', 'puellae', 'feminine', 'genitive') === 'puellae');
ok('formOf gives the nominative plural of canis', bare(formOf('canis', 'canis', 'common', 'nominative', 'plural')) === 'canes');

// === CONJUGATIONS ==========================================================

// --- the five models --------------------------------------------------------
verb('amo, amare, amavi, amatus', 'indicativus.praesens', ['amo', 'amas', 'amat', 'amamus', 'amatis', 'amant']);
verb('amo, amare, amavi, amatus', 'indicativus.imperfectum', ['amabam', 'amabas', 'amabat', 'amabamus', 'amabatis', 'amabant']);
verb('amo, amare, amavi, amatus', 'indicativus.futurum', ['amabo', 'amabis', 'amabit', 'amabimus', 'amabitis', 'amabunt']);
verb('amo, amare, amavi, amatus', 'indicativus.perfectum', ['amavi', 'amavisti', 'amavit', 'amavimus', 'amavistis', 'amaverunt']);
verb('amo, amare, amavi, amatus', 'indicativus.plusquamperfectum', ['amaveram', 'amaveras', 'amaverat', 'amaveramus', 'amaveratis', 'amaverant']);
verb('amo, amare, amavi, amatus', 'coniunctivus.praesens', ['amem', 'ames', 'amet', 'amemus', 'ametis', 'ament']);
verb('amo, amare, amavi, amatus', 'coniunctivus.imperfectum', ['amarem', 'amares', 'amaret', 'amaremus', 'amaretis', 'amarent']);
verb('amo, amare, amavi, amatus', 'indicativus.praesensPassivum', ['amor', 'amaris', 'amatur', 'amamur', 'amamini', 'amantur']);
verb('amo, amare, amavi, amatus', 'imperativus.praesens.tu', 'ama');
verb('amo, amare, amavi, amatus', 'imperativus.praesens.vos', 'amate');
verb('amo, amare, amavi, amatus', 'formae.participiumPraesens', 'amans');
verb('amo, amare, amavi, amatus', 'formae.gerundivum', 'amandus');

// The second conjugation is spelled like the third without macrons, so the
// first principal part is what separates monēre from regere.
verb('moneo, monere, monui, monitus', 'indicativus.praesens', ['moneo', 'mones', 'monet', 'monemus', 'monetis', 'monent']);
verb('moneo, monere, monui, monitus', 'indicativus.futurum', ['monebo', 'monebis', 'monebit', 'monebimus', 'monebitis', 'monebunt']);
verb('moneo, monere, monui, monitus', 'coniunctivus.praesens', ['moneam', 'moneas', 'moneat', 'moneamus', 'moneatis', 'moneant']);
verb('moneo, monere, monui, monitus', 'formae.participiumPraesens', 'monens');
ok('monere is second conjugation', classify(parseParts('moneo, monere, monui, monitus')).conjugation === '2nd');
ok('regere is third conjugation', classify(parseParts('rego, regere, rexi, rectus')).conjugation === '3rd');

verb('rego, regere, rexi, rectus', 'indicativus.praesens', ['rego', 'regis', 'regit', 'regimus', 'regitis', 'regunt']);
verb('rego, regere, rexi, rectus', 'indicativus.imperfectum', ['regebam', 'regebas', 'regebat', 'regebamus', 'regebatis', 'regebant']);
verb('rego, regere, rexi, rectus', 'indicativus.futurum', ['regam', 'reges', 'reget', 'regemus', 'regetis', 'regent']);
verb('rego, regere, rexi, rectus', 'indicativus.praesensPassivum', ['regor', 'regeris', 'regitur', 'regimur', 'regimini', 'reguntur']);
verb('rego, regere, rexi, rectus', 'imperativus.praesens.tu', 'rege');
verb('rego, regere, rexi, rectus', 'formae.infinitivusPraesensPassivus', 'regi');
verb('rego, regere, rexi, rectus', 'formae.gerundivum', 'regendus');

verb('capio, capere, cepi, captus', 'indicativus.praesens', ['capio', 'capis', 'capit', 'capimus', 'capitis', 'capiunt']);
verb('capio, capere, cepi, captus', 'indicativus.imperfectum', ['capiebam', 'capiebas', 'capiebat', 'capiebamus', 'capiebatis', 'capiebant']);
verb('capio, capere, cepi, captus', 'indicativus.futurum', ['capiam', 'capies', 'capiet', 'capiemus', 'capietis', 'capient']);
verb('capio, capere, cepi, captus', 'formae.participiumPraesens', 'capiens');
verb('capio, capere, cepi, captus', 'formae.gerundivum', 'capiendus');

verb('audio, audire, audivi, auditus', 'indicativus.praesens', ['audio', 'audis', 'audit', 'audimus', 'auditis', 'audiunt']);
verb('audio, audire, audivi, auditus', 'indicativus.futurum', ['audiam', 'audies', 'audiet', 'audiemus', 'audietis', 'audient']);
verb('audio, audire, audivi, auditus', 'coniunctivus.praesens', ['audiam', 'audias', 'audiat', 'audiamus', 'audiatis', 'audiant']);
verb('audio, audire, audivi, auditus', 'formae.participiumPraesens', 'audiens');

// --- irregulars -------------------------------------------------------------
verb('sum', 'indicativus.praesens', ['sum', 'es', 'est', 'sumus', 'estis', 'sunt']);
verb('sum', 'indicativus.imperfectum', ['eram', 'eras', 'erat', 'eramus', 'eratis', 'erant']);
verb('sum', 'indicativus.futurum', ['ero', 'eris', 'erit', 'erimus', 'eritis', 'erunt']);
verb('sum', 'indicativus.perfectum', ['fui', 'fuisti', 'fuit', 'fuimus', 'fuistis', 'fuerunt']);
verb('sum', 'coniunctivus.praesens', ['sim', 'sis', 'sit', 'simus', 'sitis', 'sint']);
verb('sum', 'coniunctivus.imperfectum', ['essem', 'esses', 'esset', 'essemus', 'essetis', 'essent']);
verb('possum', 'indicativus.praesens', ['possum', 'potes', 'potest', 'possumus', 'potestis', 'possunt']);
verb('possum', 'coniunctivus.praesens', ['possim', 'possis', 'possit', 'possimus', 'possitis', 'possint']);
verb('eo', 'indicativus.praesens', ['eo', 'is', 'it', 'imus', 'itis', 'eunt']);
verb('eo', 'indicativus.imperfectum', ['ibam', 'ibas', 'ibat', 'ibamus', 'ibatis', 'ibant']);
verb('fero', 'indicativus.praesens', ['fero', 'fers', 'fert', 'ferimus', 'fertis', 'ferunt']);
verb('fero', 'imperativus.praesens.tu', 'fer');
verb('volo', 'indicativus.praesens', ['volo', 'vis', 'vult', 'volumus', 'vultis', 'volunt']);
verb('nolo', 'imperativus.praesens.tu', 'noli');
verb('fio', 'indicativus.praesens', ['fio', 'fis', 'fit', 'fimus', 'fitis', 'fiunt']);
verb('fio', 'indicativus.perfectum', ['factus sum', 'factus es', 'factus est', 'facti sumus', 'facti estis', 'facti sunt']);
verb('do, dare, dedi, datus', 'indicativus.praesens', ['do', 'das', 'dat', 'damus', 'datis', 'dant']);

// Compounds inherit, but only across a real Latin prefix — otherwise *moneo*
// reads as mon- plus eo and conjugates as "monis, monit, moneunt".
verb('adsum', 'indicativus.praesens', ['adsum', 'ades', 'adest', 'adsumus', 'adestis', 'adsunt']);
verb('abeo', 'indicativus.praesens', ['abeo', 'abis', 'abit', 'abimus', 'abitis', 'abeunt']);
verb('redeo', 'coniunctivus.praesens', ['redeam', 'redeas', 'redeat', 'redeamus', 'redeatis', 'redeant']);
verb('refero', 'indicativus.praesens', ['refero', 'refers', 'refert', 'referimus', 'refertis', 'referunt']);
ok('moneo is not a compound of eo', conjugate('moneo, monere, monui, monitus').flags.derivedFrom === null);
ok('video is not a compound of eo', bare(conjugate('video, videre, vidi, visus').table.indicativus.praesens.s2) === 'vides');
ok('sedeo is not a compound of eo', conjugate('sedeo, sedere, sedi, sessus').table.indicativus.praesens.s3 === 'sedet');

// --- deponents: passive in form, active in meaning -------------------------
verb('sequor, sequi, secutus', 'indicativus.praesens', ['sequor', 'sequeris', 'sequitur', 'sequimur', 'sequimini', 'sequuntur']);
verb('sequor, sequi, secutus', 'indicativus.perfectum', ['secutus sum', 'secutus es', 'secutus est', 'secuti sumus', 'secuti estis', 'secuti sunt']);
verb('sequor, sequi, secutus', 'coniunctivus.praesens', ['sequar', 'sequaris', 'sequatur', 'sequamur', 'sequamini', 'sequantur']);
verb('sequor, sequi, secutus', 'coniunctivus.imperfectum', ['sequerer', 'sequereris', 'sequeretur', 'sequeremur', 'sequeremini', 'sequerentur']);
verb('conor, conari, conatus', 'indicativus.praesens', ['conor', 'conaris', 'conatur', 'conamur', 'conamini', 'conantur']);
verb('morior, mori, mortuus', 'indicativus.praesens', ['morior', 'moreris', 'moritur', 'morimur', 'morimini', 'moriuntur']);
verb('patior, pati, passus', 'indicativus.praesens', ['patior', 'pateris', 'patitur', 'patimur', 'patimini', 'patiuntur']);
ok('a deponent has no separate passive', conjugate('sequor, sequi, secutus').table.indicativus.praesensPassivum.s1 === null);
ok('and sum has no passive at all', conjugate('sum').table.indicativus.praesensPassivum.s1 === null);

// --- the regular passive subjunctive, which is built on the stem -----------
verb('rego, regere, rexi, rectus', 'coniunctivus.praesensPassivum', ['regar', 'regaris', 'regatur', 'regamur', 'regamini', 'regantur']);
verb('rego, regere, rexi, rectus', 'coniunctivus.imperfectumPassivum', ['regerer', 'regereris', 'regeretur', 'regeremur', 'regeremini', 'regerentur']);

// --- rejection --------------------------------------------------------------
ok('a bare unknown lemma is refused', !conjugate('canis').ok);
ok('and says why', conjugate('canis').error === 'needs-principal-parts', conjugate('canis').error);
ok('a non-verb is refused', !conjugate('puella, puellae').ok);
ok('empty input is refused', !conjugate('').ok);

// === THE COURSE VOCABULARY ================================================
const { STAGES, STAGE_NUMBERS, allWords, findStage, BOOKS, bookOf } = await import('../public/js/data/stages-la.js');
ok('three books are seeded', STAGE_NUMBERS.length === 28, `${STAGE_NUMBERS.length} stages`);
ok('they run 1 to 28 with no gaps',
  STAGE_NUMBERS.every((n, i) => n === i + 1), STAGE_NUMBERS.join(','));
ok('every stage has a title', STAGE_NUMBERS.every((n) => Boolean(STAGES[n].title)));
ok('every stage has a setting', STAGE_NUMBERS.every((n) => Boolean(STAGES[n].setting)));
ok('every stage has at least fifteen words', STAGE_NUMBERS.every((n) => STAGES[n].words.length >= 15));
ok('every entry is a Latin/English pair',
  STAGE_NUMBERS.every((n) => STAGES[n].words.every((w) => w.length === 2 && w[0].trim() && w[1].trim())));
for (const number of STAGE_NUMBERS) {
  const latin = STAGES[number].words.map(([word]) => word);
  ok(`stage ${number} has no repeats`, new Set(latin).size === latin.length,
    latin.filter((w, i) => latin.indexOf(w) !== i).join(', '));
}
ok('the whole course is searchable', allWords().length > 500, `${allWords().length} entries`);
ok('a book II stage is there', findStage('17')?.title === 'Alexandrīa');
ok('a book III stage is there', findStage('26')?.title === 'Agricola');
ok('and nothing beyond', findStage('29') === null);

// --- grouped by book, which is how a reader thinks of the course ----------
ok('three books', BOOKS.length === 3);
ok('the books are contiguous', BOOKS.every((book, i) => i === 0 || book.from === BOOKS[i - 1].to + 1));
ok('and cover every stage', BOOKS[0].from === STAGE_NUMBERS[0] && BOOKS.at(-1).to === STAGE_NUMBERS.at(-1));
ok('every stage belongs to one', STAGE_NUMBERS.every((n) => bookOf(n) !== null));
ok('stage 1 is Book I', bookOf(1).label === 'Book I');
ok('stage 13 is Book II', bookOf(13).label === 'Book II', bookOf(13).label);
ok('stage 21 is Book III', bookOf(21).label === 'Book III', bookOf(21).label);
ok('nothing outside the course has a book', bookOf(99) === null);
ok('a found stage carries its book', findStage('17').book.label === 'Book II');
ok('and so does every word', allWords().every((word) => word.book !== null));

// --- finding a stage by whatever was typed ---------------------------------
// The numerals used to be a hand-written table that stopped at xii, so adding
// Books II and III left half the course reachable by digits only.
const numeral = (n) => ['', 'x', 'xx', 'xxx'][Math.floor(n / 10)]
  + ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix'][n % 10];

for (const n of STAGE_NUMBERS) {
  ok(`stage ${n} by digits`, findStage(String(n))?.number === n);
  ok(`stage ${n} by "stage n"`, findStage(`stage ${n}`)?.number === n);
  ok(`stage ${n} by numeral ${numeral(n)}`, findStage(numeral(n))?.number === n);
  ok(`stage ${n} by its title`, findStage(STAGES[n].title)?.number === n);
}
ok('the numerals reach the last book', findStage('xxviii')?.number === 28);
ok('a title is not case-sensitive', findStage('VESUVIUS')?.number === 12);
ok('nothing is not a stage', findStage('') === null);
ok('past the end is not a stage', findStage('99') === null);
ok('nor is a word that is not a title', findStage('nonsense') === null);

// --- irregular forms are marked: what differs from the regular paradigm built from the same parts -------
{
  const present = (input) => {
    const result = conjugate(input);
    const marks = irregularCells(result.principalParts, result.table);
    return bare(PERSONS.filter((person) => marks.has(`indicativus.praesens.${person}`)).map((person) => result.table.indicativus.praesens[person]).join(' '));
  };
  const count = (input) => { const result = conjugate(input); return irregularCells(result.principalParts, result.table).size; };
  ok('a regular verb has nothing marked', count('amo, amare, amavi, amatus') === 0);
  ok('a regular deponent has nothing marked', count('conor, conari, conatus') === 0);
  ok('fero: fers, fert, fertis marked', present('fero') === 'fers fert fertis', present('fero'));
  ok('volo: vis, vult, volumus, vultis marked', present('volo') === 'vis vult volumus vultis', present('volo'));
  ok('eo: eo and eunt marked', present('eo') === 'eo eunt', present('eo'));
  ok('a compound of eo is marked too', present('redeo') === 'redeo redeunt', present('redeo'));
  ok('sum has its present marked', present('sum').startsWith('sum es est'), present('sum'));
}
verb('conor, conari, conatus', 'formae.infinitivusPerfectus', 'conatus esse');
verb('fio', 'formae.infinitivusPerfectus', 'factus esse');
verb('fio', 'indicativus.futurum', ['fiam', 'fies', 'fiet', 'fiemus', 'fietis', 'fient']);
// a verb outside the conjugations takes what its record does not give from the third, on its first part
verb('fero', 'indicativus.imperfectum', ['ferebam', 'ferebas', 'ferebat', 'ferebamus', 'ferebatis', 'ferebant']);
verb('fero', 'formae.participiumPraesens', 'ferens');
verb('fero', 'formae.gerundium', 'ferendum');
verb('fero', 'formae.infinitivusPraesensPassivus', 'ferri');
verb('volo', 'indicativus.imperfectum', ['volebam', 'volebas', 'volebat', 'volebamus', 'volebatis', 'volebant']);
verb('volo', 'indicativus.futurum', ['volam', 'voles', 'volet', 'volemus', 'voletis', 'volent']);
verb('malo', 'indicativus.futurum', ['malam', 'males', 'malet', 'malemus', 'maletis', 'malent']);
// a recorded active form gives its passive, every person losing its own ending
verb('fero', 'coniunctivus.praesensPassivum', ['ferar', 'feraris', 'feratur', 'feramur', 'feramini', 'ferantur']);
verb('adeo', 'indicativus.imperfectumPassivum', ['adibar', 'adibaris', 'adibatur', 'adibamur', 'adibamini', 'adibantur']);
verb('adeo', 'indicativus.futurumPassivum', ['adibor', 'adiberis', 'adibitur', 'adibimur', 'adibimini', 'adibuntur']);
verb('adeo', 'indicativus.praesensPassivum', ['adeor', 'adiris', 'aditur', 'adimur', 'adimini', 'adeuntur']);
// checked against Wiktionary (the comparison of every common verb, noun and adjective, December 2026):
// the participle agrees in the plural
verb('amo, amare, amavi, amatus', 'indicativus.perfectumPassivum', ['amatus sum', 'amatus es', 'amatus est', 'amati sumus', 'amati estis', 'amati sunt']);
verb('conor, conari, conatus', 'coniunctivus.plusquamperfectum', ['conatus essem', 'conatus esses', 'conatus esset', 'conati essemus', 'conati essetis', 'conati essent']);
// an intransitive verb's passive is impersonal
verb('eo', 'indicativus.praesensPassivum', ['', '', 'itur', '', '', '']);
verb('venio, venire, veni, ventum', 'indicativus.perfectumPassivum', ['', '', 'ventum est', '', '', '']);
verb('sto, stare, steti, statum', 'formae.participiumPerfectum', 'statum');
// facio's present-system passive is fio
verb('facio, facere, feci, factus', 'indicativus.praesensPassivum', ['fio', 'fis', 'fit', 'fimus', 'fitis', 'fiunt']);
verb('facio, facere, feci, factus', 'formae.infinitivusPraesensPassivus', 'fieri');
// a compound whose prefix changes its sound
verb('affero', 'indicativus.perfectum', ['attuli', 'attulisti', 'attulit', 'attulimus', 'attulistis', 'attulerunt']);
verb('refero', 'indicativus.perfectum', ['rettuli', 'rettulisti', 'rettulit', 'rettulimus', 'rettulistis', 'rettulerunt']);
verb('absum', 'indicativus.perfectum', ['afui', 'afuisti', 'afuit', 'afuimus', 'afuistis', 'afuerunt']);
verb('absum', 'formae.participiumPraesens', 'absens');
verb('prosum', 'indicativus.praesens', ['prosum', 'prodes', 'prodest', 'prosumus', 'prodestis', 'prosunt']);
verb('prosum', 'indicativus.imperfectum', ['proderam', 'proderas', 'proderat', 'proderamus', 'proderatis', 'proderant']);
verb('prosum', 'formae.infinitivusPraesens', 'prodesse');
// a future participle quoted as the fourth part, or not built on the supine
verb('sum', 'formae.participiumFuturum', 'futurus');
verb('sum', 'formae.infinitivusFuturus', 'futurus esse');
verb('morior, mori, mortuus', 'formae.participiumFuturum', 'moriturus');
verb('fio', 'formae.infinitivusFuturus', 'factum iri');
verb('eo', 'formae.gerundium', 'eundum');
verb('redeo', 'formae.gerundium', 'redeundum');

// --- macrons: the vowel lengths, exactly (expected forms from Wiktionary's tables, December 2026) -------
verb('amō, amāre, amāvī, amātus', 'indicativus.praesens', ['amō', 'amās', 'amat', 'amāmus', 'amātis', 'amant']);
verb('amō, amāre, amāvī, amātus', 'indicativus.imperfectum', ['amābam', 'amābās', 'amābat', 'amābāmus', 'amābātis', 'amābant']);
verb('amō, amāre, amāvī, amātus', 'coniunctivus.imperfectum', ['amārem', 'amārēs', 'amāret', 'amārēmus', 'amārētis', 'amārent']);
verb('moneō, monēre, monuī, monitus', 'indicativus.praesens', ['moneō', 'monēs', 'monet', 'monēmus', 'monētis', 'monent']);
verb('moneō, monēre, monuī, monitus', 'indicativus.imperfectum', ['monēbam', 'monēbās', 'monēbat', 'monēbāmus', 'monēbātis', 'monēbant']);
verb('moneō, monēre, monuī, monitus', 'coniunctivus.imperfectum', ['monērem', 'monērēs', 'monēret', 'monērēmus', 'monērētis', 'monērent']);
verb('regō, regere, rēxī, rēctus', 'indicativus.praesens', ['regō', 'regis', 'regit', 'regimus', 'regitis', 'regunt']);
verb('regō, regere, rēxī, rēctus', 'indicativus.imperfectum', ['regēbam', 'regēbās', 'regēbat', 'regēbāmus', 'regēbātis', 'regēbant']);
verb('regō, regere, rēxī, rēctus', 'coniunctivus.imperfectum', ['regerem', 'regerēs', 'regeret', 'regerēmus', 'regerētis', 'regerent']);
verb('capiō, capere, cēpī, captus', 'indicativus.praesens', ['capiō', 'capis', 'capit', 'capimus', 'capitis', 'capiunt']);
verb('capiō, capere, cēpī, captus', 'indicativus.imperfectum', ['capiēbam', 'capiēbās', 'capiēbat', 'capiēbāmus', 'capiēbātis', 'capiēbant']);
verb('capiō, capere, cēpī, captus', 'coniunctivus.imperfectum', ['caperem', 'caperēs', 'caperet', 'caperēmus', 'caperētis', 'caperent']);
verb('audiō, audīre, audīvī, audītus', 'indicativus.praesens', ['audiō', 'audīs', 'audit', 'audīmus', 'audītis', 'audiunt']);
verb('audiō, audīre, audīvī, audītus', 'indicativus.imperfectum', ['audiēbam', 'audiēbās', 'audiēbat', 'audiēbāmus', 'audiēbātis', 'audiēbant']);
verb('audiō, audīre, audīvī, audītus', 'coniunctivus.imperfectum', ['audīrem', 'audīrēs', 'audīret', 'audīrēmus', 'audīrētis', 'audīrent']);
verb('sum', 'indicativus.praesens', ['sum', 'es', 'est', 'sumus', 'estis', 'sunt']);
verb('sum', 'indicativus.imperfectum', ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant']);
verb('sum', 'coniunctivus.imperfectum', ['essem', 'essēs', 'esset', 'essēmus', 'essētis', 'essent']);
verb('eō', 'indicativus.praesens', ['eō', 'īs', 'it', 'īmus', 'ītis', 'eunt']);
verb('eō', 'indicativus.imperfectum', ['ībam', 'ībās', 'ībat', 'ībāmus', 'ībātis', 'ībant']);
verb('eō', 'coniunctivus.imperfectum', ['īrem', 'īrēs', 'īret', 'īrēmus', 'īrētis', 'īrent']);
verb('ferō', 'indicativus.praesens', ['ferō', 'fers', 'fert', 'ferimus', 'fertis', 'ferunt']);
verb('ferō', 'indicativus.imperfectum', ['ferēbam', 'ferēbās', 'ferēbat', 'ferēbāmus', 'ferēbātis', 'ferēbant']);
verb('ferō', 'coniunctivus.imperfectum', ['ferrem', 'ferrēs', 'ferret', 'ferrēmus', 'ferrētis', 'ferrent']);
verb('cōnor, cōnārī, cōnātus', 'indicativus.praesens', ['cōnor', 'cōnāris', 'cōnātur', 'cōnāmur', 'cōnāminī', 'cōnantur']);
verb('cōnor, cōnārī, cōnātus', 'indicativus.imperfectum', ['cōnābar', 'cōnābāris', 'cōnābātur', 'cōnābāmur', 'cōnābāminī', 'cōnābantur']);
verb('cōnor, cōnārī, cōnātus', 'coniunctivus.imperfectum', ['cōnārer', 'cōnārēris', 'cōnārētur', 'cōnārēmur', 'cōnārēminī', 'cōnārentur']);
noun('puella, puellae', 'feminine', 'singular', ['puella', 'puella', 'puellam', 'puellae', 'puellae', 'puellā']);
noun('puella, puellae', 'feminine', 'plural', ['puellae', 'puellae', 'puellās', 'puellārum', 'puellīs', 'puellīs']);
noun('dominus, dominī', 'masculine', 'singular', ['dominus', 'domine', 'dominum', 'dominī', 'dominō', 'dominō']);
noun('dominus, dominī', 'masculine', 'plural', ['dominī', 'dominī', 'dominōs', 'dominōrum', 'dominīs', 'dominīs']);
noun('rēx, rēgis', 'masculine', 'singular', ['rēx', 'rēx', 'rēgem', 'rēgis', 'rēgī', 'rēge']);
noun('rēx, rēgis', 'masculine', 'plural', ['rēgēs', 'rēgēs', 'rēgēs', 'rēgum', 'rēgibus', 'rēgibus']);
noun('cīvis, cīvis', 'masculine', 'singular', ['cīvis', 'cīvis', 'cīvem', 'cīvis', 'cīvī', 'cīve']);
noun('cīvis, cīvis', 'masculine', 'plural', ['cīvēs', 'cīvēs', 'cīvēs', 'cīvium', 'cīvibus', 'cīvibus']);
noun('manus, manūs', 'feminine', 'singular', ['manus', 'manus', 'manum', 'manūs', 'manuī', 'manū']);
noun('manus, manūs', 'feminine', 'plural', ['manūs', 'manūs', 'manūs', 'manuum', 'manibus', 'manibus']);
noun('diēs, diēī', 'masculine', 'singular', ['diēs', 'diēs', 'diem', 'diēī', 'diēī', 'diē']);
noun('diēs, diēī', 'masculine', 'plural', ['diēs', 'diēs', 'diēs', 'diērum', 'diēbus', 'diēbus']);
noun('rēs, reī', 'feminine', 'singular', ['rēs', 'rēs', 'rem', 'reī', 'reī', 'rē']);
noun('rēs, reī', 'feminine', 'plural', ['rēs', 'rēs', 'rēs', 'rērum', 'rēbus', 'rēbus']);
// typed without macrons, a listed word comes back with them
verb('amo', 'indicativus.praesens', ['amō', 'amās', 'amat', 'amāmus', 'amātis', 'amant']);
noun('rex, regis', 'masculine', 'singular', ['rēx', 'rēx', 'rēgem', 'rēgis', 'rēgī', 'rēge']);

// --- report ----------------------------------------------------------------
if (failures.length) {
  console.error(`\n✗ ${failures.length} of ${checked} Latin engine checks failed:\n`);
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}
console.log(`✓ all ${checked} Latin engine checks passed`);
