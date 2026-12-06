/**
 * Latin verb data.
 *
 * A Latin verb is quoted by its principal parts, and everything is built from
 * them — which is why this file stores the parts rather than a stem:
 *
 *   amo, amare, amavi, amatus     1st   present stem ama-   perfect amav-
 *   moneo, monere, monui, monitus 2nd                mone-          monu-
 *   rego, regere, rexi, rectus    3rd                reg-           rex-
 *   capio, capere, cepi, captus   3rd -io            cap-           cep-
 *   audio, audire, audivi, auditus 4th               audi-          audiv-
 *
 * The second part gives the conjugation and the present stem, the third gives
 * the perfect stem, the fourth gives the supine stem that the passive and the
 * future participle are built on. A verb whose parts are known is fully
 * conjugable; one whose parts are not is not conjugable at all, which is
 * exactly why a Latin student learns them by heart.
 */

/**
 * The five tabs on the conjugation page.
 *
 * Keyed by name rather than by number because a JavaScript object puts
 * integer-like keys first whatever order they were written in, which would
 * have shuffled the third-io conjugation to the end of the row.
 */
export const MODEL_VERBS = {
  '1st': { verb: 'amo', parts: 'amō, amāre, amāvī, amātus', gloss: 'to love' },
  '2nd': { verb: 'moneo', parts: 'moneō, monēre, monuī, monitus', gloss: 'to warn, advise' },
  '3rd': { verb: 'rego', parts: 'regō, regere, rēxī, rēctus', gloss: 'to rule' },
  '3rd-io': { verb: 'capio', parts: 'capiō, capere, cēpī, captus', gloss: 'to take, capture' },
  '4th': { verb: 'audio', parts: 'audiō, audīre, audīvī, audītus', gloss: 'to hear' },
};

/**
 * Verbs whose forms cannot be built from their parts.
 *
 * Every field is optional; anything absent is generated in the ordinary way.
 * The present system is where the irregularity almost always lives, so most
 * entries give only that and let the perfect and supine stems do their usual
 * work — *possum* has a perfectly regular *potui*.
 */
