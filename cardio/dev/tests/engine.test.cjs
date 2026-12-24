// Run:  node --test cardio/dev/tests/*.test.cjs
// Tests the card parser, the hand evaluator and the betting engine (no browser needed).
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../../js/cards.js");
const H = require("../../js/evaluator.js");
const E = require("../../js/engine.js");

const best = s => H.best(s.split(" "));
const beats = (a, b) => assert.ok(H.compare(best(a), best(b)) > 0, a + " should beat " + b);
const ties = (a, b) => assert.equal(H.compare(best(a), best(b)), 0, a + " should tie " + b);

/* ---------- cards ---------- */

test("parse: short, tens, symbols, words", () => {
  assert.deepEqual(C.parse("Ah Kd").cards, ["Ah", "Kd"]);
  assert.deepEqual(C.parse("10h, 9s").cards, ["Th", "9s"]);
  assert.deepEqual(C.parse("a♠ k♥").cards, ["As", "Kh"]);
  assert.deepEqual(C.parse("ace of spades and king hearts").cards, ["As", "Kh"]);
  assert.deepEqual(C.parse("AhKd").cards, ["Ah", "Kd"]);
  assert.deepEqual(C.parse("zz Ah").bad, ["zz"]);
  assert.equal(C.deck().length, 52);
  assert.equal(new Set(C.deck()).size, 52);
});

/* ---------- evaluator ---------- */

test("categories and names", () => {
  const cases = [
    ["Ah Kh Qh Jh Th 2c 3d", 8, "Royal flush"],
    ["9s 8s 7s 6s 5s Ad Ac", 8, "Straight flush, Nine high"],
    ["7c 7d 7h 7s Kd 2c 3d", 7, "Four Sevens"],
    ["Kc Kd Kh 7s 7d 2c 3d", 6, "Kings full of Sevens"],
    ["Ah 9h 6h 4h 2h Kd Kc", 5, "Flush, Ace high"],
    ["Ts 9h 8d 7c 6s 2c 2d", 4, "Straight, Ten high"],
    ["Ah 2d 3c 4s 5h Kd Qc", 4, "Straight, Five high"],
    ["Qs Qh Qd 9c 4s 2c 3h", 3, "Three Queens"],
    ["Js Jh 4d 4c As 2c 3h", 2, "Jacks and Fours"],
    ["9s 9h Ad Kc 4s 2c 3h", 1, "Pair of Nines"],
    ["As Jh 9d 7c 4s 2c 3h", 0, "Ace high"],
  ];
  for (const [cards, cat, name] of cases) {
    const b = best(cards);
    assert.equal(b.category, cat, cards);
    assert.equal(b.name, name, cards);
    assert.equal(b.cards.length, 5);
  }
});

test("comparisons: kickers, wheel, board plays", () => {
  beats("Ah Kh 9d 4c 2s 7h 8h", "Ah Qh 9d 4c 2s 7h 8h");          // king kicker
  beats("6h 2d 3c 4s 5h Kd Qc", "Ah 2d 3c 4s 5h Kd Qc");          // six-high straight beats the wheel
  beats("Kc Kd Kh 2s 2d 9c 8d", "Qc Qd Qh As Ad 9c 8d");         // full houses by trips
  beats("Js Jh 4d 4c As 2c 3h", "Js Jh 4d 4c Ks 2c 3h");          // two pair kicker
  ties("Ah Kh Qd Jc Ts 2c 3h", "Ad Kd Qs Jh Tc 4c 5h");           // same straight
  ties("As Ks Qd Jd 9c 2h 2c", "As Ks Qd Jd 9c 3h 3d".replace("3h 3d", "2d 2s")); // board pair plays
  beats("Ah 5h 9h 2h Kh Qs Qd", "Qc Qd Qh Ah 5h 9h 2s");         // flush beats trips
});

/* ---------- engine helpers ---------- */

const P = names => names.map((n, i) => ({ id: n, name: n, color: "#fff", face: i }));
function table(names, opts = {}) {
  const st = E.newGame({ players: P(names), sb: 5, bb: 10, buyIn: 1000, ...opts });
  if (opts.stacks) st.players.forEach((p, i) => { p.stack = opts.stacks[i]; p.bought = opts.stacks[i]; });
  return E.startHand(st);
}
const stack = (st, id) => E.byId(st, id).stack;
const total = st => E.chipTotal(st);

