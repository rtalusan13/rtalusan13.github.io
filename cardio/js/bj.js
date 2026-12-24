// =========================================================
// TWOONE ENGINE: a blackjack night's money, round by round.
//
// Pure logic on a plain JSON object (saved, undone and tested in Node).
//
//   newGame({players, config, dealer})   dealer: a player's id (they bank) or "house"
//   startRound(st, bets)                 bets: { id: amount }, 0 = sitting this one out
//   setResult(st, i, result)             "win" | "lose" | "push" | "blackjack" | "surrender"
//   setDouble / split / unsplit / setInsurance / dealerBlackjack / dealerBusts
//   settle(st)                           pays every hand; the banker covers it all
//   nextRound(st)
//   rebuy / sitOut / setStack / setDealer   between rounds
//
// Two ways to play: with real cards (results are tapped in) or virtual cards,
// where the TRUECOUNT engine (window.TC) deals a real shoe and the results
// come from it (see fromVirtual). Either way, settle() does the money.
//
// The banker: when a player deals, every chip a player wins comes out of the
// banker's stack and every chip lost goes into it. With "house", nobody banks:
// the money just appears and disappears, like playing against a casino.
// Rotating dealer: the bank passes to the next player every N rounds, and/or
// to a player who hits a blackjack (a common home rule).
// =========================================================
(function (S) {
  "use strict";

  const DEFAULTS = {
    buyIn: 500, minBet: 10, maxBet: 500, bjPays: 1.5, h17: true, surrender: true, decks: 6,
    cards: "physical",                 // physical | virtual
    dealerMode: "fixed",               // fixed | rotate
    rotateEvery: 5,                    // rounds per bank (0 = never by count)
    rotateOnBJ: false,                 // a player's blackjack takes the bank
  };
  const RESULTS = ["win", "lose", "push", "blackjack", "surrender"];
  const MAX_HANDS = 4;
  const toInt = n => Math.max(0, Math.round(Number(n) || 0));
  const byId = (st, id) => st.players.find(p => p.id === id);
  const banker = st => (st.dealer && st.dealer !== "house" ? byId(st, st.dealer) : null);

  function newGame({ players, config = {}, dealer = "house", code = "" }) {
    if (!players || players.length < 1) throw new Error("Add at least one player");
    const cfg = { ...DEFAULTS, ...config };
    cfg.buyIn = toInt(cfg.buyIn); cfg.minBet = Math.max(1, toInt(cfg.minBet)); cfg.maxBet = Math.max(cfg.minBet, toInt(cfg.maxBet));
    if (cfg.buyIn < cfg.minBet) throw new Error("The buy-in has to cover at least one minimum bet");
    if (dealer !== "house" && !players.some(p => p.id === dealer)) throw new Error("Pick who deals");
    if (players.filter(p => p.id !== dealer).length < 1) throw new Error("Someone besides the dealer has to play");
    const st = {
      v: 1, kind: "twoone", code, created: Date.now(), config: cfg,
      players: players.map(p => ({ id: p.id, name: p.name, color: p.color, face: p.face, stack: cfg.buyIn, bought: cfg.buyIn, out: false, history: [cfg.buyIn], banked: 0, bjs: 0 })),
      dealer, roundNo: 0, sinceRotate: 0, round: null, lastBets: {}, ledger: [], tc: null, seatOf: null,
    };
    st.players.forEach(p => st.ledger.push({ type: "buyin", id: p.id, amount: cfg.buyIn, round: 0 }));
    return st;
  }

  // Who plays the next round (everyone but the banker and anyone sitting out)
  const bettors = st => st.players.filter(p => p.id !== st.dealer && !p.out).map(p => p.id);

  /* ---------- A round ---------- */

  function startRound(st, bets) {
    if (st.round && st.round.phase !== "done") throw new Error("Finish this round first");
    const cfg = st.config;
    const hands = [];
    for (const id of bettors(st)) {
      const amt = toInt(bets[id]);
      if (!amt) continue;
      const p = byId(st, id);
      if (amt < cfg.minBet) throw new Error(p.name + " is under the " + cfg.minBet + " minimum");
      if (amt > cfg.maxBet) throw new Error(p.name + " is over the " + cfg.maxBet + " maximum");
      if (amt > p.stack) throw new Error(p.name + " only has " + p.stack + " chips");
      hands.push(hand(id, amt));
    }
    if (!hands.length) throw new Error("Nobody has a bet out");
    st.roundNo++;
    st.round = { no: st.roundNo, dealer: st.dealer, phase: "play", hands, dealerBJ: false, dealerBust: false, ins: {} };
    st.lastBets = Object.fromEntries(hands.map(h => [h.id, h.bet]));
    return st;
  }
  const hand = (id, bet, fromSplit = false) => ({ id, bet, result: null, doubled: false, split: fromSplit });

  function playing(st) { if (!st.round || st.round.phase !== "play") throw new Error("No round is being played"); return st.round; }
  function handAt(st, i) { const h = playing(st).hands[i]; if (!h) throw new Error("No such hand"); return h; }

  function setResult(st, i, result) {
    const h = handAt(st, i);
    if (result != null && !RESULTS.includes(result)) throw new Error("Unknown result");
    if (result === "blackjack" && (h.split || h.doubled)) throw new Error("Only the first two cards make a blackjack (not after a split or double)");
    if (result === "surrender" && (h.split || h.doubled)) throw new Error("Surrender is only on the first two cards");
    h.result = result;
    return st;
  }

  // Doubling stakes the same again; the player has to be able to cover it
  function setDouble(st, i, on = true) {
    const h = handAt(st, i);
    if (on && (h.result === "blackjack" || h.result === "surrender")) throw new Error("A blackjack or a surrender can't be doubled");
    if (on && !h.doubled && staked(st, h.id) + h.bet > byId(st, h.id).stack) throw new Error(byId(st, h.id).name + " doesn't have the chips to double");
    h.doubled = !!on;
    return st;
  }

  // Splitting a pair: a second hand with the same bet
  function split(st, i) {
    const r = playing(st), h = handAt(st, i);
    if (r.hands.filter(x => x.id === h.id).length >= MAX_HANDS) throw new Error("Up to " + MAX_HANDS + " hands per player");
    if (staked(st, h.id) + h.bet > byId(st, h.id).stack) throw new Error(byId(st, h.id).name + " doesn't have the chips to split");
    if (h.result === "blackjack" || h.result === "surrender") h.result = null;
    h.split = true;
    r.hands.splice(i + 1, 0, hand(h.id, h.bet, true));
    return st;
  }
  function unsplit(st, i) {
    const r = playing(st), h = handAt(st, i);
    if (!h.split) throw new Error("That hand wasn't split");
    const mine = r.hands.filter(x => x.id === h.id);
    if (mine.length < 2) throw new Error("Nothing to undo");
    r.hands.splice(i, 1);
    if (r.hands.filter(x => x.id === h.id).length === 1) r.hands.find(x => x.id === h.id).split = false;
    return st;
  }

  // Insurance: half the (first) bet, paid 2 to 1 if the dealer has blackjack
  function setInsurance(st, id, on = true) {
    const r = playing(st);
    const first = r.hands.find(h => h.id === id);
    if (!first) throw new Error("No hand for that player");
    const amt = on ? first.bet / 2 : 0;
    if (on && staked(st, id) - (r.ins[id] || 0) + amt > byId(st, id).stack) throw new Error(byId(st, id).name + " doesn't have the chips to insure");
    if (amt) r.ins[id] = amt; else delete r.ins[id];
    return st;
  }

  // Everything this player has riding (bets, doubles, splits, insurance)
  function staked(st, id) {
    const r = st.round;
    if (!r) return 0;
    return r.hands.filter(h => h.id === id).reduce((a, h) => a + h.bet * (h.doubled ? 2 : 1), 0) + (r.ins[id] || 0);
  }

  // Shortcuts for the whole table
  function dealerBlackjack(st, on = true) {
    const r = playing(st);
    r.dealerBJ = !!on;
    if (on) for (const h of r.hands) {
      if (h.split || h.doubled) { h.split = false; h.doubled = false; }     // nobody gets to act into a dealer blackjack
      h.result = h.result === "blackjack" ? "push" : "lose";
    }
    if (on) r.hands = r.hands.filter((h, i, all) => all.findIndex(x => x.id === h.id) === i);   // splits never happened
    return st;
  }
  function dealerBusts(st) {
    const r = playing(st);
    r.dealerBust = true;
    for (const h of r.hands) if (h.result == null) h.result = "win";
    return st;
  }

  /* ---------- Money ---------- */

  function handNet(h, cfg) {
    const m = h.doubled ? 2 : 1;
    switch (h.result) {
      case "win": return h.bet * m;
      case "lose": return -h.bet * m;
      case "blackjack": return h.bet * cfg.bjPays;
      case "surrender": return -h.bet / 2;
      default: return 0;
    }
  }
  const insNet = (r, id) => (r.ins[id] ? (r.dealerBJ ? r.ins[id] * 2 : -r.ins[id]) : 0);

  // What each player would make if the round ended like this
  function preview(st) {
    const r = st.round;
    const nets = {};
    if (!r) return nets;
    for (const h of r.hands) nets[h.id] = (nets[h.id] || 0) + handNet(h, st.config);
    for (const id in r.ins) nets[id] = (nets[id] || 0) + insNet(r, id);
    return nets;
  }

  function settle(st) {
    const r = playing(st);
    const open = r.hands.findIndex(h => !h.result);
    if (open >= 0) throw new Error(byId(st, r.hands[open].id).name + "'s hand needs a result");
    const nets = preview(st);
    let total = 0;
    for (const id in nets) {
      byId(st, id).stack += nets[id];
      total += nets[id];
    }
    const b = banker(st);
    if (b) { b.stack -= total; b.banked -= total; }
    for (const h of r.hands) if (h.result === "blackjack") byId(st, h.id).bjs++;
    r.nets = nets;
    r.dealerNet = -total;
    r.phase = "done";
    for (const p of st.players) p.history.push(p.stack);
    st.ledger.push({ type: "round", round: r.no, nets, dealer: r.dealer, dealerNet: -total });
    if (st.ledger.length > 800) st.ledger.splice(1, st.ledger.length - 800);

    // the bank moves on
    st.sinceRotate++;
    const cfg = st.config;
    r.passedTo = null;
    if (cfg.dealerMode === "rotate" && st.dealer !== "house") {
      let next = null;
      if (cfg.rotateOnBJ && !r.dealerBJ) {
        const order = rotation(st);
        next = order.find(id => r.hands.some(h => h.id === id && h.result === "blackjack")) || null;
      }
      if (!next && cfg.rotateEvery > 0 && st.sinceRotate >= cfg.rotateEvery) next = rotation(st)[0] || null;
      if (next && next !== st.dealer) { st.dealer = next; st.sinceRotate = 0; r.passedTo = next; }
    }
    return st;
  }

  // Seat order starting from the player after the current dealer (skipping anyone sitting out or broke)
  function rotation(st) {
    const ids = st.players.map(p => p.id);
    const i = ids.indexOf(st.dealer);
    const after = i < 0 ? ids : ids.slice(i + 1).concat(ids.slice(0, i));
    return after.filter(id => { const p = byId(st, id); return !p.out && p.stack > 0; });
  }

  function nextRound(st) {
    if (st.round && st.round.phase !== "done") throw new Error("Finish this round first");
    st.round = null;
    return st;
  }

  // Taking back a round that was started by mistake (nothing has been paid yet)
  function cancelRound(st) {
    if (!st.round || st.round.phase !== "play") throw new Error("No round to take back");
    st.round = null;
    st.roundNo--;
    return st;
  }

  /* ---------- Between rounds ---------- */
  const between = st => { if (st.round && st.round.phase === "play") throw new Error("Do this between rounds"); };
  function rebuy(st, id, amount = st.config.buyIn) {
    between(st);
    const p = byId(st, id), amt = toInt(amount);
    if (!amt) throw new Error("Rebuy amount must be more than 0");
    p.stack += amt; p.bought += amt; p.out = false;
    st.ledger.push({ type: "rebuy", id, amount: amt, round: st.roundNo });
    return st;
  }
  function setStack(st, id, amount) {
    between(st);
    const p = byId(st, id);
    st.ledger.push({ type: "fix", id, from: p.stack, to: toInt(amount), round: st.roundNo });
    p.stack = toInt(amount);
    return st;
  }
  function sitOut(st, id, out = true) { byId(st, id).out = !!out; return st; }
  function setDealer(st, id) {
    between(st);
    if (id !== "house" && !byId(st, id)) throw new Error("No such player");
    st.dealer = id;
    st.sinceRotate = 0;
    return st;
  }
  function addPlayer(st, player) {
    between(st);
    if (byId(st, player.id)) throw new Error("Already at the table");
    st.players.push({ id: player.id, name: player.name, color: player.color, face: player.face, stack: st.config.buyIn, bought: st.config.buyIn, out: false, history: [st.config.buyIn], banked: 0, bjs: 0 });
    st.ledger.push({ type: "buyin", id: player.id, amount: st.config.buyIn, round: st.roundNo });
    return st;
  }

  const net = p => p.stack - p.bought;
  // Chips in play should equal chips bought, unless the house banks (then the house's result is the difference)
  const houseNet = st => st.players.reduce((a, p) => a + p.bought - p.stack, 0);

  /* ---------- Virtual cards (TRUECOUNT's engine deals) ---------- */
  // The players who aren't banking take the table's seats from first base, in seat order.
  function seatMap(st) {
    const ids = st.players.filter(p => p.id !== st.dealer).map(p => p.id).slice(0, 7);
    return Object.fromEntries(ids.map((id, k) => [id, k]));
  }

  // Turn a finished virtual round into results (so settle() pays exactly what the cards said)
  function fromVirtual(st, tcRound) {
    const r = playing(st);
    const idOf = {};
    for (const id in st.seatOf) idOf[st.seatOf[id]] = id;
    const MAP = { win: "win", blackjack: "blackjack", push: "push", lose: "lose", bust: "lose", surrender: "surrender" };
    r.hands = tcRound.hands.map(th => ({
      id: idOf[th.seat], bet: th.doubled ? th.bet / 2 : th.bet, result: MAP[th.result], doubled: !!th.doubled, split: !!th.split,
    }));
    r.ins = {};
    for (const seat in tcRound.insurance) if (tcRound.insurance[seat]) r.ins[idOf[seat]] = tcRound.insurance[seat];
    r.dealerBJ = !!tcRound.dealerBJ;
    return st;
  }

  const api = {
    DEFAULTS, RESULTS, newGame, bettors, startRound, setResult, setDouble, split, unsplit, setInsurance, staked,
    dealerBlackjack, dealerBusts, handNet, preview, settle, nextRound, cancelRound, rotation,
    rebuy, setStack, sitOut, setDealer, addPlayer, net, houseNet, banker, byId, seatMap, fromVirtual,
  };
  S.bj = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.Shove = window.Shove || {}) : (globalThis.Shove = globalThis.Shove || {}));