export const IRREGULARS = {
  sum: {
    without: ['gerundivum', 'gerundium'],
    parts: 'sum, esse, fuī, futūrus',
    praesens: ['sum', 'es', 'est', 'sumus', 'estis', 'sunt'],
    imperfectum: ['eram', 'erās', 'erat', 'erāmus', 'erātis', 'erant'],
    futurum: ['erō', 'eris', 'erit', 'erimus', 'eritis', 'erunt'],
    coniunctivusPraesens: ['sim', 'sīs', 'sit', 'sīmus', 'sītis', 'sint'],
    coniunctivusImperfectum: ['essem', 'essēs', 'esset', 'essēmus', 'essētis', 'essent'],
    imperativus: ['es', 'este'],
    participiumPraesens: null,
    // sum has no passive at all, and no perfect participle.
    noPassive: true,
  },
  possum: {
    without: ['gerundivum', 'gerundium', 'participiumFuturum'],
    parts: 'possum, posse, potuī',
    praesens: ['possum', 'potes', 'potest', 'possumus', 'potestis', 'possunt'],
    imperfectum: ['poteram', 'poterās', 'poterat', 'poterāmus', 'poterātis', 'poterant'],
    futurum: ['poterō', 'poteris', 'poterit', 'poterimus', 'poteritis', 'poterunt'],
    coniunctivusPraesens: ['possim', 'possīs', 'possit', 'possīmus', 'possītis', 'possint'],
    coniunctivusImperfectum: ['possem', 'possēs', 'posset', 'possēmus', 'possētis', 'possent'],
    imperativus: [null, null],
    participiumPraesens: 'potēns',
    noPassive: true,
  },
  eo: {
    parts: 'eō, īre, īvī, itum',
    praesens: ['eō', 'īs', 'it', 'īmus', 'ītis', 'eunt'],
    imperfectum: ['ībam', 'ībās', 'ībat', 'ībāmus', 'ībātis', 'ībant'],
    futurum: ['ībō', 'ībis', 'ībit', 'ībimus', 'ībitis', 'ībunt'],
    coniunctivusPraesens: ['eam', 'eās', 'eat', 'eāmus', 'eātis', 'eant'],
    // The personal passive belongs to its transitive compounds (adeor, adiris, adeuntur); eo itself has only the
    // impersonal one (itur), see IMPERSONAL_PASSIVE.
    praesensPassivum: ['eor', 'īris', 'ītur', 'īmur', 'īminī', 'euntur'],
    imperativus: ['ī', 'īte'],
    participiumPraesens: 'iēns',
    // The gerund and gerundive keep the e of eunt.
    gerundium: 'eundum',
    gerundivum: 'eundus',
  },
  fero: {
    parts: 'ferō, ferre, tulī, lātus',
    praesens: ['ferō', 'fers', 'fert', 'ferimus', 'fertis', 'ferunt'],
    coniunctivusPraesens: ['feram', 'ferās', 'ferat', 'ferāmus', 'ferātis', 'ferant'],
    praesensPassivum: ['feror', 'ferris', 'fertur', 'ferimur', 'feriminī', 'feruntur'],
    // The short imperative is the point of the verb for a beginner: dic, duc, fac, fer.
    imperativus: ['fer', 'ferte'],
  },
  volo: {
    without: ['gerundivum', 'gerundium', 'participiumFuturum'],
    parts: 'volō, velle, voluī',
    praesens: ['volō', 'vīs', 'vult', 'volumus', 'vultis', 'volunt'],
    coniunctivusPraesens: ['velim', 'velīs', 'velit', 'velīmus', 'velītis', 'velint'],
    coniunctivusImperfectum: ['vellem', 'vellēs', 'vellet', 'vellēmus', 'vellētis', 'vellent'],
    imperativus: [null, null],
    participiumPraesens: 'volēns',
    noPassive: true,
  },
  nolo: {
    without: ['gerundivum', 'gerundium', 'participiumFuturum'],
    parts: 'nōlō, nōlle, nōluī',
    praesens: ['nōlō', 'nōn vīs', 'nōn vult', 'nōlumus', 'nōn vultis', 'nōlunt'],
    coniunctivusPraesens: ['nōlim', 'nōlīs', 'nōlit', 'nōlīmus', 'nōlītis', 'nōlint'],
    coniunctivusImperfectum: ['nōllem', 'nōllēs', 'nōllet', 'nōllēmus', 'nōllētis', 'nōllent'],
    imperativus: ['nōlī', 'nōlīte'],
    participiumPraesens: 'nōlēns',
    noPassive: true,
  },
  malo: {
    without: ['gerundivum', 'gerundium', 'participiumFuturum'],
    parts: 'mālō, mālle, māluī',
    praesens: ['mālō', 'māvīs', 'māvult', 'mālumus', 'māvultis', 'mālunt'],
    coniunctivusPraesens: ['mālim', 'mālīs', 'mālit', 'mālīmus', 'mālītis', 'mālint'],
    coniunctivusImperfectum: ['māllem', 'māllēs', 'māllet', 'māllēmus', 'māllētis', 'māllent'],
    imperativus: [null, null],
    participiumPraesens: 'mālēns',
    noPassive: true,
  },
  fio: {
    // Active in form for the present, but its perfect is *factus sum* — it is
    // the passive of facio doing double duty as a verb of its own.
    semiDeponent: true,
    parts: 'fīō, fierī, factus',
    praesens: ['fīō', 'fīs', 'fit', 'fīmus', 'fītis', 'fīunt'],
    imperfectum: ['fīēbam', 'fīēbās', 'fīēbat', 'fīēbāmus', 'fīēbātis', 'fīēbant'],
    futurum: ['fīam', 'fīēs', 'fīet', 'fīēmus', 'fīētis', 'fīent'],
    coniunctivusPraesens: ['fīam', 'fīās', 'fīat', 'fīāmus', 'fīātis', 'fīant'],
    coniunctivusImperfectum: ['fierem', 'fierēs', 'fieret', 'fierēmus', 'fierētis', 'fierent'],
    imperativus: ['fī', 'fīte'],
    participiumPraesens: 'fīēns',
    gerundivum: 'fīendus',
    gerundium: 'fīendum',
    // its future infinitive is facio's passive one
    formae: { infinitivusFuturus: 'factum īrī' },
    noPassive: true,
  },
  facio: {
    // Regular in the active; its present-system passive is supplied by fio (fio, fis, fit: I am made), and only the
    // perfect passive is its own (factus sum).
    parts: 'faciō, facere, fēcī, factus',
    imperativus: ['fac', 'facite'],
    praesensPassivum: ['fīō', 'fīs', 'fit', 'fīmus', 'fītis', 'fīunt'],
    imperfectumPassivum: ['fīēbam', 'fīēbās', 'fīēbat', 'fīēbāmus', 'fīēbātis', 'fīēbant'],
    futurumPassivum: ['fīam', 'fīēs', 'fīet', 'fīēmus', 'fīētis', 'fīent'],
    coniunctivusPraesensPassivum: ['fīam', 'fīās', 'fīat', 'fīāmus', 'fīātis', 'fīant'],
    coniunctivusImperfectumPassivum: ['fierem', 'fierēs', 'fieret', 'fierēmus', 'fierētis', 'fierent'],
    formae: { infinitivusPraesensPassivus: 'fierī' },
  },
  do: {
    // The a is short throughout, so it conjugates like no other first-conjugation verb.
    parts: 'dō, dare, dedī, datus',
    stem: 'da',
    praesens: ['dō', 'dās', 'dat', 'damus', 'datis', 'dant'],
    coniunctivusImperfectum: ['darem', 'darēs', 'daret', 'darēmus', 'darētis', 'darent'],
    imperativus: ['dā', 'date'],
  },
};