/* ---------- engine ---------- */

test("blinds and first to act, 4 players", () => {
  const st = table(["A", "B", "C", "D"]);                         // button A (first dealer)
  assert.equal(st.hand.button, "A");
  assert.equal(st.hand.sbId, "B");
  assert.equal(st.hand.bbId, "C");
  assert.equal(st.hand.toAct, "D");                               // under the gun
  assert.equal(st.hand.currentBet, 10);
  assert.equal(stack(st, "B"), 995);
  assert.equal(stack(st, "C"), 990);
});

test("heads-up: button is small blind and acts first pre-flop, last after", () => {
  const st = table(["A", "B"]);
  assert.equal(st.hand.sbId, "A");
  assert.equal(st.hand.bbId, "B");
  assert.equal(st.hand.toAct, "A");
  E.act(st, { type: "call" });
  assert.equal(st.hand.toAct, "B");                                // big blind's option
  E.act(st, { type: "check" });
  assert.equal(st.phase, "street");
  E.nextStreet(st);
  assert.equal(st.hand.toAct, "B");                                // non-button first after the flop
});

test("big blind gets the option; round closes after", () => {
  const st = table(["A", "B", "C"]);                              // A btn, B sb, C bb
  E.act(st, { type: "call" });                                     // A
  E.act(st, { type: "call" });                                     // B completes
  assert.equal(st.hand.toAct, "C");
  const L = E.legal(st);
  assert.ok(L.canCheck && L.canRaise);
  E.act(st, { type: "check" });
  assert.equal(st.phase, "street");
  assert.equal(E.potTotal(st), 30);
});

test("minimum raise and the re-raise size", () => {
  const st = table(["A", "B", "C"]);
  assert.throws(() => E.act(st, { type: "raise", to: 15 }), /Minimum raise/);
  E.act(st, { type: "raise", to: 30 });                            // +20
  const L = E.legal(st);
  assert.equal(L.minTo, 50);                                       // 30 + 20
  E.act(st, { type: "raise", to: 100 });                           // +70
  assert.equal(E.legal(st).minTo, 170);
});

test("short all-in raise does not reopen betting to someone who already acted", () => {
  const st = table(["A", "B", "C"], { stacks: [1000, 1000, 1000] });
  // pre-flop: A raises to 100, B (sb) folds, C (bb) calls -> flop
  E.act(st, { type: "raise", to: 100 }); E.act(st, { type: "fold" }); E.act(st, { type: "call" });
  E.nextStreet(st);
  // flop: C bets 100, A raises to 300 (+200), C calls -> turn, then make C short
  E.act(st, { type: "bet", to: 100 });
  E.act(st, { type: "raise", to: 300 });
  E.act(st, { type: "call" });
  E.nextStreet(st);
  // stacks now A 600, C 600. Set up: C bets 400, A all-in 600 is +200 (< full raise of 400)
  E.act(st, { type: "bet", to: 400 });
  E.act(st, { type: "allin" });
  assert.equal(st.hand.toAct, "C");
  const L = E.legal(st);
  assert.equal(L.canRaise, false, "C already acted and the all-in was short");
  assert.equal(L.toCall, 200);
});

test("side pots with three all-ins of different sizes", () => {
  // A 100, B 300, C 1000, D 1000; button A -> B sb, C bb, D first
  const st = table(["A", "B", "C", "D"], { stacks: [100, 300, 1000, 1000] });
  const before = total(st);
  E.act(st, { type: "raise", to: 1000 });   // D all-in 1000
  E.act(st, { type: "allin" });              // A 100
  E.act(st, { type: "allin" });              // B 300
  E.act(st, { type: "call" });               // C calls 1000 (all-in)
  assert.equal(st.phase, "showdown");
  assert.equal(st.hand.runout, true);
  const pots = E.pots(st);
  assert.deepEqual(pots.map(p => p.amount), [400, 600, 1400]);
  assert.deepEqual(pots.map(p => p.eligible.sort().join("")), ["ABCD", "BCD", "CD"]);
  // A has the best hand, B second, C/D split the rest
  const board = "2c 7d 9h Jd Ks".split(" ");
  const holes = { A: ["Kc", "Kd"], B: ["Ac", "Ad"], C: ["Qc", "3d"], D: ["Qh", "3h"] };   // trips K > pair A > K-high tie
  const j = E.judge(st, board, holes);
  assert.deepEqual(j.winnersByPot.map(w => w.sort().join("")), ["A", "B", "CD"]);
  E.settle(st, j.winnersByPot, j.hands);
  assert.equal(stack(st, "A"), 400);
  assert.equal(stack(st, "B"), 600);
  assert.equal(stack(st, "C"), 700);
  assert.equal(stack(st, "D"), 700);
  assert.equal(total(st), before);
});

