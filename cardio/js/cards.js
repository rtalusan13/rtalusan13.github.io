// =========================================================
// CARDS
// A card is a two-character string: rank + suit, e.g. "Ah", "Td", "7c".
//   ranks: 2 3 4 5 6 7 8 9 T J Q K A     suits: s h d c
// parse() reads what people type (and later, what voice gives us):
//   "Ah Kd", "10h", "a♠ k♥", "ace of spades, king hearts" all work.
// Works in the browser (window.Shove.cards) and in Node (for tests).
// =========================================================
(function (S) {
  "use strict";

  const RANKS = "23456789TJQKA";
  const SUITS = "shdc";
  const SUIT_NAME = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
  const RANK_NAME = { 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", T: "Ten", J: "Jack", Q: "Queen", K: "King", A: "Ace" };

  const value = card => RANKS.indexOf(card[0]) + 2;      // "Ah" -> 14
  const suit = card => card[1];
  const rankLabel = card => (card[0] === "T" ? "10" : card[0]);
  const name = card => RANK_NAME[card[0]] + " of " + SUIT_NAME[card[1]];
  const isCard = c => typeof c === "string" && c.length === 2 && RANKS.includes(c[0]) && SUITS.includes(c[1]);

  function deck() {
    const out = [];
    for (const s of SUITS) for (const r of RANKS) out.push(r + s);
    return out;
  }

  // Words people say or type, mapped to rank / suit letters.
  const RANK_WORDS = {
    ace: "A", aces: "A", king: "K", kings: "K", queen: "Q", queens: "Q", jack: "J", jacks: "J",
    ten: "T", tens: "T", nine: "9", nines: "9", eight: "8", eights: "8", seven: "7", sevens: "7",
    six: "6", sixes: "6", five: "5", fives: "5", four: "4", fours: "4", three: "3", threes: "3",
    two: "2", twos: "2", deuce: "2", deuces: "2",
  };
  const SUIT_WORDS = {
    spade: "s", spades: "s", heart: "h", hearts: "h", diamond: "d", diamonds: "d", club: "c", clubs: "c",
    "♠": "s", "♤": "s", "♥": "h", "♡": "h", "♦": "d", "♢": "d", "♣": "c", "♧": "c",
  };

  // Returns { cards: ["Ah","Kd"], bad: ["zz"] } — bad holds tokens that weren't understood.
  function parse(text) {
    const cards = [];
    const bad = [];
    let src = String(text || "").toLowerCase();
    // 1) word form: "ace of spades", "king hearts"
    src = src.replace(/\b(ace|aces|king|kings|queen|queens|jack|jacks|ten|tens|nine|nines|eight|eights|seven|sevens|six|sixes|five|fives|four|fours|three|threes|two|twos|deuce|deuces|10|[2-9tjqka])\s*(?:of\s+)?(spades?|hearts?|diamonds?|clubs?)\b/g,
      (_, r, s) => " " + (RANK_WORDS[r] || r.toUpperCase().replace("10", "T")) + SUIT_WORDS[s] + " ");
    // 2) short form: "Ah", "10h", "a♠", "K♥"
    const token = /(10|[2-9tjqka])\s*([shdc♠♤♥♡♦♢♣♧])/gi;
    for (const part of src.split(/[\s,;/|+&]+|\band\b/).filter(Boolean)) {
      let m, found = false;
      token.lastIndex = 0;
      let rest = part;
      while ((m = token.exec(part))) {
        const r = m[1] === "10" ? "T" : m[1].toUpperCase();
        const s = SUIT_WORDS[m[2]] || m[2].toLowerCase();
        cards.push(r + s);
        rest = rest.replace(m[0], "");
        found = true;
      }
      if (!found || rest.replace(/[^a-z0-9]/gi, "")) bad.push(part);
    }
    return { cards, bad };
  }

  const api = { RANKS, SUITS, SUIT_NAME, RANK_NAME, value, suit, rankLabel, name, isCard, deck, parse };
  S.cards = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.Shove = window.Shove || {}) : (globalThis.Shove = globalThis.Shove || {}));
