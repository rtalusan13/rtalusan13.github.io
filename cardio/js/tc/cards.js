// =========================================================
// CARDS + COUNTING SYSTEMS
// Every physical card in the shoe has its own id (0 .. 52*decks-1), so the
// screen can follow one card from the shoe to a hand to the discard rack.
//   rank(id) "A".."K"   suit(id) "s h d c"   value(id) 2..11 (ace 11, tens 10)
// Count tags are per rank; a running count for any system is computed from how
// many of each rank have been seen, so you can switch systems mid-shoe.
// =========================================================
(function (T) {
  "use strict";

  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K"];
  const SUITS = ["s", "h", "d", "c"];
  const SUIT_NAME = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
  const RANK_NAME = { A: "Ace", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", T: "Ten", J: "Jack", Q: "Queen", K: "King" };

  // Within one deck: index = suit * 13 + rank index.
  const rankIdx = id => (id % 52) % 13;
  const suitIdx = id => Math.floor((id % 52) / 13);
  const rank = id => RANKS[rankIdx(id)];
  const suit = id => SUITS[suitIdx(id)];
  const value = id => { const r = rankIdx(id); return r === 0 ? 11 : r >= 9 ? 10 : r + 1; };
  const label = id => (rank(id) === "T" ? "10" : rank(id));
  const name = id => RANK_NAME[rank(id)] + " of " + SUIT_NAME[suit(id)];
  const red = id => suit(id) === "h" || suit(id) === "d";
  // value bucket for counting: 0=A, 1..8 = 2..9, 9 = ten-value
  const bucket = id => { const r = rankIdx(id); return r >= 9 ? 9 : r; };

  // "New deck order" (how a fresh pack comes out of the box): A-K spades,
  // A-K diamonds, K-A clubs, K-A hearts.
  function newDeckOrder(deck) {
    const out = [];
    const base = deck * 52;
    for (let r = 0; r < 13; r++) out.push(base + 0 * 13 + r);           // spades A..K
    for (let r = 0; r < 13; r++) out.push(base + 2 * 13 + r);           // diamonds A..K
    for (let r = 12; r >= 0; r--) out.push(base + 3 * 13 + r);          // clubs K..A
    for (let r = 12; r >= 0; r--) out.push(base + 1 * 13 + r);          // hearts K..A
    return out;
  }

  /* ---------- Counting systems ----------
     tags by bucket: [A, 2, 3, 4, 5, 6, 7, 8, 9, ten] */
  const SYSTEMS = {
    hilo:    { name: "Hi-Lo",     level: 1, balanced: true,  tags: [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1], note: "The standard. 2-6 are +1, 7-9 are 0, tens and aces are −1." },
    ko:      { name: "KO",        level: 1, balanced: false, tags: [-1, 1, 1, 1, 1, 1, 1, 0, 0, -1], note: "Knock-Out: like Hi-Lo but 7 is +1. Unbalanced, so no true count: start at 4 − 4 × decks and bet up at the key count." },
    hiopt1:  { name: "Hi-Opt I",  level: 1, balanced: true,  tags: [0, 0, 1, 1, 1, 1, 0, 0, 0, -1],  note: "Aces and 2s are neutral; 3-6 are +1, tens −1. Pros side-count aces." },
    omega2:  { name: "Omega II",  level: 2, balanced: true,  tags: [0, 1, 1, 2, 2, 2, 1, 0, -1, -2], note: "Level two: 4-6 are +2, tens −2, 9 is −1. More accurate, harder to keep." },
    zen:     { name: "Zen",       level: 2, balanced: true,  tags: [-1, 1, 1, 2, 2, 2, 1, 0, 0, -2], note: "Level two with aces at −1." },
  };

  const tag = (system, id) => SYSTEMS[system].tags[bucket(id)];
  // Initial running count (KO starts below zero so its "pivot" lands near the true count).
  const irc = (system, decks) => (system === "ko" ? 4 - 4 * decks : 0);
  function runningCount(system, seen, decks) {      // seen: array of 10 bucket counts
    const t = SYSTEMS[system].tags;
    let rc = irc(system, decks);
    for (let b = 0; b < 10; b++) rc += t[b] * seen[b];
    return rc;
  }

  const api = { RANKS, SUITS, SUIT_NAME, RANK_NAME, rank, suit, value, label, name, red, bucket, rankIdx, newDeckOrder, SYSTEMS, tag, irc, runningCount };
  T.cards = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.TC = window.TC || {}) : (globalThis.TC = globalThis.TC || {}));
