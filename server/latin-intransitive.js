/**
 * Latin verbs that take no object, by lemma (u for v, i for j): used at least 30 times in the active in the UD Latin
 * treebanks' training sets (PROIEL, Perseus, ITTB; CC BY-NC-SA) with an object at most 1.5% of the time. Built by
 * scripts/build-latin-intransitive.py; the judge holds an object on one of them to be a misreading.
 */
export const INTRANSITIVE = new Set(["absum", "abundo", "accido", "adhaereo", "adsum", "aduenio", "ambulo", "appareo", "appropinquo", "cado", "competo", "confido", "consisto", "consto", "dependeo", "descendo", "deseruio", "desum", "deuenio", "differo", "discedo", "dormio", "erro", "exsisto", "fio", "indigeo", "inquam", "insum", "licet", "maneo", "occurro", "oportet", "pateo", "permaneo", "pertineo", "peruenio", "placeo", "praeexisto", "procedo", "prouenio", "redeo", "regno", "remaneo", "repugno", "resto", "resurgo", "satisfacio", "sedeo", "seruio", "soleo", "sto", "subiaceo", "subsisto", "sufficio", "surgo", "tendo", "uaco", "uado", "ualeo", "uenio", "uiuo"]);
