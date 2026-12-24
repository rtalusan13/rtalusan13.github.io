// Run:  node --test truecount/dev/tests/*.test.cjs
// Cards, shuffles, the deal, table rules, payouts, basic strategy and index plays.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../../js/cards.js");
const RNG = require("../../js/rng.js");
const Sh = require("../../js/shoe.js");
const R = require("../../js/rules.js");
const S = require("../../js/strategy.js");
const G = require("../../js/game.js");

// "As" -> a card id; copies of the same card come from different decks.
const used = new Map();
function id(code) {
  const r = K.RANKS.indexOf(code[0].toUpperCase() === "1" ? "T" : code[0].toUpperCase());
  const s = K.SUITS.indexOf(code[code.length - 1].toLowerCase());
  const n = used.get(code) || 0;
  used.set(code, n + 1);
  return n * 52 + s * 13 + r;
}
const ids = str => str.split(" ").map(id);

// A game whose shoe is exactly these cards (top first), already burned.
function rigged(order, seats, rules = {}) {
  const st = G.newGame({ rules: { decks: 6, ...rules }, seats, seed: "TEST" });
  const cards = ids(order);
  const rest = Sh.freshStack(6).filter(c => !cards.includes(c));
  st.shoe = { cards: cards.concat(rest), pos: 0, cutCard: 280, playerCut: 100, model: "test", seed: "TEST" };
  st.phase = "bet";
  return st;
}
const me = (bet = 100) => ({ kind: "me", name: "Me", bet });
const bot = (bet = 25) => ({ kind: "bot", name: "Bot", bet });
const dealAll = st => { while (st.phase === "deal") G.dealNext(st); };

/* ---------- cards + counting ---------- */

test("cards: values, buckets, new deck order", () => {
  assert.equal(K.value(id("As")), 11);
  assert.equal(K.value(id("Kh")), 10);
  assert.equal(K.value(id("7d")), 7);
  const d = K.newDeckOrder(0);
  assert.equal(new Set(d).size, 52);
  assert.equal(K.rank(d[0]) + K.suit(d[0]), "As");
  assert.equal(K.rank(d[51]) + K.suit(d[51]), "Ah");
});

test("counting: balanced systems end a full shoe at zero; KO ends at +4", () => {
  const seen = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const c of Sh.freshStack(6)) seen[K.bucket(c)]++;
  for (const sys of ["hilo", "hiopt1", "omega2", "zen"]) assert.equal(K.runningCount(sys, seen, 6), 0, sys);
  assert.equal(K.runningCount("ko", seen, 6), 4);
  assert.equal(K.irc("ko", 6), -20);
});

/* ---------- shuffles ---------- */

const sorted = a => a.slice().sort((x, y) => x - y);

test("every shuffle keeps exactly the same cards", () => {
  const rng = RNG.make("keep");
  const stack = Sh.freshStack(6);
  for (const f of [a => Sh.riffle(a, rng), a => Sh.strip(a, rng), a => Sh.casinoShuffle(a, rng), a => Sh.fisherYates(a, rng), a => Sh.cut(a, 100)]) {
    const out = f(stack);
    assert.equal(out.length, 312);
    assert.deepEqual(sorted(out), sorted(stack));
  }
});

test("same seed, same shoe (replays work)", () => {
  const a = Sh.build(RNG.make("replay:1"), null, { decks: 6, model: "casino", penetration: 0.75 });
  const b = Sh.build(RNG.make("replay:1"), null, { decks: 6, model: "casino", penetration: 0.75 });
  assert.deepEqual(a.cards, b.cards);
  assert.equal(a.cutCard, b.cutCard);
});

test("perfect shuffle is uniform (chi-square on card positions)", () => {
  const rng = RNG.make("uniform");
  const n = 8, trials = 40000;
  const counts = Array.from({ length: n }, () => new Array(n).fill(0));
  const base = [...Array(n).keys()];
  for (let t = 0; t < trials; t++) Sh.fisherYates(base, rng).forEach((c, pos) => counts[c][pos]++);
  const exp = trials / n;
  let chi = 0;
  for (const row of counts) for (const o of row) chi += (o - exp) ** 2 / exp;
  assert.ok(chi < 110, "chi-square " + chi.toFixed(1) + " (49 df; 110 is far past p=0.0001)");
});

