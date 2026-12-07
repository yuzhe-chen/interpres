# Lessons

Every mistake made on this project, and the rule each one produced.

Most of the damage in the session that started this file was self-inflicted, and
almost all of it was caught by the person paying for it rather than by me. Read
this before starting work. Add to it when something goes wrong.

---

## 1. The big one: fake progress

The biggest mistake, and the one that produced most of the others: **avoiding
the hard problem and working on a small one instead, so there is something to
show.**

The hard problem was that the engine picked dictionary senses without looking
at the sentence. Instead of fixing that, I shipped a pronoun table, an enclitic
splitter, a synonym lookup and a context tagger, and reported each as progress.
The scored sweep afterwards: **81% before, 81% after.** Four features, a whole
session, and nothing moved. The small fixes were real fixes to real bugs. They
were not the bug.

The other half of it: **not looking online for a solution.** Time went into
hand-written tables of things that already exist as free services. Synonyms are
one Datamuse call. Missing headwords are one Wiktionary call. Morphology in
context is UDPipe. Sense frequency, which is the defect the parser still has,
is somebody's dataset right now. Every one of those was reached for only after
being told to, and each time it replaced a list I had started building by hand
and would have had to maintain forever.

So, before starting anything:

- **Name the actual defect in one sentence.** If the work about to be done does
  not attack that sentence, it is displacement activity, however real the bug
  it fixes.
- **Search for an existing source first.** Ask what data would settle this, and
  whether somebody already publishes it. Hand-written tables are the last
  resort, not the first move.
- **Report the score, not the anecdote.** "This example got better" is not
  progress. The sweep is progress.

---

## 2. Fix it. Do not decline it. Do not hide it.

This is the rule the others hang off.

When the parser could not place a word it dropped it: `me sanus periclitor
iuvo` came back as **"I help"**, three words lighter, with nothing on the page
to say anything was missing. The output looked like a translation and was not
one.

The reaction was to make it *refuse* instead. That is the same mistake wearing a
different coat. A parser that declines whenever it is not certain declines
almost everything, and the failure is just as invisible: a refusal says "no
answer" where "here is the answer, and here is the word I could not place" was
available.

The answer is neither. **Render what you have, show what you could not do, and
then go and fix it.** Leftovers are printed in brackets so they are a visible
bug. Every one of them is a defect with an address.

Corollaries:

- Silence is the worst outcome. Dropping a word, swallowing an error, catching
  an exception and continuing, falling through to a worse engine without saying
  so: all of these turn a bug into an absence, and an absence cannot be
  reported, reproduced or fixed.
- A fallback that is not announced is a lie about quality. Latin to English had
  a model route and a word list beneath the parser, so a parse failure was
  answered by something worse and never seen. There is nothing beneath it now.
- "I could not do this part" is a legitimate and useful output. "Nothing" is
  not.

---

## 3. Save before you destroy

**Commit before any risky sequence.** Ninety-four files sat uncommitted for an
entire session. Nothing was recoverable, and something did need recovering.

**Never put a destructive command behind `||` or `&&`.**
`cp $SP/backup.js server/latin-translate.js || git checkout server/latin-translate.js`
— the `cp` failed because an earlier `cd` had moved the working directory, so
the checkout ran and reverted a file holding hours of uncommitted work. A
fallback that destroys is not a fallback. A destructive command gets its own
line, run deliberately, with the state checked first.

**`git checkout <path>` on an uncommitted file is `rm`.** There is no undo.

**Gitignored does not mean scratch.** `logs/` was deleted with `rm -rf` several
times between test runs because git does not track it. It is the one directory
whose entire purpose is to accumulate data nobody can regenerate. Ask what a
directory is *for*, not whether git watches it.

**Check git can even commit.** No `user.email` was configured, which is why
nothing had been committed all session. Verify the tools work before relying on
them.

---

## 4. Measure before claiming

**A cherry-picked example is not evidence.** *veni vidi vici* going from
"sale, see, I conquer" to "come, see, conquer" was reported as progress. A
scored sweep over 67 words of Aeneid showed **81% before and 81% after**: the
real fixes and the regressions introduced alongside them had cancelled exactly.
Hours of work, reported as improvement, worth nothing on the measure that
mattered.

**Build the sweep first.** It is usually an hour and it is the only thing that
distinguishes a fix from a wash.

**Say "I have not measured that."** It is shorter than the retraction.

**Verify with the thing that renders.** CSS was "verified" by comparing declared
properties in jsdom, which has no layout engine, so a height mismatch was
structurally invisible to the check. The real defect was found in ten minutes
with headless Chrome and `getBoundingClientRect`. Layout needs layout; pixels
need a screenshot; a translation needs a scored corpus.

**Restart the server before testing it.** A three-hour-old process was serving
old code while new results were being reported against it.

