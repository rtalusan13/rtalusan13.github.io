// =========================================================
// GAME ENGINE: one blackjack table, step by step
//
// Pure logic on a plain JSON object (saved, replayed and tested in Node).
// Each call does one real-world step, so the screen can animate it:
//
//   shuffle(st, cutAt?)   build a new shoe from the leftovers + discards; burn 1
//   placeBet(st, seat, n)
//   startRound(st)        take the bets, queue the deal
//   dealNext(st)          one card: first base -> third base, dealer up, again,
//                         dealer hole card (face down)
//   insure(st, seat, yes) when the dealer shows an ace (even money on a blackjack)
//   act(st, "H"|"S"|"D"|"P"|"R")   the hand whose turn it is
//   dealerStep(st)        flip the hole card, then draw to the rule
//   collect(st)           cards into the discard rack, third base first
//
// Phases: "shuffle" -> "bet" -> "deal" -> ("insurance") -> "play" -> "dealer"
//         -> "settled" -> collect -> "bet" (or "shuffle" after the cut card)
//
// The count: every card that is turned face up is recorded in st.seen (by
// rank bucket). The burn card and the dealer's hole card are not seen until
// they're shown. Counts for any system come from st.seen.
// =========================================================
(function (T) {
  "use strict";
  const need = (k, f) => T[k] || (typeof require !== "undefined" ? require(f) : null);
  const K = need("cards", "./cards.js");
  const R = need("rules", "./rules.js");
  const Sh = need("shoe", "./shoe.js");
  const RNG = need("rng", "./rng.js");
  const ST = need("strategy", "./strategy.js");

  const SEATS = 7;
  const emptySeen = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  function newGame({ rules = {}, seats = [], seed = null, bankroll = 5000 } = {}) {
    const st = {
      v: 1,
      rules: { ...R.DEFAULTS, ...rules },
      seed: seed || RNG.newSeed(),
      shoeNo: 0,
      shoe: null,
      discards: [],
      seen: emptySeen(),
      seenTotal: 0,
      seats: [],
      round: null,
      roundNo: 0,
      phase: "shuffle",
      lastRound: false,
      history: [],
    };
    for (let i = 0; i < SEATS; i++) {
      const s = seats[i] || { kind: "empty" };
      st.seats.push({ kind: s.kind || "empty", name: s.name || "", bankroll: s.bankroll != null ? s.bankroll : bankroll, start: s.bankroll != null ? s.bankroll : bankroll, bet: s.bet != null ? s.bet : st.rules.minBet, ins: null });
    }
    return st;
  }

  /* ---------- Shoe ---------- */

  function shuffle(st, cutAt = null) {
    if (st.round) throw new Error("Finish the round first");
    const rng = RNG.make(st.seed + ":" + (st.shoeNo + 1));
    const stack = st.shoe ? st.shoe.cards.slice(st.shoe.pos).concat(st.discards) : null;   // leftovers on top of the discards
    st.shoe = Sh.build(rng, stack, { decks: st.rules.decks, model: st.rules.shuffle, penetration: st.rules.penetration, cutAt });
    st.shoeNo++;
    st.discards = [];
    st.seen = emptySeen();
    st.seenTotal = 0;
    st.lastRound = false;
    const burn = st.shoe.cards[st.shoe.pos++];                // burned face down: never seen
    st.discards.unshift(burn);
    st.phase = "bet";
    return { burn };
  }

  function draw(st) {
    const s = st.shoe;
    if (s.pos >= s.cards.length) {
      // Almost never happens (half a deck sits behind the cut card). A dealer would
      // shuffle the discards and keep going, so we do the same.
      const rng = RNG.make(st.seed + ":" + st.shoeNo + ":extra" + s.cards.length);
      s.cards = s.cards.concat(Sh.casinoShuffle(st.discards, rng));
      st.discards = [];
      st.lastRound = true;
    }
    if (s.pos >= s.cutCard && !st.lastRound) st.lastRound = true;   // the cut card came out: last round
    return s.cards[s.pos++];
  }

  function expose(st, id) {
    st.seen[K.bucket(id)]++;
    st.seenTotal++;
  }

  /* ---------- Betting + dealing ---------- */

  const playing = s => s.kind !== "empty";

  function placeBet(st, seat, amount) {
    const s = st.seats[seat];
    const n = Math.round(Number(amount) || 0);
    if (n !== 0 && (n < st.rules.minBet || n > st.rules.maxBet)) throw new Error("Table limits are " + st.rules.minBet + " to " + st.rules.maxBet);
    s.bet = n;
    return st;
  }

  function startRound(st) {
    if (st.phase !== "bet") throw new Error(st.phase === "shuffle" ? "Shuffle first" : "A round is already running");
    const r = st.round = { no: ++st.roundNo, hands: [], dealer: { cards: [], holeUp: false }, queue: [], turn: -1, peeked: false, dealerBJ: false, insurance: {}, settled: false };
    st.seats.forEach((s, i) => {
      s.ins = null;
      if (!playing(s) || s.bet <= 0) return;
      if (s.bet > s.bankroll) return;                         // can't cover the bet: sits this one out
      s.bankroll -= s.bet;
      r.hands.push(newHand(i, s.bet));
    });
    if (!r.hands.length) { st.round = null; st.roundNo--; throw new Error("Nobody has a bet out"); }
    for (const pass of [0, 1]) {
      r.hands.forEach((_, h) => r.queue.push({ to: "hand", h }));
      r.queue.push({ to: "dealer", up: pass === 0 });
    }
    st.phase = "deal";
    return st;
  }

  function newHand(seat, bet) {
    return { seat, cards: [], bet, doubled: false, split: false, splitAces: false, done: false, surrendered: false, result: null, paid: 0, natural: false };
  }

  // Deal the next card of the opening deal. Returns { id, to, h, faceUp }.
  function dealNext(st) {
    const r = st.round;
    if (st.phase !== "deal" || !r.queue.length) throw new Error("Nothing to deal");
    const q = r.queue.shift();
    const id = draw(st);
    let ev;
    if (q.to === "hand") {
      r.hands[q.h].cards.push(id);
      expose(st, id);
      ev = { id, to: "hand", h: q.h, faceUp: true };
    } else {
      r.dealer.cards.push(id);
      if (q.up) expose(st, id);
      ev = { id, to: "dealer", faceUp: q.up };
    }
    if (!r.queue.length) afterDeal(st);
    return ev;
  }

  const upValue = st => K.value(st.round.dealer.cards[0]);

  function afterDeal(st) {
    const r = st.round;
    r.hands.forEach(h => { h.natural = R.isNatural(h.cards, false); });
    r.dealerBJ = R.isNatural(r.dealer.cards, false);
    if (upValue(st) === 11) { st.phase = "insurance"; return; }
    if (upValue(st) === 10) return peek(st);
    beginPlay(st);
  }

  // Who still has to answer the insurance question
  const insurancePending = st => st.round.hands.filter((h, i, all) => all.findIndex(x => x.seat === h.seat) === i).map(h => h.seat).filter(seat => st.round.insurance[seat] == null);

  function insure(st, seat, yes) {
    const r = st.round;
    if (st.phase !== "insurance") throw new Error("No insurance now");
    const hand = r.hands.find(h => h.seat === seat);
    if (!hand) throw new Error("No hand in that seat");
    let amt = 0;
    if (yes) {
      amt = hand.bet / 2;                                     // half the bet (a $25 bet insures for $12.50)
      if (amt > st.seats[seat].bankroll) throw new Error("Not enough chips for insurance");
      st.seats[seat].bankroll -= amt;
    }
    r.insurance[seat] = amt;
    st.seats[seat].ins = amt;
    if (!insurancePending(st).length) peek(st);
    return st;
  }

  // Dealer checks the hole card for blackjack (ace or ten up).
  function peek(st) {
    const r = st.round;
    r.peeked = true;
    for (const seat in r.insurance) {                          // insurance pays 2:1
      const amt = r.insurance[seat];
      if (amt && r.dealerBJ) st.seats[seat].bankroll += amt * 3;
    }
    if (r.dealerBJ) {
      r.dealer.holeUp = true;
      expose(st, r.dealer.cards[1]);
      r.hands.forEach(h => { h.done = true; });
      return settle(st);
    }
    beginPlay(st);
  }

  function beginPlay(st) {
    const r = st.round;
    r.hands.forEach(h => { if (h.natural) h.done = true; });
    st.phase = "play";
    r.turn = -1;
    return advance(st, []);
  }

  /* ---------- Playing hands ---------- */

  function current(st) {
    const r = st.round;
    return r && st.phase === "play" && r.turn >= 0 ? r.hands[r.turn] : null;
  }

  function legal(st) {
    const h = current(st);
    if (!h) return null;
    const r = st.round, rules = st.rules, bank = st.seats[h.seat].bankroll;
    const inf = R.info(h.cards);
    const handsInSeat = r.hands.filter(x => x.seat === h.seat).length;
    const two = h.cards.length === 2;
    const pv = R.pairValue(h.cards);
    return {
      hand: h,
      hit: !h.done && inf.total < 21 && !(h.splitAces && !rules.hitSplitAces),
      stand: !h.done,
      double: !h.done && two && bank >= h.bet && (!h.split || rules.das) && !h.splitAces,
      split: !h.done && two && pv > 0 && handsInSeat < rules.maxHands && bank >= h.bet && (!h.splitAces || rules.resplitAces),
      surrender: !h.done && two && !h.split && rules.surrender && handsInSeat === 1,
    };
  }

  // The player's move for the current hand. Returns the cards dealt as events.
  function act(st, action) {
    const L = legal(st);
    if (!L) throw new Error("No hand to play");
    const h = L.hand, r = st.round, seat = st.seats[h.seat];
    const events = [];
    const give = (hand, faceUp = true) => {
      const id = draw(st);
      hand.cards.push(id);
      expose(st, id);
      events.push({ id, to: "hand", h: r.hands.indexOf(hand), faceUp });
      return id;
    };
    if (action === "H") {
      if (!L.hit) throw new Error("Can't hit");
      give(h);
      const t = R.info(h.cards).total;
      if (t >= 21) h.done = true;
    } else if (action === "S") {
      h.done = true;
    } else if (action === "D") {
      if (!L.double) throw new Error("Can't double now");
      seat.bankroll -= h.bet;
      h.bet *= 2;
      h.doubled = true;
      give(h);
      h.done = true;
    } else if (action === "R") {
      if (!L.surrender) throw new Error("Can't surrender now");
      h.surrendered = true;
      h.done = true;
    } else if (action === "P") {
      if (!L.split) throw new Error("Can't split this");
      seat.bankroll -= h.bet;
      const aces = K.value(h.cards[0]) === 11;
      const h2 = newHand(h.seat, h.bet);
      h2.cards.push(h.cards.pop());
      h.split = h2.split = true;
      h.splitAces = h2.splitAces = aces;
      r.hands.splice(r.turn + 1, 0, h2);
      give(h);
      if (aces && !st.rules.hitSplitAces) {
        h.done = true;
        // the second ace gets its card right away too
        give(h2);
        h2.done = true;
      } else if (R.info(h.cards).total === 21) h.done = true;
    } else {
      throw new Error("Unknown move " + action);
    }
    if (h.done) advance(st, events);
    return events;
  }

  // Move to the next hand that needs a decision; split hands get their second card when their turn comes.
  function advance(st, events) {
    const r = st.round;
    for (let i = r.turn + 1; i < r.hands.length; i++) {
      const h = r.hands[i];
      if (h.done) continue;
      r.turn = i;
      if (h.cards.length === 1) {
        const id = draw(st);
        h.cards.push(id);
        expose(st, id);
        events.push({ id, to: "hand", h: i, faceUp: true });
        if (h.splitAces && !st.rules.hitSplitAces) { h.done = true; continue; }
      }
      if (R.info(h.cards).total === 21) { h.done = true; continue; }    // 21 stands automatically
      return events;
    }
    r.turn = -1;
    st.phase = "dealer";
    return events;
  }

  /* ---------- Dealer ---------- */

  const liveHands = st => st.round.hands.filter(h => !h.surrendered && !h.natural && !R.info(h.cards).bust);

  // One dealer step: flip the hole card, or draw one card. Returns an event, or null when done.
  function dealerStep(st) {
    if (st.phase !== "dealer") throw new Error("Not the dealer's turn");
    const r = st.round, d = r.dealer;
    if (!d.holeUp) {
      d.holeUp = true;
      expose(st, d.cards[1]);
      return { id: d.cards[1], to: "flip" };
    }
    if (liveHands(st).length && R.dealerHits(d.cards, st.rules)) {
      const id = draw(st);
      d.cards.push(id);
      expose(st, id);
      return { id, to: "dealer", faceUp: true };
    }
    settle(st);
    return null;
  }

  function settle(st) {
    const r = st.round;
    const d = R.info(r.dealer.cards);
    const dBJ = r.dealerBJ;
    for (const h of r.hands) {
      const p = R.info(h.cards);
      let paid = 0, result;
      if (h.surrendered) { paid = h.bet / 2; result = "surrender"; }
      else if (h.natural) {
        if (dBJ) { paid = h.bet; result = "push"; }
        else { paid = h.bet + h.bet * st.rules.bjPays; result = "blackjack"; }
      } else if (dBJ) { result = "lose"; }
      else if (p.bust) { result = "bust"; }
      else if (d.bust || p.total > d.total) { paid = h.bet * 2; result = "win"; }
      else if (p.total === d.total) { paid = h.bet; result = "push"; }
      else result = "lose";
      h.result = result;
      h.paid = paid;
      st.seats[h.seat].bankroll += paid;
    }
    r.settled = true;
    r.turn = -1;
    st.phase = "settled";
    // per-seat net for this round (bets, doubles, splits, insurance)
    const net = {};
    for (const h of r.hands) net[h.seat] = (net[h.seat] || 0) + h.paid - h.bet;
    for (const seat in r.insurance) net[seat] = (net[seat] || 0) + (r.insurance[seat] ? (r.dealerBJ ? r.insurance[seat] * 2 : -r.insurance[seat]) : 0);
    r.net = net;
    return st;
  }

  // Pick up: third base to first base, then the dealer's cards; the bundle goes on top of the discards.
  function collect(st) {
    const r = st.round;
    if (!r || !r.settled) throw new Error("Settle the round first");
    const order = r.hands.slice().sort((a, b) => b.seat - a.seat);
    let bundle = [];
    for (const h of order) bundle = h.cards.concat(bundle);
    bundle = r.dealer.cards.concat(bundle);
    st.discards = bundle.concat(st.discards);
    st.history.push({ no: r.no, net: r.net, shoe: st.shoeNo });
    if (st.history.length > 500) st.history.shift();
    st.round = null;
    st.phase = st.lastRound ? "shuffle" : "bet";
    return { cards: bundle };
  }

  /* ---------- Counting views ---------- */

  function cardsLeft(st) {
    if (!st.shoe) return 0;
    let n = st.shoe.cards.length - st.shoe.pos;
    if (st.round && st.round.dealer.cards.length > 1 && !st.round.dealer.holeUp) n++;    // hole card isn't seen yet
    return n;
  }

  function count(st, system = "hilo") {
    const left = cardsLeft(st);
    const decksLeft = left / 52;
    const rc = K.runningCount(system, st.seen, st.rules.decks);
    const balanced = K.SYSTEMS[system].balanced;
    return { rc, tc: balanced && decksLeft > 0 ? rc / decksLeft : null, decksLeft, cardsLeft: left, seen: st.seenTotal, trayDecks: st.discards.length / 52 };
  }

  // What a basic-strategy player does (the bots).
  function botMove(st) {
    const L = legal(st);
    if (!L) return null;
    return ST.basic(L.hand.cards, st.round.dealer.cards[0], st.rules, { double: L.double, split: L.split, surrender: L.surrender });
  }

  // Every card is somewhere: shoe (unplayed), on the table, or in the discards.
  function cardTotal(st) {
    let n = st.shoe ? st.shoe.cards.length - st.shoe.pos : 0;
    n += st.discards.length;
    if (st.round) { n += st.round.dealer.cards.length; for (const h of st.round.hands) n += h.cards.length; }
    return n;
  }

  const api = { SEATS, newGame, shuffle, placeBet, startRound, dealNext, insure, insurancePending, current, legal, act, dealerStep, collect, count, cardsLeft, botMove, cardTotal, liveHands };
  T.game = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.TC = window.TC || {}) : (globalThis.TC = globalThis.TC || {}));
