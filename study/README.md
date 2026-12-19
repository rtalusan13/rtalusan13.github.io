# QuizDeck

QuizDeck is a private study tool by Raphael Talusan that lives inside the
website at **/study/**: flashcards, learn, test and match, built from deck
files you make with a chatbot. It has three pages, linked from its own nav bar:

| Page | File | What's on it |
|---|---|---|
| Decks | `index.html` | Import decks, your deck list, and the four study modes |
| Guide | `guide.html` | How to use it, with small animated demos |
| About | `about.html` | Why it exists, how to cite it, source code, your other work |

Nothing on the portfolio links to QuizDeck and search engines are told not to
list it. Everything you import and all your progress stay in your browser;
nothing is uploaded.

## Quick start

- [ ] In Terminal, go to the website folder and start the preview server:
      `cd ~/website && python3 dev/serve.py` (or double-click `dev/preview.command`).
- [ ] Open http://localhost:8000/study/ (on the live site:
      https://rtalusan13.github.io/study/ once you push).
- [ ] Click **Load example decks**, open one, and try Flashcards, Learn, Test and Match.
      Examples are never saved: they last while the tab is open (moving between
      QuizDeck's pages is fine) and disappear, with their progress, when you close it.
- [ ] Skim the **Guide** (top of the page) once; it covers everything below in a shorter form.
- [ ] Under each deck, turn on a backup (see "Keeping your progress safe").

## Making a deck for an exam

- [ ] Click **Copy chatbot prompt** on the Decks page or the Guide. (The same
      prompt is at the bottom of `FORMAT.md`.)
- [ ] Paste it into a chatbot, then paste your notes or slides underneath.
      One unit or lecture per deck (about 30 to 80 cards) gives the best cards.
- [ ] Save the chatbot's reply as a `.json` file in `study/my-decks/`, named
      after the unit, for example `ece342-unit4.json`. You can save the whole
      reply: QuizDeck finds the deck inside it. Or skip the file and use
      **Paste a deck**.
- [ ] Click **Import a deck** (or drag the file onto the page) and glance at
      the small notice in the corner:
  - **Green dot:** imported.
  - **Yellow dot:** imported, with notes on what was repaired (extra commas,
    LaTeX backslashes) or worth fixing. Click "notes" to read them.
  - **Red dot:** not imported. It gives the line and column of the problem;
    ask the chatbot to fix that spot, or fix it yourself.
- [ ] Spot-check a few cards against your notes. A chatbot can be confidently wrong.

**Images (optional).** Put image files in an `images` folder next to the deck
and refer to them in the cards as `![description](images/file.png)`; a full
https:// link works too. Import the folder that holds both (**Import a
folder**, or drag it onto the page). If images are missing, the deck shows
which ones; drop them on the page to add them.

**Adding cards later.** Give the chatbot your current deck file (Export it
first, so it includes your edits and the cards you deleted) and the new
material, and tell it to keep every existing card id. Import the new file: the
page updates the deck, keeps your progress, and tells you how many cards were
added or removed. Your changes on the page survive the import (see "Editing
cards").

## Editing cards

Click a deck's title (or the **Terms** tab on any study screen) to open its
deck page: every card in one list.

- [ ] **Search:** type in the box (press `/` to jump there). It looks through
      fronts, backs, hints and topics, ignores case and accents, and every word
      you type must appear. **Topic** and **Cards** narrow it further, and
      **Study these** starts Flashcards or Learn on just the cards it found.
- [ ] **Edit:** fix a front, back, hint or topics. "Preview and formatting"
      shows how the card will look, math included. `Ctrl`/`⌘` + `Enter` saves,
      `Esc` cancels. Progress stays with the card.
- [ ] **Edit while studying:** in Flashcards or Learn, press `E` (or click
      **Edit this card**) to fix the card in front of you without leaving.
- [ ] **Add card:** adds a card at the end of the deck (with the topic you have
      picked, if any).
- [ ] **Delete:** asks for an optional reason (one click for the common ones:
      wrong, duplicate, not on the exam, too easy). The card moves to **Deleted
      cards** at the bottom of the deck page, where **Restore** puts it back
      with its progress.

What happens when you import the deck file again after changing it here:

| You did this on the page | The file you import | Result |
|---|---|---|
| Deleted a card | still has it | It stays deleted (the notice says so). |
| Edited a card | still has the old text | Your edit is kept. |
| Edited a card | changed that card too | The file's version wins (the notice names it). |
| Added a card | doesn't have it | Your card is kept. |

**Export** (and the automatic backup file) includes your edits, the cards you
added, and the deleted cards with their reasons in a `"removed"` list, so a
chatbot updating the deck knows not to add them back.

## Studying

| Mode | What it does | Keys |
|---|---|---|
| Flashcards | Click or press Space to flip. Rating 1 Learning, 2 Familiar or 3 Mastered is optional and moves on. The summary offers to review what you didn't know. | Space, arrows, 1 2 3, H hint, E edit, F finish |
| Learn | Cards you rate Learning come back after 2 others, Familiar after 5, until every card is Mastered. | same |
| Test | Multiple choice from your own cards. A wrong answer marks the card Learning. Misses go straight to Learn. | 1 to 4, 0 don't know, Enter next |
| Match | 6 terms and 6 definitions against the clock; each wrong pair adds 1 s. Best time is saved. | click or tap |

- [ ] Use **Topic** to study one unit at a time (the tags on each card).
- [ ] Use **Cards: Not mastered yet** once you've been through a deck once.
- [ ] A good loop for each unit: Flashcards once, then Learn on "Not mastered
      yet", then a Test, then Learn on the misses.
- [ ] On a phone, the menus fold behind **Options**, and you swipe the card left or right.

## Keeping your progress safe

Progress lives in the browser you study in. Safari deletes a site's saved data
after 7 days of browsing without visiting it, and other browsers can clear it
too, so keep a copy:

- [ ] **Chrome or Edge:** under a deck, click **Save progress to a file
      automatically** and pick a file (for example in `study/my-decks/`).
      Every change is saved into it. After you reopen the browser, click
      **Resume** once to let it keep writing.
- [ ] **Safari or Firefox:** tick **Download a backup after each session**. A
      fresh copy lands in Downloads when you finish a session (Safari numbers
      repeats, so clear old ones now and then).
- [ ] **Anywhere:** **Export** downloads the deck with your progress. Import
      that file on another computer or browser to pick up where you left off.
      Image files aren't inside it, so copy the images folder along with it.

## Publishing the page

- [ ] Commit and push the `study` folder: `git add study && git commit -m "Study page" && git push`.
- [ ] Your own decks in `study/my-decks/` stay on your computer: that folder is
      ignored by git (see `study/.gitignore`), so they never reach the public
      repository or the live site. Keep exam decks there, not anywhere else in
      the website folder.
- [ ] The live page starts empty for everyone; it only shows what you import
      in that browser.

## Where things are

```text
study/
├── index.html            the Decks page and study modes; loads the js files in order
├── guide.html            the Guide page (plain HTML)
├── about.html            the About page: blurb, citation, links (plain HTML)
├── README.md             this file (not published)
├── FORMAT.md             the exact deck file format + the chatbot prompt
├── deck.schema.json      the same format as a JSON Schema, for validators
├── css/
│   ├── base.css          shared by all pages: colors, buttons, nav bar, notices, animations
│   ├── app.css           the Decks page and the study modes
│   └── pages.css         the Guide and About pages, including the little demos
├── js/
│   ├── settings.js       names, links and numbers you might want to change
│   ├── shell.js          nav bar, footer, notices, copy buttons (every page)
│   ├── core.js           helpers; saving decks (localStorage) and images (IndexedDB)
│   ├── images.js         images in cards: importing, storing, showing
│   ├── text.js           card formatting: bold, bullets, code, images, math
│   ├── decks.js          reading deck files (and repairing them), import, export
│   ├── backup.js         automatic backups
│   ├── ui.js             pieces the study screens share (filters, mode tabs)
│   ├── edit.js           editing, adding, deleting and restoring cards; the card form
│   ├── library.js        the deck list and importing
│   ├── deck.js           the deck page: every card, search, edit, Deleted cards
│   ├── cards.js          Flashcards and Learn
│   ├── test.js           Test
│   ├── match.js          Match
│   └── app.js            picks the screen from the address; loads last
├── examples/             everything sample (loaded by "Load example decks")
│   ├── example-electronic-circuits.json   math, tags, hints and an image
│   ├── example-digital-logic.tsv          the quick tab-separated format
│   ├── example-geol107-exam3.json         a full course deck: GEOL 107 Exam 3, 316 cards
│   ├── images/                            the example deck's image
│   └── import-checks/                     files that show what import does
│       ├── chatbot-reply.txt              a messy chatbot reply: imports with repairs
│       ├── broken-missing-comma.json      fails, pointing at line 8, column 5
│       └── image-deck/                    import the folder: deck + local images
└── my-decks/             your own decks and images (private, ignored by git)
```

Every file in `js/` shares its functions through one object, `window.Study`,
so the order of the script tags matters: a file can use anything from the files
above it. To poke at the page, open the browser console and try
`Study.richHTML("**bold** and $x^2$", true)` or `Study.deckIds()`.

**Common changes**

- [ ] Rating names, how soon Learn repeats a card, test choices, match size and
      penalty: `js/settings.js`.
- [ ] Your name, portfolio link, the image beside your name and the repo link
      (nav bar and footer): `BRAND` in `js/settings.js`.
- [ ] The About page (why you made it, citation, links to your other work):
      edit `about.html` directly. To add a project, copy one of the
      `<a class="work">` blocks.
- [ ] The Guide's text: `guide.html`.
- [ ] Colors: the variables at the top of `css/base.css` (`--accent`,
      `--accent-2` and `--grad` are the blue-violet brand colors).
- [ ] Deck file rules: change `FORMAT.md`, `deck.schema.json` and
      `normalize()` in `js/decks.js` together, so the chatbot, the schema and
      the page agree.
- [ ] After editing, refresh the page. The preview server always sends the
      newest files; on the live site, the deploy tags each file with a version
      so browsers fetch the new ones.

## Troubleshooting

- **Formulas show as plain `$...$` text:** the math library loads from the
  internet (cdn.jsdelivr.net); check the connection and refresh.
- **"Image not imported yet":** import the image files, or the folder that
  holds the deck and its images.
- **"Load example decks" fails:** open the page through the preview server or
  the live site, not by double-clicking `index.html`.
- **A deck shows the wrong cards after a chatbot rewrite:** card ids changed.
  Ask the chatbot to keep the old ids, then import again.
- **Storage is full:** export your decks, remove ones you're done with, and
  keep images under about 1 MB each.