test("hand shuffle keeps some of the old order, a perfect shuffle keeps none", () => {
  let casino = 0, perfect = 0;
  for (let t = 0; t < 20; t++) {
    const rng = RNG.make("mix" + t);
    const prev = Sh.fisherYates(Sh.freshStack(6), rng);
    casino += Math.abs(Sh.orderCorrelation(Sh.casinoShuffle(prev, rng), prev)) / 20;
    perfect += Math.abs(Sh.orderCorrelation(Sh.fisherYates(prev, rng), prev)) / 20;
  }
  // big clumps survive a casino hand shuffle (why shuffle tracking exists); a computer shuffle leaves nothing
  assert.ok(casino > 0.2, "casino |r| " + casino.toFixed(3));
  assert.ok(perfect < 0.05, "perfect |r| " + perfect.toFixed(3));
});

test("cut card lands near the penetration; player cut stays in the middle", () => {
  for (let i = 0; i < 50; i++) {
    const s = Sh.build(RNG.make("pen" + i), null, { decks: 6, model: "casino", penetration: 0.75 });
    assert.ok(s.cutCard >= 234 - 6 && s.cutCard <= 234 + 6, "cut card at " + s.cutCard);
    assert.ok(s.playerCut >= 62 && s.playerCut <= 250);
  }
});

/* ---------- the deal ---------- */

test("deal order: first base to third base, dealer up, again, hole card down", () => {
  const st = rigged("2c 3c 4c 5c 6c 7c 8c 9c", [me(), null, bot(), null, bot()]);
  G.startRound(st);
  const evs = [];
  while (st.phase === "deal") evs.push(G.dealNext(st));
  const who = evs.map(e => (e.to === "dealer" ? (e.faceUp ? "D" : "d") : "s" + st.round.hands[e.h].seat));
  assert.deepEqual(who, ["s0", "s2", "s4", "D", "s0", "s2", "s4", "d"]);
  assert.equal(st.seenTotal, 7, "hole card is not seen");
  assert.equal(st.round.hands[0].cards.map(K.label).join(), "2,6");
});

test("dealer ace: insurance pays 2:1 on a dealer blackjack; a player blackjack pushes", () => {
  // seat 0: T 9 (19), seat 1: A K (blackjack); dealer A up, K in the hole
  const st = rigged("Th Ad As 9h Kd Kh", [me(100), me(100)]);
  G.startRound(st);
  dealAll(st);
  assert.equal(st.phase, "insurance");
  G.insure(st, 0, true);
  G.insure(st, 1, false);
  assert.equal(st.phase, "settled");
  assert.equal(st.round.dealer.holeUp, true);
  assert.equal(st.seats[0].bankroll, 5000);            // lost 100, insurance won 100
  assert.equal(st.seats[1].bankroll, 5000);            // blackjack vs blackjack: push
  assert.equal(st.round.hands[1].result, "push");
});

test("dealer ten up with blackjack: settles before anyone acts", () => {
  const st = rigged("9h Kd 9s As", [me(100)]);
  G.startRound(st);
  dealAll(st);
  assert.equal(st.phase, "settled");
  assert.equal(st.round.hands[0].result, "lose");
  assert.equal(st.seats[0].bankroll, 4900);
});

test("dealer hits soft 17 under H17, stands under S17", () => {
  for (const [h17, expectCards] of [[true, 3], [false, 2]]) {
    used.clear();
    const st = rigged("Th Ah 9h 6h 2c", [me(100)], { h17 });  // dealer A + 6
    G.startRound(st);
    dealAll(st);
    G.insure(st, 0, false);
    G.act(st, "S");
    while (G.dealerStep(st)) { /* draw */ }
    assert.equal(st.round.dealer.cards.length, expectCards, "h17=" + h17);
  }
  used.clear();
});

test("splitting 8s: one card at a time, double after split", () => {
  used.clear();
  // seat 0 gets 8 8 vs dealer 6; split -> 3 (double -> T), then 8 + 2 (hit -> 9)
  const st = rigged("8h 6h 8d Th 3c Tc 2c 9c Kc", [me(100)]);
  G.startRound(st);
  dealAll(st);
  G.act(st, "P");
  let h = st.round.hands;
  assert.equal(h.length, 2);
  assert.equal(h[0].cards.length, 2);                  // first hand got its card
  assert.equal(h[1].cards.length, 1);                  // second waits its turn
  assert.ok(G.legal(st).double, "double after split");
  G.act(st, "D");                                      // 8 3 + T = 21
  assert.equal(st.round.hands[1].cards.length, 2, "second hand gets its card when its turn comes");
  G.act(st, "H");                                      // 8 2 + 9 = 19
  G.act(st, "S");
  while (G.dealerStep(st)) { /* draw */ }
  assert.deepEqual(st.round.hands.map(x => R.info(x.cards).total), [21, 19]);
  assert.equal(st.round.hands[0].bet, 200);
  used.clear();
});