/** Bases whose irregularity is inherited by compounds: abeo, redeo, refero, adsum. */
export const PREFIXABLE = ['sum', 'eo', 'fero', 'volo', 'facio'];

/**
 * Compounds whose prefix changes its sound against the base, so their parts cannot be built by adding the prefix:
 * ad + tuli is attuli, re + tuli is rettuli, ab + fui is afui. Their forms are otherwise the base's. `formae` gives what
 * the compound has that its base lacks (absens, though sum has no present participle). Checked against Wiktionary.
 */
export const COMPOUNDS = {
  affero: { parts: 'afferō, afferre, attulī, allātus' },
  aufero: { parts: 'auferō, auferre, abstulī, ablātus' },
  confero: { parts: 'cōnferō, cōnferre, contulī, collātus' },
  differo: { parts: 'differō, differre, distulī, dīlātus' },
  effero: { parts: 'efferō, efferre, extulī, ēlātus' },
  infero: { parts: 'īnferō, īnferre, intulī, illātus' },
  offero: { parts: 'offerō, offerre, obtulī, oblātus' },
  refero: { parts: 'referō, referre, rettulī, relātus' },
  suffero: { parts: 'sufferō, sufferre, sustulī, sublātus' },
  absum: { parts: 'absum, abesse, āfuī, āfutūrus', formae: { participiumPraesens: 'absēns' } },
  adsum: { parts: 'adsum, adesse, adfuī, adfutūrus' },
  praesum: { parts: 'praesum, praeesse, praefuī, praefutūrus', formae: { participiumPraesens: 'praesēns' } },
  prosum: { parts: 'prōsum, prōdesse, prōfuī, prōfutūrus' },
};

/**
 * Verbs with no personal passive, only the impersonal one in the third person singular (itur, venitur, statur: "there
 * is going, coming, standing"), its perfect in the neuter (itum est). Intransitive verbs; taken from Wiktionary's tables.
 * Their transitive compounds (adeo, exeo) have a full passive and are not here.
 */
export const IMPERSONAL_PASSIVE = new Set([
  'eo', 'abeo', 'redeo', 'venio', 'advenio', 'dormio', 'sto', 'sedeo', 'cado', 'vivo',
]);

