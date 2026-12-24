// =========================================================
// THE SHOE: shuffling and dealing like a real table
//
// Stacks are arrays with index 0 = the TOP card (the next one dealt).
//
// Shuffle models
//   "casino"  A dealer's hand shuffle of a multi-deck stack, the way most
//             shoe games are shuffled: split the stack in two, take a grab of
//             about half a deck from each side, then riffle, riffle, strip,
//             riffle, and stack the result; repeat until both sides are used.
//             Riffles follow the Gilbert-Shannon-Reeds model (the standard
//             mathematical model of a real riffle: a binomial cut, then cards
//             drop from each half in proportion to its size). Like a real
//             hand shuffle it does NOT fully randomize a 6-deck stack: some
//             order from the last shoe's discards survives, as it does in
//             casinos.
//   "random"  A perfect Fisher-Yates shuffle (an automatic shuffler, or a
//             computer game).
// New decks are "washed" first (spread and mixed face down), modeled as a
// perfect shuffle of new-deck order.
//
// After the shuffle: a player cuts the stack (or you do), the dealer puts the
// cut card at the penetration (± a few cards: dealers eyeball it), and one
// card is burned face down. When the cut card comes out, that round is the
// last one; then the remaining cards and the discards are shuffled again.
// =========================================================
(function (T) {
  "use strict";
  const K = T.cards || (typeof require !== "undefined" ? require("./cards.js") : null);

  function freshStack(decks) {
    const out = [];
    for (let d = 0; d < decks; d++) out.push(...K.newDeckOrder(d));
    return out;
  }

  function fisherYates(a, rng) {
    const out = a.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Merge two packets the way a riffle does (GSR): each next card comes from
  // the left or right packet with probability proportional to cards left there.
  function merge(left, right, rng) {
    const out = [];
    let i = 0, j = 0;
    while (i < left.length || j < right.length) {
      const l = left.length - i, r = right.length - j;
      if (rng.int(l + r) < l) out.push(left[i++]); else out.push(right[j++]);
    }
    return out;
  }

  function riffle(a, rng) {
    const k = rng.binomial(a.length, 0.5);                // where the hands cut the packet
    return merge(a.slice(0, k), a.slice(k), rng);
  }

  // Strip: pull small packets off the top, each landing on top of the last,
  // which reverses the order of the packets.
  function strip(a, rng, min = 4, max = 10) {
    let out = [];
    let i = 0;
    while (i < a.length) {
      const n = Math.min(a.length - i, rng.range(min, max));
      out = a.slice(i, i + n).concat(out);
      i += n;
    }
    return out;
  }

  // Cut: the bottom part goes on top. at = number of cards lifted off the top.
  function cut(a, at) {
    return a.slice(at).concat(a.slice(0, at));
  }

  function casinoShuffle(stack, rng) {
    const mid = rng.binomial(stack.length, 0.5);
    let left = stack.slice(0, mid), right = stack.slice(mid);
    let out = [];
    while (left.length || right.length) {
      const g = rng.range(20, 32);                         // about half a deck per grab
      const a = left.splice(0, g), b = right.splice(0, g);
      let m = merge(a, b, rng);
      m = riffle(m, rng);
      m = strip(m, rng);
      m = riffle(m, rng);
      out = m.concat(out);                                 // finished grabs pile up
    }
    return out;
  }

  // Rising sequences: a classic measure of how well a riffle-shuffled pack is
  // mixed relative to a reference order (a perfect shuffle of n cards has
  // about n/2 of them; an unshuffled pack has 1).
  function risingSequences(a, reference) {
    const pos = new Map(reference.map((c, i) => [c, i]));
    const where = a.map(c => pos.get(c));
    const at = new Array(a.length);
    where.forEach((p, i) => { at[p] = i; });
    let runs = 1;
    for (let p = 1; p < at.length; p++) if (at[p] < at[p - 1]) runs++;
    return runs;
  }

  /**
   * Build a ready-to-deal shoe.
   *   stack: the cards to shuffle (top first), or null for new decks
   *   opts: { decks, model: "casino"|"random", penetration: 0..1, cutAt?: 0..1 (player's cut) }
   */
  function build(rng, stack, opts) {
    const decks = opts.decks;
    let cards = stack ? stack.slice() : fisherYates(freshStack(decks), rng);   // new decks get washed
    cards = opts.model === "random" ? fisherYates(cards, rng) : casinoShuffle(cards, rng);
    const n = cards.length;
    // Player cut: somewhere in the middle (casinos make you cut at least ~a deck in from either end)
    const lo = Math.round(n * 0.2), hi = Math.round(n * 0.8);
    const cutPos = opts.cutAt != null ? Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, opts.cutAt))) : rng.range(lo, hi);
    cards = cut(cards, cutPos);
    // Cut card: dealer places it at the penetration, give or take a few cards
    const pen = Math.min(0.95, Math.max(0.4, opts.penetration));
    // at least half a deck stays behind the cut card, so a full table can finish its round
    const cutCard = Math.min(n - 26, Math.max(52, Math.round(n * pen) + rng.range(-6, 6)));
    return { cards, pos: 0, cutCard, playerCut: cutPos, model: opts.model, seed: rng.seed };
  }

  // Spearman rank correlation between a shuffled stack and the order it came from.
  // About 0 after a perfect shuffle; far from 0 means big clumps kept their place
  // (negative means the big order was turned over, as stacking grabs does).
  function orderCorrelation(a, reference) {
    const pos = new Map(reference.map((c, i) => [c, i]));
    const n = a.length;
    let d2 = 0;
    a.forEach((c, i) => { const d = i - pos.get(c); d2 += d * d; });
    return 1 - (6 * d2) / (n * (n * n - 1));
  }

  const api = { freshStack, fisherYates, merge, riffle, strip, cut, casinoShuffle, risingSequences, orderCorrelation, build };
  T.shoe = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? (window.TC = window.TC || {}) : (globalThis.TC = globalThis.TC || {}));