test("split aces get one card each and are done", () => {
  used.clear();
  const st = rigged("Ah 6h Ad Th 9c Kc Tc", [me(100)]);
  G.startRound(st);
  dealAll(st);
  G.act(st, "P");
  assert.equal(st.phase, "dealer");
  assert.deepEqual(st.round.hands.map(x => x.cards.length), [2, 2]);
  while (G.dealerStep(st)) { /* draw */ }
  assert.deepEqual(st.round.hands.map(x => x.result), ["win", "win"]);   // A+K after a split is 21, not a blackjack
  assert.equal(st.seats[0].bankroll, 5200);
  used.clear();
});

test("surrender returns half; blackjack pays 3:2 (or 6:5)", () => {
  used.clear();
  let st = rigged("Th 9h 6h Kh", [me(100)]);             // 16 vs 9
  G.startRound(st); dealAll(st);
  assert.ok(G.legal(st).surrender);
  G.act(st, "R");
  while (G.dealerStep(st)) { /* draw */ }
  assert.equal(st.seats[0].bankroll, 4950);
  for (const [pays, expect] of [[1.5, 5150], [1.2, 5120]]) {
    used.clear();
    st = rigged("Ah 9h Kh 7h", [me(100)], { bjPays: pays });
    G.startRound(st); dealAll(st);
    while (st.phase === "dealer" && G.dealerStep(st)) { /* draw */ }
    assert.equal(st.seats[0].bankroll, expect);
  }
  used.clear();
});

test("cut card: the round finishes, then it's time to shuffle", () => {
  const st = G.newGame({ seats: [me(25)], seed: "CUT", rules: { penetration: 0.5 } });
  G.shuffle(st);
  let rounds = 0;
  while (st.phase !== "shuffle" && rounds < 200) {
    G.startRound(st);
    dealAll(st);
    if (st.phase === "insurance") G.insure(st, 0, false);
    while (st.phase === "play") G.act(st, "S");
    while (st.phase === "dealer" && G.dealerStep(st)) { /* draw */ }
    G.collect(st);
    rounds++;
  }
  assert.equal(st.phase, "shuffle");
  assert.ok(st.shoe.pos >= st.shoe.cutCard, "dealt past the cut card");
  G.shuffle(st);
  assert.equal(st.shoeNo, 2);
  assert.equal(st.shoe.cards.length, 312);
});

/* ---------- basic strategy ---------- */

const can = (o = {}) => ({ double: true, split: true, surrender: true, ...o });
const H17 = { ...R.DEFAULTS }, S17 = { ...R.DEFAULTS, h17: false };
const play = (hand, up, rules, c = can(), tc = null) => { used.clear(); const r = S.decide(ids(hand), id(up), rules, c, tc).action; used.clear(); return r; };

test("basic strategy: chart cells that change with the rules", () => {
  assert.equal(play("6h 5d", "Ah", H17), "D");          // 11 vs A: double (H17)
  assert.equal(play("6h 5d", "Ah", S17), "H");          //            hit (S17)
  assert.equal(play("Ah 7d", "2h", H17), "D");          // A7 vs 2: double (H17)
  assert.equal(play("Ah 7d", "2h", S17), "S");
  assert.equal(play("Ah 8d", "6h", H17), "D");          // A8 vs 6
  assert.equal(play("Ah 8d", "6h", S17), "S");
  assert.equal(play("8h 8d", "Ah", H17), "R");          // 8,8 vs A: surrender (H17 + LS)
  assert.equal(play("8h 8d", "Ah", S17), "P");
  assert.equal(play("Th 6d", "Th", H17), "R");          // 16 vs 10
  assert.equal(play("Th 6d", "Th", H17, can({ surrender: false })), "H");
  assert.equal(play("Th 5d", "Ah", H17), "R");          // 15 vs A: H17 only
  assert.equal(play("Th 5d", "Ah", S17), "H");
  assert.equal(play("Th 7d", "Ah", H17), "R");          // 17 vs A: H17 only
  assert.equal(play("9h 9d", "7h", H17), "S");          // 9,9 vs 7 stands
  assert.equal(play("9h 9d", "8h", H17), "P");
  assert.equal(play("4h 4d", "5h", H17), "P");          // DAS
  assert.equal(play("4h 4d", "5h", { ...H17, das: false }), "H");
  assert.equal(play("2h 2d", "2h", { ...H17, das: false }), "H");
  assert.equal(play("Th 2d", "3h", H17), "H");          // 12 vs 3 hits
  assert.equal(play("Ah Ad", "Th", H17), "P");
  assert.equal(play("5h 5d", "9h", H17), "D");          // 5,5 plays as 10
  assert.equal(play("Th 6d 2c", "5h", H17, can({ double: false, split: false, surrender: false })), "S");
  assert.equal(play("Ah 6d", "3h", H17, can({ double: false })), "H");   // Dh without a double -> hit
  assert.equal(play("Ah 7d", "4h", H17, can({ double: false })), "S");   // Ds -> stand
});

