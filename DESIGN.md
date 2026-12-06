# Canere design tokens

The stylesheet (`public/styles.css`) uses only these, and defines each component once, in one
place: no override blocks appended at the end, no rule that undoes another, no styling by a photo's
file name. A change goes into the component's own rule. Canere is Profe's Latin
sister: the same rules from the owner, its own look. Where Profe is round and
blue, Canere is the sea: teal and a heavy, warm serif.

## Type
Two families: `--display` (Young Serif, a heavy rounded serif) for
headings, the wordmark and Latin words being shown, and `--sans` (Figtree) for
everything else. Three sizes only:

| Token | Size | Job |
|---|---|---|
| `--t-small` | 15px | the nav, labels, captions, the footer, a menu item's example line |
| `--t-body` | 17px | reading text, table cells, small headings, and every control's text: buttons, tabs, menu items, what is typed in a box |
| `--t-title` | 40px | headings, headwords, a verb's or noun's name, and the wordmark |

Exactly three sizes and exactly three kinds of type: Young Serif (its one weight),
Figtree 500 and Figtree 700. No monospace, no faked bold. Text is never shrunk to fit.
Two heading styles, both Young Serif in sea: the heading (40px: page titles, section
titles, the wordmark) and the small heading (17px: a grammar card's title, a credits
list's title, the name in the footer). A Latin headword is the heading in ink.
Headings and the header's page names are lowercase, as part of the look (Latin words being taught keep their
own case). Every button, tab, menu, placeholder and text-box button is in sentence case, the familiar web convention:
History, Hide history, Dictionary, Search, Translate. One rule, written into the labels themselves, never applied by
CSS. A Latin example in a placeholder (rex, regis) keeps Latin's case. No letter-spacing on labels, no eyebrows.

## Colour
Three text colours (ink, dim, sea), nothing else on a screen:

| Token | Value | Job |
|---|---|---|
| `--ink` | #1d3a40 | reading text (deep harbour) |
| `--dim` | #587378 | secondary text, labels |
| `--sea` | #0b5f62 | headings, links, the filled button, hover, the current page |
| `--sea-deep` | #084a4c | the filled button's hover (a fill, never text) |
| `--sea-wash` | #e3f3f2 | the selected tab, a highlighted row |
| `--line` | #d9e6e7 | every border and rule |
| `--shore` | #f2f7f7 | soft fills: examples, the principal forms, a hovered table row |
| `--bg` | #ffffff | the page |

Hover turns anything clickable sea-coloured. White text sits only on the
filled sea button and the numbered badges. A heading in a section with pictures takes
their strongest colour, 72% into ink, as Profe's do (the themed sections, the home title,
the word of the day); every other heading is sea. The word of the day's filled button
takes the same colour a step darker (60% into ink), so white on it stays readable.

## Latin is written with macrons
Every Latin word the site shows marks its long vowels: the tables (amō, amās, amat; rēx, rēgis), the principal parts,
the stage lists, the word of the day, the grammar sheets, the section titles (rōma, pompēiī). Students type without
them: every lookup and comparison strips macrons first, so amo finds amō.
- The engines build the lengths: the endings carry them, and a long vowel shortens before an ending's -nt, -nd, before a
  final -m, -t, -r and before another vowel (amant, amandus, amem, amat, moneō); it is long before -ns, -nf (dāns).
- The stems come from the data: the listed verbs' principal parts (data/verbs-la.js) and a lexicon of nouns and
  adjectives (data/lexicon-la.js, built from Wiktionary by scripts/build-lexicon-la.mjs).
- A word the site does not know gets the lengths the grammar fixes (its endings, the vowel of its conjugation, -āvī,
  -ātus) and keeps its stem as typed.
- The dictionary's headwords (Whitaker's Words has no macrons) take the site's spelling when the word is known
  (lib/macra-la.js); the example sentences from Tatoeba are shown as their source writes them.

## A word's facts
No chips. What kind of word something is (*3rd declension, feminine, stem reg-*; *1st conjugation, deponent*;
*noun, masculine, 3rd declension*) is one plain line under its name, in dim text, spelled out, separated by commas.
A link looks like a link (teal text), never like a tag. Teal means a link, the current page, or an irregular form.

## Tables
White throughout, the head row included. Rules run between rows only (the head row
has one under it): no vertical lines, no line between a row's name and its forms. One
2px rounded border around each table. The row under the pointer is shaded as one line,
its name included. An irregular form is always marked by its text colour alone: sea, no box. A form
that does not exist is a hyphen.

