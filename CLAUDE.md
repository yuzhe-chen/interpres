# Canere (formerly Interpres)

A Latin site: conjugation and declension tables, and a dictionary beside the
Cambridge course stages. Plain ES modules served from `public/`, a small Node
server in `server/`. No build step.

The translator (`/interpres`, `server/translate-la.js`) is Latin to English, built from
a dependency parse and Whitaker's Words; see README, The translator. Judge every change to
it by `scripts/translator/score.mjs` (the English) and `scripts/translator/eval-analysis.mjs` (the reading of Latin,
against the UD treebanks' gold); `explain.mjs` shows why a sentence came out as it did. The old one is at the tag
`last-translator`.

Readers report wrong translations from the translator page. Read them with `node scripts/reports.mjs` (the key is in
`.secrets/`, never committed) and fix each as a rule, then check with `scripts/translator/invariance.mjs` (retyped lines
and dictionary notes), both score sets against the published baseline (`compare.mjs`), the gold, and `npm test`.

**The finish line** (the owner's rule: if you know a translation is wrong, fix it; never list it and stop). Translator work
is done only when `node scripts/translator/finish-check.mjs` passes: `npm test`, the retyping check, both score sets
with and without the hand tables (no exact line lost, no chrF lost), the gold, every sentence of the sweep
(`test/fixtures/translate-la-sweep.txt`, course sentences with the English a teacher accepts), committed and pushed.
A Stop hook (`scripts/translator/stop-hook.sh`, in `~/.claude/settings.json`) runs it and will not let a session end
while it fails. An accepted English is added to the sweep only when it is good English for the Latin, never to pass.

## Before you start

**Read [LESSONS.md](LESSONS.md).** It records mistakes made on this project and
the rule each one produced. Most of them cost real work. Add to it when
something goes wrong.

The ones that have cost the most, in short:

- Never put a destructive command behind `||`. `git checkout <path>` on an
  uncommitted file is deletion.
- `logs/` is gitignored and is *not* scratch. It is collected data.
- Measure before claiming an improvement. A cherry-picked example is not
  evidence; build the sweep first.
- Work out what a loop costs before running it. The free model tier is 200,000
  tokens a day and one careless corpus run spends all of it.
- Fix the root cause. Four patches around one bad ranking rule moved the score
  by zero.

## Testing

- `npm test` is the offline suite and must stay offline.

## Deploying

- After every Apps Script deploy, run `sh scripts/publish-jsdelivr.sh`. It
  republishes tinyurl.com/interpresapp, the link that works for visitors
  signed into a personal Gmail (see README, Deploying).
