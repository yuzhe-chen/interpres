#!/usr/bin/env python3
"""The order Wiktionary gives a Latin word's senses (the kaikki.org extract, CC BY-SA), as each sense's English key words,
for the translator's choice among Whitaker's senses (server/translate-la.js chooseSense): Whitaker's Words supplies the
meanings, Wiktionary's editors say which is the main one (deleo: destroy before erase; fugio: flee before fly).

    python3 -I scripts/build-sense-order.py .cache/kaikki-la-full    (writes server/sense-order.js)
"""
import json, os, re, sys, unicodedata

src = sys.argv[1]
out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'sense-order.js')
POS = {'verb': 'verb', 'noun': 'noun', 'adj': 'adjective'}
LITTLE = {'a', 'an', 'the', 'to', 'be', 'of', 'in', 'on', 'one', 'oneself', 'something', 'someone', 'up', 'out', 'with', 'for', 'at', 'by', 'from', 'into', 'away', 'off', 'over', 'about', 'as'}

def plain(s):
    return unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()

def base(word):
    w = word.lower()
    if w.endswith('ies'): return w[:-3] + 'y'
    if re.search(r'(?:ss|sh|ch|x|z|o)es$', w): return w[:-2]
    if re.search(r'(?:ous|us|is|ss|as|ys)$', w): return w
    if re.search(r'[^s]s$', w): return w[:-1]
    return w

def keys_of(gloss):
    g = re.sub(r'\([^)]*\)', ' ', gloss)
    g = re.sub(r'\[[^\]]*\]', ' ', g)
    out = []
    for alt in re.split(r'[,;]', g):
        words = [w for w in re.findall(r"[a-zA-Z'-]+", alt.lower())]
        content = [w for w in words if w not in LITTLE]
        if content and len(content) <= 3:
            out.append(base(content[0]))
    return out

order = {}
for pos_file, pos in POS.items():
    with open(os.path.join(src, pos_file + '.jsonl'), encoding='utf-8') as f:
        for line in f:
            try:
                e = json.loads(line)
            except Exception:
                continue
            word = e.get('word') or ''
            if ' ' in word or not word:
                continue
            keys = []
            for s in e.get('senses', []):
                tags = set(s.get('tags') or [])
                if 'form-of' in tags or 'alt-of' in tags or s.get('form_of') or s.get('alt_of'):
                    continue
                if tags & {'obsolete', 'rare', 'archaic', 'Late-Latin', 'Medieval-Latin', 'New-Latin', 'Ecclesiastical-Latin'}:
                    continue
                for g in (s.get('glosses') or [])[:1]:
                    for k in keys_of(g):
                        if k not in keys:
                            keys.append(k)
            if len(keys) < 2:
                continue
            key = plain(word).replace('j', 'i') + ' ' + pos
            if key not in order:
                order[key] = keys[:5]

keys = sorted(order)
with open(out_path, 'w', encoding='utf-8') as f:
    f.write('/**\n * The order Wiktionary gives each Latin word\'s senses, as their English key words (the kaikki.org extract, CC BY-SA;\n'
            ' * built by scripts/build-sense-order.py), by plain lemma and part of speech. The translator chooses among Whitaker\'s\n'
            ' * senses with it: Whitaker\'s supplies the meaning, Wiktionary which meaning is the main one.\n */\n')
    f.write('export const SENSE_ORDER = {\n')
    for k in keys:
        f.write(json.dumps(k) + ':' + json.dumps(' '.join(order[k])) + ',\n')
    f.write('};\n')
print('lemmas', len(keys), 'bytes', os.path.getsize(out_path))
for k in ['deleo verb', 'fugio verb', 'pius adjective', 'fortuna noun', 'cogo verb', 'vivo verb', 'audeo verb', 'ago verb', 'aro verb', 'dominus noun']:
    print(' ', k, order.get(k))
