// =========================================================
// HAND STRENGTH
// best(cards) takes 5 to 7 cards and returns the best five-card hand:
//   { score: [category, ...tiebreakers], cards: [5 cards], category, name, short }
// compare(a, b) > 0 when hand a beats hand b (works on best() results).
// Categories: 8 straight flush ... 0 high card. Aces play low in A-2-3-4-5.
// =========================================================
(function (S) {
  "use strict";
  const C = S.cards || (typeof require !== "undefined" ? require("./cards.js") : null);

  const CATEGORY = ["High card", "Pair", "Two pair", "Three of a kind", "Straight", "Flush", "Full house", "Four of a kind", "Straight flush"];
  const WORD = { 14: "Ace", 13: "King", 12: "Queen", 11: "Jack", 10: "Ten", 9: "Nine", 8: "Eight", 7: "Seven", 6: "Six", 5: "Five", 4: "Four", 3: "Three", 2: "Two" };
  const PLURAL = { 14: "Aces", 13: "Kings", 12: "Queens", 11: "Jacks", 10: "Tens", 9: "Nines", 8: "Eights", 7: "Sevens", 6: "Sixes", 5: "Fives", 4: "Fours", 3: "Threes", 2: "Twos" };

  // Score exactly five cards.
  function score5(cards) {
    const vals = cards.map(C.value).sort((a, b) => b - a);
    const flush = cards.every(c => C.suit(c) === C.suit(cards[0]));
    const counts = new Map();
    for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
    // groups: [count, value], biggest group first, then higher value
    const groups = [...counts.entries()].map(([v, n]) => [n, v]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);

    let straightHigh = 0;
    if (counts.size === 5) {
      if (vals[0] - vals[4] === 4) straightHigh = vals[0];
      else if (vals[0] === 14 && vals[1] === 5) straightHigh = 5;            // wheel: A-2-3-4-5
    }

    if (straightHigh && flush) return [8, straightHigh];
    if (groups[0][0] === 4) return [7, groups[0][1], groups[1][1]];
    if (groups[0][0] === 3 && groups[1][0] === 2) return [6, groups[0][1], groups[1][1]];
    if (flush) return [5, ...vals];
    if (straightHigh) return [4, straightHigh];
    if (groups[0][0] === 3) return [3, groups[0][1], groups[1][1], groups[2][1]];
    if (groups[0][0] === 2 && groups[1][0] === 2) return [2, groups[0][1], groups[1][1], groups[2][1]];
    if (groups[0][0] === 2) return [1, groups[0][1], groups[1][1], groups[2][1], groups[3][1]];
    return [0, ...vals];
  }

  function compareScores(a, b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const d = (a[i] || 0) - (b[i] || 0);
      if (d) return d;
    }
    return 0;
  }

  function describe(score) {
    const [cat, a, b] = score;
    switch (cat) {
      case 8: return a === 14 ? "Royal flush" : "Straight flush, " + WORD[a] + " high";
      case 7: return "Four " + PLURAL[a];
      case 6: return PLURAL[a] + " full of " + PLURAL[b];
      case 5: return "Flush, " + WORD[a] + " high";
      case 4: return "Straight, " + WORD[a] + " high";
      case 3: return "Three " + PLURAL[a];
      case 2: return PLURAL[a] + " and " + PLURAL[b];
      case 1: return "Pair of " + PLURAL[a];
      default: return WORD[a] + " high";
    }
  }

  // Best five of 5-7 cards (21 combinations at most).
  function best(cards) {
    if (!Array.isArray(cards) || cards.length < 5) return null;
    let top = null;
    const n = cards.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
      for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
        const s = score5(five);
        if (!top || compareScores(s, top.score) > 0) top = { score: s, cards: five };
      }
    top.category = top.score[0];
    top.name = describe(top.score);
    top.short = CATEGORY[top.score[0]];
    // order the five so the important cards come first (pairs before kickers), for display
    const rankOrder = new Map();
    top.cards.forEach(c => rankOrder.set(C.value(c), (rankOrder.get(C.value(c)) || 0) + 1));
    top.cards.sort((x, y) => rankOrder.get(C.value(y)) - rankOrder.get(C.value(x)) || C.value(y) - C.value(x));
    if (top.score[0] === 4 || top.score[0] === 8) {                          // straights: high to low, wheel ace last
      top.cards.sort((x, y) => C.value(y) - C.value(x));
      if (top.score[1] === 5) top.cards.push(top.cards.shift());
    }
    return top;
  }

  const compare = (a, b) => compareScores(a.score, b.score);

  // Just the score of the best five (no names, no sorting): for the win-chance math,
  // which scores thousands of boards.
  function bestScore(cards) {
    let top = null;
    const n = cards.length;
    const five = new Array(5);
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
      for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        five[0] = cards[a]; five[1] = cards[b]; five[2] = cards[c]; five[3] = cards[d]; five[4] = cards[e];
        const s = score5(five);
        if (!top || compareScores(s, top) > 0) top = s;
      }
    return top;
  }

  const api = { CATEGORY, score5, best, bestScore, compare, compareScores, describe };
  S.evaluator = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.Shove = window.Shove || {}) : (globalThis.Shove = globalThis.Shove || {}));
