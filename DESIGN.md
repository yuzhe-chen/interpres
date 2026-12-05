# Canere design tokens

The stylesheet (`public/styles.css`) uses only these. Canere is Profe's Latin
sister: the same rules from the owner, its own look. Where Profe is round and
blue, Canere is the sea: teal, a Roman inscriptional face, and the voyage of the
Aeneid running through every page.

## Type
Two families: `--display` (Marcellus, a face cut from Roman inscriptions) for
headings, the wordmark and Latin words being shown, and `--sans` (Figtree) for
everything else. Three sizes only:

| Token | Size | Job |
|---|---|---|
| `--t-small` | 15px | interface text: buttons, the nav, labels, captions, the footer |
| `--t-body` | 17px | reading text, table cells, sub-headings |
| `--t-title` | 32 to 48px | page titles, headwords, a verb's or noun's name |

The wordmark keeps its own size. Text is never shrunk to fit. Headings and
button labels are lowercase (Latin words being taught keep their own case); no
letter-spacing on labels, no eyebrows.

## Colour
Three text colours and one accent, nothing else on a screen:

| Token | Value | Job |
|---|---|---|
| `--ink` | #1d3a40 | reading text (deep harbour) |
| `--dim` | #587378 | secondary text, labels |
| `--faint` | #93aaae | placeholders, credits, the quietest line |
| `--sea` | #0f7c80 | the accent: titles, links, the filled button, hover, the current page |
| `--sea-deep` | #0b5f62 | the filled button's hover |
| `--sea-wash` | #e3f3f2 | the selected tab, a highlighted row |
| `--line` | #d9e6e7 | every border and rule |
| `--shore` | #f2f7f7 | soft panels (table heads) |
| `--bg` | #ffffff | the page |

Hover turns anything clickable sea-coloured. White text sits only on the
filled sea button.

## Buttons and boxes
Two kinds of button: secondary (2px line, white) and primary (filled sea). One
border thickness: 2px. Flat: no shadows, no raised edges, no pressing down.

## Spacing
A 4px scale: `--sp-1` 4, `--sp-2` 8, `--sp-3` 12, `--sp-4` 16, `--sp-5` 24,
`--sp-6` 32, `--sp-7` 48. Hairlines are the only exception.

## Corners
`--r-sm` 10px (buttons, inputs, chips, tables) and `--r` 20px (photographs).
Circles use 50%.

## Pictures: the voyage
Each page is a stop on Aeneas's voyage, in the order he made it, with a
photograph of that place (`public/js/data/photos.js`):

| Page | Stop | Book |
|---|---|---|
| home | Troia | II |
| conjugations | Fretum Siculum | III |
| declensions | Carthago | IV |
| dictionary | Sicilia | V |
| grammar | Cumae | VI |
| stages | Tiberis | VIII |

The page's photograph stands beside its title, under it the place's Latin name
and its book, and the photographer's credit. The page's band is tinted with the
photograph's own mean colour. At the foot of every page, the whole voyage: the
six stops in a row along one line of sea, the current one marked, each a link to
its page. Photographs are shown as taken, no filter.

## Rules from the owner
- Each page opens on its tool, with a visible title; no landing heroes.
- No arrows on buttons, no eyebrow labels, no filler lines, no emoji, no middle
  dots, no two-word sentences, nothing in a card for the sake of it.
- Never `.focus()` a button. Only a text box may be focused, and only when
  typing is the next thing to do.
