#!/usr/bin/env python3
"""How English uses its nouns and adjectives, counted in the Universal Dependencies English treebanks (EWT, CC BY-SA 4.0;
GUM, CC BY 4.0; PUD, CC BY-SA 4.0: about 32,000 sentences analysed by hand), for the translator's English:
  - a singular noun's share of uses without a determiner (peace, wine: mostly bare, so no article; earth, ground: the);
  - the place prepositions a noun takes (on the island, in the garden; to the island, into the city);
  - the adjectives that take "of" (worthy of, full of), so the sense chosen for a Latin adjective with its genitive or
    ablative is one English says with "of".

    python3 -I scripts/build-english-usage.py .cache/ud-en     (writes server/english-usage.js)
"""
import glob, json, os, sys
from collections import defaultdict

src = sys.argv[1]
out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'english-usage.js')
PLACE = ['in', 'on', 'at', 'into', 'onto', 'to']
nouns = defaultdict(lambda: [0, 0] + [0] * len(PLACE) + [0] * 4)   # [singular uses, bare singular uses, in, on, at, into, onto, to, and as a plain "the X": in, on, into, onto]
PLAIN = ['in', 'on', 'into', 'onto']
ADJ_PREPS = ['of', 'for', 'to', 'with', 'from', 'in', 'at', 'about', 'on', 'than']
verbs = defaultdict(lambda: [0, 0, 0, 0])   # [uses, of them with an object or a clause, with an object, with an object and a recipient]
adj_total = defaultdict(int)
adj_attributive = defaultdict(int)
relatives = defaultdict(lambda: [0, 0])
VERB_PLACE = ['to', 'at', 'in', 'on', 'into']
verb_places = defaultdict(lambda: [0] * len(VERB_PLACE))   # verb -> its place phrases with to, at, in, on, into   # noun -> [relative clauses on it with who/whom/whose, with which]
adj_preps = defaultdict(lambda: [0] * len(ADJ_PREPS))

def sentences(path):
    rows = []
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        if not line:
            if rows: yield rows
            rows = []
            continue
        if line.startswith('#'): continue
        cols = line.split('\t')
        if '-' in cols[0] or '.' in cols[0]: continue
        rows.append({'id': int(cols[0]), 'form': cols[1].lower(), 'lemma': cols[2].lower(), 'upos': cols[3], 'feats': cols[5], 'head': int(cols[6]), 'deprel': cols[7]})
    if rows: yield rows

for path in sorted(glob.glob(os.path.join(src, '*.conllu'))):
    for s in sentences(path):
        kids = defaultdict(list)
        for w in s: kids[w['head']].append(w)
        for w in s:
            ks = kids[w['id']]
            if w['upos'] == 'NOUN' and w['deprel'] not in ('compound', 'vocative', 'flat'):
                n = nouns[w['lemma']]
                # (a noun counts for the article only as an argument: never as a predicate or a role, became emperor, as
                # actor, nor as a title before a name, actor Tom Hanks, which English says bare whatever the noun)
                role = w['deprel'].split(':')[0] not in ('nsubj', 'obj', 'iobj', 'obl', 'nmod') or any(k['deprel'] == 'cop' or (k['deprel'] == 'case' and k['lemma'] == 'as') or (k['upos'] == 'PROPN' and k['deprel'].split(':')[0] in ('appos', 'flat', 'compound')) for k in ks)
                if 'Number=Sing' in w['feats'] and not role:
                    n[0] += 1
                    determined = any(k['deprel'] in ('det', 'det:poss', 'nmod:poss', 'det:predet') or (k['deprel'] == 'nummod') for k in ks)
                    if not determined: n[1] += 1
                # (and apart, the place as a plain "the X" or "his X", with no other word to it: the noun's sense of a place, on the
                # stage, never its other senses, which come with words of their own, at this stage, in the final stages)
                # (a determiner or a possessive and nothing else: in the garden, in his hand; never on the other hand)
                plain_np = any(x['deprel'] in ('det', 'nmod:poss', 'det:poss') for x in ks) and not any(x['deprel'].split(':')[0] in ('amod', 'compound', 'acl', 'nummod', 'appos') or (x['deprel'] == 'nmod' and x['upos'] != 'PRON') for x in ks)
                for k in ks:
                    if k['deprel'] == 'case' and k['lemma'] in PLACE and w['deprel'].split(':')[0] in ('obl', 'nmod'):
                        n[2 + PLACE.index(k['lemma'])] += 1
                        if plain_np and k['lemma'] in PLAIN: n[2 + len(PLACE) + PLAIN.index(k['lemma'])] += 1
            # (a verb as a verb: not a participle used as a modifier, the desired effect, nor a passive)
            if w['upos'] == 'VERB' and w['deprel'].split(':')[0] not in ('amod', 'acl', 'compound') and 'Voice=Pass' not in w['feats'] and not any(k['deprel'] in ('aux:pass', 'nsubj:pass') for k in ks):
                v = verbs[w['lemma']]
                v[0] += 1
                if any(k['deprel'].split(':')[0] in ('obj', 'ccomp', 'xcomp', 'iobj') for k in ks): v[1] += 1
                # (with an object, how often a recipient too: give him the book, give the book to him)
                if any(k['deprel'] == 'obj' for k in ks):
                    v[2] += 1
                    if any(k['deprel'] == 'iobj' or (k['deprel'].startswith('obl') and any(c['lemma'] == 'to' and c['deprel'] == 'case' for c in kids[k['id']])) for k in ks): v[3] += 1
            # (the place prepositions a verb takes: arrive at, never arrive to; go to)
            if w['upos'] == 'VERB':
                for k in ks:
                    if k['deprel'].startswith('obl'):
                        for c in kids[k['id']]:
                            if c['deprel'] == 'case' and c['lemma'] in VERB_PLACE: verb_places[w['lemma']][VERB_PLACE.index(c['lemma'])] += 1
            # (the relative pronoun English uses of a noun: the man who, the city which)
            if w['deprel'] == 'acl:relcl':
                ant = next((x for x in s if x['id'] == w['head']), None)
                rel = [k for k in ks if k['lemma'] in ('who', 'whom', 'whose', 'which')] or [q for k in ks for q in kids[k['id']] if q['lemma'] in ('who', 'whom', 'whose', 'which')]
                if ant and ant['upos'] == 'NOUN' and rel: relatives[ant['lemma']][0 if rel[0]['lemma'] != 'which' else 1] += 1
            if w['upos'] == 'ADJ':
                adj_total[w['lemma']] += 1
                # (before a noun: the only woman; never the alone woman)
                if w['deprel'] == 'amod': adj_attributive[w['lemma']] += 1
                for k in ks:
                    if k['deprel'].split(':')[0] not in ('obl', 'nmod'): continue
                    for c in kids[k['id']]:
                        if c['deprel'] in ('case', 'mark') and c['lemma'] in ADJ_PREPS:
                            adj_preps[w['lemma']][ADJ_PREPS.index(c['lemma'])] += 1
                            break