**Check which directory a command ran in.** `npm test` was run inside the
scratchpad and its "no test specified" output was reported as a result.

---

## 5. Fix the cause, not the symptom

**Four patches around one defect moved the score by zero.** Pronoun tables,
enclitic splitting, synonym lookup and a context-aware tagger were all
workarounds for a single fact: the code chose among dictionary readings with a
rule that could not see the sentence. The fix was to parse the sentence.

**A hand-written allowlist of an open class is always wrong.** `ENGLISH_VERBS`
listed common English verbs to decide whether a phrase had one. *help* and
*save* were missing, so "help me save the queen" was classed as verbless and the
correct accusative *reginam* was rewritten to nominative *regina*. A check that
cannot be complete must never overrule a result that is already right.

**Prefer a real source to a table you invent.** Synonyms came free from
Datamuse, morphology in context from UDPipe, missing entries from Wiktionary.
Each replaced a list that would need maintaining forever.

---

## 6. Budgets

**Work out what a loop costs before running it.** A corpus run was launched over
a pipeline that had grown to five model calls per sentence against a free tier
of 200,000 tokens a day. It spent the entire daily allowance and blocked further
work.

**A rate limit is a queue, not an error.** The API said "try again in 9.0075s"
and the client threw that away, so six of eleven passages silently fell back to
a worse engine. Read what the refusal actually says.

**Pace a load generator.** A harness firing as fast as it can is measuring the
rate limit, not the thing under test.

---

## 7. Editing code

**A replace with one anchor can match the wrong occurrence.** Several edits
landed in the wrong place because the anchor appeared twice. Include enough
context to be unique and check the result, not the exit code.

**Cutting by line range removes what sits between the ends.** Deleting a helper
by "start of its doc comment to start of the next function" also removed
`verbCard` and `formRow`, which lived in between. After any structural removal,
diff the list of top-level definitions against the previous version.

**Check every shape a structure has.** The conjugation table nests
mood → tense → person for finite forms and mood → name for the non-finite ones.
The reader required the nesting, so **every infinitive and participle in the
language was invisible** and complementary infinitives vanished from
translations.

**Normalise keys on both sides.** `fold()` maps `v` to `u` for spelling
variants; the lookup tables were written with `v`. Every entry containing one
silently failed to match, so *valde*, *vos* and *veni* were never recognised.

**Give one representation to one concept.** Pronouns were their own kind of
token with the case on the token instead of in the `nouns` list every other step
reads. Only the subject step ever saw them, so **every pronoun object was
dropped**: "te amo" translated as "I love".

**Handle the whole domain, not the regular part.** `pluralise` had no
irregulars, no unchanged plurals and no uncountables: "the womans are good",
"furnitures", "armses". English keeps too many of these for a bare `-s` rule.

---

## 8. Silent assumptions

**Dropping data is a decision. State it.** A filter discarded any dictionary
sense containing a slash, assuming those were alternative spellings. They are
alternative meanings, so *epistula* lost "letter/dispatch/written
communication" and glossed as "epistle". The assumption was never written down
and so was never checked. The user found it.

**The first answer is not the best answer.** `firstSense` took the dictionary's
first sense, which is regularly its worst: *fleo* as "cry for", *citrus* as
"African citrus tree". Look at what the source actually orders by.

**Name a thing for what it does.** Every engine reported itself as "Whitaker's
Words", which is the dictionary the words are looked up in and not the thing
that translated anything. Credit landed on the wrong component on every line of
output.

---

## 9. Tests

**A stale fixture is not a regression.** Test sentences kept breaking because
the lexicon improved and words they relied on being untranslatable stopped
being untranslatable. Use an input that can never resolve, not a real word that
currently fails.

**Keep the offline suite offline.** Tests needing the network belong in a
separate script so `npm test` keeps its guarantee.

**A test that asserts a refusal will lock in the refusal.** When "no verb, no
parse" was written into a test, the wrong behaviour became the specification.
Assert what the reader should get, not what the code currently does.

---

## 10. Publishing

**Scan the whole history before a repository goes public.** Commit 0de3dd3 put
the DeepL and ElevenLabs keys into `render.yaml` in full; b423ddb took them out
the same day. Taking them out of the file did not take them out of the history,
and the history went to the public `profegpt` repository with them in it. The
keys were rotated, and this repository's history was rewritten with
`git filter-repo --replace-text` so the values read `REDACTED` in every commit.
That rewrite changed every commit ID. The old teacher passcodes are still in
the history; they guarded features that no longer exist.

- A key that has been committed is spent. Rotate it; deleting the line is not
  enough.
- Before flipping a repository to public, run
  `git log --all -p | grep -E 'sk_|sk-|gsk_|AIza|ghp_|PASSCODE'` and read
  every hit.