test("uncalled bet comes back; folded chips stay in", () => {
  // A 1000, B 200; heads-up: A sb/btn, B bb
  const st = table(["A", "B"], { stacks: [1000, 200] });
  E.act(st, { type: "raise", to: 600 });                           // A
  E.act(st, { type: "call" });                                     // B all-in for 200
  assert.equal(st.phase, "showdown");
  const pots = E.pots(st);
  assert.deepEqual(pots.map(p => [p.amount, !!p.refund]), [[400, false], [400, true]]);
  const j = E.judge(st, "2c 7d 9h Jd Ks".split(" "), { A: ["3c", "4d"], B: ["Ac", "Ad"] });
  E.settle(st, j.winnersByPot, j.hands);
  assert.equal(stack(st, "B"), 400);
  assert.equal(stack(st, "A"), 800);                               // lost 200, got 400 back
});

test("everyone folds: uncontested, no cards needed", () => {
  const st = table(["A", "B", "C"]);
  E.act(st, { type: "raise", to: 40 });                            // A
  E.act(st, { type: "fold" });                                     // B
  E.act(st, { type: "fold" });                                     // C
  assert.equal(st.phase, "results");
  assert.equal(st.hand.result.uncontested, true);
  assert.equal(stack(st, "A"), 1015);                              // + sb 5 + bb 10
});

test("split pot: odd chip goes left of the button", () => {
  const st = table(["A", "B", "C"], { sb: 5, bb: 10 });            // A btn, B sb, C bb
  E.act(st, { type: "call" });                                     // A 10
  E.act(st, { type: "fold" });                                     // B leaves 5 in
  E.act(st, { type: "check" });                                    // C
  // pot 25; A and C split -> 12 and 13; C is left of the button before A
  for (let s = 0; s < 3; s++) { E.nextStreet(st); E.act(st, { type: "check" }); E.act(st, { type: "check" }); }
  assert.equal(st.phase, "showdown");
  E.settle(st, [["A", "C"]]);
  assert.equal(stack(st, "C") - 990, 13);
  assert.equal(stack(st, "A") - 990, 12);
});

test("button moves, busted players are skipped, sitting out works", () => {
  const st = table(["A", "B", "C", "D"]);
  while (st.phase !== "results") E.act(st, { type: "fold" });
  E.byId(st, "B").stack = 0;                                       // B busts
  E.sitOut(st, "C", true);
  E.startHand(st);
  assert.equal(st.hand.button, "D");
  assert.deepEqual(st.hand.ids, ["A", "D"]);
  assert.equal(st.hand.sbId, "D");
});

test("bank: rebuy, gift, fix; only between hands", () => {
  const st = table(["A", "B"]);
  assert.throws(() => E.rebuy(st, "A", 500), /between hands/);
  while (st.phase !== "results") E.act(st, { type: "fold" });
  E.rebuy(st, "A", 500);
  E.gift(st, "A", "B", 100);
  assert.throws(() => E.gift(st, "B", "B", 1));
  E.setStack(st, "B", 777);
  assert.equal(stack(st, "B"), 777);
  assert.deepEqual(st.ledger.map(l => l.type), ["buyin", "buyin", "rebuy", "gift", "fix"]);
});

