# QuizDeck file format (study-deck, version 1)

QuizDeck (`study/index.html`) turns a deck file into flashcards, learn, test
and match. This file is the exact specification. Give it, or just the prompt
at the bottom, to a chatbot along with your notes and it will produce a file
the page can import.

The page accepts two kinds of file:

1. **JSON deck** (`.json`): the full format, described first. Use this one.
2. **Tab-separated list** (`.tsv` or `.txt`): a quick format with one card per line.

A machine-checkable version of the JSON rules is in `study/deck.schema.json`
(JSON Schema, draft 2020-12).

---

## 1. JSON deck

### Complete example

```json
{
  "format": "study-deck",
  "version": 1,
  "id": "ece342-final-unit4",
  "title": "ECE 342 Final: Unit 4, MOSFET amplifiers",
  "description": "Small-signal models and single-stage amplifiers.",
  "settings": { "math": true },
  "cards": [
    {
      "id": "cs-gain",
      "front": "Common-source amplifier voltage gain",
      "back": "$A_v = -g_m (R_D \\parallel r_o)$",
      "tags": ["Unit 4", "Amplifiers"],
      "hint": "Transconductance times the total resistance at the drain"
    },
    {
      "id": "sat-condition",
      "front": "NMOS saturation conditions",
      "back": "- $V_{GS} > V_t$\n- $V_{DS} \\ge V_{GS} - V_t$",
      "tags": ["Unit 4", "MOSFETs"]
    }
  ]
}
```

### Top-level fields

| Field | Required | Type | Rules |
|---|---|---|---|
| `format` | yes | string | Always exactly `"study-deck"`. |
| `version` | yes | number | Always exactly `1`. |
| `id` | yes | string | Lowercase letters, digits and single hyphens, up to 64 characters, for example `"ece342-final-unit4"`. Unique per deck. Importing a file whose `id` matches a deck you already have **updates** that deck and keeps your progress. |
| `title` | yes | string | 1 to 120 characters. Shown in the deck list. |
| `description` | no | string | Up to 500 characters. |
| `settings` | no | object | Only one setting so far: `"math"` (`true` or `false`, default `false`). See section 3. |
| `cards` | yes | array | 1 to 2000 card objects, in the order you want to study them. |
| `removed` | no | array | **Written by the study page** when you export: cards you deleted on the page, each with its `id`, `front`, `back` (and `tags`, `hint`), an optional `reason` and the date in `removed`. Importing the file keeps those cards out of the deck. A chatbot updating the deck must copy this list unchanged and never add those cards back. |
| `progress` | no | object | **Written only by the study page** when you export. Never write it by hand or with a chatbot. |

No other top-level fields are allowed.

### Card fields

| Field | Required | Type | Rules |
|---|---|---|---|
| `id` | yes | string | Letters, digits, `-` and `_`, up to 64 characters, unique within the deck, for example `"cs-gain"`. Progress is saved per card `id`, so **never change or reuse an id** once you have studied the deck. A new card gets a new id. |
| `front` | yes | string | The term or question. 1 to 2000 characters. |
| `back` | yes | string | The definition or answer. 1 to 2000 characters. Keep it under about 200 characters when you can: long answers get tiny text in the match game. |
| `tags` | no | array of strings | Up to 10 topics, each 1 to 40 characters, for example `["Unit 4", "Amplifiers"]`. The page lets you study one tag at a time, so use the same spelling every time. |
| `hint` | no | string | Up to 300 characters, shown only when you ask for it. |

No other card fields are allowed.

## 2. Text inside `front`, `back` and `hint`

Text is plain text with a few extras. HTML is **not** allowed; it shows up as
literal characters.

| Write | You get |
|---|---|
| `\n` inside the JSON string | a line break |
| a line that starts with `- ` | a bullet point |
| `**words**` | **bold** |
| `*words*` | *italic* |
| a pair of backticks around words | `code` font |
| `![description](images/bode.png)` | an image (see section 4) |

## 3. Math (`"settings": { "math": true }`)

With math turned on, LaTeX between dollar signs is typeset:

* `$...$` for math inside a sentence, for example `$g_m = 2I_D / V_{OV}$`
* `$$...$$` for a formula on its own line

**Backslashes must be doubled inside JSON strings.** Write `"$\\frac{a}{b}$"`,
not `"$\frac{a}{b}$"`. A single backslash is a JSON escape: `\f`, `\b`, `\n`,
`\r` and `\t` silently turn into control characters, so `\frac` loses its
backslash and `\theta` becomes a tab. (The page repairs the common cases
on import and tells you, but a correct file is better.)

With math off, dollar signs are ordinary text, so prices like $5 are safe.

## 4. Images

Put an image anywhere in `front`, `back` or `hint` with Markdown image syntax:

```text
![Bode plot of the amplifier](images/amp-bode.png)
![Op-amp symbol](https://example.com/opamp.svg)
```

* The part in square brackets describes the image; it shows if the image
  can't load.
* The part in parentheses is either a **path** to an image file you import
  with the deck, written relative to the deck file (for example
  `images/amp-bode.png` when the images sit in an `images` folder next to the
  deck), or a full **web address** starting with `https://`.
* File types: `.png`, `.jpg`/`.jpeg`, `.gif`, `.webp`, `.svg`, `.avif`, `.bmp`.
  Keep each file under 8 MB (under 1 MB is plenty for a diagram).
* Put the image on its own line with `\n` after it when the card also has text.
* Images get a white background, so black-on-transparent diagrams stay readable
  in the dark theme.