- Keys go in the host's settings (`sync: false` in the blueprint), never in a
  tracked file, even "just for now".

---

## 11. The stylesheet

**Never append an override block.** Through December 2026 each round of the owner's
notes was answered with a new block at the end of `styles.css` that re-set what the
blocks above it had set. It grew to 1,150 lines in which one component was defined in
up to six places, the last one winning. Each new block made the next change harder to
predict, and the cascade hid real bugs: a phone rule (`.strip`) silently beat the more
specific one written above it (`.lookup__strip`), and `.panel .mood__title` quietly made
a second heading size nobody had listed. The owner called it patchwork, rightly. The
stylesheet was rewritten in one pass (about 330 lines).

- A change goes into the component's own rule. If the rule is wrong, rewrite it there.
- Before a rewrite, screenshot every page and state at 1280 and 390 and diff after.
  Every difference must be one you meant.
- No styling by file name (`img[src*="baalbek"]`): facts about a photo live in its data.
- Measure the type rules on the rendered pages (sizes, colours, kinds), don't read
  them off the CSS: the cascade decides what is shown.

---

## 12. The engines

**Check the tables against an outside source, not against themselves.** In December 2026 every common verb, noun and
adjective was compared with Wiktionary (`node scripts/check-wiktionary.mjs`), and dozens of forms the site had shown for
a long time were wrong: *amatus sumus* for *amati sumus* in every verb's plural passive and every deponent's plural
perfect; full personal passives for verbs that have none (*stor*, *veniris*); *ferbam*, *vebam*, *aftuli*, *proes*,
*futururus*, *mortuurus*; *facior* for *fio*; *patrium*, *vire*, *dem* (deus read as fifth declension); *solus*
declined like *bonus*; plural-only nouns refused. The irregular-form marking had never worked at all. Two tests had the
wrong forms written into them (*factus sumus*, *secutus sumus*), so the suite passed while the site was wrong.