/** Verbs whose passive is used of things, in the third person only, singular and plural (responsum est, responsa sunt). */
export const THIRD_PERSON_PASSIVE = new Set(['laboro', 'respondeo']);

/** Verbs with no finite passive at all, though they keep their participle and gerundive (placeo: placitus, placendus). */
export const NO_PASSIVE = new Set(['placeo']);

/** Future participles not built from the supine stem: morior, mortuus, but moriturus. */
export const FUTURE_PARTICIPLES = { morior: 'moritūrus', orior: 'oritūrus', nascor: 'nāscitūrus', sto: 'stātūrus' };

/**
 * Verbs that are passive in form and active in meaning. They have only three
 * principal parts, the third being the perfect participle, and no active forms
 * at all — which is worth saying on the page rather than showing empty cells.
 */
export const DEPONENTS = new Set([
  'sequor', 'loquor', 'conor', 'hortor', 'miror', 'polliceor', 'vereor', 'patior',
  'egredior', 'ingredior', 'progredior', 'regredior', 'morior', 'orior', 'nascor',
  'proficiscor', 'utor', 'fruor', 'fungor', 'potior', 'vescor', 'adipiscor', 'nanciscor',
  'oblitus', 'obliviscor', 'reor', 'fateor', 'confiteor', 'tueor', 'medeor', 'arbitror',
  'imitor', 'moror', 'precor', 'testor', 'venor', 'comitor', 'consolor', 'cunctor',
]);