/* ---------- index plays ---------- */

test("index plays at or above the true count", () => {
  const three = can({ double: false, split: false, surrender: false });
  assert.equal(play("Th 3d 3c", "Th", H17, three, 0.4), "S");   // 16 vs 10 stands at 0+
  assert.equal(play("Th 3d 3c", "Th", H17, three, -1), "H");
  assert.equal(play("Th 2d", "4h", H17, can(), -0.6), "H");     // 12 vs 4 hits below 0
  assert.equal(play("Th 2d", "6h", H17, can(), -2), "S");       // 12 vs 6: H17 index -3
  assert.equal(play("Th 2d", "6h", S17, can(), -2), "H");       //           S17 index -1
  assert.equal(play("6h 5d", "Ah", H17, can(), -2), "H");       // 11 vs A: H17 -1
  assert.equal(play("6h 5d", "Ah", S17, can(), 1), "D");        //          S17 +1
  assert.equal(play("Th Kd", "6h", H17, can(), 4), "P");        // 10,10 vs 6 at +4
  assert.equal(play("Th Kd", "6h", H17, can(), 3.9), "S");
  assert.equal(play("Th 5d", "9h", H17, can(), 2), "R");        // Fab 4: 15 vs 9 at +2
  assert.equal(play("Th 5d", "Th", H17, can(), -1), "H");       // 15 vs 10 surrender only at 0+
  assert.equal(play("Th 4d", "Th", H17, can(), 3), "R");        // 14 vs 10 at +3
  assert.equal(play("5h 4d", "2h", H17, can(), 1), "D");        // 9 vs 2 at +1
  assert.ok(S.insurance(3) && !S.insurance(2.9));
});

/* ---------- long run ---------- */

test("thousands of rounds: no card lost, count matches, money adds up", () => {
  const st = G.newGame({ seats: [bot(), me(50), bot(), null, bot(), bot(), bot()], seed: "FUZZ", bankroll: 1e7 });
  const start = st.seats.reduce((s, x) => s + x.bankroll, 0);
  let houseNet = 0;
  G.shuffle(st);
  let rng = RNG.make("choices");
  for (let i = 0; i < 3000; i++) {
    if (st.phase === "shuffle") G.shuffle(st);
    G.startRound(st);
    dealAll(st);
    if (st.phase === "insurance") for (const seat of G.insurancePending(st)) G.insure(st, seat, rng.int(4) === 0);
    let guard = 0;
    while (st.phase === "play") {
      assert.ok(guard++ < 60);
      const L = G.legal(st);
      const options = ["H", "S", "D", "P", "R"].filter(m => ({ H: L.hit, S: L.stand, D: L.double, P: L.split, R: L.surrender })[m]);
      G.act(st, st.seats[L.hand.seat].kind === "bot" ? G.botMove(st) : options[rng.int(options.length)]);
    }
    while (st.phase === "dealer" && G.dealerStep(st)) { /* draw */ }
    assert.equal(G.cardTotal(st), 312, "cards on the table + shoe + discards");
    assert.equal(st.seenTotal + G.cardsLeft(st) + 1, 312, "seen + unseen + the burn card");
    houseNet -= Object.values(st.round.net).reduce((a, b) => a + b, 0);
    G.collect(st);
    const now = st.seats.reduce((s, x) => s + x.bankroll, 0);
    assert.equal(now + houseNet, start, "money adds up at round " + i);
  }
  assert.ok(st.shoeNo > 10, "played through several shoes: " + st.shoeNo);
});