## Buttons and boxes
Two kinds of button: secondary (2px line, white) and primary (filled sea). One
border thickness: 2px. Flat: no shadows, no raised edges, no pressing down.
A control's label is the body text, its size and its weight (Figtree 500, not bold), the same as what is typed in the
box beside it and the text around it, so bold inside a control is emphasis that shows; with 16px
either side (12px on the tabs, so the declension toolbar's seven fit one line): about 1em, as Bootstrap, GOV.UK,
GitHub's Primer and Apple's guidelines set theirs. One height for every button, tab and search box, `--control` (44px).
A button's content sits in its middle, measured (not judged by eye) at 1280x800 and 390x844. A dropdown is as wide as
its longest item and opens leftwards when it would cross the page's edge.

## Pauses and dropdowns
Any pause shows at once. On the click, before any fetch or heavy work, the button is disabled and marked busy and the
results dim (or show the working dots when there is nothing yet), painted before the work starts (`busy` and `painted`
in lib/dom.js: two animation frames). A dropdown (a tab's menu, the verb suggestions) opens with a 120ms fade and drop,
and with none for those who ask for less motion.

## Spacing
A 4px scale: `--sp-1` 4, `--sp-2` 8, `--sp-3` 12, `--sp-4` 16, `--sp-5` 24,
`--sp-6` 32, `--sp-7` 48. Hairlines are the only exception.

## Corners
`--r-sm` 10px (buttons, inputs, tables) and `--r` 20px (photographs).
Circles use 50%.

## Pictures
Photographs of the Roman world chosen from Wikimedia Commons' Quality and Featured
images only: golden or blue hour outdoors, never flat noon light; one clear subject;
no museum shots with glare; real panoramas for the long strips (never a thin band cut
from a normal photo); each looked at full size before use. Every photograph gets the
same slight vivid finish (4% brighter, 15% more saturated), baked into the files. Where a
photograph's subject is off centre, its data says where (`focus`), so every crop keeps it.
The page's own pictures load first; the rest are fetched in the background once the page
is idle (skipped when the visitor saves data). No captions (the alt
text says what each is), credited on the Credits page only (`/creditos`, with the
dictionary's and the sentences' sources). They are placed the way Profe places
its own (`PLAN` in `public/js/data/photos.js`, drawn by `public/js/lib/gallery.js`),
in Canere's own arrangements:

- a long picture under the home page's title and search bar;
- between the conjugation tables: a long picture above the subjunctive and one below it;
- a long picture after each grammar sheet, and between the books of stages;
- one themed section at the foot of each page, its heading in its pictures' colour and its band tinted 16% into white with its
  pictures' strongest colour (their saturated pixels, not the plain average, which comes
  out grey-beige), each in a layout of its own:

| Page | Section | Layout |
|---|---|---|
| home | roma | frieze: four pictures in a row, each rounded |
| conjugations | pompeii | columns: four tall pictures, a colonnade |
| declensions | provinciae | lintel: one wide picture over two |
| dictionary | mare nostrum | trio: three equal pictures on one line |
| grammar | aeneas | duo: two equal pictures side by side |
| stages | britannia | harbour: a wide picture and a narrow one |

No picture overlaps another or the tools. Every page opens on its title and its tool, 48px below the header: no lead line under the title, no
band, no hero. Only what a student types goes into a search box (a tab or a
clicked word is shown, not written in), and each page remembers the last thing
typed on it for the visit (`public/js/lib/memory.js`). Every dictionary answer is kept for
the visit too (`getJson` in `public/js/lib/dom.js`), so a page coming back to its word shows it at
once, without asking again.

## Rules from the owner
- Each page opens on its tool, with a visible title; no landing heroes.
- No arrows on buttons, no eyebrow labels, no filler lines, no emoji, no middle
  dots, no two-word sentences, nothing in a card for the sake of it.
- Never `.focus()` a button. Only a text box may be focused, and only when
  typing is the next thing to do.

## Header, controls, footer
The header is Profe's: the name on the left in the heading style (Young Serif, 40px, sea), the pages on the right; on a phone the
pages take a row of their own (two even rows). No logo, no menu button. Buttons,
tabs and search bars share one height, 44px; a toolbar's tabs share its whole line
and its search bar runs the full width under them. Irregular forms are always
marked (no switch; see Tables). The footer: "canere by YC" on one side, credits on the other.

## The mark
The favicon is Canere's own drawing (public/favicon.svg): the C of the name, open to
the east, and a ship under sail coming out of it, in the two teals on a transparent
ground. Not traced from any stock logo.

## Buttons of text boxes
The button that belongs to a text box (search, decline) stands beside its box, a step
apart and the same height, and is in sentence case like every control ("Search", "Decline", "Translate").

## Translator
`/interpres`. The top is Profe's: the page's title, then two panes side by side (one under the other on a phone),
Latin on the left with its counter and the "Translate" button in its foot, English on the right in bold. Ctrl or Cmd
with Enter translates. Under them, each sentence: the student's own line as a small heading in ink (macrons as typed,
or the site's spelling when typed without), its English when there is more than one sentence, and a table of its
words (word, what it is, role, meaning), the same table as everywhere, stacked on a phone. The words keep their own
case and macrons. No disclaimer, no engine name: the table is the working.

## Word of the day
On the home page, under the Tiber's long picture (public/js/data/words-la.js,
lib/word-of-day.js), in two columns, the words centred against the picture: everything about the word in one, a picture
(Terentius Neo and his wife, a little wider than tall, its own size whatever the
column beside it holds) in the other. The word as a headword, then its meaning in
bold; then the famous line (bold), its English and its exact source (dim) close
together, 4px apart; then two buttons, "history" (filled, in the picture's colour), which shows one sentence on why the
line matters, and "dictionary", which opens the word there. Nothing else: no extra
sizes, no extra colours. One a day, changing at midnight in New
York. Only lines whose attribution is certain.
