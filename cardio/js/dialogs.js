// =========================================================
// PANELS THAT POP UP: showdown, standings, bank, menu, break, how-to, confirm
// All are native <dialog>s: Esc closes them, focus stays inside, and screen
// readers announce them properly.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, signed, icon, plural, pick } = S.util;
  const E = S.engine;
  const A = S.avatars;
  const C = S.cards;
  const app = () => S.app;
  const player = (st, id) => E.byId(st, id);

  let n = 0;
  function sheet({ title, eyebrow = "", cls = "", body = [], foot = null, onClose = null }) {
    const id = "dlg-" + (++n);
    const dlg = el("dialog", { class: "sheet " + cls, "aria-labelledby": id });
    const bodyBox = el("div", { class: "sheet-body" });
    const footBox = el("div", { class: "sheet-foot" });
    const titleEl = el("h2", { id, class: "sheet-title" }, title);
    const eyebrowEl = el("p", { class: "eyebrow" }, eyebrow);
    dlg.append(el("div", { class: "sheet-inner" },
      el("div", { class: "sheet-head" }, el("div", null, eyebrowEl, titleEl),
        el("button", { type: "button", class: "iconbtn", "aria-label": "Close", onclick: () => dlg.close() }, icon("close"))),
      bodyBox, footBox));
    const api = {
      dlg,
      set(newBody, newFoot) {
        bodyBox.replaceChildren(...[newBody].flat().filter(Boolean));
        footBox.replaceChildren(...[newFoot].flat().filter(Boolean));
        footBox.hidden = !footBox.childNodes.length;
        // a scrolling area with nothing to tab to must be focusable itself, so keyboards can scroll it
        if (bodyBox.querySelector("button, input, select, a[href], summary, [tabindex]")) bodyBox.removeAttribute("tabindex");
        else bodyBox.setAttribute("tabindex", "0");
      },
      title(t, e) { titleEl.textContent = t; if (e != null) eyebrowEl.textContent = e; },
      close: () => dlg.close(),
    };
    api.set(body, foot);
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", () => { dlg.remove(); if (onClose) onClose(); });
    document.body.append(dlg);
    dlg.showModal();
    return api;
  }

  function confirm({ title, text, yes = "Yes", no = "Cancel", onYes, danger = true }) {
    const s = sheet({ title, cls: "small", body: el("p", { class: "lead" }, text) });
    s.set(el("p", { class: "lead" }, text), [
      el("button", { type: "button", class: "btn ghost", onclick: () => s.close() }, no),
      el("button", { type: "button", class: "btn " + (danger ? "pink" : ""), onclick: () => { s.close(); onYes(); } }, yes)]);
    return s;
  }

  /* ---------- Showdown ---------- */
  let sdSheet = null;

  function sdState() {
    const a = app(), st = a.st, h = st.hand;
    let sd = a.ui.showdown;
    if (!sd || sd.hand !== h.no) {
      sd = a.ui.showdown = {
        hand: h.no, mode: "cards", noshow: {}, picks: null, errors: {},
        board: [0, 1, 2, 3, 4].map(i => h.board[i] || null),
        holes: Object.fromEntries(E.liveIds(st).map(id => [id, [null, null]])),
      };
    }
    return sd;
  }
  const isSealed = (st, id) => !!(st.hand.sealed && st.hand.sealed[id]);

  function showdown() {
    const a = app();
    const st = a.st;
    if (!st || st.phase !== "showdown" || sdSheet) return;
    const h = st.hand;
    sdState();
    sdSheet = sheet({
      title: "Showdown!", eyebrow: "Hand " + h.no + " · " + fmt(E.potTotal(st)) + " in the pot", cls: "showdown wide",
      onClose: () => { sdSheet = null; },
    });
    renderShowdown();
  }

  function sdSlots() {
    const a = app(), sd = a.ui.showdown, st = a.st;
    const slots = sd.board.map((_, i) => ({ label: "Board card " + (i + 1), get: () => sd.board[i], set: c => { sd.board[i] = c; } }));
    for (const id of E.liveIds(st)) {
      if (sd.noshow[id] || isSealed(st, id)) continue;
      const nm = player(st, id).name;
      [0, 1].forEach(k => slots.push({ label: nm + "'s " + (k ? "second" : "first") + " card", key: id, get: () => sd.holes[id][k], set: c => { sd.holes[id][k] = c; } }));
    }
    return slots;
  }

  function usedExcept(skip) {
    const sd = app().ui.showdown;
    const u = new Set();
    sd.board.forEach((c, i) => { if (c && !(skip.board && skip.board.includes(i))) u.add(c); });
    for (const id in sd.holes) sd.holes[id].forEach((c, k) => { if (c && !(skip.id === id)) u.add(c); });
    return u;
  }

  // Typed cards: "Ah Kd" into the right slots, refusing duplicates.
  function typeInto(target, text) {
    const a = app(), sd = a.ui.showdown;
    const want = target === "board" ? 5 : 2;
    const { cards, bad } = C.parse(text);
    const used = target === "board" ? usedExcept({ board: [0, 1, 2, 3, 4] }) : usedExcept({ id: target });
    const dupe = cards.find((c, i) => used.has(c) || cards.indexOf(c) !== i);
    let err = "";
    if (bad.length) err = "Didn't understand “" + bad[0] + "”. Try Ah, 10d, K♠.";
    else if (dupe) err = C.name(dupe) + " is already used.";
    else if (cards.length > want) err = "That's " + cards.length + " cards; " + (target === "board" ? "the board has 5." : "a hand has 2.");
    sd.errors[target] = err;
    if (!err) {
      const dest = target === "board" ? sd.board : sd.holes[target];
      for (let i = 0; i < want; i++) dest[i] = cards[i] || null;
      if (cards.length) S.sound.play("deal");
    }
    renderShowdown();
  }

  function renderShowdown() {
    if (!sdSheet) return;
    const a = app(), st = a.st, sd = a.ui.showdown, h = st.hand;
    const live = E.liveIds(st);
    const slots = sdSlots();
    const slotIndex = (pred) => slots.findIndex(pred);
    const pickFrom = i => S.cardui.openPicker(slots, i, renderShowdown);

    const modes = el("div", { class: "seg", role: "tablist", "aria-label": "How to decide" },
      el("button", { type: "button", role: "tab", "aria-selected": sd.mode === "cards" ? "true" : "false", class: sd.mode === "cards" ? "on" : "", onclick: () => { sd.mode = "cards"; renderShowdown(); } }, icon("eye", 18), "Score the cards"),
      el("button", { type: "button", role: "tab", "aria-selected": sd.mode === "manual" ? "true" : "false", class: sd.mode === "manual" ? "on" : "", onclick: () => { sd.mode = "manual"; renderShowdown(); } }, icon("crown", 18), "Pick winners myself"));

    if (sd.mode === "manual") return renderManual(modes);

    const boardFull = sd.board.every(Boolean);
    const sealedShowing = live.filter(id => !sd.noshow[id] && isSealed(st, id));
    const hands = {};
    // sealed hands are never scored on screen before the reveal
    if (boardFull) for (const id of live) if (!sd.noshow[id] && !isSealed(st, id) && sd.holes[id].every(Boolean)) hands[id] = S.evaluator.best(sd.board.concat(sd.holes[id]));
    const ranked = Object.keys(hands).sort((x, y) => S.evaluator.compare(hands[y], hands[x]));
    const leader = sealedShowing.length ? null : ranked[0];

    const typeBox = (target, placeholder, label) => {
      const input = el("input", { type: "text", class: "type-cards", placeholder, "aria-label": label, autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
      input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); typeInto(target, input.value); } });
      input.addEventListener("change", () => typeInto(target, input.value));
      return input;
    };

    const boardRow = el("section", { class: "sd-board" },
      el("div", { class: "sd-label" }, el("b", null, "Board"), h.runout && h.street < 3 ? el("small", null, "Deal it out: all five cards") : null),
      el("div", { class: "sd-slots" }, sd.board.map((c, i) => S.cardui.slotEl(c, { size: 52, label: "Board card " + (i + 1), onclick: () => pickFrom(i) }))),
      typeBox("board", "or type: 2c 7d 9h Jd Ks", "Type the board cards"),
      sd.errors.board ? el("p", { class: "err" }, sd.errors.board) : null);

    const rows = el("ul", { class: "sd-players" }, live.map(id => {
      const p = player(st, id), hd = hands[id], out = !!sd.noshow[id];
      if (!out && isSealed(st, id)) {
        return el("li", { class: "sd-row sealed", style: { "--pc": p.color } },
          el("span", { class: "sd-ava", html: A.avatar(p.face, p.color, "allin") }),
          el("div", { class: "sd-who" }, el("b", null, p.name), el("span", { class: "sd-hand" }, st.reveal === "all" ? "Sealed: shown when you score" : "Sealed: shown only if it wins")),
          el("span", { class: "sealed-chip" }, icon("lock", 18), "Sealed"),
          el("span"),
          el("label", { class: "check" },
            el("input", { type: "checkbox", checked: false, onchange: e => { sd.noshow[id] = e.target.checked; renderShowdown(); } }),
            el("span", null, "Mucked")));
      }
      const lead = hd && leader && S.evaluator.compare(hd, hands[leader]) === 0;
      return el("li", { class: "sd-row" + (out ? " noshow" : "") + (lead ? " leading" : ""), style: { "--pc": p.color } },
        el("span", { class: "sd-ava", html: A.avatar(p.face, p.color, lead ? "win" : out ? "folded" : "allin") }),
        el("div", { class: "sd-who" },
          el("b", null, p.name),
          el("span", { class: "sd-hand" }, out ? "Didn't show: can't win" : hd ? hd.name : (boardFull ? "Pick two cards" : "Waiting for the board")),
          lead ? el("span", { class: "tag tag-won" }, ranked.filter(x => S.evaluator.compare(hands[x], hands[leader]) === 0).length > 1 ? "Tied best" : "Best hand") : null),
        out ? el("span", { class: "sd-slots" }) : el("div", { class: "sd-slots" }, [0, 1].map(k => S.cardui.slotEl(sd.holes[id][k], { size: 46, label: p.name + " card " + (k + 1), onclick: () => pickFrom(slotIndex(s => s.key === id && s.label.includes(k ? "second" : "first"))) }))),
        out ? null : typeBox(id, "Ah Kd", "Type " + p.name + "'s cards"),
        el("label", { class: "check" },
          el("input", { type: "checkbox", checked: out, onchange: e => { sd.noshow[id] = e.target.checked; if (e.target.checked) sd.holes[id] = [null, null]; renderShowdown(); } }),
          el("span", null, "Mucked")),
        sd.errors[id] ? el("p", { class: "err" }, sd.errors[id]) : null);
    }));

    const showing = live.filter(id => !sd.noshow[id]);
    const known = id => isSealed(st, id) || sd.holes[id].every(Boolean);
    const ready = boardFull && showing.length > 0 && showing.every(known);
    const firstEmpty = slots.findIndex(s => !s.get());
    // Win chances while the board is still coming (nobody can bet any more, so it gives nothing away)
    let oddsBox = null;
    const partial = sd.board.filter(Boolean);
    if (!boardFull && showing.length > 1 && showing.every(known) && sd.board.every((c, i) => !c || i < partial.length)) {
      const holes = Object.fromEntries(showing.map(id => [id, isSealed(st, id) ? st.hand.sealed[id] : sd.holes[id]]));
      const all = partial.concat(...Object.values(holes));
      if (new Set(all).size === all.length) oddsBox = S.secret.oddsBars(st, S.secret.odds(partial, holes), "Win chances with " + (partial.length ? partial.length + " board cards out" : "no board yet"));
    }
    sdSheet.set([
      modes,
      el("p", { class: "muted small" }, sealedShowing.length ? "Sealed hands score themselves; enter the board and any open hands." : "Tap a slot to pick a card, or type them in. Hands score as you go."),
      boardRow, oddsBox, rows,
      el("p", { class: "soon" }, icon("camera", 18), icon("mic", 18), "Photo and voice entry are on the way."),
    ], [
      firstEmpty >= 0 ? el("button", { type: "button", class: "btn ghost", onclick: () => pickFrom(firstEmpty) }, icon("plus", 18), "Next empty card") : null,
      el("span", { class: "spacer" }),
      el("button", { type: "button", class: "btn lg", disabled: !ready, onclick: () => score() }, "Score it!", icon("right"))]);
  }

  function score() {
    const a = app(), st = a.st, sd = sdState(), h = st.hand;
    const board = sd.board.slice();
    const holes = {};
    for (const id of E.liveIds(st)) if (!sd.noshow[id]) holes[id] = isSealed(st, id) ? h.sealed[id].slice() : sd.holes[id].slice();
    // a sealed card can clash with the board or another hand (typos happen); catch it now, at showdown
    const seen = new Map();
    board.forEach(c => seen.set(c, "board"));
    const clash = new Set();
    for (const id in holes) for (const c of holes[id]) {
      if (seen.has(c)) { clash.add(id); if (seen.get(c) !== "board") clash.add(seen.get(c)); }
      else seen.set(c, id);
    }
    if (clash.size) {
      const names = [...clash].map(id => player(st, id).name).join(" and ");
      S.fx.toast("Two of the cards entered are the same card (" + names + "). " + ([...clash].some(id => isSealed(st, id)) ? "Seal again or mark mucked." : "Fix the cards."), "bad");
      S.sound.play("nope");
      return false;
    }
    const j = E.judge(st, board, holes);
    const empty = j.winnersByPot.findIndex(w => !w.length);
    if (empty >= 0) {
      S.fx.toast("Nobody who showed can win " + (empty ? "side pot " + empty : "the main pot") + ". Pick winners yourself.", "bad");
      sd.mode = "manual";
      if (sdSheet) renderShowdown(); else showdown();
      return false;
    }
    // Who gets turned over: everyone who showed openly, plus sealed hands that win something
    // (or every sealed hand, if the table shows them all).
    const winners = new Set(j.winnersByPot.flat());
    const shown = Object.keys(holes).filter(id => !isSealed(st, id) || st.reveal === "all" || winners.has(id));
    const mucked = Object.keys(holes).filter(id => !shown.includes(id));
    const pick = obj => Object.fromEntries(shown.filter(id => obj[id]).map(id => [id, obj[id]]));
    const closeIt = () => { if (sdSheet) sdSheet.close(); };
    return a.commit("showdown", s => {
      s.hand.board = board;
      s.hand.holes = pick(holes);
      E.settle(s, j.winnersByPot, pick(j.hands), { board, holes: pick(holes) });
      s.hand.result.mucked = mucked;
      s.hand.result.sealed = Object.keys(holes).filter(id => isSealed(st, id));
      delete s.hand.sealed;                              // losing sealed hands are gone for good
    }, () => { closeIt(); S.table.celebrate(); });
  }

  // From the dock: every hand still in is sealed and the board is logged, so score straight away
  function revealSealed() {
    const a = app(), st = a.st;
    if (!st || st.phase !== "showdown") return;
    const sd = sdState();
    sd.board = [0, 1, 2, 3, 4].map(i => st.hand.board[i] || sd.board[i] || null);
    if (!sd.board.every(Boolean)) { showdown(); return; }
    score();
  }

  function renderManual(modes) {
    const a = app(), st = a.st, sd = a.ui.showdown;
    const pots = E.pots(st);
    if (!sd.picks || sd.picks.length !== pots.length) sd.picks = pots.map(p => (p.eligible.length === 1 ? p.eligible.slice() : []));
    const list = el("ol", { class: "manual-pots" }, pots.map((pot, i) => {
      const label = pot.refund ? "Uncalled bet" : pots.filter(x => !x.refund).length > 1 ? (i === 0 ? "Main pot" : "Side pot " + i) : "The pot";
      return el("li", null,
        el("div", { class: "mp-head" }, el("b", null, label), el("span", { class: "mp-amt" }, fmt(pot.amount)),
          el("small", null, pot.eligible.length === 1 ? "Goes back to the only player in it" : "Tap the winner. Tap two or more to split.")),
        el("div", { class: "mp-who" }, pot.eligible.map(id => {
          const p = player(st, id), on = sd.picks[i].includes(id);
          return el("button", { type: "button", class: "who-pick" + (on ? " on" : ""), "aria-pressed": on ? "true" : "false", disabled: pot.eligible.length === 1, style: { "--pc": p.color },
            onclick: () => { sd.picks[i] = on ? sd.picks[i].filter(x => x !== id) : sd.picks[i].concat(id); S.sound.play("tap"); renderShowdown(); } },
          el("span", { class: "mini-ava", html: A.avatar(p.face, p.color, on ? "win" : "") }), p.name);
        })));
    }));
    const ready = sd.picks.every(w => w.length);
    sdSheet.set([modes, el("p", { class: "muted small" }, "For mucked hands, chopped pots, or when typing cards is slower than pointing."), list], [
      el("span", { class: "spacer" }),
      el("button", { type: "button", class: "btn lg", disabled: !ready, onclick: () => {
        const picks = sd.picks.map(w => w.slice());
        a.commit("pick winners", s => E.settle(s, picks, null, null), () => { if (sdSheet) sdSheet.close(); S.table.celebrate(); });
      } }, "Pay it out", icon("right"))]);
  }

  /* ---------- Standings ---------- */
  function spark(p, width = 132, height = 34) {
    const pts = p.history.map((v, i) => [i, v]).filter(([, v]) => v != null);
    if (pts.length < 2) return el("span", { class: "spark empty" }, "–");
    const vals = pts.map(([, v]) => v);
    const lo = Math.min(...vals, p.bought), hi = Math.max(...vals, p.bought, 1);
    const x = i => 3 + ((i - pts[0][0]) / Math.max(1, pts[pts.length - 1][0] - pts[0][0])) * (width - 6);
    const y = v => height - 3 - ((v - lo) / Math.max(1, hi - lo)) * (height - 6);
    const line = pts.map(([i, v]) => x(i).toFixed(1) + "," + y(v).toFixed(1)).join(" ");
    const last = pts[pts.length - 1];
    return S.util.svg('<svg class="spark" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + " " + height + '" role="img" aria-label="Stack over the night, from ' + fmt(vals[0]) + " to " + fmt(vals[vals.length - 1]) + '">' +
      '<line x1="0" x2="' + width + '" y1="' + y(p.bought).toFixed(1) + '" y2="' + y(p.bought).toFixed(1) + '" class="spark-base"/>' +
      '<polyline points="' + line + '" fill="none" stroke="' + p.color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<circle cx="' + x(last[0]).toFixed(1) + '" cy="' + y(last[1]).toFixed(1) + '" r="3.5" fill="' + p.color + '" stroke="#1b1530" stroke-width="1.5"/></svg>');
  }

  function standings({ final = false } = {}) {
    const st = app().st;
    if (!st) return;
    // Ranked by net (chips minus everything bought in), so rebuys don't look like winning.
    const sorted = st.players.slice().sort((x, y) => (y.stack - y.bought) - (x.stack - x.bought) || y.stack - x.stack);
    const big = st.biggest;
    const body = [
      el("div", { class: "statchips" },
        el("span", { class: "statchip" }, el("small", null, "Hands"), el("b", null, fmt(st.handNo))),
        el("span", { class: "statchip" }, el("small", null, "Biggest pot"), el("b", null, big ? fmt(big.amount) : "–"), big && big.winners.length ? el("em", null, big.winners.map(id => (player(st, id) || {}).name).join(" & ") + " · hand " + big.hand) : null),
        el("span", { class: "statchip" }, el("small", null, "Chips on the table"), el("b", null, fmt(E.chipTotal(st))))),
      el("ol", { class: "standings" + (final ? " final" : "") }, sorted.map((p, i) => {
        const net = p.stack - p.bought;
        return el("li", { style: { "--pc": p.color } },
          el("span", { class: "st-rank" + (i === 0 ? " first" : "") }, i === 0 && st.handNo ? icon("crown", 20) : i + 1),
          el("span", { class: "st-ava", html: A.avatar(p.face, p.color, i === 0 && st.handNo ? "win" : p.stack === 0 ? "sad" : "") }),
          el("span", { class: "st-main" },
            el("b", { class: "st-name" }, p.name, p.out ? el("small", null, " · sitting out") : null),
            el("small", { class: "st-sub" }, plural(p.pots, "pot") + " won" + (p.best ? " · best " + fmt(p.best) : "") + " · in for " + fmt(p.bought))),
          spark(p),
          el("span", { class: "st-num" }, el("b", null, fmt(p.stack)), el("small", { class: net >= 0 ? "up" : "down" }, signed(net))));
      })),
    ];
    const s = sheet({ title: final ? "Champion: " + sorted[0].name : "The standings", eyebrow: "Table " + st.code + (final ? " · final" : ""), cls: "standings-sheet" + (final ? " final" : "") });
    s.set(body, final ? [
      el("button", { type: "button", class: "btn ghost", onclick: () => s.close() }, "Keep playing"),
      el("button", { type: "button", class: "btn", onclick: () => { s.close(); S.lobby.newTable(); } }, "New table")]
      : [el("button", { type: "button", class: "btn cyan", onclick: () => s.close() }, "Back to the table")]);
    if (final) { S.fx.confetti(140); S.sound.play("win"); }
  }

  /* ---------- Bank ---------- */
  function bank() {
    const a = app();
    if (!a.st) return;
    const s = sheet({ title: "The bank", eyebrow: "Rebuys, gifts, fixes and seats", cls: "bank wide" });
    const render = () => {
      const st = a.st;
      const open = E.canBank(st);
      const opts = (sel) => st.players.map(p => el("option", { value: p.id, selected: p.id === sel }, p.name + " (" + fmt(p.stack) + ")"));
      const select = (id, label, sel) => el("span", { class: "select" }, el("select", { id, "aria-label": label }, opts(sel)));
      const num = (id, label, value) => el("input", { type: "number", id, inputmode: "numeric", min: 0, value, "aria-label": label });
      const val = id => s.dlg.querySelector("#" + id).value;
      const done = msg => () => { S.sound.play("chip"); S.fx.toast(msg); render(); };

      const forms = el("div", { class: "bank-grid" },
        el("section", { class: "bank-card", style: { "--accent": "var(--lime)" } },
          el("h3", null, icon("plus", 18), "Rebuy"),
          el("p", { class: "muted small" }, "Host approves: adds chips and counts toward what they've put in."),
          select("rb-who", "Player"), num("rb-amt", "Amount", st.config.buyIn),
          el("button", { type: "button", class: "btn lime sm", disabled: !open, onclick: () => { const id = val("rb-who"), n = +val("rb-amt"); a.commit("rebuy for " + player(st, id).name, x => E.rebuy(x, id, n), done(player(a.st, id).name + " rebought " + fmt(n))); } }, "Approve rebuy")),
        el("section", { class: "bank-card", style: { "--accent": "var(--pink)" } },
          el("h3", null, icon("gift", 18), "Gift chips"),
          el("p", { class: "muted small" }, "One player gives chips to another. Shows up in the ledger."),
          el("label", { class: "mini-label", for: "gf-from" }, "From"), select("gf-from", "From"),
          el("label", { class: "mini-label", for: "gf-to" }, "To"), select("gf-to", "To", st.players[1] && st.players[1].id),
          num("gf-amt", "Amount", st.config.bb * 10),
          el("button", { type: "button", class: "btn pink sm", disabled: !open, onclick: () => { const f = val("gf-from"), t = val("gf-to"), n = +val("gf-amt"); a.commit("gift", x => E.gift(x, f, t, n), done(player(a.st, f).name + " gave " + player(a.st, t).name + " " + fmt(n))); } }, "Send gift")),
        el("section", { class: "bank-card", style: { "--accent": "var(--cyan)" } },
          el("h3", null, icon("edit", 18), "Fix a stack"),
          el("p", { class: "muted small" }, "Correct a miscount. Sets the stack to exactly this."),
          select("fx-who", "Player"), num("fx-amt", "New stack", st.players[0].stack),
          el("button", { type: "button", class: "btn cyan sm", disabled: !open, onclick: () => { const id = val("fx-who"), n = +val("fx-amt"); a.commit("fix " + player(st, id).name + "'s stack", x => E.setStack(x, id, n), done(player(a.st, id).name + " now has " + fmt(n))); } }, "Set stack")),
        el("section", { class: "bank-card", style: { "--accent": "var(--yellow)" } },
          el("h3", null, icon("bank", 18), "Blinds"),
          el("div", { class: "trio" },
            el("label", null, el("span", { class: "mini-label" }, "Small"), num("bl-sb", "Small blind", st.config.sb)),
            el("label", null, el("span", { class: "mini-label" }, "Big"), num("bl-bb", "Big blind", st.config.bb)),
            el("label", null, el("span", { class: "mini-label" }, "Ante"), num("bl-an", "Ante", st.config.ante))),
          el("button", { type: "button", class: "btn sm", disabled: !open, onclick: () => { const sb = +val("bl-sb"), bb = +val("bl-bb"), an = +val("bl-an"); a.commit("blinds " + sb + "/" + bb, x => E.setBlinds(x, sb, bb, an), done("Blinds are now " + fmt(sb) + "/" + fmt(bb))); } }, "Update blinds")));

      const seats = el("section", { class: "bank-seats" },
        el("h3", null, icon("users", 18), "Seats", el("small", null, " · changes apply from the next hand")),
        el("ul", null, st.players.map(p => el("li", { style: { "--pc": p.color } },
          el("span", { class: "mini-ava", html: A.avatar(p.face, p.color, p.out ? "folded" : "") }),
          el("b", null, p.name), el("span", { class: "muted" }, fmt(p.stack)),
          el("button", { type: "button", class: "toggle" + (p.out ? "" : " on"), role: "switch", "aria-checked": p.out ? "false" : "true", "aria-label": p.name + " playing", onclick: () => a.commit(p.name + (p.out ? " sits in" : " sits out"), x => E.sitOut(x, p.id, !p.out), done(p.name + (p.out ? " is back in" : " sits out next hand"))) }, el("span", null, p.out ? "Sitting out" : "Playing"))))),
        st.players.length < 10 ? el("div", { class: "row gap addrow" },
          el("input", { type: "text", id: "add-name", maxlength: 14, placeholder: "New player's name", "aria-label": "New player's name" }),
          el("button", { type: "button", class: "btn lime sm", disabled: !open, onclick: () => {
            const nm = val("add-name").trim() || "Player " + (st.players.length + 1);
            const pl = { id: S.util.uid(), name: nm, color: A.nextColor(st.players.map(p => p.color)), face: A.randomFace() };
            a.commit("seat " + nm, x => E.addPlayer(x, pl), done(nm + " sits down with " + fmt(st.config.buyIn)));
          } }, icon("plus", 18), "Seat them")) : null);

      const ledger = el("section", { class: "ledger" },
        el("h3", null, "Ledger"),
        el("ol", null, st.ledger.slice().reverse().map(l => el("li", null, el("span", { class: "muted" }, l.hand ? "Hand " + l.hand : "Start"), ledgerText(st, l)))));

      s.set([open ? null : el("p", { class: "note" }, "The bank opens between hands. Sitting out works any time and starts next hand."), forms, seats, ledger],
        [el("button", { type: "button", class: "btn cyan", onclick: () => s.close() }, "Done")]);
    };
    render();
  }

  function ledgerText(st, l) {
    const nm = id => (player(st, id) || {}).name || "?";
    switch (l.type) {
      case "buyin": return nm(l.id) + " buys in for " + fmt(l.amount);
      case "rebuy": return nm(l.id) + " rebuys " + fmt(l.amount);
      case "gift": return nm(l.from) + " gifts " + nm(l.to) + " " + fmt(l.amount);
      case "fix": return nm(l.id) + "'s stack fixed " + signed(l.amount);
      case "blinds": return "Blinds now " + fmt(l.sb) + "/" + fmt(l.bb) + (l.ante ? " ante " + fmt(l.ante) : "");
      default: return l.type;
    }
  }

  /* ---------- Menu, break, how-to ---------- */
  function menu() {
    const a = app();
    const s = sheet({ title: "Menu", eyebrow: a.st ? "Table " + a.st.code : "", cls: "small menu" });
    const item = (ic, label, sub, fn, cls = "") => el("button", { type: "button", class: "menu-item " + cls, onclick: () => { s.close(); fn(); } }, icon(ic), el("span", null, label, el("small", null, sub)));
    s.set(el("div", { class: "menu-list" },
      item("trophy", "Standings", "This poker table: stacks and wins", () => standings()),
      item("users", "Who's up tonight", "Poker and blackjack together", () => S.home.tonightSheet()),
      item("bank", "Bank", "Rebuys, gifts, seats and blinds", () => bank()),
      a.st && a.st.hand && !a.st.hand.result ? item("lock", "Seal cards", "A player types their hand in secret", () => S.secret.seal()) : null,
      item("eye", "At showdown, turn over: " + (a.st && a.st.reveal === "all" ? "every hand" : "winners only"), "Tap to switch. Applies to sealed hands", () => {
        a.commit("Showdown reveal rule", s => { s.reveal = s.reveal === "all" ? "winners" : "all"; }, () => S.fx.toast(a.st.reveal === "all" ? "Every sealed hand gets turned over at showdown" : "Only winning sealed hands get turned over"));
      }),
      S.secret.isPrivate() ? null : item("window", "Open a private window", "For a TV: a second window only you see", () => S.secret.openPrivateWindow()),
      item("tv", "Playing on a TV?", "Keeping cards off the big screen", () => S.secret.tvHelp()),
      item("pause", "Take a break", "Pause the table with a timer", () => breakTime()),
      item("help", "How it works", "The quick tour", () => howto()),
      item("flag", "End the night", "Final standings and a champion", () => standings({ final: true })),
      item("plus", "New table", "Start over with new players", () => S.lobby.newTable(), "danger")), null);
  }

  function breakTime() {
    const started = Date.now();
    const clock = el("p", { class: "break-clock", "aria-live": "off" }, "0:00");
    const timer = setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      clock.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }, 1000);
    const s = sheet({ title: "Break time", eyebrow: "Table paused", cls: "breaktime", onClose: () => clearInterval(timer) });
    s.set([
      el("div", { class: "break-chips", "aria-hidden": "true", html: ["#ff3d8b", "#2be3ff", "#ffe14d", "#a4ff4f"].map(c => A.chip(c, 54)).join("") }),
      clock,
      el("p", { class: "lead" }, pick(["Stretch. Hydrate. Plot your revenge.", "Snacks are a strategy.", "Nobody touch the cards."])),
    ], [el("button", { type: "button", class: "btn lg", onclick: () => s.close() }, "Back to the table")]);
  }

  function howto() {
    const steps = [
      ["users", "Set the table", "Add everyone in seat order, pick the buy-in and blinds. Shove! deals the button and posts the blinds."],
      ["dice", "Deal real cards", "Use a real deck. When a betting round ends, Shove! tells the dealer what to deal next."],
      ["bank", "Bet on the screen", "Whoever's up taps Fold, Check/Call, Bet/Raise or All in. Pass the device around, or let the host tap for everyone. Undo fixes any slip."],
      ["lock", "Secret cards (optional)", "Any time during a hand, a player can tap the lock, pick their name and type their two cards blind. Nothing shows on screen, so it's safe on a TV. At showdown Shove! turns over only the winning hand."],
      ["eye", "Showdown", "Enter the cards (tap, type 'Ah Kd', or pick the winner yourself). Shove! ranks the hands and pays the main pot and every side pot."],
      ["trophy", "Watch the standings", "Stacks over the night, pots won, the biggest pot, and who's up or down."],
    ];
    const s = sheet({ title: "How Shove! works", eyebrow: "Real cards, digital chips", cls: "howto" });
    s.set([
      el("ol", { class: "howto-steps" }, steps.map(([ic, t, d], i) => el("li", { style: { "--i": i } },
        el("span", { class: "hs-ic" }, icon(ic)), el("div", null, el("b", null, t), el("p", null, d))))),
      el("div", { class: "note" }, el("b", null, "Coming next: "), "everyone joins from their own phone with the table code, and cards can be entered by photo or voice. This version runs on one screen and saves to this device."),
      el("p", { class: "muted small" }, "Play money only. Shove! keeps score; it never handles real money."),
    ], [el("button", { type: "button", class: "btn", onclick: () => s.close() }, "Got it")]);
  }

  S.dialogs = { sheet, confirm, showdown, revealSealed, standings, bank, menu, breakTime, howto };
})(window.Shove = window.Shove || {});
