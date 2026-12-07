#!/usr/bin/env python3
"""The Latin verbs that take no object: those the Universal Dependencies Latin treebanks' training sets (UD_Latin-PROIEL,
UD_Latin-Perseus, UD_Latin-ITTB; CC BY-NC-SA, downloaded to .cache/ud-train, never shipped) use at least 30 times in the
active and give an accusative object in at most 1.5% of those uses (sto, sedeo, ambulo, maneo, discedo: never "he was
standing the temple"). The judge (server/latin-grammar.js) holds an analysis that gives one of them an object to be
wrong. The test sets, on which the analysis is scored, are not counted.

    python3 -I scripts/build-latin-intransitive.py .cache/ud-train     (writes server/latin-intransitive.js)
"""
import glob, os, sys, unicodedata
from collections import defaultdict

src = sys.argv[1]
out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'latin-intransitive.js')
def plain(s): return unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower().replace('j', 'i').replace('v', 'u')

uses = defaultdict(lambda: [0, 0])   # lemma -> [active finite or infinitive uses, of them with an object]
for path in sorted(glob.glob(os.path.join(src, '*-train.conllu'))):
    rows = []
    def flush(rows):
        kids = defaultdict(list)
        for r in rows: kids[r[6]].append(r)
        for r in rows:
            if r[3] != 'VERB' or not ('VerbForm=Fin' in r[5] or 'VerbForm=Inf' in r[5]) or 'Voice=Pass' in r[5]: continue
            u = uses[plain(r[2])]
            u[0] += 1
            if any(k[7] == 'obj' for k in kids[r[0]]): u[1] += 1
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line:
            if rows: flush(rows)
            rows = []
            continue
        if line.startswith('#'): continue
        c = line.split('\t')
        if '-' in c[0] or '.' in c[0]: continue
        rows.append(c)
    if rows: flush(rows)

never = sorted(l for l, (n, o) in uses.items() if n >= 30 and o / n <= 0.015 and l.isalpha())
with open(out_path, 'w', encoding='utf-8') as f:
    f.write('/**\n * Latin verbs that take no object, by lemma (u for v, i for j): used at least 30 times in the active in the UD Latin\n'
            ' * treebanks\' training sets (PROIEL, Perseus, ITTB; CC BY-NC-SA) with an object at most 1.5% of the time. Built by\n'
            ' * scripts/build-latin-intransitive.py; the judge holds an object on one of them to be a misreading.\n */\n')
    f.write('export const INTRANSITIVE = new Set(' + repr(never).replace("'", '"') + ');\n')
print(len(never), 'verbs that take no object:', ' '.join(never[:60]))
