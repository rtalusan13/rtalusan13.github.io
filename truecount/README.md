# TRUECOUNT

A blackjack card-counting trainer, seen from the player's chair. Live at
`rtalusan13.github.io/truecount/`.

## What it does

- **First-person table.** The table is a tipped CSS 3D plane, so the dealer is far away and your cards are close. Pick any of the 7 seats and the table turns so you face the dealer from there.
- **You vs the dealer, or a full table.** Fill seats with bots (perfect basic strategy, flat bets) or guests (real people taking turns on one screen). More players means more cards per round to count.
- **Dealt like a real shoe.** See below.
- **Coach.** Every decision is graded against basic strategy for the table's rules plus the Illustrious 18 and Fab 4 index plays, using the exact Hi-Lo true count. Bets are checked against a 1 to 8 ramp, insurance against the +3 index.
- **Count checks.** The game stops (end of shoe, every 5 or 10 rounds, or at random) and asks for the running count, then the true count.
- **The Book.** Strategy charts generated from the current rules, the index plays, a counting guide, how the deal is simulated, and hand signals.
- **Drills.** Single-deck countdown, true-count conversion, strategy flash with index plays.
- **Lite graphics.** A toggle (lobby, or Settings → Training) that draws the same first-person table with no CSS 3D, glows, blur or looping animation: every card, seat and billboard is projected in JavaScript and placed with a flat 2D matrix. Auto picks Lite when the browser has no graphics acceleration, and the first deal offers it if the frame rate drops below about 25.
- Five count systems (Hi-Lo, KO, Hi-Opt I, Omega II, Zen), rules for 4/6/8 decks, H17/S17, DAS, late surrender, 3:2 or 6:5, penetration, and a casino or machine shuffle.

## How the deal is simulated

1. A new shoe is N decks in new-deck order, washed (a full random mix).
2. Every later shoe is shuffled from the physical order: the leftover cards on top of the discards, in pickup order.
3. Casino hand shuffle: split the stack, then repeatedly take half-deck grabs from each half, riffle, strip, riffle, and stack. Riffles use the Gilbert-Shannon-Reeds model. Like a real hand shuffle, this leaves large-scale order behind (rank correlation about ±0.45 with the previous order, against about 0 for a perfect shuffle).
4. You cut anywhere from 20% to 80% deep. The cut card goes in at the penetration ± 6 cards. One card is burned face down.
5. Deal: first base to third base, dealer up card, second round, dealer hole card face down. Ace up: insurance / even money. Ace or ten up: the dealer peeks.
6. Players act first base to third. Split hands get their second card when their turn comes. Split aces get one card each.
7. The dealer always turns the hole card and draws to the rule.
8. Pickup is third base to first, then the dealer's hand, onto the discards. When the cut card comes out, the round finishes, then the shoe is shuffled.

Every shuffle is seeded (sfc32 PRNG), so a shoe can be replayed exactly.

## Checks

```
node --test truecount/dev/tests/*.test.cjs
```

18 tests cover shuffles (no lost cards, uniformity, mixing), the cut card, deal order, peek and insurance, H17/S17, splits and doubles, surrender, 3:2 and 6:5, basic strategy cells that change with the rules, index plays, and 3,000 fuzzed rounds checking that no card is lost, the count adds up and the money adds up.

A 6 million round simulation of basic strategy at the default rules (6 decks, H17, DAS, late surrender, 3:2) loses 0.53% ± 0.09%, in line with published figures for those rules.

`dev/scene.html` renders a table mid-round for tuning the 3D layout (`?full=1&me=0&acts=3&tilt=low`).

## Files

```
index.html
css/truecount.css
js/rng.js        seeded PRNG
js/cards.js      cards, count systems
js/shoe.js       wash, riffle, strip, casino shuffle, cut, cut card
js/rules.js      hand values, table rules
js/strategy.js   basic strategy, index plays
js/game.js       the step-by-step table engine (Node-testable)
js/scene.js      the first-person 3D table
js/coach.js      grading, count checks, the shuffle and cut
js/table.js      runs a round at dealer speed, controls
js/book.js       the Book
js/drills.js     drills
js/app.js        lobby, dialogs, settings
fonts/           Orbitron, Exo 2 (SIL Open Font License)
```

No build step and no dependencies. Plain scripts share one `TC` namespace (the deploy adds cache-busting to script tags, which ES module imports wouldn't get). Everything is saved in `localStorage` under `truecount:`.

## Possible next steps

The engine is small enough that JavaScript is fast (6 million rounds in 16 seconds). If heavier simulation gets added (index generation, risk of ruin, shuffle-tracking analysis), that part could move to C++ compiled to WebAssembly and still run on GitHub Pages.
