// =========================================================
// THE BOOK: basic strategy + count-based index plays
//
// Basic strategy for 4-8 deck shoe games, built from the table rules
// (H17/S17, double after split, late surrender). It matches the standard
// published charts (e.g. Wizard of Odds' 4-8 deck charts).
//
// Index plays (Hi-Lo true count): the Illustrious 18 and the Fab 4 surrenders
// (Don Schlesinger, Blackjack Attack). Convention: make the index play when
// the true count is AT OR ABOVE the index; below it, play basic strategy.
// Where the dealer-hits-soft-17 index differs, both are listed.
//
// Codes: H hit, S stand, D double, P split, R surrender.
//   "Dh" double, else hit   "Ds" double, else stand
//   "Rh" surrender, else hit   "Rs" surrender, else stand   "Rp" surrender, else split
// =========================================================
(function (T) {
  "use strict";
  const R = T.rules || (typeof require !== "undefined" ? require("./rules.js") : null);
  const K = T.cards || (typeof require !== "undefined" ? require("./cards.js") : null);

  const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];          // dealer upcards (11 = ace)

  function hardCode(t, up, r) {
    if (t <= 8) return "H";
    if (t === 9) return up >= 3 && up <= 6 ? "Dh" : "H";
    if (t === 10) return up <= 9 ? "Dh" : "H";
    if (t === 11) return up === 11 ? (r.h17 ? "Dh" : "H") : "Dh";
    if (t === 12) return up >= 4 && up <= 6 ? "S" : "H";
    if (t === 13 || t === 14) return up <= 6 ? "S" : "H";
    if (t === 15) return up <= 6 ? "S" : (up === 10 || (up === 11 && r.h17)) ? "Rh" : "H";
    if (t === 16) return up <= 6 ? "S" : up >= 9 ? "Rh" : "H";
    if (t === 17) return up === 11 && r.h17 ? "Rs" : "S";
    return "S";
  }

  function softCode(t, up, r) {
    if (t === 13 || t === 14) return up === 5 || up === 6 ? "Dh" : "H";
    if (t === 15 || t === 16) return up >= 4 && up <= 6 ? "Dh" : "H";
    if (t === 17) return up >= 3 && up <= 6 ? "Dh" : "H";
    if (t === 18) return up === 2 ? (r.h17 ? "Ds" : "S") : up <= 6 ? "Ds" : up <= 8 ? "S" : "H";
    if (t === 19) return up === 6 && r.h17 ? "Ds" : "S";
    return t <= 12 ? "H" : "S";
  }

  // Returns a code, or null to play the hand as a hard total.
  function pairCode(v, up, r) {
    if (v === 11) return "P";
    if (v === 10 || v === 5) return null;
    if (v === 9) return up === 7 || up >= 10 ? null : "P";            // stand on 18 vs 7, 10, A
    if (v === 8) return up === 11 && r.h17 && r.surrender ? "Rp" : "P";
    if (v === 7) return up <= 7 ? "P" : null;
    if (v === 6) return up <= 6 && (up > 2 || r.das) ? "P" : null;
    if (v === 4) return (up === 5 || up === 6) && r.das ? "P" : null;
    if (v === 3 || v === 2) return up <= 7 && (up > 3 || r.das) ? "P" : null;
    return null;
  }

  // Raw chart code for a starting situation, for the chart pages.
  function chartCode(kind, n, up, r) {
    if (kind === "hard") return hardCode(n, up, r);
    if (kind === "soft") return softCode(n, up, r);
    return pairCode(n, up, r) || (n === 11 ? softCode(12, up, r) : hardCode(n * 2, up, r));
  }

  // Turn a code into an action the player can actually take right now.
  function resolve(code, can, fallback) {
    switch (code) {
      case "Dh": return can.double ? "D" : "H";
      case "Ds": return can.double ? "D" : "S";
      case "Rh": return can.surrender ? "R" : "H";
      case "Rs": return can.surrender ? "R" : "S";
      case "Rp": return can.surrender ? "R" : can.split ? "P" : fallback();
      case "P": return can.split ? "P" : fallback();
      default: return code;
    }
  }

  /**
   * Basic strategy for a hand. can: { double, split, surrender } (what's legal now).
   */
  function basic(ids, upId, r, can) {
    const up = K.value(upId);
    const h = R.info(ids);
    const asTotal = () => resolve(h.soft ? softCode(h.total, up, r) : hardCode(h.total, up, r), can, () => "H");
    const pv = R.pairValue(ids);
    if (pv && can.split) {
      const pc = pairCode(pv, up, r);
      if (pc) return resolve(pc, can, asTotal);
    }
    return asTotal();
  }

  /* ---------- Index plays ---------- */
  // { id, label, kind: "hard"|"pair"|"ins"|"sur", total, up, play, s17, h17 }
  const DEVIATIONS = [
    { id: "ins", label: "Insurance", kind: "ins", up: 11, play: "I", s17: 3, h17: 3, rank: 1 },
    { id: "16v10", label: "16 vs 10", kind: "hard", total: 16, up: 10, play: "S", s17: 0, h17: 0, rank: 2 },
    { id: "15v10", label: "15 vs 10", kind: "hard", total: 15, up: 10, play: "S", s17: 4, h17: 4, rank: 3 },
    { id: "TTv5", label: "10,10 vs 5", kind: "pair", total: 10, up: 5, play: "P", s17: 5, h17: 5, rank: 4 },
    { id: "TTv6", label: "10,10 vs 6", kind: "pair", total: 10, up: 6, play: "P", s17: 4, h17: 4, rank: 5 },
    { id: "10v10", label: "10 vs 10", kind: "hard", total: 10, up: 10, play: "D", s17: 4, h17: 4, rank: 6 },
    { id: "12v3", label: "12 vs 3", kind: "hard", total: 12, up: 3, play: "S", s17: 2, h17: 2, rank: 7 },
    { id: "12v2", label: "12 vs 2", kind: "hard", total: 12, up: 2, play: "S", s17: 3, h17: 3, rank: 8 },
    { id: "11vA", label: "11 vs A", kind: "hard", total: 11, up: 11, play: "D", s17: 1, h17: -1, rank: 9 },
    { id: "9v2", label: "9 vs 2", kind: "hard", total: 9, up: 2, play: "D", s17: 1, h17: 1, rank: 10 },
    { id: "10vA", label: "10 vs A", kind: "hard", total: 10, up: 11, play: "D", s17: 4, h17: 3, rank: 11 },
    { id: "9v7", label: "9 vs 7", kind: "hard", total: 9, up: 7, play: "D", s17: 3, h17: 3, rank: 12 },
    { id: "16v9", label: "16 vs 9", kind: "hard", total: 16, up: 9, play: "S", s17: 5, h17: 5, rank: 13 },
    { id: "13v2", label: "13 vs 2", kind: "hard", total: 13, up: 2, play: "S", s17: -1, h17: -1, rank: 14 },
    { id: "12v4", label: "12 vs 4", kind: "hard", total: 12, up: 4, play: "S", s17: 0, h17: 0, rank: 15 },
    { id: "12v5", label: "12 vs 5", kind: "hard", total: 12, up: 5, play: "S", s17: -2, h17: -2, rank: 16 },
    { id: "12v6", label: "12 vs 6", kind: "hard", total: 12, up: 6, play: "S", s17: -1, h17: -3, rank: 17 },
    { id: "13v3", label: "13 vs 3", kind: "hard", total: 13, up: 3, play: "S", s17: -2, h17: -2, rank: 18 },
    // Fab 4 surrenders (late surrender, first two cards)
    { id: "14v10s", label: "14 vs 10", kind: "sur", total: 14, up: 10, play: "R", s17: 3, h17: 3, fab: true },
    { id: "15v10s", label: "15 vs 10", kind: "sur", total: 15, up: 10, play: "R", s17: 0, h17: 0, fab: true },
    { id: "15v9s", label: "15 vs 9", kind: "sur", total: 15, up: 9, play: "R", s17: 2, h17: 2, fab: true },
    { id: "15vAs", label: "15 vs A", kind: "sur", total: 15, up: 11, play: "R", s17: 1, h17: -1, fab: true },
    { id: "16v8s", label: "16 vs 8", kind: "sur", total: 16, up: 8, play: "R", s17: null, h17: 4, fab: true },
  ];

  const indexFor = (d, r) => (r.h17 ? d.h17 : d.s17);
  const PLAY_WORD = { H: "Hit", S: "Stand", D: "Double", P: "Split", R: "Surrender", I: "Take insurance" };

  /**
   * The full decision: basic strategy, then any index play for this true count.
   *   tc: Hi-Lo true count, or null to play basic strategy only.
   * Returns { action, basic, dev: { label, index, play, applied } | null, close }
   *   close: the true count is within half a point of an index (either play is defensible
   *   depending on how you round your deck estimate).
   */
  function decide(ids, upId, r, can, tc) {
    const base = basic(ids, upId, r, can);
    const out = { action: base, basic: base, dev: null, close: false };
    if (tc == null) return out;
    const up = K.value(upId);
    const h = R.info(ids);
    const pv = R.pairValue(ids);
    const near = idx => Math.abs(tc - idx) < 0.5;

    // 1) surrender indices (only when surrender is possible now)
    if (can.surrender && !h.soft) {
      const d = DEVIATIONS.find(x => x.kind === "sur" && x.total === h.total && x.up === up && indexFor(x, r) != null);
      if (d && pv !== 8) {                                    // 8,8 splits (or surrenders vs A by the chart)
        const idx = indexFor(d, r);
        if (tc >= idx) { out.action = "R"; out.dev = { label: d.label, index: idx, play: "R", applied: base !== "R" }; }
        else if (base === "R") {
          out.action = basic(ids, upId, r, { ...can, surrender: false });
          out.dev = { label: d.label, index: idx, play: "R", applied: true, below: true };
        }
        out.close = near(idx);
        if (out.action === "R") return out;
      }
    }
    // 2) splitting tens
    if (pv === 10 && can.split) {
      const d = DEVIATIONS.find(x => x.kind === "pair" && x.up === up);
      if (d) {
        const idx = indexFor(d, r);
        out.close = near(idx);
        if (tc >= idx) { out.action = "P"; out.dev = { label: d.label, index: idx, play: "P", applied: true }; return out; }
      }
    }
    // 3) hard totals: stand / double indices
    if (!h.soft && (!pv || pv === 10 || pairCode(pv, up, r) == null || !can.split)) {
      const d = DEVIATIONS.find(x => x.kind === "hard" && x.total === h.total && x.up === up);
      if (d && out.action !== "R") {
        const idx = indexFor(d, r);
        out.close = out.close || near(idx);
        const at = tc >= idx;
        if (d.play === "S") {
          // stand at or above the index; below it, hit
          const want = at ? "S" : "H";
          if (want !== out.action) { out.dev = { label: d.label, index: idx, play: "S", applied: true, below: !at }; out.action = want; }
        } else if (d.play === "D" && can.double) {
          const want = at ? "D" : base === "D" ? "H" : base;
          if (want !== out.action) { out.dev = { label: d.label, index: idx, play: "D", applied: true, below: !at }; out.action = want; }
        }
      }
    }
    return out;
  }

  function insurance(tc) { return tc != null && tc >= 3; }

  // Hi-Lo betting ramp for a 6-deck game (units of the table minimum): a common 1-to-8 spread.
  function betUnits(tc) {
    if (tc == null || tc < 2) return 1;
    if (tc < 3) return 2;
    if (tc < 4) return 4;
    if (tc < 5) return 6;
    return 8;
  }

  const api = { UPS, hardCode, softCode, pairCode, chartCode, basic, decide, insurance, betUnits, DEVIATIONS, indexFor, PLAY_WORD };
  T.strategy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.TC = window.TC || {}) : (globalThis.TC = globalThis.TC || {}));
