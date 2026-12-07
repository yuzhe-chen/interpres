#!/usr/bin/env python3
"""The Latin verbs whose Wiktionary senses are marked with the case they take (with dative, with ablative, with
genitive), with each sense's English and that mark (the kaikki.org extract, CC BY-SA). The translator uses it where a
verb stands without the case its meaning needs: studeo, "strive after" (with dative), used without a dative (Athenis
studebat) is the sense that needs none, "study".

    python3 -I scripts/build-constructions.py .cache/kaikki-la-full    (writes server/constructions.js)
"""
import json, os, re, sys, unicodedata

src = sys.argv[1]
out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'constructions.js')
MARKS = {'with-dative': 'D', 'with-ablative': 'A', 'with-genitive': 'G'}
LATE = {'Late-Latin', 'Medieval-Latin', 'Ecclesiastical-Latin', 'New-Latin'}
def plain(s): return unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower().replace('j', 'i')

def alternatives(gloss):
    g = re.sub(r'\((?:with|\+|chiefly|especially|usually|transitive|intransitive)[^)]*\)', ' ', gloss)
    g = re.sub(r'\((of|to|with|for|from|on|in|at|by|into|upon|about|after)\)', r' \1 ', g)
    g = re.sub(r'\([^)]*\)|\[[^\]]*\]', ' ', g)
    out = []
    for alt in re.split(r'[,;]', g):
        a = re.sub(r'\s+', ' ', alt).strip().lower()
        a = re.sub(r'^to ', '', a)
        if a and len(a) <= 40 and re.match(r"^[a-z' -]+$", a): out.append(a)
    return out

table = {}
with open(os.path.join(src, 'verb.jsonl'), encoding='utf-8') as f:
    for line in f:
        if '"with-dative"' not in line and '"with-ablative"' not in line and '"with-genitive"' not in line: continue
        try: e = json.loads(line)
        except Exception: continue
        word = e.get('word') or ''
        if ' ' in word: continue
        senses = []
        for s in e.get('senses', []):
            tags = set(s.get('tags') or [])
            if tags & {'form-of', 'alt-of', 'obsolete'} or s.get('form_of'): continue
            mark = ''.join(v for k, v in MARKS.items() if k in tags)
            gl = (s.get('glosses') or [''])[0]
            alts = alternatives(gl)
            if alts: senses.append([mark + ('L' if tags & LATE else ''), alts[:4]])
        if any(m for m, _ in senses) and any(not re.sub('L', '', m) for m, _ in senses):
            key = plain(word)
            if key not in table: table[key] = senses[:6]

with open(out_path, 'w', encoding='utf-8') as f:
    f.write('/**\n * Latin verbs whose Wiktionary senses are marked with the case they take: lemma -> [[mark, [English...]], ...], the\n'
            ' * mark D (with dative), A (with ablative), G (with genitive), L (Late or Medieval Latin), or none (the kaikki.org\n'
            ' * extract, CC BY-SA; built by scripts/build-constructions.py).\n */\n')
    f.write('export const CONSTRUCTIONS = ' + json.dumps(table, separators=(',', ':'), ensure_ascii=False) + ';\n')
print('verbs', len(table), 'bytes', os.path.getsize(out_path))
for k in ['studeo', 'pareo', 'faveo', 'credo', 'utor', 'noceo', 'impero']: print(' ', k, table.get(k))