usage = {k: v for k, v in nouns.items() if v[0] + sum(v[2:2 + len(PLACE)]) >= 5 and k.isalpha()}
preps = {a: c for a, c in adj_preps.items() if sum(c) >= 2 and a.isalpha()}
with open(out_path, 'w', encoding='utf-8') as f:
    f.write('/**\n * How English uses its nouns and adjectives, counted in the UD English treebanks (EWT and PUD, CC BY-SA 4.0; GUM, CC BY\n'
            ' * 4.0; built by scripts/build-english-usage.py). NOUN_USAGE: noun -> [singular uses, of them without a determiner,\n'
            ' * then the place prepositions it takes: ' + ', '.join(PLACE) + ', then those it takes as a plain "the X": ' + ', '.join(PLAIN) + ']. ADJECTIVE_PREPOSITIONS: adjective -> the prepositions\n * its complement takes: ' + ', '.join(ADJ_PREPS) + ' (worthy of, eager for, free from).\n */\n')
    f.write('export const PLACE_PREPOSITIONS = ' + json.dumps(PLACE) + ';\n')
    f.write('export const NOUN_USAGE = {\n' + ''.join(json.dumps(k) + ':' + json.dumps(usage[k], separators=(',', ':')) + ',\n' for k in sorted(usage)) + '};\n')
    vu = {k: v for k, v in verbs.items() if v[0] >= 5 and k.isalpha()}
    f.write('/** VERB_PLACES: verb -> its place phrases with ' + ', '.join(VERB_PLACE) + '. */\n')
    f.write('export const VERB_PLACES = {\n' + ''.join(json.dumps(k) + ':' + json.dumps(verb_places[k], separators=(',', ':')) + ',\n' for k in sorted(verb_places) if sum(verb_places[k]) >= 5 and k.isalpha()) + '};\n')
    f.write('/** ADJECTIVE_USAGE: adjective -> [uses, of them before a noun]. */\n')
    f.write('export const ADJECTIVE_USAGE = {\n' + ''.join(json.dumps(k) + ':' + json.dumps([adj_total[k], adj_attributive[k]], separators=(',', ':')) + ',\n' for k in sorted(adj_total) if adj_total[k] >= 5 and k.isalpha()) + '};\n')
    f.write('/** RELATIVE_USAGE: noun -> [relative clauses on it with who, whom or whose; with which]. */\n')
    f.write('export const RELATIVE_USAGE = {\n' + ''.join(json.dumps(k) + ':' + json.dumps(relatives[k], separators=(',', ':')) + ',\n' for k in sorted(relatives) if k.isalpha()) + '};\n')
    f.write('/** VERB_USAGE: verb -> [uses, of them with an object or a clause, with an object, with an object and a recipient]. */\n')
    f.write('export const VERB_USAGE = {\n' + ''.join(json.dumps(k) + ':' + json.dumps(vu[k], separators=(',', ':')) + ',\n' for k in sorted(vu)) + '};\n')
    f.write('export const ADJECTIVE_PREPS = ' + json.dumps(ADJ_PREPS) + ';\n')
    f.write('export const ADJECTIVE_PREPOSITIONS = {\n' + ''.join(json.dumps(k) + ':' + json.dumps(preps[k], separators=(',', ':')) + ',\n' for k in sorted(preps)) + '};\n')
print('nouns', len(usage), 'adjectives with prepositions', len(preps), 'bytes', os.path.getsize(out_path))
for k in ['island', 'garden', 'earth', 'ground', 'peace', 'wine', 'fear', 'street', 'road', 'city', 'ship', 'table', 'kitchen', 'atrium', 'forum', 'sky', 'war', 'love', 'truth']:
    print(' ', k, usage.get(k))
for v in ['desire', 'study', 'strive', 'live', 'appear', 'obey', 'inhabit', 'go']: print(' ', v, verbs.get(v))
for a in ['worthy', 'full', 'eager', 'free', 'empty', 'suitable', 'similar', 'proud', 'aware', 'like', 'dear']: print(' ', a, preps.get(a))
