// =========================================================
// CARDS ON SCREEN: card faces, empty slots, and the card picker.
// Four-color suits (spades ink, hearts red, diamonds blue, clubs green) so
// cards read at a glance across a table.
//
// openPicker(slots, start, onChange)
//   slots: [{ label: "Board card 1", get: () => card|null, set: card => {} }]
//   Tap a rank, then a suit. Cards used in other slots can't be picked twice.
//   After a pick it jumps to the next empty slot. Keys: rank (A K Q J T/0 9-2)
//   then suit (S H D C); Backspace clears; Esc closes.
// =========================================================
(function (S) {
  "use strict";
  const { el, svg, icon } = S.util;
  const C = S.cards;

  const SUIT_SVG = {
    s: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.2s8.3 6.1 8.3 11.6a4.4 4.4 0 0 1-7 3.6l1.3 4.4H9.4l1.3-4.4a4.4 4.4 0 0 1-7-3.6C3.7 8.3 12 2.2 12 2.2z"/></svg>',
    h: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 21.2S3.4 15.6 3.4 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.6 2.4c0 6.2-8.6 11.8-8.6 11.8z"/></svg>',
    d: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.2 19.4 12 12 21.8 4.6 12z"/></svg>',
    c: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="currentColor"><circle cx="12" cy="7.4" r="4.3"/><circle cx="7" cy="13.6" r="4.3"/><circle cx="17" cy="13.6" r="4.3"/><path d="M10.6 13h2.8l1.4 8.6H9.2z"/></g></svg>',
  };
  const RANK_ORDER = "AKQJT98765432";

  function cardEl(card, { size = 44, cls = "" } = {}) {
    if (!card) return el("span", { class: "pcard back " + cls, style: { "--w": size + "px" }, "aria-hidden": "true" });
    return el("span", { class: "pcard " + cls, dataset: { suit: card[1] }, style: { "--w": size + "px" }, role: "img", "aria-label": C.name(card) },
      el("b", null, C.rankLabel(card)), svg(SUIT_SVG[card[1]]));
  }

  // A clickable place for a card.
  function slotEl(card, { size = 44, label, onclick, active = false, cls = "" } = {}) {
    const b = el("button", { type: "button", class: "slot " + (card ? "filled " : "") + (active ? "active " : "") + cls, style: { "--w": size + "px" }, "aria-label": label + ": " + (card ? C.name(card) + ". Change" : "empty. Pick a card"), onclick });
    b.append(card ? cardEl(card, { size }) : el("span", { class: "slot-plus" }, icon("plus", Math.round(size * 0.42))));
    return b;
  }

  /* ---------- Picker ---------- */
  const P = { dlg: null, slots: [], i: 0, rank: null, onChange: null };

  function build() {
    const dlg = el("dialog", { class: "sheet picker", "aria-labelledby": "picker-title" });
    dlg.addEventListener("close", () => { if (P.onChange) P.onChange(); });
    dlg.addEventListener("keydown", onKey);
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });     // tap outside closes
    document.body.append(dlg);
    P.dlg = dlg;
  }

  function used() {
    const u = new Set();
    P.slots.forEach((s, j) => { const c = s.get(); if (c && j !== P.i) u.add(c); });
    return u;
  }

  function render() {
    const slot = P.slots[P.i];
    const u = used();
    const current = slot.get();
    const head = el("div", { class: "sheet-head" },
      el("div", null,
        el("p", { class: "eyebrow" }, "Pick a card · " + (P.i + 1) + " of " + P.slots.length),
        el("h2", { id: "picker-title", class: "sheet-title" }, slot.label)),
      el("button", { type: "button", class: "iconbtn", "aria-label": "Close", onclick: () => P.dlg.close() }, icon("close")));

    const ranks = el("div", { class: "ranks", role: "group", "aria-label": "Rank" },
      [...RANK_ORDER].map(r => {
        const free = C.SUITS.split("").some(s => !u.has(r + s));
        return el("button", {
          type: "button", class: "rankbtn" + (P.rank === r ? " on" : ""), disabled: !free,
          "aria-pressed": P.rank === r ? "true" : "false", "aria-label": C.RANK_NAME[r],
          onclick: () => { P.rank = r; S.sound.play("tap"); render(); focusFirstSuit(); },
        }, r === "T" ? "10" : r);
      }));

    const suits = el("div", { class: "suits", role: "group", "aria-label": "Suit" },
      C.SUITS.split("").map(s => {
        const card = P.rank ? P.rank + s : null;
        const taken = card && u.has(card);
        return el("button", {
          type: "button", class: "suitbtn", dataset: { suit: s }, disabled: !P.rank || taken,
          "aria-label": C.SUIT_NAME[s] + (taken ? " (already used)" : ""),
          onclick: () => choose(card),
        }, svg(SUIT_SVG[s]), el("span", null, C.SUIT_NAME[s]));
      }));

    const dots = el("div", { class: "pdots", "aria-hidden": "true" },
      P.slots.map((s, j) => el("button", { type: "button", tabindex: "-1", class: "pdot" + (j === P.i ? " on" : "") + (s.get() ? " done" : ""), onclick: () => { P.i = j; P.rank = null; render(); } })));

    const foot = el("div", { class: "sheet-foot" },
      el("button", { type: "button", class: "btn ghost sm", disabled: !current, onclick: () => { slot.set(null); P.rank = null; if (P.onChange) P.onChange(); render(); } }, icon("trash", 18), "Clear"),
      el("span", { class: "spacer" }),
      el("button", { type: "button", class: "btn ghost sm", disabled: P.i === 0, onclick: () => { P.i--; P.rank = null; render(); } }, icon("left", 18), "Back"),
      el("button", { type: "button", class: "btn cyan sm", onclick: () => P.dlg.close() }, "Done"));

    P.dlg.replaceChildren(el("div", { class: "sheet-inner" }, head,
      el("div", { class: "sheet-body picker-body" },
        el("div", { class: "picker-now" }, current ? cardEl(current, { size: 64 }) : el("span", { class: "pcard ghost", style: { "--w": "64px" } }, P.rank ? (P.rank === "T" ? "10" : P.rank) : "?"),
          el("p", { class: "muted small" }, P.rank ? "Now the suit." : "Tap the rank first, then the suit. Keyboard: A then S = A♠.")),
        ranks, suits, dots),
      foot));
  }

  function focusFirstSuit() {
    const b = P.dlg.querySelector(".suitbtn:not([disabled])");
    if (b) b.focus();
  }

  function choose(card) {
    if (!card) return;
    P.slots[P.i].set(card);
    S.sound.play("deal");
    if (P.onChange) P.onChange();
    P.rank = null;
    // next empty slot after this one (then wrap); close when every slot is full
    const n = P.slots.length;
    for (let k = 1; k <= n; k++) {
      const j = (P.i + k) % n;
      if (!P.slots[j].get()) { P.i = j; render(); P.dlg.querySelector(".rankbtn:not([disabled])")?.focus(); return; }
    }
    P.dlg.close();
  }

  function onKey(e) {
    if (e.target.tagName === "INPUT") return;
    const k = e.key.toLowerCase();
    const rank = { a: "A", k: "K", q: "Q", j: "J", t: "T", 0: "T", 1: "T", 9: "9", 8: "8", 7: "7", 6: "6", 5: "5", 4: "4", 3: "3", 2: "2" }[k];
    if (rank && !(P.rank && "shdc".includes(k))) { P.rank = rank; render(); e.preventDefault(); return; }
    if (P.rank && "shdc".includes(k)) {
      const card = P.rank + k;
      if (!used().has(card)) choose(card); else S.sound.play("nope");
      e.preventDefault();
      return;
    }
    if (k === "backspace") { P.slots[P.i].set(null); P.rank = null; if (P.onChange) P.onChange(); render(); e.preventDefault(); }
  }

  function openPicker(slots, start = 0, onChange = null) {
    if (!P.dlg) build();
    P.slots = slots; P.i = start; P.rank = null; P.onChange = onChange;
    render();
    if (!P.dlg.open) P.dlg.showModal();
    P.dlg.querySelector(".rankbtn:not([disabled])")?.focus();
  }

  S.cardui = { SUIT_SVG, cardEl, slotEl, openPicker };
})(window.Shove = window.Shove || {});
