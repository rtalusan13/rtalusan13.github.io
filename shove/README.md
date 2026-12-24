# Shove!

Digital poker chips for real-life card games. One screen at the table
(laptop, TV or a phone passed around): set up the players, bet turn by turn,
enter the cards at showdown, and Shove! pays the main pot and every side pot.

Live at `rtalusan13.github.io/shove/` once pushed. Plain HTML, CSS and
JavaScript: no build step, no server, nothing to install. The game saves in
the browser (localStorage, keys start with `shove:`).

## Run it locally

```
python3 dev/serve.py        (from the website folder)
```

then open <http://localhost:8000/shove/>.

## Tests

The rules are plain code with no screen attached, so they run in Node:

```
node --test shove/dev/tests/*.test.cjs
```

15 tests: card parsing, hand ranking (kickers, wheel, board plays), blinds and
action order (including heads-up), minimum raises, short all-ins that don't
reopen betting, side pots with several all-ins, uncalled bets, odd chips on
split pots, the button skipping busted and sitting-out players, the bank, and
a stress test that plays up to 30 random hands in each of 40 random games,
checking that chips are never created or lost. `dev/` is not published.

## Files

```
shove/
├── index.html          the page (scripts load in order; app.js last)
├── favicon.svg
├── css/shove.css       all styles, numbered sections
├── fonts/              Bungee + Rubik (SIL Open Font License, licenses beside them)
├── js/
│   ├── cards.js        cards as "Ah", "Td"; parse("ace of spades, Kd")
│   ├── evaluator.js    best five of up to seven cards; names ("Kings full of Sevens")
│   ├── engine.js       betting, pots, payouts, bank. Pure logic, tested
│   ├── util.js         element builder, icons, formatting
│   ├── avatars.js      the chip-buddy faces (moods: turn, folded, all-in, win)
│   ├── sound.js        synthesized effects (no audio files)
│   ├── fx.js           banners, flying chips, confetti, toasts
│   ├── store.js        saving and undo (last 40 changes)
│   ├── cardui.js       card faces, slots, the card picker
│   ├── lobby.js        title screen and table setup
│   ├── table.js        the table, the side rail, the bottom controls
│   ├── dialogs.js      showdown, standings, bank, menu, break, how-to
│   └── app.js          state, commit/undo, which screen to draw
└── dev/tests/          Node tests (not published)
```

## Rules it follows

No-Limit Hold'em. Heads-up, the button posts the small blind and acts first
before the flop. A short all-in big blind still makes the bet a full big blind.
A raise must be at least the last full raise. An all-in for less than a full
raise doesn't let players who already acted raise again. A bet nobody can
match comes back as "uncalled". Odd chips from a split go to the winner closest
to the left of the button.

Simplified on purpose: the button always moves to the next player dealt in (no
dead-button rule), chips are whole numbers, no straddles. "Fix a stack" counts
as a win or loss in the standings; a rebuy counts as money put in.

## Next

1. **Phones join the table.** Each player opens the site, types the table code,
   and bets from their own phone; the big screen shows the table, and the host
   keeps the controls. Needs a small real-time server: a Cloudflare Worker with
   one Durable Object per table (free plan). `engine.js` moves to the server
   unchanged so it's the single referee.
2. **Photo and voice card entry.** Both produce the same thing the card picker
   does (cards for a slot, with a confidence). Unsure reads go to that player
   to confirm; the host has the final say. `cards.parse()` already reads spoken
   forms like "ace of spades".
3. **C++ hand evaluator (WebAssembly).** `evaluator.best(cards)` is the cleanest
   piece to port: small, speed-sensitive, easy to check against the JavaScript
   version on every possible 7-card hand. Compile with Emscripten, keep the JS
   version as the fallback and the reference for tests.
