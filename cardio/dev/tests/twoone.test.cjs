// Run:  node --test cardio/dev/tests/*.test.cjs
// TwoOne: blackjack money, the banker, rotation, and virtual rounds dealt by the TRUECOUNT engine.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../../js/bj.js");
const G = require("../../js/tc/game.js");

const P = names => names.map(n => ({ id: n, name: n, color: "#fff", face: 0 }));
const game = (dealer = "A", config = {}) => B.newGame({ players: P(["A", "B", "C", "D"]), dealer, config: { buyIn: 500, minBet: 10, ...config } });
const stack = (st, id) => B.byId(st, id).stack;
const total = st => st.players.reduce((a, p) => a + p.stack, 0);

test("the banker covers every bet: chips never appear or vanish", () => {
  const st = game("A");
  B.startRound(st, { B: 20, C: 10, D: 30 });
  assert.deepEqual(st.round.hands.map(h => h.id), ["B", "C", "D"]);       // the banker doesn't bet
  B.setResult(st, 0, "blackjack");                                           // +30
  B.setResult(st, 1, "lose");                                                // -10
  B.setResult(st, 2, "push");
  B.settle(st);
  assert.equal(stack(st, "B"), 530);
  assert.equal(stack(st, "C"), 490);
  assert.equal(stack(st, "A"), 480);
  assert.equal(total(st), 2000);
  assert.equal(st.round.dealerNet, -20);
});

test("double, split, surrender and insurance pay right", () => {
  const st = game("house", { bjPays: 1.5 });
  B.startRound(st, { A: 20, B: 20, C: 20, D: 20 });
  B.setDouble(st, 0); B.setResult(st, 0, "win");                             // A +40
  B.split(st, 1);                                                             // B two hands of 20
  B.setResult(st, 1, "win"); B.setDouble(st, 2); B.setResult(st, 2, "lose"); // B +20 -40 = -20
  B.setResult(st, 3, "surrender");                                            // C -10
  B.setInsurance(st, "D", true); B.setResult(st, 4, "lose");                  // D -20 -10 (no dealer BJ)
  assert.throws(() => B.setResult(st, 1, "blackjack"), /first two cards/);
  const n = B.preview(st);
  assert.deepEqual(n, { A: 40, B: -20, C: -10, D: -30 });
  B.settle(st);
  assert.equal(B.houseNet(st), 20);                                          // the house is up 20
});

test("dealer blackjack: insurance pays 2 to 1, player blackjacks push, splits never happened", () => {
  const st = game("A");
  B.startRound(st, { B: 20, C: 20, D: 40 });
  B.split(st, 0);
  B.setResult(st, 2, "blackjack");                                           // C
  B.setInsurance(st, "D", true);                                             // 20 on insurance
  B.dealerBlackjack(st);
  assert.deepEqual(st.round.hands.map(h => [h.id, h.result]), [["B", "lose"], ["C", "push"], ["D", "lose"]]);
  B.settle(st);
  assert.deepEqual(st.round.nets, { B: -20, C: 0, D: 0 });                   // D: -40 + 2*20
  assert.equal(stack(st, "A"), 520);
});

test("limits and chips: min, max, can't bet or double more than you have", () => {
  const st = game("A", { maxBet: 100 });
  assert.throws(() => B.startRound(st, { B: 5 }), /minimum/);
  assert.throws(() => B.startRound(st, { B: 200 }), /maximum/);
  assert.throws(() => B.startRound(st, {}), /Nobody/);
  B.setStack(st, "B", 30);
  B.startRound(st, { B: 20 });
  assert.throws(() => B.setDouble(st, 0), /chips to double/);
  assert.throws(() => B.split(st, 0), /chips to split/);
  assert.throws(() => B.settle(st), /needs a result/);
});

test("dealer rotation: every N rounds, and a blackjack can take the bank", () => {
  const st = game("A", { dealerMode: "rotate", rotateEvery: 2 });
  const round = (bets, results) => { B.startRound(st, bets); results.forEach((r, i) => B.setResult(st, i, r)); B.settle(st); B.nextRound(st); };
  round({ B: 10, C: 10, D: 10 }, ["win", "lose", "push"]);
  assert.equal(st.dealer, "A");
  round({ B: 10, C: 10, D: 10 }, ["win", "lose", "push"]);
  assert.equal(st.dealer, "B");                                              // passes left after 2 rounds
  B.sitOut(st, "C");
  round({ A: 10, D: 10 }, ["lose", "lose"]);
  round({ A: 10, D: 10 }, ["lose", "lose"]);
  assert.equal(st.dealer, "D");                                              // C sitting out is skipped
  st.config.rotateOnBJ = true;
  round({ A: 10, B: 10 }, ["lose", "blackjack"]);
  assert.equal(st.dealer, "B");                                              // blackjack takes the bank
});

test("virtual rounds: results from the dealt cards pay exactly what the shoe engine says", () => {
  const st = game("A", { cards: "virtual", maxBet: 500 });
  st.seatOf = B.seatMap(st);
  const tc = G.newGame({ rules: { decks: 6, minBet: 10, maxBet: 500 }, seats: [0, 1, 2, 3, 4, 5, 6].map(k => Object.values(st.seatOf).includes(k) ? { kind: "guest", name: "x", bankroll: 1e9 } : null), seed: "VIRT" });
  G.shuffle(tc);
  let rng = 7;
  const rand = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n; };
  for (let i = 0; i < 400; i++) {
    if (tc.phase === "shuffle") G.shuffle(tc);
    const bets = {};
    for (const id in st.seatOf) { bets[id] = 10 + 10 * rand(3); tc.seats[st.seatOf[id]].bet = bets[id]; }
    B.startRound(st, bets);
    G.startRound(tc);
    while (tc.phase === "deal") G.dealNext(tc);
    if (tc.phase === "insurance") for (const seat of G.insurancePending(tc)) G.insure(tc, seat, rand(3) === 0);
    while (tc.phase === "play") { const L = G.legal(tc); const opts = ["H", "S", "D", "P", "R"].filter(m => ({ H: L.hit, S: L.stand, D: L.double, P: L.split, R: L.surrender })[m]); G.act(tc, opts[rand(opts.length)]); }
    while (tc.phase === "dealer" && G.dealerStep(tc)) { /* draw */ }
    B.fromVirtual(st, tc.round);
    const want = {};
    for (const id in st.seatOf) if (tc.round.net[st.seatOf[id]] != null) want[id] = tc.round.net[st.seatOf[id]];
    assert.deepEqual(B.preview(st), want, "round " + i);
    B.settle(st);
    B.nextRound(st);
    G.collect(tc);
    for (const p of st.players) if (p.stack < 200) B.rebuy(st, p.id, 500);
  }
  assert.equal(total(st), st.players.reduce((a, p) => a + p.bought, 0));     // banker covered everything
});