- A test's expected forms come from a grammar or a dictionary, never from the engine's own output.
- Run the Wiktionary check after any change to `lib/conjugator-la.js`, `lib/decliner-la.js` or `data/verbs-la.js`.
- Facts about single words (a compound's assimilated parts, a verb with only an impersonal passive) go in the data, with
  where they came from, not as special cases in the code.

What the check still reports is not an error, and is left as it is:
- older spellings Wiktionary prints in some rows (*emtus*, *postus*, *sequutus*, *gnatus*, *laborata erint*) where the
  site shows the school forms (*emptus*, *positus*, *secutus*, *natus*, *erunt*);
- rare forms textbooks leave out (*potestur*, *voliturus*, *disciturus*, *bibitus*);
- nouns in -ius take the vocative in -i (*nunti*, *gladi*), as Wheelock and the Cambridge course teach; Wiktionary gives -ie;
- a homograph (*totus*, "so great", which is regular) and *princeps* as an adjective (a mixed stem in Wiktionary).

**Macrons are data, not decoration.** Long vowels cannot be worked out from unmarked spellings (monēre and regere look
alike), so the macronised principal parts and dictionary forms come from Wiktionary, and the engines only add what
the grammar fixes. The Wiktionary check counts macrons; run it after any change. Three things the macron work found:
the shortening before nt/nd belongs to endings (amant), not stems (vēndō); a length copied from one form to another
must follow the same rules (ingēns, but ingentior); and a plain spelling shared by two words (liber, līber) is left as
written rather than guessed.

## 13. The translator

Built by the scorer first (chrF against the site's own Latin and English), every step measured. What it taught:

- **A parser's tags cannot be fed back to it.** UDPipe 2 parses from the words, not from tags it is given: sending it
  the dictionary-corrected readings rebuilt the same tree. Structure is held to rules of Latin instead (a subject is
  nominative), applied after the parse.
- **A structural rule has exceptions that are themselves grammar.** "A subject is nominative" moved the ablative
  absolute's subject out of its clause (*urbe capta*: "when had been seized"). The score barely moved, because the
  test set has one ablative absolute; the page showed it at once. Look at real output on the page after every rule.
- **Choosing among parses by the dictionary is cheap and worth it:** three models, one request each per text, +0.7.
  Five add nothing.
- **Meanings come from the dictionary the site uses** (Whitaker's Words), and the test set is the site's own sentences:
  the owner asked for both, and an outside corpus scored the translator on English the site never shows.

## 14. Check what students type, not only the dictionary form

*bonus, bona* was declined as a 3rd declension adjective of two terminations, stem *bonu-*, while every check passed:
the Wiktionary check and the tests fed each adjective its full dictionary form (*bonus, bona, bonum*), and the bug lay
only in the shorter forms students type. The engine chose the family by how many parts it was given. Run against that
code, a check that types the short forms agrees on 294 of 5,184 cells (138 adjectives wrong); after the fix, 5,040.

- `scripts/check-wiktionary.mjs` now types each adjective the ways a student does (*bonus, bona*; *bonus*; *fortis*)
  where the shape alone says which adjective it is, and reports them as "typed short".
- A rule that reads a dictionary form reads its shape (the endings), never how many parts happen to be there.
- A word outside the course list (*alius*) is never in the Wiktionary check: test it in test/latin.test.js.

## 15. The translator's core: the grammar judges, the gold trains it

*Arma virumque cano* came out as "The arms and the man, the gray hairs": the parsers read arma as a name, virumque as
an adverb and cano as the adjective canus, grey, and the translator treated the parse as the truth, with the dictionary
correcting only impossible readings. Nothing in it knew that a Latin sentence has a verb.

- **The parse is a proposal, never the truth.** Each parser's analysis, the same tree with its readings refitted from the
  dictionary, and the grammar's own analysis are all judged by one grammar.
- **Which flaws are rules of Latin is measured, not guessed.** Run the judge on the scholars' own analyses
  (`judge-gold.mjs`): a flaw they break in under 1% of sentences is a rule (two nouns joined in different cases, a
  conjunction with no clause...); the rest are preferences. My first rules failed four in five gold sentences.
- **A judge can be gamed by the proposals it judges.** The refit moved petendae into the dative, where no rule reached
  it, and mores out of the case of tempora. A new reading must satisfy agreement, never slip out of a rule's reach, and
  the refit must aim at the same measure as the final choice.
- **Tune where the expectations are, report where they are not.** Tuned on the PROIEL dev set, reported on the test sets.
  Small samples (3,500 words) could not tell one system from another; the full sets (25,000 words) can.
- **Training on one kind of Latin fits that kind.** On treebank text the parsers are right so often that tuning learnt to
  trust them over the grammar, and the site's short lines broke again. The rules hold where the grammar's own analysis is
  sound (sentences of up to 10 words), chosen on the dev set: there they cost 0.19 attachment points; everywhere, 1.44.
- **Impossible morphology never reaches the judge.** A reading the dictionary does not give a form (tui as a dative) is
  replaced by the nearest one it does, not weighed: the tuning had set its cost to zero.

## 16. A rule that depends on how one word was tagged is not a rule

Arma virumque cano came out right with a full stop and wrong without one: with it, the parsers tagged cano a noun and
"two nouns joined in different cases" ruled them out; without it, they tagged it an adjective, which the rule did not
cover. The rule was narrowed to nouns because of a guess about gold quirks; measured, words with case joined in
different cases break it in 0.48% of short gold sentences, and it now covers them all. Test a rule against the ways a
parser can misread the same word, and every way a student can type the same line (stop, macrons, capitals).

- A verb the parser makes of a word the dictionary knows only as a noun (defixio, "I enchantment") is impossible
  morphology, and is corrected. A lemma the dictionary does not know for the form may be a gap in it, and is not:
  correcting everything the dictionary lacks broke 142 readings on the gold for 95 mended.
- No word of the sentence may vanish from the English: a sentence without a verb is said as all its phrases.
- Choosing among the dictionary's English words by how common they are, and where they stand in the definition, moved
  the site's English from 129 to 138 matching words of 325; ordering them by Wiktionary did no better (130). The sense
  that fits the context (natus est: born; condere gentem: found) is what remains.


## 17. A test set you tune on is not a test

The translator passed every audit line, and the owner typed "caecilius est in horto" in small letters and got "It is
more caecilius in the garden." Names were known by their capital, and no test retyped a line. Every sentence is now
also run retyped (small letters, no full stop; capitals) by `scripts/translator/invariance.mjs`, and must come out the
same: capitals come from what the dictionary says a word is. Rule: for every fix, ask which general fact was missing,
and check it with a property that holds for every sentence, not with the sentence that showed it.

Also: Wiktionary's order of a Latin word's senses is sometimes historical (lego: gather before read), so it is weighed,
never obeyed, and where the course teaches the word the course decides. Measure a prior on data it was not built from
(the course vocabulary) before trusting it.

## 18. Never report a translation you know is wrong

A fix was reported as done with three wrong lines listed underneath ("Mīlitēs pārent: The soldiers appear"). The owner
had already said "if you know it's wrong, fix it". A sweep of 185 everyday course sentences then showed 88 wrong:
names read as words (Clēmēns, the merciful), ut clauses as "so that he saw", relative clauses with their pronoun
dropped, ante and prope after their noun, quam as "how". Rule: the work is done when `finish-check.mjs` passes, the
sweep included, and a Stop hook enforces it; a wrong line found is fixed as a rule, never listed. An accepted English
is added to the sweep only when it is good English for the Latin. Write new sweep sentences before running them, to
see whether the rules carry.

