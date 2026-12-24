// =========================================================
// TABLE RULES + HAND MATH
// Defaults are a typical Las Vegas Strip shoe game: 6 decks, dealer hits soft
// 17, double on any two cards, double after split, late surrender, blackjack
// pays 3:2, dealer peeks for blackjack, split to 4 hands, split aces get one
// card each and can't be resplit, cut card around 75%.
// =========================================================
(function (T) {
  "use strict";
  const K = T.cards || (typeof require !== "undefined" ? require("./cards.js") : null);

  const DEFAULTS = {
    decks: 6,
    h17: true,            // dealer hits soft 17
    das: true,            // double after split
    surrender: true,      // late surrender (after the dealer checks for blackjack)
    bjPays: 1.5,          // 3:2 (6:5 = 1.2)
    penetration: 0.75,
    maxHands: 4,          // split up to four hands
    resplitAces: false,
    hitSplitAces: false,  // split aces get one card each
    shuffle: "casino",
    minBet: 25,
    maxBet: 1000,
  };

  // { total, soft, bust, cards }
  function info(ids) {
    let total = 0, aces = 0;
    for (const id of ids) { const v = K.value(id); total += v; if (v === 11) aces++; }
    while (total > 21 && aces) { total -= 10; aces--; }
    return { total, soft: aces > 0, bust: total > 21, n: ids.length };
  }

  const isNatural = (ids, fromSplit) => !fromSplit && ids.length === 2 && info(ids).total === 21;

  // Pair for splitting: two cards of the same value (any two ten-value cards count).
  const pairValue = ids => (ids.length === 2 && K.value(ids[0]) === K.value(ids[1]) ? K.value(ids[0]) : 0);

  function dealerHits(ids, rules) {
    const h = info(ids);
    return h.total < 17 || (h.total === 17 && h.soft && rules.h17);
  }

  function describe(ids, fromSplit) {
    const h = info(ids);
    if (isNatural(ids, fromSplit)) return "Blackjack";
    if (h.bust) return "Bust " + h.total;
    return (h.soft && h.total < 21 ? "Soft " : "") + h.total;
  }

  function summary(r) {
    return [r.decks + " decks", r.h17 ? "H17" : "S17", r.das ? "DAS" : "No DAS", r.surrender ? "Late surrender" : "No surrender",
      r.bjPays === 1.5 ? "BJ 3:2" : "BJ 6:5", Math.round(r.penetration * 100) + "% pen"].join(" · ");
  }

  const api = { DEFAULTS, info, isNatural, pairValue, dealerHits, describe, summary };
  T.rules = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.TC = window.TC || {}) : (globalThis.TC = globalThis.TC || {}));