/** Search index: [principal parts, English gloss]. */
export const COMMON_VERBS = [
  ['sum, esse, fuī, futūrus', 'to be'],
  ['possum, posse, potuī', 'to be able, can'],
  ['eō, īre, īvī, itum', 'to go'],
  ['ferō, ferre, tulī, lātus', 'to bring, carry, bear'],
  ['volō, velle, voluī', 'to want, wish'],
  ['nōlō, nōlle, nōluī', 'to not want, refuse'],
  ['mālō, mālle, māluī', 'to prefer'],
  ['fīō, fierī, factus', 'to become, be made, happen'],
  ['amō, amāre, amāvī, amātus', 'to love'],
  ['ambulō, ambulāre, ambulāvī, ambulātus', 'to walk'],
  ['clāmō, clāmāre, clāmāvī, clāmātus', 'to shout'],
  ['dō, dare, dedī, datus', 'to give'],
  ['exspectō, exspectāre, exspectāvī, exspectātus', 'to wait for, expect'],
  ['festīnō, festīnāre, festīnāvī, festīnātus', 'to hurry'],
  ['intrō, intrāre, intrāvī, intrātus', 'to enter'],
  ['iuvō, iuvāre, iūvī, iūtus', 'to help, please'],
  ['labōrō, labōrāre, labōrāvī, labōrātum', 'to work'],
  ['lacrimō, lacrimāre, lacrimāvī, lacrimātus', 'to weep, cry'],
  ['laudō, laudāre, laudāvī, laudātus', 'to praise'],
  ['līberō, līberāre, līberāvī, līberātus', 'to free'],
  ['narrō, narrāre, narrāvī, narrātus', 'to tell, relate'],
  ['nāvigō, nāvigāre, nāvigāvī, nāvigātus', 'to sail'],
  ['necō, necāre, necāvī, necātus', 'to kill'],
  ['nūntiō, nūntiāre, nūntiāvī, nūntiātus', 'to announce'],
  ['occupō, occupāre, occupāvī, occupātus', 'to seize'],
  ['oppugnō, oppugnāre, oppugnāvī, oppugnātus', 'to attack'],
  ['parō, parāre, parāvī, parātus', 'to prepare'],
  ['portō, portāre, portāvī, portātus', 'to carry'],
  ['pugnō, pugnāre, pugnāvī, pugnātus', 'to fight'],
  ['putō, putāre, putāvī, putātus', 'to think'],
  ['rogō, rogāre, rogāvī, rogātus', 'to ask'],
  ['salūtō, salūtāre, salūtāvī, salūtātus', 'to greet'],
  ['servō, servāre, servāvī, servātus', 'to save, protect'],
  ['spectō, spectāre, spectāvī, spectātus', 'to look at, watch'],
  ['stō, stāre, stetī, statum', 'to stand'],
  ['superō, superāre, superāvī, superātus', 'to overcome, surpass'],
  ['vocō, vocāre, vocāvī, vocātus', 'to call'],
  ['habitō, habitāre, habitāvī, habitātus', 'to live, dwell'],
  ['moneō, monēre, monuī, monitus', 'to warn, advise'],
  ['dēbeō, dēbēre, dēbuī, dēbitus', 'to owe, ought'],
  ['doceō, docēre, docuī, doctus', 'to teach'],
  ['taceō, tacēre, tacuī, tacitus', 'to be silent'],
  ['teneō, tenēre, tenuī, tentus', 'to hold'],
  ['terreō, terrēre, terruī, territus', 'to frighten'],
  ['timeō, timēre, timuī', 'to fear'],
  ['videō, vidēre, vīdī, vīsus', 'to see'],
  ['moveō, movēre, mōvī, mōtus', 'to move'],
  ['iubeō, iubēre, iussī, iussus', 'to order'],
  ['maneō, manēre, mānsī, mānsus', 'to remain, stay'],
  ['rīdeō, rīdēre, rīsī, rīsus', 'to laugh, smile'],
  ['respondeō, respondēre, respondī, respōnsum', 'to reply'],
  ['sedeō, sedēre, sēdī, sessum', 'to sit'],
  ['habeō, habēre, habuī, habitus', 'to have, hold'],
  ['placeō, placēre, placuī, placitus', 'to please'],
  ['regō, regere, rēxī, rēctus', 'to rule'],
  ['agō, agere, ēgī, āctus', 'to do, drive, discuss'],
  ['bibō, bibere, bibī', 'to drink'],
  ['cadō, cadere, cecidī, cāsum', 'to fall'],
  ['cantō, cantāre, cantāvī, cantātus', 'to sing'],
  ['cēdō, cēdere, cessī, cessus', 'to yield, withdraw'],
  ['claudō, claudere, clausī, clausus', 'to close, shut'],
  ['cognōscō, cognōscere, cognōvī, cognitus', 'to get to know, learn'],
  ['colō, colere, coluī, cultus', 'to cultivate, worship'],
  ['cōnsūmō, cōnsūmere, cōnsūmpsī, cōnsūmptus', 'to consume, use up'],
  ['contendō, contendere, contendī, contentus', 'to hurry, strive, contend'],
  ['crēdō, crēdere, crēdidī, crēditus', 'to believe, trust'],
  ['currō, currere, cucurrī, cursus', 'to run'],
  ['dīcō, dīcere, dīxī, dictus', 'to say, speak'],
  ['discēdō, discēdere, discessī, discessus', 'to depart, leave'],
  ['discō, discere, didicī', 'to learn'],
  ['dūcō, dūcere, dūxī, ductus', 'to lead'],
  ['emō, emere, ēmī, ēmptus', 'to buy'],
  ['gerō, gerere, gessī, gestus', 'to carry on, wage, wear'],
  ['legō, legere, lēgī, lēctus', 'to read, choose'],
  ['lūdō, lūdere, lūsī, lūsus', 'to play'],
  ['mittō, mittere, mīsī, missus', 'to send'],
  ['ostendō, ostendere, ostendī, ostentus', 'to show'],
  ['petō, petere, petīvī, petītus', 'to seek, ask for, attack'],
  ['pōnō, pōnere, posuī, positus', 'to place, put'],
  ['quaerō, quaerere, quaesīvī, quaesītus', 'to search for, ask'],
  ['reddō, reddere, reddidī, redditus', 'to give back, return'],
  ['relinquō, relinquere, relīquī, relictus', 'to leave behind, abandon'],
  ['scrībō, scrībere, scrīpsī, scrīptus', 'to write'],
  ['sūmō, sūmere, sūmpsī, sūmptus', 'to take up'],
  ['surgō, surgere, surrēxī, surrēctus', 'to rise, get up'],
  ['trādō, trādere, trādidī, trāditus', 'to hand over, hand down'],
  ['trahō, trahere, trāxī, tractus', 'to drag, draw'],
  ['vēndō, vēndere, vēndidī, vēnditus', 'to sell'],
  ['vincō, vincere, vīcī, victus', 'to conquer'],
  ['vīvō, vīvere, vīxī, vīctum', 'to live'],
  ['agō, agere, ēgī, āctus', 'to do, drive'],
  ['capiō, capere, cēpī, captus', 'to take, capture'],
  ['accipiō, accipere, accēpī, acceptus', 'to accept, receive'],
  ['cōnspiciō, cōnspicere, cōnspexī, cōnspectus', 'to catch sight of'],
  ['cupiō, cupere, cupīvī, cupītus', 'to desire, want'],
  ['faciō, facere, fēcī, factus', 'to make, do'],
  ['fugiō, fugere, fūgī, fugitus', 'to flee'],
  ['iaciō, iacere, iēcī, iactus', 'to throw'],
  ['incipiō, incipere, incēpī, inceptus', 'to begin'],
  ['interficiō, interficere, interfēcī, interfectus', 'to kill'],
  ['rapiō, rapere, rapuī, raptus', 'to seize, snatch'],
  ['audiō, audīre, audīvī, audītus', 'to hear, listen to'],
  ['adveniō, advenīre, advēnī, adventum', 'to arrive'],
  ['aperiō, aperīre, aperuī, apertus', 'to open'],
  ['conveniō, convenīre, convēnī, conventus', 'to come together, meet'],
  ['custōdiō, custōdīre, custōdīvī, custōdītus', 'to guard'],
  ['dormiō, dormīre, dormīvī, dormītum', 'to sleep'],
  ['fīniō, fīnīre, fīnīvī, fīnītus', 'to finish, end'],
  ['impediō, impedīre, impedīvī, impedītus', 'to hinder, obstruct'],
  ['inveniō, invenīre, invēnī, inventus', 'to find'],
  ['mūniō, mūnīre, mūnīvī, mūnītus', 'to fortify'],
  ['pūniō, pūnīre, pūnīvī, pūnītus', 'to punish'],
  ['sciō, scīre, scīvī, scītus', 'to know'],
  ['sentiō, sentīre, sēnsī, sēnsus', 'to feel, perceive'],
  ['veniō, venīre, vēnī, ventum', 'to come'],
  ['abeō, abīre, abiī, abitum', 'to go away'],
  ['adeō, adīre, adiī, aditus', 'to approach'],
  ['exeō, exīre, exiī, exitus', 'to go out'],
  ['redeō, redīre, rediī, reditum', 'to return, go back'],
  ['adsum, adesse, adfuī, adfutūrus', 'to be present'],
  ['absum, abesse, āfuī, āfutūrus', 'to be absent'],
  ['referō, referre, rettulī, relātus', 'to bring back, report'],
  ['sequor, sequī, secūtus', 'to follow (deponent)'],
  ['loquor, loquī, locūtus', 'to speak (deponent)'],
  ['cōnor, cōnārī, cōnātus', 'to try (deponent)'],
  ['hortor, hortārī, hortātus', 'to encourage, urge (deponent)'],
  ['prōgredior, prōgredī, prōgressus', 'to advance (deponent)'],
  ['ēgredior, ēgredī, ēgressus', 'to go out (deponent)'],
  ['morior, morī, mortuus', 'to die (deponent)'],
  ['nāscor, nāscī, nātus', 'to be born (deponent)'],
  ['proficīscor, proficīscī, profectus', 'to set out (deponent)'],
  ['patior, patī, passus', 'to suffer, allow (deponent)'],
  ['ūtor, ūtī, ūsus', 'to use (deponent, + ablative)'],
];
