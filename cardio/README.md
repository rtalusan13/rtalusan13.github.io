# CARDio

Game night on one screen: real cards, digital chips. Live at `rtalusan13.github.io/cardio/`
(old `/shove/` links redirect here).

- **Shove!** (poker, Texas Hold'em): blinds, bets, side pots, showdowns scored automatically, sealed (secret) hole cards, a private second window for TV setups, and win chances when everyone's all in.
- **TwoOne** (blackjack): bets and payouts for a home game with one fixed dealer or a rotating bank, real cards (tap how each hand ended) or virtual cards (a real six-deck shoe dealt on screen), and tips everywhere for people new to blackjack.

Players are shared: set them up in either game and they carry over. "Who's up tonight" adds each player's poker and blackjack results.

## Secret cards and a TV

If the TV mirrors the screen, it shows exactly what the laptop shows, and no web page can hide part of a mirrored screen. So Shove! never draws sealed cards at all:

- **One screen (mirrored, AirPlay, HDMI duplicate, SharePlay):** tap the lock, pick your name, type your two cards blind (keys are read directly, no text field, so autocorrect and predictions have nothing to show), then type them again to confirm. The TV only sees that a hand was sealed.
- **Two screens:** extend the display instead of mirroring (Mac: Displays → extended or "Use As Separate Display"; Windows: Win+P → Extend), or cast just one tab / share just one window. Put the table window on the TV and open Menu → "Open a private window" on the laptop. Both windows share the saved game through `localStorage` events, so they stay in step.

At showdown, sealed hands score themselves. Only winners are turned over (losers are mucked and deleted), unless the table switches to showing every hand.

## TwoOne money rules

The banker covers every bet: a player's win comes out of the banker's stack, a loss goes into it, so chips always balance. With "the house" banking, nobody covers it. Rotating deal: the bank passes left every N rounds and/or to a player who hits a blackjack. Blackjack pays 3:2 (or 6:5), insurance 2:1, surrender returns half; split and doubled hands are paid per hand.

Virtual cards use TRUECOUNT's engine (`js/tc/`, copied from `../truecount/js/`; keep them in sync): casino hand shuffle, cut card, burn, real deal order, dealer peek.

## Checks

```
node --test cardio/dev/tests/*.test.cjs
```

23 tests: the card parser, hand evaluator, betting engine, side pots, sealed hands, win-chance math, and TwoOne (banker balance, doubles/splits/surrender/insurance, dealer blackjack, limits, rotation, and 400 virtual rounds checked against the shoe engine's own payouts).

## Files

```
index.html, css/cardio.css, favicon.svg, fonts/ (Bungee, Rubik: SIL Open Font License)
js/cards.js js/evaluator.js js/engine.js   poker rules
js/bj.js                                   blackjack money
js/tc/                                     blackjack shoe + dealing (from TRUECOUNT)
js/util.js js/avatars.js js/sound.js js/fx.js js/store.js js/night.js   helpers, saving, the shared roster
js/cardui.js js/lobby.js js/table.js js/dialogs.js js/secret.js         Shove!
js/home.js                                 CARDio home + game switch
js/twoone.js                               TwoOne
js/app.js                                  routing (#poker, #blackjack, #private)
```

Saved in `localStorage`: `shove:v1:*` (poker, unchanged from Shove!), `twoone:v1:*` (blackjack), `cardio:v1:*` (roster, preferences).
