# Canere (formerly Interpres)

A Latin site: complete conjugation and declension tables, grammar reference
pages, Whitaker's Words beside the Cambridge course vocabulary, and a Latin to English translator that shows how it
read each word.

```bash
npm install
npm start          # http://localhost:4000
```

No build step. The frontend is plain ES modules served straight out of `public/`.

Latin and nothing else. There were once a Spanish side and a French one behind
the same pages; they are gone, along with everything that existed only to serve
them.

## The two sites

The same site is published twice.

- **Apps Script**:
  [the web app](https://script.google.com/macros/s/AKfycbyfS0EeA5rlHcOyaDjO88BjaxAes0Zwvsh92wXzPKYgDciVoRuDa2eQXZ_eiJNECofn/exec),
  also at [tinyurl.com/interpres-latin](https://tinyurl.com/interpres-latin).
  The whole site, page and server, in one web app. See
  [Google Apps Script](#google-apps-script).
- **GitHub Pages**: [interpres-latin.github.io](https://interpres-latin.github.io), from
  the repository `interpres-latin/interpres-latin.github.io` with Pages set to deploy from
  GitHub Actions. The files in `public/`, with `/api/…` sent to that same Apps
  Script web app: `pages/client.js` in the browser, `doPost` in
  `appscript/src/Code.js` at the other end. The address it calls is in
  `pages/config.json`.

**Every change goes to both.** `origin` pushes to two repositories, `yuzhe-chen/interpres` and
`interpres-latin/interpres-latin.github.io`; the push to the second publishes Pages:
`.github/workflows/pages.yml` runs the tests and `scripts/build-pages.mjs`. The
Apps Script is redeployed by hand, to the same deployment so its address does
not change, and since it is the server for both, a server change is not live
anywhere until it is:

```bash
git -c http.postBuffer=524288000 push          # both repositories; tests, then Pages

cd appscript
node build.mjs
npx -y @google/clasp push --force
npx -y @google/clasp create-deployment \
  -i AKfycbyfS0EeA5rlHcOyaDjO88BjaxAes0Zwvsh92wXzPKYgDciVoRuDa2eQXZ_eiJNECofn -d Canere
cd .. && sh scripts/publish-jsdelivr.sh        # republish tinyurl.com/interpresapp
```

**After every Apps Script deploy, run `scripts/publish-jsdelivr.sh`.** It
republishes **<https://tinyurl.com/interpresapp>**, the link that works for
every visitor. script.google.com shows Google's "Sorry, unable to open the file
at this time" to anyone whose browser is signed into a personal Gmail that does
not own the script, and github.io is blocked at school. The link opens
`interpres/open.svg` from the repository `yuzhe-chen/saxon-arcade` (checked out at
`~/planner/arcade`) on jsDelivr. That loader writes the live web app's own page
into a frame (`scripts/standalone.mjs` takes it from the `/exec` address and adds
a `google.script.run` that sends `api()` calls to `doPost` and
`doGet(?result=id)` as plain, cookie-free requests). A new `/api/` route the page
calls must also go in `HTTP_ROUTES_` in `appscript/src/Code.js`.

`npm run pages:build` makes the Pages copy in `_site/` to look at locally.

## The pages

| Route | What it does |
| ----- | ------------ |
| `/` | A hero with the Colosseum, the four tools, and a **dictionary search** that opens the dictionary page with your query already applied. |
| `/conjugacion` | Every tense of the indicative, subjunctive and imperative, active and passive, across the five conjugations. Tabs for the model verbs, plus a search that conjugates anything you give principal parts for. Irregular forms are highlighted. |
| `/declinationes` | The five noun declensions and the adjectives, in every case and number. Takes a noun the way a dictionary quotes it — nominative and genitive — because the genitive is what says which declension it is. |
| `/diccionario` | Whitaker's Words: the headword with its principal parts, every way the form can be read, example sentences where a corpus has them. Opened with `?s=N`, the stage's word list comes first, in two columns, and clicking a word opens its entry in the dictionary below. |
| `/stadia` | The Cambridge Latin Course stages as cards, grouped by book. Each opens `/diccionario?s=N`. |
| `/grammatica` | The grammar topics, as tiles. Each opens its own page. |
| `/grammatica/adiectiva` | Adjectives: rules, 1st/2nd and 3rd declension, comparison, adverbs. |
| `/grammatica/participia` | Participles: formation, declension, uses, relative time, the ablative absolute, translation tips. |
| `/grammatica/casus` | All seven cases, the locative included, and every use of each: what it does, an example with its translation, and what to look for. |

The four inner pages are the links at the top right of the header, followed
by the menu (three lines, `public/js/lib/menu.js`). Links that do not fit the
header's width fold into the menu, last first; the menu also links the Stages
page (`/stadia`). The home page is the logo. `/chat` redirects to the home page.

The interface is English. The Latin string pack is still in
`public/js/lib/i18n.js`; the LA | EN switch that chose between them was removed
with the redesign, along with the dark/light toggle and the chat.

## The translator

`/interpres`: Latin in, English out, and under them each sentence word by word (what each word is, its role, its
meaning). `server/translate-la.js`, behind `GET /api/translate?text=` (`server/routes/translate.js`, up to 400 characters):

1. The text is split into sentences and words, macrons taken off, and -que, -ve, -ne split off where Whitaker's Words
   reads the word as stem and enclitic (virumque: virum + que), or knows the stem but not the whole (habitasne). The line
   is then put in its written shape, so it reads the same however it was typed (`recase`): a word the dictionary knows
   only as a name, or does not know at all (caecilius, grumio), takes a capital; a line in capitals is lowered; the first
   word takes a capital; a missing full stop is supplied (the parsers read a line differently without it), and whether
   an unmarked line asks is decided from the parse (quo vadis asks; ubi solitudinem faciunt, pacem appellant does not).
   In a line typed without capitals, a name spelt like a rare common word (aeneas) is a name: `server/latin-names.js`,
   the Wiktionary names spelt like a common word's form. A word is the dictionary's own only where one of its readings'
   stem and ending make the word (erat is sum's er+at; appia is read only as pi+a, so Appia is a name).
   `scripts/translator/capitals.mjs` checks the capitals against the gold: of 21,005 words typed in small letters, 449
   are capitalised that the scholars do not tag as names (most are peoples, Galli, Iudaei, which English capitalises,
   and the dictionary's Deus), and 66 names are left small.
2. Every reading of every word comes from Whitaker's Words (`readingsOf` in `server/latin-grammar.js`), with the
   pronouns the service lacks (qui, quis, aliquis, quidam, quisque, idem) from the grammar tables.
3. UDPipe 2 (`server/udpipe.js`; LINDAT) parses the same words with three Latin models (Perseus, ITTB, UDante).
4. The proposals for the sentence's analysis: each parse with its words put in the dictionary's terms (`reconcile`); the
   same tree with its readings refitted where the grammar shows one wrong (`refitReadings`: Tantae molis, molis the
   genitive); and the grammar's own analysis, built from the dictionary's readings by Latin grammar (`chooseReadings`).
5. One judge (`judge`, `pickAnalysis`) tests every proposal by the same grammar. Ten rules of Latin rule an analysis
   out in sentences of up to 10 words (`RULES_OF_LATIN`): words with case joined in different cases, a conjunction
   introducing no clause, a subject disagreeing with its participle or adjective predicate, a predicate with its copula
   heading no clause, a noun as the subject of I am or you are, -que on another word than the noun it is written onto, an
   adjective joined to a noun as its fellow, a verb with two objects (but doceo, rogo and the other double-accusative
   verbs), two verbs in one clause, a preposition with a case it does not govern or with nothing at all. They
   are the flaws the scholars' own analyses break in under 1% of gold sentences. Every other flaw (no verb, agreement, subject, object...) is weighed, with the parsers'
   agreement as evidence. Arma virumque cano, which all three parsers read without a verb, comes out as I sing of arms
   and the man.
6. Each word's English (`chooseSense`, `engineDeps().gloss`):
   - a word the site's course teaches (`server/course-senses.js`, built by `scripts/build-course-senses.mjs` from
     `data/stages-la.js`): among Whitaker's senses, the one the course teaches (dominus: master; via: road; magnus:
     great). A verb whose course meaning Whitaker lacks takes the course's (agit: does), as `server/latin-lexicon.js`
     already asks the course first;
   - every other word: Whitaker's senses scored by how common the English word is (`server/english-frequency.js`, from
     FrequencyWords, MIT), how far into its entry it stands (";," joins two entries, each with its own first sense), how
     long it is, and Wiktionary's order of the word's senses (`server/sense-order.js`, built by
     `scripts/build-sense-order.py` from the kaikki.org extract): deleo, destroy; fugio, flee; vivo, live. Weighed against
     the course vocabulary (which it never sees), it gives the course's meaning for 308 of 421 words, against 295
     without Wiktionary's order;
   - a sense Whitaker marks for the plural, in the plural (castra: camp (pl.); asperum: difficulties (esp. pl.));
   - a set phrase or proverb (`server/latin-phrases.js`, Wiktionary's Latin phrase entries) is said as the dictionary
     says it: iacta alea est, the die is cast; cave canem, beware of the dog.
   A verb whose senses Wiktionary marks with the case they take (`server/constructions.js`, built by
   `scripts/build-constructions.py`), used without that case or any object, is used absolutely: its meanings that need
   a complement drop out ("strive after", "be eager for", and verbs English says with an object, from the treebanks'
   counts), and where none of Whitaker's is left, Wiktionary's sense without the case is the meaning (Athenis studebat:
   he was studying at Athens).
   Where the text has macrons, the vowel's length decides present against perfect (legit, he reads; lēgit, he read) and
   a first-declension ablative (Rōmā, from Rome).
   A famous line (`server/famous-lines.js`, chosen and rendered by hand: Virgil, Horace, Catullus, the Vulgate...) is
   said as it is known, before Wiktionary's phrases and the engine.
7. English usage comes from data: how often English uses a noun without an article (peace, wine) and which place
   preposition it takes (on the island, in the garden), and which preposition an adjective's complement takes (worthy
   of, free from), counted in the UD English treebanks (`server/english-usage.js`, built by
   `scripts/build-english-usage.py` from EWT, GUM and PUD); whether an English verb can be said without an object
   (inhabit cannot: Rōmae habitat, he lives at Rome) from Wiktionary's English entries.
   Sum before its participle is the copula with the participle as its predicate, a present state (Gallia est omnis
   divisa: all Gaul is divided; porta est clausa: the gate is shut); the participle before sum, or with an agent or a
   time, is the perfect passive, an event (Roma non uno die aedificata est: Rome was not built in one day).
8. The English is built from the tree: subject, verb in its English tense, objects, phrases, each noun phrase with its
   article and adjectives, by the rules of Latin grammar (the locative, the ablative absolute, the gerundive of
   obligation, impersonal verbs, the jussive subjunctive, reported speech). Meanings are Whitaker's Words'; English
   verb, noun and adjective forms come from Wiktionary (`server/english-forms.js`).

Quality is measured, never judged by example, against expectations built by people:

- The reading of Latin against the Universal Dependencies Latin treebanks (scripts/translator/gold.mjs: UD_Latin-PROIEL
  and UD_Latin-Perseus, analysed word by word by scholars; CC BY-NC-SA, downloaded to .cache, never shipped):
  `FULL=1 node scripts/translator/eval-analysis.mjs proiel-test`. The judge's weights are tuned on PROIEL's dev set
  (`scripts/translator/tune.mjs`) and reported on the test sets, which the tuning never sees: on all 2,199 test sentences
  the analysis matches or beats the parsers on attachment, relation, the main word and case. `judge-gold.mjs` runs the
  judge on the gold itself: a flaw it finds in the scholars' Latin is a rule of mine that is wrong.
- The English against the site's own Latin and English (the grammar sheets' examples and the word of the day's lines,
  `test/fixtures/translate-la-en.json`): `node scripts/translator/score.mjs scripts/translator/udpipe-en.mjs`, chrF.
  Word by word scores 26.6; the translator 68.1 (34 of 100 exactly). `--set audit` scores 50 famous lines and course
  sentences with the renderings a teacher accepts (`test/fixtures/translate-la-audit.json`): 100, all 50. Many of both
  sets are famous lines, which the hand-made table now answers, so `NO_TABLES=1` scores the engine alone (no famous
  lines, no Wiktionary phrases): 57.7 (19 of 100) and 84.1 (31 of 50). Judge the engine by those.
  `compare.mjs <before> <after>` lists every sentence that got worse or better between two runs.
- The same line, however typed: `node scripts/translator/invariance.mjs` retypes every sentence of both sets in small
  letters without its full stop, and in capitals, and lists any whose English changes (none).
- The sweep: 262 sentences in the course's vocabulary, stage by stage, each with every English a teacher accepts
  (`test/fixtures/translate-la-sweep.txt`, run by `node scripts/translator/sweep.mjs`): all accepted. Two later rounds
  were written before they were ever run, to test whether the rules carry to new sentences: 28 of 37 passed first time,
  then 24 of 40 (the future, reported speech with esse, suus, quot, plus with a genitive); the rest were fixed as rules.
- The finish line: `node scripts/translator/finish-check.mjs` runs `npm test`, the retyping check, all four score runs
  (no exact line and no chrF lost against the last passing run), the gold (no measure lost) and the sweep, and checks
  the work is committed and pushed. A Claude Code Stop hook (`scripts/translator/stop-hook.sh`) runs it and will not let
  a session end while it fails.
- The gold runs in parallel (`--jobs`, one worker per core, default): both test sets in about three seconds.
- `npm test` (offline, from recorded answers: `scripts/translator/record.mjs`) checks the 23 sentences that come out
  exactly as the site's English, retyped lines (caecilius est in horto), and the grammar of the famous lines (arma virumque cano: cano the verb, arma and virum
  joined accusatives; o tempora, o mores; tantae molis; miseret me tui...).
- `node scripts/translator/explain.mjs "<Latin>"` shows every proposal, its tree, the judge's objections and which won.

The old translator (a rules translator into Latin, a parser out of it, the reading-twice check, the report log) is in
the history at the tag `last-translator`, README and tests included:

```bash
git show last-translator:README.md      # the long write-up of how it worked
git checkout last-translator -- server/latin-translate.js   # to bring a file back
```

The lessons it produced are in [LESSONS.md](LESSONS.md), and they apply to the
next one.

## The model


Two providers, tried in order: **Groq** (free) and then **Anthropic** (paid).
Whichever is configured. Without any key the site still works: the tables and
the dictionary's definitions use no model.

Gemini and OpenRouter were in this chain and are not any more.

It writes the dictionary's example sentences when no corpus has one. Nothing
else on the site touches it.

**Groq's default model here reasons before it answers, and that reasoning comes
out of the token budget.** At 400 tokens a long prompt thought its way to the
cap and returned a *successful response with nothing in it* — not an error,
just silence. The budget is 1500 now. It is worth knowing about before debugging an empty string.

## The dictionary

### Whitaker's Words

Everything Latin rests on **WORDS by William Whitaker**, reached through the
Alpheios morphology service. It is the standard free Latin dictionary and it
does something no ordinary dictionary does: give it any inflected form and it
returns the headword with its **principal parts**, the declension or conjugation
it belongs to, its gender, a definition, and **the exact parse of the form you
gave it**.

Ask it about *canem* and it says: accusative singular of *canis, canis*, third
declension. That is the thing a Latin reader actually needs, and it is why the
dictionary page here is keyed on the form you met in the text rather than on the
headword you would have to know already.

It is asked for both spellings of a word, since editions differ on i/j and u/v,
and answers are cached. Two details cost real debugging:

- **`entry.dict` is sometimes an array**, when one form belongs to several
  headwords that inflect alike. Read as a single object it comes back blank and
  the whole analysis vanishes — which is how the accusative of "dog" briefly
  stopped existing.
- **A failed request must not be cached as "no such word".** Recording an
  outage for a day is the same bug wearing a hat.

Whitaker's also records how **common** and how **old** each headword is, and
both are used. *canem* belongs to *canes* (early, rare) and *canis* (very
frequent); leading with the archaic one is how *the dog of the girl* first came
back as *canes puellae*.

Example sentences come from **Tatoeba** where it has real ones, and an English
gloss from **Wiktionary**. Both are corpora rather than models: free, unmetered,
and quoting somebody rather than inventing. A model is only asked when the
corpus has nothing, and if there is no model either the entry simply carries no
example. There is deliberately no template frame beneath that — a made-up Latin
sentence with the wrong case on it is worse than no sentence, and the parses are
the useful part of a Latin entry anyway.

## The conjugator and the decliner

### The conjugator

Five tabs — **1st, 2nd, 3rd, 3rd -io, 4th** — and each mood is drawn as two
tables, **active and passive**, where the modern languages draw simple and
compound.

A Latin verb is conjugated **from its principal parts**, so that is what the
engine takes. *rego* alone tells you nothing about *rexi*; the page says so
rather than guessing, and the search index carries all four parts.

The rules that took the care:

- **The second and third conjugations are spelled identically** without macrons
  — *monēre* and *regere* — so the infinitive cannot separate them. The first
  principal part can: *-eo* is second, *-io* is third -io, anything else in *-o*
  is plain third. The same test a textbook gives.
- **A compound only counts across a real Latin prefix.** Without that list any
  verb ending in the letters of a base inherits from it, and *moneo* becomes
  *mon-* plus *eo* — conjugating as *monis, monit, moneunt*.
- **Deponents are passive in form and active in meaning**, so the forms carrying
  their active sense *are* the passive ones. Everything is built both ways and
  the right set chosen at the end. Their imperfect subjunctive is built on an
  active infinitive that a dictionary never prints — *sequerer* comes from
  *sequere* — so it is reconstructed.
- ***fio* is semi-deponent**: active in the present, *factus sum* in the perfect.

### The decliner

Nouns and adjectives from their dictionary form, because **the genitive is what
says which declension a noun is and what its stem will be**. That is why a
dictionary quotes it and why the engine needs it.

You do not have to know it, though. Give the nominative alone and the dictionary
supplies the rest — *rex* becomes *rex, regis* and the page says where the second
word came from.

**Or give the genitive alone**, which is the more useful direction and was the
one that did not work. A reader meets *regis* in a text and wants to know what
it belongs to; the genitive is the form that *carries* the declension, so a word
given as one is more use than a nominative, not less. Whitaker's says outright
that *regis* is the genitive singular of *rex, regis* — and the lookup was
throwing that away and answering "the dictionary does not have that word" about
a word it had just parsed, because it only ever checked whether the typed word
was somebody's **nominative**. It checks both ends now, and says which half it
filled in, since giving the genitive completes the nominative rather than the
other way round.

Give a **wrong** genitive and it still refuses: *puer, pueris* is not a word,
puer's genitive is *pueri*, and declining it as a third declension noun would
produce a whole table of forms that do not exist. See
`public/js/lib/latin-lookup.js`.

The tabs cover the five declensions and the adjectives. **The second and third
open a menu rather than a table**, because a neuter of either declines
differently enough to need its own — nominative, accusative and vocative fall
together, and the nominative plural is *-a*.

The rule used to be "click the tab you are already on", which meant the first
click quietly chose the masculine for you and only a second one admitted there
had been a choice. A reader who came for *bellum* got *dominus* and no reason to
think anything else existed. A tab holding two paradigms asks which.

The third declension is the awkward one, as it is for a student. **i-stems**
differ in four cells and are detected by the three rules a textbook gives —
parisyllabic (*civis, civis*), two consonants closing the stem (*urbs, urbis*),
or a neuter in *-al, -ar, -e* (*animal, mare*). That last is gated on the gender,
because *Caesar* and *consul* end that way too and decline as consonant stems.

Adjectives come with one, two or three terminations and the dictionary form says
which: *acer, acris, acre* is three, *fortis, forte* is two, and *ingens,
ingentis* is one — the second part there being the **genitive**, so every gender
shares the nominative. Read as a two-termination adjective it produces
*ingente*, which is not a word.

`npm test` checks 121 reference forms against the standard paradigms.

### The stages

The Cambridge Latin Course teaches in numbered stages and students revise by
stage, so the Stages page (`/stadia`) lists every stage, and each opens the
dictionary page with that stage's words in two columns and the dictionary
below them; clicking any word opens its entry there and scrolls to it.

`?s=` answers to `21`, `stage 21`, the numeral `xxi`, or a stage's title. The numerals are derived rather than listed, which is the fix for
a quiet one — they were a hand-written table that stopped at `xii`, so adding
Books II and III left the second half of the course reachable by digits only
while the page went on inviting a numeral.

**Be clear about what this data is.** The course publishes no vocabulary data
and its stage checklists are not available as a file, so these lists are
**hand-compiled**. The Latin and the meanings are standard — 499 of the 503
distinct words are verified against Whitaker's, the four exceptions being
pronouns it does not analyse — but *which stage a word first appears in* is
knowledge of the course rather than a copy of the book.

The Stages page groups the stages **by book**, and a stage says which book it belongs
to, because a reader thinks in books before stages — twenty-eight numbers in one
line says nothing about where Book II starts.

**Stages 1–28 are seeded: Books I, II and III.** Confidence falls as the numbers
rise. Book I is soundest; the later lists are drawn from the stories rather than
from a checklist, so a word may sit a stage early or late. Books IV and V are
left out rather than guessed at.

The page says as much, on the page, where a reader revising for a test will see
it. Adding a stage is adding a key to `public/js/data/stages-la.js`; one entry is
`['latin', 'english']`.
## Design

Modelled on [investors.duolingo.com](https://investors.duolingo.com/): a white
page, huge chunky rounded headings in one accent colour, grey body text, cards
and buttons with a thick bottom edge that presses down when clicked. The accent
is **Roman red** (`#d42a32`, with `#a11d24` for the pressed edge) rather than
Duolingo green; gold and blue are the supporting colours. One theme, light.

**Fonts.** Duolingo's own faces, Feather Bold and DIN Round, are not free.
**Fredoka** stands in for Feather on the big headings and **Nunito** for DIN
Round everywhere else, both from Google Fonts.

**The illustrations are drawn SVGs in `public/assets/art/`**: the Colosseum in
the hero, a legionary helmet (conjugations), a column (declensions), a sealed
scroll (the dictionary and the Stages page, and also the logo and the favicon), a wax
tablet with its stylus (the grammar pages), and an amphora on the dictionary page.
All of them are still pictures. They follow the Duolingo house style: flat shapes with no
outlines, a darker shade down one side, a light highlight pill, and confetti
around the hero.

The Colosseum's facade is drawn on a real cylinder: every arch, sill and
window is laid out flat and then projected, so the arches narrow towards the
sides and their round heads turn into leaning half-ellipses, as they would on
a drum. The script asserts that each arch stays inside its bay and that the
building and trees stand on the grass. They are generated
by `scripts/draw-art.py` rather than drawn by hand, because the Colosseum's
arches have to follow the curve of the building. Run it again after editing.

**The header is Duolingo's**: plain uppercase links at the right, light grey,
a shade darker on hover and for the page you are on. On a phone they move to a
row of their own under the logo; there is no menu button at any width.

**Checkboxes are drawn, not the browser's**: a rounded box with a thick bottom
edge that fills red with a white tick and presses down when clicked.

**No rubber-band bounce** at either end of the page (`overscroll-behavior`).

**The detail and report panels are one component.** Both open the same overlay,
so the focus handling and the three ways out — Escape, the backdrop, the close
button — are written once.

**A dropdown says it is one.** The second and third declension tabs carry an
arrow, and open their menu on any click.

## Configuration

**Everything works with no setup at all.** The conjugator, the decliner and the
dictionary's definitions use no key and no model. Copy
`.env.example` to `.env` only to add the one thing that does:

| | |
| --- | --- |
| `GROQ_API_KEY` | free. Writes the dictionary's example sentences when no corpus has one. |

`ANTHROPIC_API_KEY` is the paid alternative to Groq and `LLM_PROVIDER` forces
one instead of auto-detecting. **Groq retires models without warning**, and its
endpoint answers a dead one with "does not exist or you do not have access to
it" — which reads like a key problem and is not. `llama-3.3-70b-versatile` was
the default here until it was decommissioned; `openai/gpt-oss-120b` is the
current one, and `GROQ_MODEL` overrides it against
[the list of what is live](https://console.groq.com/docs/models).

## Where things live

```
server/
  index.js              routes, static files, the SPA fallback
  env.js                reads .env without a dependency
  llm.js                picks a provider: Groq, then Anthropic
  latin-lexicon.js      which Latin word means which English one — the course
                        list, then Wiktionary
  latin.js              Whitaker's Words, through Alpheios
  corpus.js             Tatoeba sentences and Wiktionary glosses
  throttle.js           one queue per upstream host
  providers/            groq, anthropic, and the shared SSE reader
  routes/               dictionary

appscript/               the Google Apps Script build — see above
pages/                  the GitHub Pages build: the API's address, and the
                        browser half that sends /api/… to Apps Script
scripts/build-pages.mjs public/ → _site/, for GitHub Pages
  build.mjs             server/ and public/ → dist/
  emulator.mjs          Apps Script's services, for the tests and the preview
  preview.mjs           the build, served locally
  src/                  what Apps Script lacks: entry points, browser bridge,
                        shims, and the Express and Anthropic stand-ins

public/
  index.html            the shell: logo, the menu, the footer
  styles.css            every style, one file
  assets/art/           the illustrations, all SVG
  js/app.js             the router and the menu
  js/lib/
    dom.js              el(), icon(), the sprite table, fetch helpers
    i18n.js             the interface strings (English; the Latin pack is kept)
    conjugator-la.js    the conjugation engine
    decliner-la.js      the declension engine
    latin-lookup.js     fills in a missing genitive, refuses a wrong one
  js/data/
    verbs-la.js         model verbs and their principal parts
    stages-la.js        the course vocabulary, by stage
    grammar-la.js       the grammar pages: adjectives and participles from the
                        planner's reference sheets, and the seven cases
  js/views/             home, conjugator, declensions, dictionary, stages,
                        grammar

test/                   offline, no network, a couple of seconds
```

`npm test` runs all 562 checks.

```
latin.test.js             296 on the declension and conjugation engines and
                              the course data
conjugator-view.test.js   230 that every tense the page names exists in the
                              table the engine builds
corpus.test.js             11 on how a corpus sentence is chosen
appscript.test.js          20 on the Apps Script build: its entry points, the
                              inlined page, the dictionary, Claude, and
                              the HTTP API the Pages site calls
pages.test.js               5 on the GitHub Pages build
```

## Google Apps Script

The whole site also runs as a Google Apps Script web app, built from the same
`server/` and `public/` files with nothing edited by hand.

```bash
npm run appscript:build      # appscript/dist: server.js, Code.js, index.html
npm run appscript:preview    # the build, served locally at :4100 (PREVIEW_PORT to change)
npm run appscript:push       # build, then clasp push to your script
```

**How it maps.** Apps Script has no modules, no static files and no HTTP
server, so `appscript/build.mjs` makes up the difference:

| On Node | On Apps Script |
| --- | --- |
| ES modules | each module a function in a small registry, all inside `interpres_()` so nothing is callable from a browser |
| `/api/dictionary` | `api()` through `google.script.run`; `appscript/src/client.js` makes the page's `fetch('/api/…')` go there, so the views are unchanged |
| `public/styles.css`, `public/assets/art/*.svg` | inlined into the one `index.html`; the art as data URIs |
| `fetch`, `Buffer`, `URL`, timers | `appscript/src/shim.js`, on `UrlFetchApp` and `Utilities` |
| in-memory caches | `CacheService` (six hours at most), so a word is fetched once, not once per visitor |
| `.env` | Project Settings → Script properties, the same names as `.env.example` |
| the Anthropic SDK | `appscript/src/modules/anthropic.js`, the same provider as a plain Messages API request |
| `/conjugacion?v=…` | `…/exec?page=conjugacion&v=…`, kept in the address bar with `google.script.history` |
| the API from another site | `doPost`: the GitHub Pages copy posts `{ method, url, headers, body }` as text/plain and collects the answer with `?result=<id>`. Only `/api/dictionary` and `/api/health` are accepted |

`npm test` runs the built project in a bare V8 context with every outside host
stubbed (`appscript/emulator.mjs`), and checks it serves the same dictionary
entries as the Node server.

**First deployment.** Create a project at [script.google.com](https://script.google.com)
(or `npx @google/clasp create --type webapp --title Interpres --rootDir dist` inside
`appscript/`), copy `.clasp.json.example` to `appscript/.clasp.json` with its
script id, run `npm run appscript:push`, then **Deploy → New deployment → Web
app**, executing as you and open to anyone. Keys, if any, go in Script
properties.

## Deploying

### Render

`render.yaml` is a blueprint: point Render at the repository and it reads it.
The service is a **web service**, not a static site — the dictionary's lookups
need a server.

**`numInstances: 1`**, because the dictionary caches are held in memory and a
second instance gets its own copy.

Every key is `sync: false` — Render holds the value, and the file only names it.
Nothing secret belongs in a file that is in a repository, private or not.

### Things that will surprise you otherwise

- **The site is one page.** Every route falls through to `index.html`, so a
  refresh on `/declinationes` works, but any new route needs adding to `ROUTES`
  in `public/js/app.js` as well as to the menu in `index.html`, and to
  `ROUTES` in `scripts/build-pages.mjs` so Pages answers a direct load.
- **Code, markup and the SVG art revalidate on every load; anything else in
  `assets/` caches for a year.** A
  single-page app can otherwise keep a stale module alive in an open tab for
  days, because navigating between pages never re-fetches it.
- **The morphology is a network call.** Whitaker's is reached through Alpheios,
  so the decliner's genitive lookup and the dictionary need
  the internet even though none of them needs a key. The tests do not.

## Notes

The Latin is real Latin where Latin has a word for the thing, and a respectable
coinage where it does not — *stadia* for the course's stages. The interface is
English now; the Latin pack is kept for if a switch comes back.

## Reports

The translator's English pane has a Report link (`public/js/lib/report.js`). A reader checks what will be sent in a
popup, may add a note, and sends it. The report is sealed in the browser with the public half of a key pair and stored
in Departed's Realtime Database (`reports/canere`, add-only, like Profe's `reports/profegpt`; the rule is in Departed's
`rooms/database.rules.json`). `node scripts/reports.mjs` reads and opens them with the private half, which lives only in
`.secrets/canere-reports.jwk` (gitignored). Each report is a translation to fix.