**Importing image files.** Select the deck file and its images together, use
**Import a folder** on the folder that holds both, or drop the folder onto the
page. Images are matched to the paths in the deck (or by file name), stored in
the browser with the deck, and the page lists any image that is still missing.
You can drop missing images on the page later. Web-address images aren't
stored; they load from the web each time.

## 5. Writing good cards

* One fact per card. Split a list of five things into five cards, or keep it as
  one card with five bullets only if you must recall them together.
* Every `front` should be unique, and every `back` should be unique. The match
  game skips cards whose text repeats another card's.
* Put the cue on the front and the answer on the back. Don't repeat the answer
  inside the question.
* Tag every card with its unit or lecture, so you can study one part of the
  exam at a time.
* Prefer short answers (under about 200 characters). Put long explanations in
  a second card or in the hint.

## 6. Tab-separated list (quick format)

One card per line: front, a **Tab** character, back, and optionally another Tab
and tags separated by commas.

```text
# title: Digital logic basics
# id: digital-logic-basics
# math: false
De Morgan's law (AND form)	NOT(A AND B) = (NOT A) OR (NOT B)	Boolean algebra
Half adder outputs	Sum = A XOR B\nCarry = A AND B	Adders
```

* Lines starting with `#` are comments, except the optional `# title:`,
  `# id:`, `# description:` and `# math:` lines at the top.
* `\n` (backslash and n) makes a line break.
* Card ids are made automatically from the front text, so progress is kept as
  long as you don't edit a card's front.
* Spreadsheet apps and Quizlet's export ("between term and definition: Tab")
  produce this format.

## 7. Updating a deck later

Import the new file. When its `id` matches a deck you already have, the page
replaces the cards and keeps progress for every card id that still exists, then
tells you how many cards were added and removed. So when a chatbot extends your
deck, ask it to **keep every existing card id** and add new ids for new cards.

Changes you made on the page survive the import: cards you deleted stay
deleted, your edits are kept unless the new file changed the same card, and
cards you added stay. Give the chatbot an **exported** copy of the deck, so it
starts from your edits and sees the `removed` list.

## 8. What the page saves

Progress (mastery levels, how often you saw each card, test results, study
sessions and your best match time) is saved in your browser, on that device
only. Imported image files are saved there too. Decks loaded with **Load
example decks** are the exception: they are never saved, and they disappear
with their progress when you close the tab.

* **Export** (below each deck) downloads the deck file with a `progress`
  section added. Import that file on another device or browser to carry your
  progress over; if the same card was studied in both places, the more recent
  result wins. Image files are not inside the export, so keep your images
  folder next to it.
* **Automatic backup** (below each deck): in Chrome or Edge, link a file once
  and every change is saved into it. In Safari and Firefox, tick "Download a
  backup after each session" instead.
* Safari deletes a site's saved data when you go 7 days of browsing without
  opening it, so keep a backup if you might take a break.

---

## Prompt for a chatbot

Copy everything inside the box below (the study page's "Copy chatbot prompt"
button does this), then paste your notes or slides underneath it.

<!-- prompt:start -->
```text
You are making flashcards for my exam. Turn the course material I paste below
into ONE deck file for my study page. Reply with only the JSON, inside a
single JSON code block, with nothing after it.

EXACT FORMAT (study-deck, version 1):
{
  "format": "study-deck",
  "version": 1,
  "id": "short-lowercase-id-with-hyphens",
  "title": "Course: topic",
  "description": "One sentence about what the deck covers.",
  "settings": { "math": true },
  "cards": [
    {
      "id": "short-unique-card-id",
      "front": "Term or question",
      "back": "Definition or answer",
      "tags": ["Unit name"],
      "hint": "Optional hint"
    }
  ]
}

RULES
1. Valid JSON only: double quotes, no comments, no trailing commas.
2. Allowed top-level fields: format, version, id, title, description, settings,
   cards, removed. Allowed card fields: id, front, back, tags, hint. Nothing
   else, and never a "progress" field. "removed" only appears in a deck I give
   you: copy it unchanged, and never add any of the cards listed in it back.
3. "id" (deck): lowercase letters, digits and single hyphens, max 64 chars.
4. Card "id": letters, digits, "-" or "_", max 64 chars, unique in the deck,
   and descriptive (for example "cs-gain", not "1"). If I give you an existing
   deck to extend, keep every existing card id exactly as it is.
5. "front" is the term or question; "back" is the answer. One fact per card.
   Every front and every back must be unique. Keep backs under about 200
   characters; split longer content into more cards.
6. "tags": the unit, chapter or lecture each card comes from, spelled the same
   way every time. Use them on every card.
7. "hint": optional, only when a nudge helps; never the answer itself.
8. Formatting inside text: \n for a line break, lines starting with "- " for
   bullets, **bold**, *italic*, `code`. No HTML.
   Images: only if I give you image file names or https:// links. Write them
   as ![short description](images/file-name.png) using exactly the paths or
   links I give, on their own line. Never invent image files or links.
9. Math: set "settings": {"math": true} if any card has formulas, and write
   LaTeX between $...$ (inline) or $$...$$ (display). Inside JSON strings every
   LaTeX backslash MUST be doubled: "$\\frac{1}{2}$", "$\\theta$", "$\\Omega$".
   If there is no math, set "math": false and use $ freely.
10. Cover every concept, definition, formula and key relationship in the
    material. Do not invent facts that are not in the material or standard for
    the course.

MY COURSE MATERIAL (paste below this line):
```
<!-- prompt:end -->
