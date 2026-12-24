// =========================================================
// THE TABLE SCREEN
//   top bar ......... table code, hand number, blinds, tools
//   felt ............ seats around an oval, bets in front, pots in the middle
//   rail ............ (wide screens) what happened this hand + standings
//   dock ............ the bottom panel: whoever's turn it is, or what's next
// The dock changes with the phase: betting -> street break -> showdown -> results.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, signed, icon, clamp, announce, pick } = S.util;
  const E = S.engine;
  const A = S.avatars;
  const app = () => S.app;

  const player = (st, id) => E.byId(st, id);
  const nameOf = (st, id) => (player(st, id) || {}).name || "?";

  /* ---------- Seat geometry ---------- */
  // Seat i of n on an ellipse, starting at the bottom and going clockwise
  // (left of the dealer acts next, like at a real table).
  function seatPos(i, n, r = 1) {
    const a = (Math.PI / 2) + (i * 2 * Math.PI) / n;
    return { x: 50 + 44 * r * Math.cos(a), y: 50 + 43 * r * Math.sin(a) };
  }
  const pct = p => ({ "--x": p.x.toFixed(2) + "%", "--y": p.y.toFixed(2) + "%" });

  function moodOf(st, p) {
    const h = st.hand;
    if (h && st.phase === "results" && h.result && h.result.payouts[p.id] && !(h.result.pots.every(x => x.refund || !x.winners.includes(p.id)))) return "win";
    if (h && h.ids.includes(p.id) && !h.result) {
      if (h.folded[p.id]) return "folded";
      if (h.allIn[p.id]) return "allin";
      if (h.toAct === p.id) return "turn";
    }
    if (h && h.result && h.folded[p.id]) return "folded";
    if (p.stack === 0 && (!h || h.result)) return "sad";
    return "";
  }

  /* ---------- The felt ---------- */
  function tableView(st) {
    const h = st.hand;
    const n = st.players.length;
    const wrap = el("div", { class: "table", "data-count": n });
    const felt = el("div", { class: "felt" },
      el("div", { class: "felt-mark", "aria-hidden": "true" }, "SHOVE!"));
    wrap.append(felt);

    st.players.forEach((p, i) => {
      const pos = seatPos(i, n);
      const inHand = h && h.ids.includes(p.id);
      const done = h && h.result;
      const cls = ["seat"];
      if (inHand && !done && h.toAct === p.id) cls.push("is-turn");
      if (inHand && h.folded[p.id]) cls.push("is-folded");
      if (inHand && !done && h.allIn[p.id] && !h.folded[p.id]) cls.push("is-allin");
      if (!inHand && h && !done) cls.push("is-out");
      if (p.out) cls.push("is-away");
      const mood = moodOf(st, p);
      if (mood === "win") cls.push("is-win");

      const tags = [];
      if (h && !done && inHand) {
        if (p.id === h.sbId) tags.push(["sb", "SB"]);
        if (p.id === h.bbId) tags.push(["bb", "BB"]);
        if (h.allIn[p.id] && !h.folded[p.id]) tags.push(["allin", "All in"]);
        if (h.folded[p.id]) tags.push(["fold", "Folded"]);
        else if (h.sealed && h.sealed[p.id]) tags.push(["sealed", "Sealed"]);
      }
      if (p.out) tags.push(["away", "Sitting out"]);
      else if (p.stack === 0 && (!inHand || done)) tags.push(["bust", "Busted"]);
      if (done && h.result.payouts[p.id]) tags.push(["won", "+" + fmt(h.result.payouts[p.id])]);

      const seat = el("div", { class: cls.join(" "), style: { ...pct(pos), "--pc": p.color }, dataset: { id: p.id }, "aria-label": seatLabel(st, p, mood) },
        el("div", { class: "seat-ava", html: A.avatar(p.face, p.color, mood) }),
        el("div", { class: "seat-card" },
          el("div", { class: "seat-name" }, p.name),
          el("div", { class: "seat-stack" }, fmt(p.stack)),
          tags.length ? el("div", { class: "seat-tags" }, tags.map(([k, t]) => el("span", { class: "tag tag-" + k }, t))) : null),
        cls.includes("is-turn") ? el("span", { class: "turn-tag", "aria-hidden": "true" }, "UP!") : null);
      wrap.append(seat);

      // Chips in front of the seat
      if (h && !done && inHand && h.bets[p.id] > 0) {
        const bp = seatPos(i, n, 0.6);
        wrap.append(el("div", { class: "bet", style: pct(bp), dataset: { bet: p.id } },
          el("span", { class: "bet-chips", html: A.chip(p.color, 20) + A.chip("#ffffff", 20) + A.chip(p.color, 20) }),
          el("span", { class: "bet-amt" }, fmt(h.bets[p.id]))));
      }
      // Dealer button
      if (h && p.id === h.button) {
        const a = (Math.PI / 2) + (i * 2 * Math.PI) / n + 0.3;
        wrap.append(el("div", { class: "dealer", style: { "--x": (50 + 37 * Math.cos(a)).toFixed(2) + "%", "--y": (50 + 35 * Math.sin(a)).toFixed(2) + "%" }, title: "Dealer button", "aria-label": "Dealer: " + p.name }, "D"));
      }
    });

    wrap.append(centerView(st));
    return wrap;
  }

  function seatLabel(st, p, mood) {
    let s = p.name + ", " + fmt(p.stack) + " chips";
    if (mood === "turn") s += ", to act";
    if (mood === "folded") s += ", folded";
    if (mood === "allin") s += ", all in";
    if (p.out) s += ", sitting out";
    return s;
  }

  function centerView(st) {
    const h = st.hand;
    const box = el("div", { class: "center" });
    if (!h) {
      box.append(el("p", { class: "center-hello" }, "Hand 1 is one tap away"));
      return box;
    }
    const streetIdx = h.result ? 4 : (st.phase === "showdown" ? 4 : h.street);
    box.append(el("div", { class: "streets", "aria-label": "Street: " + (E.STREETS[h.street] || "Showdown") },
      E.STREETS.concat(["Showdown"]).map((s, i) => el("span", { class: i < streetIdx ? "done" : i === streetIdx ? "on" : "" }, s))));

    // Board: known cards face up, the rest as card backs for the street we're on
    const count = (h.result && h.result.cards) || st.phase === "showdown" ? 5 : E.BOARD_AT[Math.min(h.street, 3)];
    if (count > 0 || h.board.length) {
      const board = el("div", { class: "board" });
      for (let i = 0; i < 5; i++) {
        const c = (h.result && h.result.cards && h.result.cards.board[i]) || h.board[i];
        if (c) board.append(S.cardui.cardEl(c, { size: 40, cls: "on-felt" }));
        else if (i < count) board.append(el("span", { class: "pcard back on-felt", style: { "--w": "40px" }, "aria-hidden": "true" }));
        else board.append(el("span", { class: "pcard ghost on-felt", style: { "--w": "40px" }, "aria-hidden": "true" }));
      }
      box.append(board);
    }

    const total = E.potTotal(st);
    const inMiddle = h.result ? 0 : E.pots(st, true).reduce((s, p) => s + p.amount, 0);
    const pots = h.result ? [] : E.pots(st, true);
    box.append(el("div", { class: "pot", dataset: { pot: "1" } },
      el("span", { class: "pot-label" }, h.result ? "Paid out" : "Pot"),
      el("span", { class: "pot-amt" }, fmt(total)),
      !h.result && inMiddle !== total && inMiddle > 0 ? el("span", { class: "pot-sub" }, fmt(inMiddle) + " in the middle") : null));
    if (pots.length > 1) {
      box.append(el("div", { class: "sidepots" }, pots.map((p, i) =>
        el("span", { class: p.refund ? "refund" : "" }, (i === 0 ? "Main " : p.refund ? "Uncalled " : "Side " + i + " ") + fmt(p.amount)))));
    }
    return box;
  }

  /* ---------- Top bar ---------- */
  function topbar(st) {
    const a = app();
    return el("header", { class: "topbar" },
      S.home.switcher("poker"),
      el("div", { class: "topinfo" },
        S.secret.isPrivate() ? el("span", { class: "pill private", title: "This window is private: keep it off the TV" }, icon("lock", 14), "Private") : null,
        el("span", { class: "pill code", title: "Table code" }, st.code),
        el("span", { class: "pill" }, "Hand ", el("b", null, st.handNo || "–")),
        el("span", { class: "pill" }, "Blinds ", el("b", null, fmt(st.config.sb) + "/" + fmt(st.config.bb)))),
      el("nav", { class: "tools", "aria-label": "Table tools" },
        S.secret.canSeal(st) ? el("button", { type: "button", class: "iconbtn seal-btn", title: "Seal cards: type your hand in secret", "aria-label": "Seal cards", onclick: () => S.secret.seal() }, icon("lock")) : null,
        el("button", { type: "button", class: "iconbtn", title: "Undo" + (S.store.canUndo() ? ": " + S.store.lastUndoLabel() : ""), "aria-label": "Undo", disabled: !S.store.canUndo(), onclick: () => a.undo() }, icon("undo")),
        el("button", { type: "button", class: "iconbtn", title: "Standings", "aria-label": "Standings", onclick: () => S.dialogs.standings() }, icon("trophy")),
        el("button", { type: "button", class: "iconbtn", title: "Bank: rebuys, gifts, sitting out", "aria-label": "Bank", onclick: () => S.dialogs.bank() }, icon("bank")),
        el("button", { type: "button", class: "iconbtn", title: S.sound.isMuted() ? "Sound off" : "Sound on", "aria-label": "Sound", "aria-pressed": S.sound.isMuted() ? "false" : "true", onclick: () => { S.sound.setMuted(!S.sound.isMuted()); S.sound.play("tap"); a.render(); } }, icon(S.sound.isMuted() ? "mute" : "sound")),
        el("button", { type: "button", class: "iconbtn", title: "Menu", "aria-label": "Menu", onclick: () => S.dialogs.menu() }, icon("menu"))));
  }

  /* ---------- Rail: this hand's story + standings ---------- */
  function logLine(st, e) {
    const n = nameOf(st, e.id);
    const all = e.allIn ? " and is all in" : "";
    switch (e.type) {
      case "ante": return n + " antes " + fmt(e.amount);
      case "sb": return n + " posts the small blind (" + fmt(e.amount) + ")" + all;
      case "bb": return n + " posts the big blind (" + fmt(e.amount) + ")" + all;
      case "fold": return n + " folds";
      case "check": return n + " checks";
      case "call": return n + " calls " + fmt(e.amount) + all;
      case "bet": return (e.allIn ? n + " shoves " : n + " bets ") + fmt(e.to);
      case "raise": return (e.allIn ? n + " shoves to " : n + " raises to ") + fmt(e.to);
      default: return n + " " + e.type;
    }
  }

  function rail(st) {
    const h = st.hand;
    const story = el("ol", { class: "feed" });
    if (h) {
      let street = -1;
      for (const e of h.log) {
        if (e.street !== street) { street = e.street; story.append(el("li", { class: "feed-street" }, E.STREETS[street])); }
        story.append(el("li", { class: "feed-" + e.type, style: { "--pc": (player(st, e.id) || {}).color } }, logLine(st, e)));
      }
      if (h.result) story.append(el("li", { class: "feed-street" }, "Result"), ...resultLines(st).map(t => el("li", { class: "feed-win" }, t)));
    } else {
      story.append(el("li", { class: "feed-empty" }, "Nothing yet. Deal a hand."));
    }
    const net = p => p.stack + (h && !h.result ? h.contrib[p.id] || 0 : 0) - p.bought;     // chips in the pot still count
    const sorted = st.players.slice().sort((a, b) => net(b) - net(a) || b.stack - a.stack);
    return el("aside", { class: "rail", "aria-label": "This hand and standings", tabindex: "0" },
      el("section", { class: "rail-box" }, el("h2", { class: "rail-title" }, h ? "Hand " + h.no : "This hand"), story),
      el("section", { class: "rail-box" },
        el("h2", { class: "rail-title" }, "Who's up tonight"),
        el("ol", { class: "mini-standings" }, sorted.map((p, i) => el("li", { style: { "--pc": p.color } },
          el("span", { class: "ms-rank" }, i + 1),
          el("span", { class: "ms-ava", html: A.avatar(p.face, p.color, i === 0 && st.handNo ? "win" : "") }),
          el("span", { class: "ms-name" }, p.name),
          el("span", { class: "ms-stack" }, fmt(p.stack)),
          el("span", { class: "ms-net " + (net(p) >= 0 ? "up" : "down") }, signed(net(p))))))));
  }

  function resultLines(st) {
    const r = st.hand.result;
    return r.pots.map((p, i) => {
      const who = p.winners.map(id => nameOf(st, id)).join(" & ");
      if (p.refund) return fmt(p.amount) + " uncalled, back to " + who;
      const label = r.pots.filter(x => !x.refund).length > 1 ? (i === 0 ? "Main pot " : "Side pot " + i + " ") : "Pot ";
      const hand = r.hands && p.winners[0] && r.hands[p.winners[0]] ? " with " + r.hands[p.winners[0]].name.toLowerCase() : "";
      return label + fmt(p.amount) + " to " + who + (p.winners.length > 1 ? " (split)" : "") + hand;
    });
  }

  /* ---------- Dock ---------- */
  function dock(st) {
    const box = el("section", { class: "dock", "aria-label": "Controls" });
    if (st.phase === "betting") box.append(turnPanel(st));
    else if (st.phase === "street") box.append(streetPanel(st));
    else if (st.phase === "showdown") box.append(showdownPanel(st));
    else if (st.phase === "results") box.append(resultsPanel(st));
    else box.append(dealPanel(st));
    return box;
  }

  function who(st, p, eyebrow, extra) {
    return el("div", { class: "who", style: { "--pc": p.color } },
      el("span", { class: "who-ava", html: A.avatar(p.face, p.color, "turn") }),
      el("div", { class: "who-text" },
        el("p", { class: "eyebrow" }, eyebrow),
        el("h2", { class: "who-name" }, p.name),
        extra ? el("p", { class: "who-meta" }, extra) : null));
  }

  function turnPanel(st) {
    const a = app();
    const L = E.legal(st);
    const p = player(st, L.id);
    const ui = a.ui;
    if (ui.raise && ui.raise.id !== p.id + ":" + st.handNo + ":" + st.hand.log.length) ui.raise = null;
    const meta = el("span", null,
      el("span", { class: "stat" }, "Stack ", el("b", null, fmt(p.stack))),
      el("span", { class: "stat" }, "Pot ", el("b", null, fmt(L.pot))),
      L.toCall ? el("span", { class: "stat hot" }, "To call ", el("b", null, fmt(L.callAmount))) : el("span", { class: "stat" }, "Nothing to call"));
    const head = who(st, p, ["You're up", "Your move", "Action's on you"][st.hand.log.length % 3], meta);

    if (ui.raise) return el("div", { class: "turn raising", style: { "--pc": p.color } }, head, raisePanel(st, L));

    const callLabel = L.canCheck ? "Check" : (L.callIsAllIn ? "Call " + fmt(L.callAmount) + " · all in" : "Call " + fmt(L.callAmount));
    const moves = el("div", { class: "moves" },
      el("button", { type: "button", class: "btn pink move", onclick: () => doAct({ type: "fold" }), "aria-keyshortcuts": "F" }, el("span", null, "Fold"), el("kbd", null, "F")),
      el("button", { type: "button", class: "btn cyan move", onclick: () => doAct({ type: L.canCheck ? "check" : "call" }), "aria-keyshortcuts": "C" }, el("span", null, callLabel), el("kbd", null, "C")),
      el("button", { type: "button", class: "btn move", disabled: !L.canRaise, title: L.canRaise ? "" : (L.stack <= L.toCall ? "Not enough chips to raise" : "Betting isn't open to you again: call or fold"), onclick: () => openRaise(st, L), "aria-keyshortcuts": "R" }, el("span", null, L.isBet ? "Bet" : "Raise"), el("kbd", null, "R")),
      el("button", { type: "button", class: "btn orange move", disabled: !(L.canAllIn && !L.callIsAllIn), onclick: () => doAct({ type: "allin" }), "aria-keyshortcuts": "A" }, el("span", null, "All in " + fmt(L.stack)), el("kbd", null, "A")));
    return el("div", { class: "turn", style: { "--pc": p.color } }, head, moves);
  }

  function presetTo(L, frac) {
    const potAfterCall = L.pot + L.toCall;
    const to = L.isBet ? Math.round(L.pot * frac) : L.currentBet + Math.round(potAfterCall * frac);
    return clamp(to, L.minTo, L.maxTo);
  }

  function openRaise(st, L) {
    const a = app();
    a.ui.raise = { id: L.id + ":" + st.handNo + ":" + st.hand.log.length, to: L.minTo };
    S.sound.play("tap");
    a.render();
    document.querySelector(".raise input[type=range]")?.focus();
  }

  function raisePanel(st, L) {
    const a = app();
    const r = a.ui.raise;
    const bb = st.config.bb;
    const word = L.isBet ? "Bet" : "Raise to";
    const amt = el("output", { class: "raise-amt" }, fmt(r.to));
    const confirm = el("button", { type: "button", class: "btn lg raise-go" }, word + " " + fmt(r.to));
    const num = el("input", { type: "number", inputmode: "numeric", min: L.minTo, max: L.maxTo, step: 1, value: r.to, "aria-label": word + " amount", class: "raise-num" });
    const range = el("input", { type: "range", min: L.minTo, max: L.maxTo, step: Math.max(1, Math.min(st.config.sb || 1, bb)), value: r.to, "aria-label": word + " amount slider" });
    const set = v => {
      r.to = clamp(Math.round(Number(v) || L.minTo), L.minTo, L.maxTo);
      amt.textContent = fmt(r.to);
      confirm.textContent = (r.to === L.maxTo ? "All in " : word + " ") + fmt(r.to);
      confirm.classList.toggle("orange", r.to === L.maxTo);
      range.value = r.to;
      if (document.activeElement !== num) num.value = r.to;
      range.style.setProperty("--fill", ((r.to - L.minTo) / Math.max(1, L.maxTo - L.minTo) * 100).toFixed(1) + "%");
    };
    range.addEventListener("input", () => set(range.value));
    num.addEventListener("input", () => { if (num.value !== "") set(num.value); });
    num.addEventListener("keydown", e => { if (e.key === "Enter") confirm.click(); });
    confirm.addEventListener("click", () => doAct(r.to === L.maxTo ? { type: "allin" } : { type: L.isBet ? "bet" : "raise", to: r.to }));
    const presets = [["Min", L.minTo], ["½ pot", presetTo(L, 0.5)], ["¾ pot", presetTo(L, 0.75)], ["Pot", presetTo(L, 1)], ["All in", L.maxTo]];
    setTimeout(() => set(r.to));
    return el("div", { class: "raise" },
      el("div", { class: "raise-top" },
        el("button", { type: "button", class: "iconbtn", "aria-label": "Back to moves", onclick: () => { a.ui.raise = null; a.render(); } }, icon("left")),
        el("p", { class: "raise-label" }, word), amt),
      range,
      el("div", { class: "presets" }, presets.map(([t, v]) => el("button", { type: "button", class: "chipbtn", onclick: () => { set(v); S.sound.play("chip"); } }, t, el("small", null, fmt(v))))),
      el("div", { class: "raise-row" },
        el("button", { type: "button", class: "iconbtn", "aria-label": "Less", onclick: () => set(r.to - bb) }, icon("minus")),
        num,
        el("button", { type: "button", class: "iconbtn", "aria-label": "More", onclick: () => set(r.to + bb) }, icon("plus")),
        confirm));
  }

  const NEXT = ["", "Flop", "Turn", "River"];
  const DEAL_HOW = ["", "Burn one, then three cards face up.", "Burn one, then one card face up.", "Burn one, then the last card face up."];

  function streetPanel(st) {
    const a = app();
    const h = st.hand;
    const next = h.street + 1;
    const need = E.BOARD_AT[next];
    const slots = boardSlots(st, need);
    return el("div", { class: "street" },
      el("div", { class: "street-text" },
        el("p", { class: "eyebrow" }, "Betting's done · " + fmt(E.potTotal(st)) + " in the pot"),
        el("h2", { class: "street-title" }, "Deal the " + NEXT[next].toLowerCase()),
        el("p", { class: "muted" }, DEAL_HOW[next] + " Logging the cards is optional: it saves typing at showdown.")),
      el("div", { class: "street-board" }, slots.map((s, i) => S.cardui.slotEl(s.get(), { size: 46, label: s.label, onclick: () => S.cardui.openPicker(slots, i, () => a.render()) }))),
      el("button", { type: "button", class: "btn lg", onclick: () => doNextStreet() }, NEXT[next] + "'s out", icon("right")));
  }

  // Board slots that write straight into the hand (part of the saved game).
  function boardSlots(st, count) {
    const a = app();
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push({
        label: "Board card " + (i + 1),
        get: () => a.st.hand.board[i] || null,
        set: c => { a.st.hand.board[i] = c; if (!c) a.st.hand.board.length = Math.min(a.st.hand.board.length, 5); a.save(); },
      });
    }
    return out;
  }

  function showdownPanel(st) {
    const h = st.hand;
    const live = E.liveIds(st);
    const allSealed = live.every(id => h.sealed && h.sealed[id]);
    const board = h.board.filter(Boolean);
    const boardLogged = board.length === 5;
    let odds = null, oddsNote = null;
    if (allSealed && !boardLogged) {
      const caughtUp = board.length >= E.BOARD_AT[Math.min(h.street, 3)] && h.board.every(Boolean);
      if (caughtUp) {
        const holes = Object.fromEntries(live.map(id => [id, h.sealed[id]]));
        const all = board.concat(...Object.values(holes));
        if (new Set(all).size === all.length) odds = S.secret.oddsBars(st, S.secret.odds(board, holes), "Win chances");
      } else oddsNote = el("p", { class: "muted small" }, "Log the board cards that are out to see everyone's win chances.");
    }
    const text = allSealed
      ? (boardLogged ? "Every hand is sealed and the board is in. Turn over the winner." : "Every hand is sealed. Enter the board and Shove! turns over the winner.")
      : h.runout && h.street < 3 ? "Everyone's all in: deal out the rest of the board, then flip the cards." : "Flip the cards, then enter them so Shove! can score the hands.";
    return el("div", { class: "street" + (odds ? " with-odds" : "") },
      el("div", { class: "street-text" },
        el("p", { class: "eyebrow" }, (h.runout ? "No more betting · " : "") + fmt(E.potTotal(st)) + " on the line"),
        el("h2", { class: "street-title" }, "Showdown"),
        el("p", { class: "muted" }, text), oddsNote),
      odds || el("div", { class: "street-who" }, live.map(id => { const p = player(st, id); return el("span", { class: "mini-ava", title: p.name, html: A.avatar(p.face, p.color, "allin") }); })),
      allSealed && boardLogged
        ? el("button", { type: "button", class: "btn lg lime", onclick: () => S.dialogs.revealSealed() }, icon("lock", 20), "Reveal the winner")
        : el("button", { type: "button", class: "btn lg", onclick: () => S.dialogs.showdown(true) }, allSealed ? "Enter the board" : "Enter the cards", icon("right")));
  }

  function dealPanel(st) {
    const a = app();
    const ready = st.players.filter(p => p.stack > 0 && !p.out);
    const btnName = nameOf(st, st.handNo === 0 ? st.button : (ready.length ? st.button : st.button));
    if (ready.length < 2) {
      return el("div", { class: "street" },
        el("div", { class: "street-text" },
          el("p", { class: "eyebrow" }, "Can't deal yet"),
          el("h2", { class: "street-title" }, "Need two players with chips"),
          el("p", { class: "muted" }, "Rebuy someone or bring a player back from sitting out.")),
        el("button", { type: "button", class: "btn lg", onclick: () => S.dialogs.bank() }, icon("bank"), "Open the bank"));
    }
    return el("div", { class: "street" },
      el("div", { class: "street-text" },
        el("p", { class: "eyebrow" }, st.handNo === 0 ? "Table's set · " + ready.length + " players" : "Between hands"),
        el("h2", { class: "street-title" }, st.handNo === 0 ? "Ready when you are" : "Next hand"),
        el("p", { class: "muted" }, st.handNo === 0 ? btnName + " deals first. Blinds go in automatically." : "The button moves one seat to the left.")),
      el("button", { type: "button", class: "btn lg", onclick: () => doDeal() }, "Deal hand " + (st.handNo + 1), icon("right")));
  }

  function resultsPanel(st) {
    const a = app();
    const r = st.hand.result;
    const busted = st.players.filter(p => p.stack === 0 && !p.out);
    const real = r.pots.filter(p => !p.refund);
    const winners = [...new Set(real.flatMap(p => p.winners))];
    const title = r.uncontested ? nameOf(st, winners[0]) + " takes it"
      : winners.length === 1 ? nameOf(st, winners[0]) + (real.length > 1 ? " scoops every pot" : " wins")
      : real.length === 1 ? "Split pot" : "Pots paid";

    const potRows = el("ol", { class: "potlist" }, r.pots.map((p, i) => {
      const label = p.refund ? "Uncalled bet" : real.length > 1 ? (i === 0 ? "Main pot" : "Side pot " + i) : "Pot";
      return el("li", { class: p.refund ? "refund" : "" },
        el("span", { class: "pl-label" }, label, el("b", null, fmt(p.amount))),
        el("span", { class: "pl-arrow", "aria-hidden": "true" }, icon("right", 18)),
        el("span", { class: "pl-winners" }, p.winners.map(id => {
          const pl = player(st, id);
          const hand = r.hands && r.hands[id];
          const hole = !p.refund && r.cards && r.cards.holes && r.cards.holes[id];
          return el("span", { class: "pl-w", style: { "--pc": pl.color } },
            el("span", { class: "mini-ava", html: A.avatar(pl.face, pl.color, p.refund ? "" : "win") }),
            el("span", { class: "pl-name" }, pl.name, el("small", null, "+" + fmt(p.paid[id]) + (hand && !p.refund ? " · " + hand.name : ""))),
            hole ? el("span", { class: "pl-cards" }, hole.map(c => S.cardui.cardEl(c, { size: 34 }))) : null);
        })));
    }));

    const mucked = r.mucked || [];
    const hands = r.hands ? el("details", { class: "allhands", open: !!(r.sealed && r.sealed.length) },
      el("summary", null, mucked.length ? "Hands shown" : "Everyone's hand"),
      el("ol", null, Object.keys(r.hands).sort((x, y) => S.evaluator.compare(r.hands[y], r.hands[x])).map(id => {
        const pl = player(st, id), hd = r.hands[id];
        const won = r.payouts[id] && real.some(p => p.winners.includes(id));
        return el("li", { class: won ? "won" : "" },
          el("span", { class: "ah-name", style: { "--pc": pl.color } }, pl.name),
          el("span", { class: "ah-cards" }, hd.cards.map(c => S.cardui.cardEl(c, { size: 30 }))),
          el("span", { class: "ah-hand" }, hd.name));
      }), mucked.map(id => {
        const pl = player(st, id);
        return el("li", { class: "mucked" }, el("span", { class: "ah-name", style: { "--pc": pl.color } }, pl.name),
          el("span", { class: "ah-cards" }, [0, 1].map(() => el("span", { class: "pcard back", style: { "--w": "30px" }, "aria-hidden": "true" }))),
          el("span", { class: "ah-hand" }, "Sealed, lost: never shown"));
      }))) : null;

    const rebuys = busted.length ? el("div", { class: "rebuys" }, busted.map(p => el("div", { class: "rebuy", style: { "--pc": p.color } },
      el("span", { class: "mini-ava", html: A.avatar(p.face, p.color, "sad") }),
      el("span", null, el("b", null, p.name), " is out of chips."),
      el("button", { type: "button", class: "btn lime sm", onclick: () => a.commit("Rebuy for " + p.name, s => E.rebuy(s, p.id, s.config.buyIn), () => { S.sound.play("chip"); S.fx.toast(p.name + " is back in for " + fmt(st.config.buyIn)); }) }, "Rebuy " + fmt(st.config.buyIn)),
      el("button", { type: "button", class: "btn ghost sm", onclick: () => a.commit(p.name + " sits out", s => E.sitOut(s, p.id, true)) }, "Sit out")))) : null;

    const ready = st.players.filter(p => p.stack > 0 && !p.out).length >= 2;
    return el("div", { class: "results" },
      el("div", { class: "results-head" },
        el("p", { class: "eyebrow" }, "Hand " + st.hand.no + " · " + fmt(real.reduce((s, p) => s + p.amount, 0)) + " paid"),
        el("h2", { class: "results-title" }, title)),
      potRows, hands, rebuys,
      el("div", { class: "results-actions" },
        el("button", { type: "button", class: "btn ghost", onclick: () => a.undo() }, icon("undo", 18), "Undo"),
        el("button", { type: "button", class: "btn violet", onclick: () => S.dialogs.standings() }, icon("trophy", 18), "Standings"),
        el("button", { type: "button", class: "btn lg", disabled: !ready, title: ready ? "" : "Need two players with chips", onclick: () => doDeal() }, "Next hand", icon("right"))));
  }

  /* ---------- Doing things (with sound and motion) ---------- */
  const rectOf = sel => { const e = document.querySelector(sel); return e ? e.getBoundingClientRect() : null; };

  function doAct(action) {
    const a = app();
    const st = a.st;
    const L = E.legal(st);
    if (!L) return;
    const actor = player(st, L.id);
    const beforePhase = st.phase;
    const betRects = {};
    st.hand.ids.forEach(id => { const r = rectOf('[data-bet="' + id + '"]'); if (r) betRects[id] = r; });
    const seatRect = rectOf('.seat[data-id="' + L.id + '"] .seat-ava');
    const label = { fold: "fold", check: "check", call: "call", bet: "bet", raise: "raise", allin: "all in" }[action.type];
    a.ui.raise = null;
    const ok = a.commit(actor.name + " " + label, s => E.act(s, action), () => {
      const s = a.st, h = s.hand;
      const last = h.log[h.log.length - 1];
      // chips into the bet spot
      if (last && /call|bet|raise/.test(last.type)) {
        const spot = document.querySelector('[data-bet="' + L.id + '"]') || document.querySelector('[data-pot]');
        S.fx.fly(seatRect, spot, { color: actor.color, count: last.allIn ? 7 : 4 });
      }
      if (last && last.allIn) {
        S.sound.play("allin");
        S.fx.banner(pick(["ALL IN!", "SHOVE!", "ALL IN!"]), { color: "orange", sub: actor.name });
      } else S.sound.play({ fold: "fold", check: "check", call: "chip", bet: "raise", raise: "raise" }[last ? last.type : "check"] || "tap");
      announce(logLine(s, last));
      // round over: bets slide into the pot
      if (s.phase !== "betting" || (h.street !== L.street)) {
        const pot = document.querySelector("[data-pot]");
        Object.entries(betRects).forEach(([id, r], i) => S.fx.fly(r, pot, { color: player(s, id).color, count: 3, delay: 250 + i * 40 }));
        if (seatRect && /call|bet|raise/.test(last ? last.type : "")) S.fx.fly(seatRect, pot, { color: actor.color, count: 3, delay: 300 });
      }
      afterPhase(beforePhase);
    });
    return ok;
  }

  function doNextStreet() {
    const a = app();
    const next = NEXT[a.st.hand.street + 1];
    a.commit(next + " dealt", s => E.nextStreet(s), () => {
      S.sound.play("deal");
      S.fx.banner("THE " + next.toUpperCase(), { color: "cyan", ms: 1100 });
      announce("The " + next.toLowerCase() + ". " + nameOf(a.st, a.st.hand.toAct || "") + " to act.");
      afterPhase("street");
    });
  }

  function doDeal() {
    const a = app();
    a.ui.showdown = null;
    a.commit("Deal hand " + (a.st.handNo + 1), s => E.startHand(s), () => {
      const s = a.st;
      S.sound.play("deal");
      const sb = document.querySelector('[data-bet="' + s.hand.sbId + '"]'), bb = document.querySelector('[data-bet="' + s.hand.bbId + '"]');
      S.fx.fly(rectOf('.seat[data-id="' + s.hand.sbId + '"] .seat-ava'), sb, { color: player(s, s.hand.sbId).color, count: 2 });
      S.fx.fly(rectOf('.seat[data-id="' + s.hand.bbId + '"] .seat-ava'), bb, { color: player(s, s.hand.bbId).color, count: 3 });
      announce("Hand " + s.handNo + ". " + nameOf(s, s.hand.button) + " has the button. " + nameOf(s, s.hand.toAct || "") + " to act.");
      afterPhase("between");
    });
  }

  // Effects when the phase changes (results, showdown).
  function afterPhase(before) {
    const a = app();
    const s = a.st;
    if (s.phase === before) return;
    if (s.phase === "showdown") {
      S.fx.banner("SHOWDOWN!", { color: "pink" });
      const allSealed = E.liveIds(s).every(id => s.hand.sealed && s.hand.sealed[id]);
      if (!allSealed) setTimeout(() => S.dialogs.showdown(true), S.util.reduceMotion() ? 0 : 900);
    }
    if (s.phase === "results") celebrate();
  }

  function celebrate() {
    const a = app();
    const s = a.st, r = s.hand.result;
    const pot = document.querySelector("[data-pot]");
    const real = r.pots.filter(p => !p.refund);
    const winners = [...new Set(real.flatMap(p => p.winners))];
    r.pots.forEach((p, i) => p.winners.forEach((id, j) => S.fx.fly(pot, document.querySelector('.seat[data-id="' + id + '"] .seat-ava'), { color: player(s, id).color, count: p.refund ? 2 : 6, delay: 200 + i * 250 + j * 120 })));
    S.sound.play("win");
    const total = real.reduce((t, p) => t + p.amount, 0);
    const big = total >= s.config.bb * 40;
    const text = winners.length > 1 && real.length === 1 ? "SPLIT POT!" : (r.uncontested ? pick(["TAKE IT DOWN!", "NO CONTEST!"]) : pick(["SCOOPED!", "SHIP IT!", "WINNER!"]));
    S.fx.banner(text, { color: "yellow", sub: winners.map(id => nameOf(s, id)).join(" & ") + " +" + fmt(total) });
    if (big || !r.uncontested) S.fx.confetti(big ? 120 : 50);
    announce(resultLines(s).join(". "));
  }

  // Keyboard shortcuts while betting (F, C, R, A).
  document.addEventListener("keydown", e => {
    const a = app();
    if (!a || a.screen !== "game" || !a.st || a.st.phase !== "betting" || a.ui.raise) return;
    if (document.querySelector("dialog[open]") || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    const L = E.legal(a.st);
    if (!L) return;
    const k = e.key.toLowerCase();
    if (k === "f") doAct({ type: "fold" });
    else if (k === "c") doAct({ type: L.canCheck ? "check" : "call" });
    else if (k === "r" && L.canRaise) openRaise(a.st, L);
    else if (k === "a" && L.canAllIn && !L.callIsAllIn) doAct({ type: "allin" });
    else return;
    e.preventDefault();
  });

  // The private window changed the game: play the big moments on this screen too.
  function mirrorEffects(prev, next) {
    if (!prev || !next || !next.hand) return;
    const ph = prev.hand, nh = next.hand;
    if (next.phase === "results" && nh.result && (prev.phase !== "results" || !ph || ph.no !== nh.no)) { celebrate(); return; }
    if (!ph || ph.no !== nh.no) { S.sound.play("deal"); return; }
    if (next.phase === "showdown" && prev.phase !== "showdown") S.fx.banner("SHOWDOWN!", { color: "pink" });
    else if (nh.street > ph.street) { S.sound.play("deal"); S.fx.banner("THE " + NEXT[nh.street].toUpperCase(), { color: "cyan", ms: 1100 }); }
    else if (nh.log.length > ph.log.length) {
      const last = nh.log[nh.log.length - 1];
      if (last.allIn) { S.sound.play("allin"); S.fx.banner("ALL IN!", { color: "orange", sub: nameOf(next, last.id) }); }
      else S.sound.play({ fold: "fold", check: "check", call: "chip", bet: "raise", raise: "raise" }[last.type] || "tap");
    }
  }

  /* ---------- The whole screen ---------- */
  function render(root) {
    const st = app().st;
    root.replaceChildren(el("div", { class: "game phase-" + st.phase },
      topbar(st),
      el("div", { class: "stage" }, el("div", { class: "table-wrap" }, tableView(st)), rail(st)),
      dock(st)));
  }

  // Small table for the setup screen preview.
  function mini(players, buttonId) {
    const n = players.length;
    const wrap = el("div", { class: "table mini", "data-count": n });
    wrap.append(el("div", { class: "felt" }, el("div", { class: "felt-mark", "aria-hidden": "true" }, "SHOVE!")));
    players.forEach((p, i) => {
      const pos = seatPos(i, n);
      wrap.append(el("div", { class: "seat", style: { ...pct(pos), "--pc": p.color }, dataset: { id: p.id } },
        el("div", { class: "seat-ava", html: A.avatar(p.face, p.color) }),
        el("div", { class: "seat-card" }, el("div", { class: "seat-name" }, p.name || "Player " + (i + 1)))));
      if (p.id === buttonId) {
        const a = (Math.PI / 2) + (i * 2 * Math.PI) / n + 0.3;
        wrap.append(el("div", { class: "dealer", style: { "--x": (50 + 37 * Math.cos(a)).toFixed(2) + "%", "--y": (50 + 35 * Math.sin(a)).toFixed(2) + "%" } }, "D"));
      }
    });
    if (!n) wrap.append(el("div", { class: "center" }, el("p", { class: "center-hello" }, "Add players to fill the seats")));
    return wrap;
  }

  S.table = { render, mini, doAct, doDeal, logLine, resultLines, celebrate, mirrorEffects };
})(window.Shove = window.Shove || {});
