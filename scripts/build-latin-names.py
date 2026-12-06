#!/usr/bin/env python3
"""Latin names whose forms are also spelt like a common word's (aeneas: Aeneas, and aeneus, of copper, in the accusative;
brute: Brutus, and brutus, dull), from Wiktionary (the kaikki.org extract, CC BY-SA). The translator capitalises such a
word in a line typed without capitals when the dictionary's common reading of it is not a frequent word, so "sum pius
aeneas" is read as "Sum pius Aeneas". A name that is spelt like no common word needs no list: the dictionary does not
know it, and an unknown word is read as a name.

    python3 -I scripts/build-latin-names.py .cache/kaikki-la-full    (writes server/latin-names.js)
"""
import json, os, sys, unicodedata

src = sys.argv[1]
out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'latin-names.js')
def plain(s): return unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower().replace('j', 'i').replace('v', 'u')

def forms_of(path, skip_form_of):
    out = set()
    with open(path, encoding='utf-8') as f:
        for line in f:
            try: e = json.loads(line)
            except Exception: continue
            w = e.get('word') or ''
            if ' ' in w or not w: continue
            out.add(plain(w))
            for x in e.get('forms') or []:
                v = x.get('form') or ''
                if v and ' ' not in v and 'romanization' not in (x.get('tags') or []): out.add(plain(v))
    return out

names = forms_of(os.path.join(src, 'name.jsonl'), True)
common = set()
for p in ['noun', 'adj', 'verb']:
    common |= forms_of(os.path.join(src, p + '.jsonl'), False)
both = sorted(n for n in names if n in common and len(n) > 2)
with open(out_path, 'w', encoding='utf-8') as f:
    f.write('/**\n * Latin names spelt like a common word\'s form (Wiktionary, the kaikki.org extract, CC BY-SA; built by\n'
            ' * scripts/build-latin-names.py), without macrons, j as i, v as u.\n */\n')
    f.write('export const NAME_FORMS = new Set(' + json.dumps(' '.join(both)) + '.split(\' \'));\n')
print('name forms', len(names), 'spelt like a common form', len(both), 'bytes', os.path.getsize(out_path))
for w in ['aeneas', 'brute', 'quintus', 'felix', 'clemens', 'marcus', 'roma', 'iulius']: print(' ', w, w in both)
