// =========================================================
// ENGINE: No-Limit Hold'em betting, pots and payouts
//
// Pure game logic on a plain JSON object (no screen code), so it can be
// saved, undone (the app keeps snapshots) and tested in Node.
//
//   newGame(opts)          -> state            set up a table
//   startHand(st)          posts blinds, picks who acts first
//   legal(st)              what the player to act may do
//   act(st, {type, to})    fold | check | call | bet | raise | allin
//   nextStreet(st)         after the dealer deals the flop / turn / river
//   pots(st)               main pot + side pots, with who can win each
//   judge(st, board, holes)  best hands -> winners of each pot
//   settle(st, winnersByPot) pays the pots, ends the hand
//   rebuy / gift / setStack / sitOut / setBlinds / addPlayer   between hands
//   seal(st, id, cards)    a player's hole cards, typed in private (see below)
//   equity(board, holes)   win chances when every live hand is known
//
// Phases: "between" (no hand running), "betting", "street" (betting round
// over, waiting for the dealer to deal), "showdown" (cards to compare),
// "results" (pots paid; next hand starts from here).
//
// Rules followed: heads-up button posts the small blind and acts first
// pre-flop; a short all-in big blind still makes the bet a full big blind;
// a raise must be at least the last full raise; an all-in that is less than
// a full raise does not reopen the betting to players who already acted;
// a bet nobody can match comes back as "uncalled"; odd chips from a split go
// to the winner closest to the left of the button.
// =========================================================
(function (S) {
  "use strict";
  const E = S.evaluator || (typeof require !== "undefined" ? require("./evaluator.js") : null);
  const C = S.cards || (typeof require !== "undefined" ? require("./cards.js") : null);

  const STREETS = ["Pre-flop", "Flop", "Turn", "River"];
  const BOARD_AT = [0, 3, 4, 5];                     // board cards out once each street starts

  const byId = (st, id) => st.players.find(p => p.id === id);
  const rotate = (ids, id) => {                        // ids in seat order, starting left of id
    const i = ids.indexOf(id);
    return i < 0 ? ids.slice() : ids.slice(i + 1).concat(ids.slice(0, i + 1));
  };
  const toInt = n => Math.max(0, Math.round(Number(n) || 0));

  /* ---------- Table ---------- */

  function newGame({ players, sb, bb, buyIn, ante = 0, code = "", button = null }) {
    if (!players || players.length < 2) throw new Error("Need at least two players");
    sb = toInt(sb); bb = toInt(bb); buyIn = toInt(buyIn); ante = toInt(ante);
    if (bb < 1 || sb < 0 || sb > bb) throw new Error("Blinds must be 0 < small ≤ big");
    if (buyIn < 1) throw new Error("Buy-in must be at least 1");
    const st = {
      v: 1,
      code,
      created: Date.now(),
      config: { sb, bb, buyIn, ante },
      players: players.map(p => ({
        id: p.id, name: p.name, color: p.color, face: p.face,
        stack: buyIn, bought: buyIn, out: false, pots: 0, best: 0, joined: 0, history: [buyIn],
      })),
      button: button && players.some(p => p.id === button) ? button : players[0].id,
      handNo: 0,
      phase: "between",
      hand: null,
      ledger: [],
      biggest: null,
    };
    st.players.forEach(p => st.ledger.push({ type: "buyin", id: p.id, amount: buyIn, hand: 0 }));
    return st;
  }

  // Can this player take part in the next hand?
  const dealable = p => p.stack > 0 && !p.out;

  function startHand(st) {
    if (st.phase === "betting" || st.phase === "street" || st.phase === "showdown") throw new Error("A hand is already running");
    const seat = st.players.map(p => p.id);
    const dealt = st.players.filter(dealable).map(p => p.id);
    if (dealt.length < 2) throw new Error("Need at least two players with chips");
    const first = st.handNo === 0;
    st.handNo++;

    // The button moves to the next player who is dealt in (hand 1: the chosen first dealer).
    st.button = first && dealt.includes(st.button) ? st.button : rotate(seat, st.button).find(id => dealt.includes(id));
    const order = rotate(seat, st.button).filter(id => dealt.includes(id));     // left of button ... button
    const heads = order.length === 2;
    const sbId = heads ? st.button : order[0];
    const bbId = heads ? order[0] : order[1];

    const h = st.hand = {
      no: st.handNo, street: 0, ids: seat.filter(id => dealt.includes(id)),
      button: st.button, sbId, bbId,
      bets: {}, contrib: {}, folded: {}, allIn: {}, acted: {},
      currentBet: 0, lastRaise: st.config.bb, toAct: null,
      board: [], holes: {}, sealed: {}, log: [], runout: false, result: null, start: {},
    };
    for (const id of h.ids) { h.bets[id] = 0; h.contrib[id] = 0; h.start[id] = byId(st, id).stack; }

    const { sb, bb, ante } = st.config;
    if (ante > 0) for (const id of h.ids) logPost(st, id, put(st, id, ante, false), "ante");
    logPost(st, sbId, put(st, sbId, sb), "sb");
    logPost(st, bbId, put(st, bbId, bb), "bb");
    h.currentBet = bb;
    h.lastRaise = bb;
    st.phase = "betting";
    h.toAct = nextToAct(st, bbId);
    if (!h.toAct) endRound(st);                                    // everyone all-in from the blinds
    return st;
  }

  // Move chips from a stack into the hand. Returns the amount actually put in.
  function put(st, id, amount, toStreet = true) {
    const h = st.hand, p = byId(st, id);
    const a = Math.min(toInt(amount), p.stack);
    p.stack -= a;
    h.contrib[id] += a;
    if (toStreet) h.bets[id] += a;
    if (p.stack === 0) h.allIn[id] = true;
    return a;
  }

  function logPost(st, id, amount, type) {
    st.hand.log.push({ id, type, amount, street: 0, allIn: !!st.hand.allIn[id] });
  }

  /* ---------- Whose turn ---------- */

  const liveIds = st => st.hand.ids.filter(id => !st.hand.folded[id]);
  const activeIds = st => liveIds(st).filter(id => !st.hand.allIn[id]);      // can still bet

  function needsAction(st, id) {
    const h = st.hand;
    if (h.folded[id] || h.allIn[id]) return false;
    if (h.bets[id] < h.currentBet) return true;                             // owes chips
    if (h.acted[id]) return false;
    return activeIds(st).some(x => x !== id);                               // someone could still respond
  }

  function nextToAct(st, fromId) {
    for (const id of rotate(st.hand.ids, fromId)) if (needsAction(st, id)) return id;
    return null;
  }

  function legal(st) {
    const h = st.hand;
    if (!h || st.phase !== "betting" || !h.toAct) return null;
    const id = h.toAct, p = byId(st, id);
    const toCall = Math.max(0, h.currentBet - h.bets[id]);
    const maxTo = h.bets[id] + p.stack;                                     // all-in, as a street total
    const othersActive = activeIds(st).some(x => x !== id);
    const canRaise = p.stack > toCall && othersActive && !h.acted[id];      // acted flags clear on a full raise
    return {
      id,
      toCall,
      callAmount: Math.min(toCall, p.stack),
      callIsAllIn: toCall > 0 && p.stack <= toCall,
      canCheck: toCall === 0,
      canCall: toCall > 0,
      canRaise,
      isBet: h.currentBet === 0,                                            // "Bet" vs "Raise"
      minTo: Math.min(h.currentBet + h.lastRaise, maxTo),
      maxTo,
      canAllIn: canRaise || (toCall > 0 && p.stack <= toCall),
      stack: p.stack,
      street: h.street,
      currentBet: h.currentBet,
      betNow: h.bets[id],
      pot: potTotal(st),
    };
  }

  /* ---------- Actions ---------- */

  function act(st, action) {
    const h = st.hand;
    const L = legal(st);
    if (!L) throw new Error("Nobody is due to act");
    const id = L.id;
    let type = action.type;
    let to = action.to;
    let allIn = false;

    if (type === "allin") {
      allIn = true;
      if (L.canRaise && L.maxTo > h.currentBet) { type = "raise"; to = L.maxTo; }
      else if (L.canCall) type = "call";
      else throw new Error("All-in isn't possible here");
    }
    if (type === "bet") type = "raise";

    if (type === "fold") {
      h.folded[id] = true;
      if (h.sealed) delete h.sealed[id];                // folded cards are mucked, never shown
    } else if (type === "check") {
      if (!L.canCheck) throw new Error("Can't check: there's a bet to call");
    } else if (type === "call") {
      if (!L.canCall) throw new Error("Nothing to call");
      put(st, id, L.callAmount);
    } else if (type === "raise") {
      if (!L.canRaise) throw new Error("Raising isn't allowed here");
      to = Math.min(toInt(to), L.maxTo);
      const isAllIn = to === L.maxTo;
      if (to <= h.currentBet) throw new Error("A raise must go above the current bet");
      if (to < h.currentBet + h.lastRaise && !isAllIn) throw new Error("Minimum " + (L.isBet ? "bet" : "raise") + " is to " + (h.currentBet + h.lastRaise));
      put(st, id, to - h.bets[id]);
      const raiseBy = to - h.currentBet;
      if (raiseBy >= h.lastRaise) { h.lastRaise = raiseBy; h.acted = {}; } // full raise: everyone may act again
      h.currentBet = to;
      allIn = allIn || isAllIn;
    } else {
      throw new Error("Unknown action " + type);
    }

    h.acted[id] = true;
    h.log.push({ id, type: L.isBet && type === "raise" ? "bet" : type, to: type === "raise" ? to : undefined, amount: type === "call" ? L.callAmount : undefined, allIn: allIn || !!h.allIn[id], street: h.street });

    if (liveIds(st).length === 1) return finishUncontested(st);
    const next = nextToAct(st, id);
    if (next) { h.toAct = next; return st; }
    return endRound(st);
  }

  // Betting round over: gather the bets into the pot and decide what's next.
  function endRound(st) {
    const h = st.hand;
    h.toAct = null;
    for (const id of h.ids) h.bets[id] = 0;
    if (liveIds(st).length === 1) return finishUncontested(st);
    if (h.street === 3) { st.phase = "showdown"; return st; }
    if (activeIds(st).length <= 1) { h.runout = true; st.phase = "showdown"; return st; }   // no more betting: deal it out
    st.phase = "street";
    return st;
  }

  function nextStreet(st) {
    if (st.phase !== "street") throw new Error("The betting round isn't over yet");
    const h = st.hand;
    h.street++;
    for (const id of h.ids) h.bets[id] = 0;
    h.currentBet = 0;
    h.lastRaise = st.config.bb;
    h.acted = {};
    st.phase = "betting";
    h.toAct = nextToAct(st, h.button);
    if (!h.toAct) return endRound(st);
    return st;
  }

  function finishUncontested(st) {
    for (const id of st.hand.ids) st.hand.bets[id] = 0;
    return settle(st, null, null);
  }

  /* ---------- Pots ---------- */

  // Main pot first, then side pots. Each: { amount, eligible: [ids], refund? }.
  // collectedOnly: leave out the bets still in front of players this street.
  function pots(st, collectedOnly = false) {
    const h = st.hand;
    if (!h) return [];
    const amt = id => h.contrib[id] - (collectedOnly ? h.bets[id] : 0);
    const live = liveIds(st);
    const levels = [...new Set(live.map(amt))].filter(v => v > 0).sort((a, b) => a - b);
    const out = [];
    let prev = 0;
    for (const level of levels) {
      let amount = 0;
      for (const id of h.ids) amount += Math.min(amt(id), level) - Math.min(amt(id), prev);
      out.push({ amount, eligible: live.filter(id => amt(id) >= level) });
      prev = level;
    }
    let extra = 0;                                                         // folded players who put in more than anyone still in
    for (const id of h.ids) extra += Math.max(0, amt(id) - prev);
    if (extra) {
      if (out.length) out[out.length - 1].amount += extra;
      else out.push({ amount: extra, eligible: live });
    }
    const last = out[out.length - 1];
    if (live.length > 1 && last && last.eligible.length === 1) last.refund = true;   // nobody matched it
    return out.filter(p => p.amount > 0);
  }

  const potTotal = st => (st.hand ? st.hand.ids.reduce((s, id) => s + st.hand.contrib[id], 0) : 0);

  /* ---------- Showdown ---------- */

  // board: 5 cards; holes: { id: [c1, c2] }. Players without two cards can't win.
  function judge(st, board, holes) {
    const h = st.hand;
    const hands = {};
    if (board && board.length === 5) {
      for (const id of liveIds(st)) {
        const hc = holes && holes[id];
        if (hc && hc.length === 2) hands[id] = E.best(board.concat(hc));
      }
    }
    const winnersByPot = pots(st).map(pot => {
      if (pot.eligible.length === 1) return pot.eligible.slice();
      let top = [];
      for (const id of pot.eligible) {
        if (!hands[id]) continue;
        if (!top.length) { top = [id]; continue; }
        const c = E.compare(hands[id], hands[top[0]]);
        if (c > 0) top = [id];
        else if (c === 0) top.push(id);
      }
      return top;
    });
    return { hands, winnersByPot, ranked: Object.keys(hands).sort((a, b) => E.compare(hands[b], hands[a])) };
  }

  // Pays every pot. winnersByPot[i] lists who splits pot i (ignored for one-player pots).
  function settle(st, winnersByPot, hands, cards) {
    const h = st.hand;
    if (!h || h.result) throw new Error("No hand to settle");
    const list = pots(st);
    const order = rotate(h.ids, h.button);                                  // odd chips: left of the button first
    const payouts = {};
    const result = list.map((pot, i) => {
      let winners = pot.eligible.length === 1 ? pot.eligible : ((winnersByPot && winnersByPot[i]) || []);
      winners = order.filter(id => winners.includes(id) && pot.eligible.includes(id));
      if (!winners.length) throw new Error("Pick who wins " + (i === 0 ? "the main pot" : "side pot " + i));
      const share = Math.floor(pot.amount / winners.length);
      let odd = pot.amount - share * winners.length;
      const paid = {};
      for (const id of winners) {
        paid[id] = share + (odd > 0 ? 1 : 0);
        if (odd > 0) odd--;
        payouts[id] = (payouts[id] || 0) + paid[id];
      }
      return { amount: pot.amount, eligible: pot.eligible, winners, paid, refund: !!pot.refund, oddChips: pot.amount % winners.length };
    });

    for (const id in payouts) byId(st, id).stack += payouts[id];
    const won = result.filter(r => !r.refund);
    const total = won.reduce((s, r) => s + r.amount, 0);
    for (const r of won) for (const id of r.winners) {
      const p = byId(st, id);
      p.pots++;
      p.best = Math.max(p.best, r.paid[id]);
    }
    if (total > 0 && (!st.biggest || total > st.biggest.amount)) {
      st.biggest = { amount: total, hand: h.no, winners: won.length ? won[0].winners.slice() : [] };
    }
    for (const p of st.players) p.history.push(p.stack);
    h.result = { pots: result, payouts, hands: hands || null, cards: cards || null, uncontested: liveIds(st).length === 1 };
    h.toAct = null;
    st.phase = "results";
    return st;
  }

  /* ---------- Sealed hands ----------
     A player types their two cards in private any time before showdown.
     They're kept with the hand, never drawn on the table, and used to score
     the showdown. Only the board is checked here: checking against other
     sealed hands would tell this player what someone else holds. Clashes are
     caught at showdown instead. */

  function seal(st, id, cards) {
    const h = st.hand;
    if (!h || h.result || st.phase === "results") throw new Error("Cards can be sealed while a hand is running");
    if (!h.ids.includes(id) || h.folded[id]) throw new Error("That player isn't in this hand");
    if (!Array.isArray(cards) || cards.length !== 2 || !cards.every(C.isCard)) throw new Error("A hand is two cards");
    if (cards[0] === cards[1]) throw new Error("That's the same card twice");
    if (cards.some(c => h.board.includes(c))) throw new Error("One of those cards is on the board");
    h.sealed = h.sealed || {};
    h.sealed[id] = cards.slice();
    return st;
  }

  function unseal(st, id) {
    const h = st.hand;
    if (h && h.sealed) delete h.sealed[id];
    return st;
  }

  const sealedIds = st => (st.hand && st.hand.sealed ? Object.keys(st.hand.sealed).filter(id => !st.hand.folded[id]) : []);

  /* ---------- Win chances ----------
     For when nobody can bet any more (everyone left is all in) and every live
     hand is known: deal out every possible rest of the board (exact when two
     cards or fewer are missing, otherwise a few thousand random boards).
     Returns { share: {id: 0..1}, tie: 0..1, exact } where share counts a split as a part-win. */

  function equity(board, holes, { samples = 4000, random = Math.random } = {}) {
    const ids = Object.keys(holes);
    const known = new Set(board.concat(...ids.map(id => holes[id])));
    const rest = C.deck().filter(c => !known.has(c));
    const need = 5 - board.length;
    const share = Object.fromEntries(ids.map(id => [id, 0]));
    let ties = 0, n = 0;
    const run = full => {
      let top = null, who = [];
      for (const id of ids) {
        const s = E.bestScore(full.concat(holes[id]));
        const c = top ? E.compareScores(s, top) : 1;
        if (c > 0) { top = s; who = [id]; } else if (c === 0) who.push(id);
      }
      for (const id of who) share[id] += 1 / who.length;
      if (who.length > 1) ties++;
      n++;
    };
    if (need <= 0) run(board.slice(0, 5));
    else if (need === 1) for (const a of rest) run(board.concat(a));
    else if (need === 2) for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) run(board.concat(rest[i], rest[j]));
    else {
      const pool = rest.slice();
      for (let k = 0; k < samples; k++) {
        for (let i = 0; i < need; i++) {                // partial shuffle: the first `need` cards are random
          const j = i + Math.floor(random() * (pool.length - i));
          const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        run(board.concat(pool.slice(0, need)));
      }
    }
    for (const id of ids) share[id] /= n;
    return { share, tie: ties / n, exact: need <= 2, boards: n };
  }

  /* ---------- Between hands: the bank ---------- */

  const canBank = st => st.phase === "between" || st.phase === "results";
  function needBank(st) { if (!canBank(st)) throw new Error("The bank opens between hands"); }

  function rebuy(st, id, amount) {
    needBank(st);
    const p = byId(st, id), a = toInt(amount);
    if (!p || a < 1) throw new Error("Pick a player and an amount");
    p.stack += a; p.bought += a;
    st.ledger.push({ type: "rebuy", id, amount: a, hand: st.handNo });
    return st;
  }

  function gift(st, from, to, amount) {
    needBank(st);
    const a = byId(st, from), b = byId(st, to), n = toInt(amount);
    if (!a || !b || from === to) throw new Error("Pick two different players");
    if (n < 1 || n > a.stack) throw new Error(a.name + " has " + a.stack + " to give");
    a.stack -= n; b.stack += n;
    st.ledger.push({ type: "gift", from, to, amount: n, hand: st.handNo });
    return st;
  }

  function setStack(st, id, amount) {
    needBank(st);
    const p = byId(st, id), n = toInt(amount);
    if (!p) throw new Error("Pick a player");
    st.ledger.push({ type: "fix", id, amount: n - p.stack, hand: st.handNo });
    p.stack = n;
    return st;
  }

  function sitOut(st, id, out) {                                            // takes effect from the next hand
    const p = byId(st, id);
    if (p) p.out = !!out;
    return st;
  }

  function setBlinds(st, sb, bb, ante = st.config.ante) {
    needBank(st);
    sb = toInt(sb); bb = toInt(bb); ante = toInt(ante);
    if (bb < 1 || sb > bb) throw new Error("Blinds must be 0 < small ≤ big");
    st.config.sb = sb; st.config.bb = bb; st.config.ante = ante;
    st.ledger.push({ type: "blinds", sb, bb, ante, hand: st.handNo });
    return st;
  }

  function addPlayer(st, player, buyIn = st.config.buyIn) {
    needBank(st);
    if (st.players.length >= 10) throw new Error("The table seats ten");
    const n = toInt(buyIn);
    st.players.push({
      id: player.id, name: player.name, color: player.color, face: player.face,
      stack: n, bought: n, out: false, pots: 0, best: 0, joined: st.handNo,
      history: st.players[0].history.map(() => null).slice(0, -1).concat([n]),
    });
    st.ledger.push({ type: "buyin", id: player.id, amount: n, hand: st.handNo });
    return st;
  }

  // Every chip on the table: stacks plus whatever is in an unsettled hand.
  function chipTotal(st) {
    let t = st.players.reduce((s, p) => s + p.stack, 0);
    if (st.hand && !st.hand.result) t += potTotal(st);
    return t;
  }

  const api = {
    STREETS, BOARD_AT, byId, rotate, newGame, startHand, legal, act, nextStreet, pots, potTotal,
    judge, settle, rebuy, gift, setStack, sitOut, setBlinds, addPlayer, canBank, chipTotal, liveIds, activeIds,
    seal, unseal, sealedIds, equity,
  };
  S.engine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.Shove = window.Shove || {}) : (globalThis.Shove = globalThis.Shove || {}));