test("chip conservation over many random hands", () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let game = 0; game < 40; game++) {
    const n = 2 + Math.floor(rnd() * 8);
    const names = Array.from({ length: n }, (_, i) => "P" + i);
    const st = E.newGame({ players: P(names), sb: 5, bb: 10, buyIn: 200 + Math.floor(rnd() * 800) });
    st.players.forEach(p => { p.stack = 20 + Math.floor(rnd() * 600); });
    const start = st.players.reduce((s, p) => s + p.stack, 0);
    for (let hand = 0; hand < 30; hand++) {
      if (st.players.filter(p => p.stack > 0).length < 2) break;
      E.startHand(st);
      let guard = 0;
      while (st.phase !== "results") {
        assert.ok(guard++ < 500, "hand never ended");
        assert.equal(total(st), start, "chips created or lost mid-hand");
        if (st.phase === "street") { E.nextStreet(st); continue; }
        if (st.phase === "showdown") {
          const live = E.liveIds(st);
          const deck = C.deck().sort(() => rnd() - 0.5);
          const board = deck.splice(0, 5);
          const holes = {};
          for (const id of live) holes[id] = deck.splice(0, 2);
          const j = E.judge(st, board, holes);
          E.settle(st, j.winnersByPot, j.hands);
          continue;
        }
        const L = E.legal(st);
        const r = rnd();
        if (r < 0.15 && L.canCall) E.act(st, { type: "fold" });
        else if (r < 0.55) E.act(st, { type: L.canCheck ? "check" : "call" });
        else if (r < 0.85 && L.canRaise) E.act(st, { type: "raise", to: L.minTo + Math.floor(rnd() * (L.maxTo - L.minTo + 1)) });
        else if (L.canAllIn) E.act(st, { type: "allin" });
        else E.act(st, { type: L.canCheck ? "check" : "call" });
      }
      assert.equal(total(st), start, "chips created or lost by the payout");
      assert.ok(st.players.every(p => p.stack >= 0));
    }
  }
});

/* ---------- sealed hands ---------- */

test("sealing: two real cards, live players only, never a board card; folding mucks", () => {
  const st = table(["A", "B", "C"]);
  E.seal(st, "A", ["Ah", "Kd"]);
  assert.deepEqual(st.hand.sealed.A, ["Ah", "Kd"]);
  assert.throws(() => E.seal(st, "B", ["Ah"]), /two cards/);
  assert.throws(() => E.seal(st, "B", ["Ah", "Ah"]), /same card/);
  assert.throws(() => E.seal(st, "B", ["Ah", "Zz"]), /two cards/);
  assert.throws(() => E.seal(st, "Q", ["2c", "3c"]), /isn't in this hand/);
  // another player's sealed card is NOT refused here (that would tell B what A holds)
  E.seal(st, "B", ["Ah", "2c"]);
  E.seal(st, "B", ["Qs", "Qd"]);                                   // re-sealing replaces
  assert.deepEqual(st.hand.sealed.B, ["Qs", "Qd"]);
  E.act(st, { type: "fold" });                                     // A folds
  assert.equal(st.hand.sealed.A, undefined);
  assert.deepEqual(E.sealedIds(st), ["B"]);
  st.hand.board = ["9c", "8c", "7c"];
  assert.throws(() => E.seal(st, "C", ["9c", "Ad"]), /on the board/);
  E.unseal(st, "B");
  assert.deepEqual(E.sealedIds(st), []);
});

test("win chances: known matchups", () => {
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ": " + a.toFixed(3) + " vs " + b);
  // river: certain
  let r = E.equity(["2c", "7d", "9h", "Js", "Kd"], { A: ["Ah", "As"], B: ["Qc", "Qd"] });
  assert.equal(r.share.A, 1);
  // turn, exact: AA vs KK with one card to come on a dry board -> KK needs one of 2 kings in 44 cards
  r = E.equity(["2c", "7d", "9h", "4s"], { A: ["Ah", "As"], B: ["Kc", "Kd"] });
  near(r.share.B, 2 / 44, 1e-9, "KK outs on the river");
  assert.ok(r.exact);
  // pre-flop AA vs KK is about 82 / 18 (random boards: loose tolerance)
  let i = 0; const rng = () => ((i = (i * 1103515245 + 12345) % 2147483648) / 2147483648);
  r = E.equity([], { A: ["Ah", "As"], B: ["Kc", "Kd"] }, { samples: 6000, random: rng });
  near(r.share.A, 0.82, 0.03, "AA vs KK");
  // identical hands chop
  r = E.equity(["2c", "7d", "9h", "4s", "3s"], { A: ["Ah", "Kh"], B: ["Ad", "Kc"] });
  assert.equal(r.share.A, 0.5);
  assert.equal(r.tie, 1);
});
