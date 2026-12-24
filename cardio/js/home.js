// =========================================================
// CARDio HOME: pick a game, see tonight's crew and who's up across both.
// Also the game switch that sits in both games' top bars.
//   Poker ...... Shove!
//   Blackjack .. TwoOne
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, signed, icon, pick } = S.util;
  const A = S.avatars;
  const app = () => S.app;

  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 21.2S3.4 15.6 3.4 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.6 2.4c0 6.2-8.6 11.8-8.6 11.8z"/><path d="M4.5 12.2h4l1.4-3 2.4 6 1.7-4h5.5" fill="none" stroke="#1b1530" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const SPADE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2.2s8.3 6.1 8.3 11.6a4.4 4.4 0 0 1-7 3.6l1.3 4.4H9.4l1.3-4.4a4.4 4.4 0 0 1-7-3.6C3.7 8.3 12 2.2 12 2.2z"/></svg>';

  function logo(size = "xl") {
    return el("span", { class: "cardio-logo cl-" + size, role: "img", "aria-label": "CARDio" },
      el("span", { class: "cl-card", "aria-hidden": "true" }, "CARD"),
      el("span", { class: "cl-heart", "aria-hidden": "true", html: HEART }),
      el("span", { class: "cl-io", "aria-hidden": "true" }, "io"));
  }

  const bjState = () => (S.twoone ? S.twoone.state() : null);

  // Poker | Blackjack switch for the top bars
  function switcher(active) {
    const go = game => {
      if (game === active) return;
      S.night.setPref("last", game);
      S.sound.play("tap");
      if (game === "poker") app().go(app().st ? "game" : "setup");
      else app().go(bjState() ? "bj" : "bj-setup");
    };
    const tab = (game, label, sub, svgMarkup) => el("button", { type: "button", class: "gs-tab gs-" + game + (game === active ? " on" : ""), "aria-pressed": String(game === active), onclick: () => go(game) },
      el("span", { class: "gs-ic", html: svgMarkup }), el("span", { class: "gs-txt" }, el("b", null, label), el("small", null, sub)));
    return el("div", { class: "gameswitch", role: "group", "aria-label": "Game" },
      el("button", { type: "button", class: "gs-home", title: "CARDio home", "aria-label": "CARDio home", onclick: () => app().go("lobby"), html: HEART }),
      tab("poker", "Shove!", "poker", SPADE), tab("blackjack", "TwoOne", "blackjack", HEART));
  }

  /* ---------- Home ---------- */
  function render(root) {
    const a = app();
    const poker = a.st, bj = bjState();
    const t = S.night.tonight();
    const played = t.list.some(r => r.poker != null || r.bj != null);
    const floaters = el("div", { class: "floaters", "aria-hidden": "true" },
      ["#ff3d8b", "#2be3ff", "#ffe14d", "#a4ff4f", "#ff8a3d", "#a27bff", "#ffe14d", "#2be3ff"].map((c, i) =>
        el("span", { class: "floater", style: { "--i": i, "--c": c }, html: A.chip(c, 44 + (i % 3) * 14) })));

    const tile = ({ game, title, sub, blurb, state, status, resume, fresh, color }) => el("article", { class: "game-tile gt-" + game, style: { "--gc": color } },
      el("p", { class: "gt-kind" }, sub),
      el("h2", { class: "gt-title" }, title),
      el("p", { class: "gt-blurb" }, blurb),
      state ? el("p", { class: "gt-status" }, status) : null,
      el("div", { class: "gt-actions" },
        state ? el("button", { type: "button", class: "btn " + (game === "poker" ? "cyan" : "lime"), onclick: resume }, "Back to the table", icon("right", 18)) : null,
        el("button", { type: "button", class: "btn " + (state ? "ghost" : game === "poker" ? "pink" : "lime"), onclick: fresh }, icon("plus", 18), state ? "New game" : "Start")));

    root.replaceChildren(el("section", { class: "lobby home" }, floaters,
      el("div", { class: "lobby-inner home-inner" },
        el("p", { class: "sticker" }, "Game night, kept score"),
        el("h1", { class: "lobby-title" }, logo("xl")),
        el("p", { class: "tagline" }, pick(["Real cards, digital chips. Pick a game.", "The chips are digital. The trash talk is not.", "Deal the cards. CARDio counts the chips."])),
        el("div", { class: "game-tiles" },
          tile({ game: "poker", title: "Shove!", sub: "Poker · Texas Hold'em", color: "var(--pink)",
            blurb: "Blinds, bets, side pots and showdowns, scored for you. Hands can be sealed in secret.",
            state: poker, status: poker ? "Table " + poker.code + " · hand " + poker.handNo + " · " + poker.players.length + " players" : "",
            resume: () => { S.night.setPref("last", "poker"); a.go("game"); }, fresh: () => { S.night.setPref("last", "poker"); S.lobby.newTable(); } }),
          tile({ game: "blackjack", title: "TwoOne", sub: "Blackjack · 21", color: "var(--lime)",
            blurb: "Bets and payouts for a home game, with a rotating or fixed dealer, real or virtual cards, and tips for new players.",
            state: bj, status: bj ? "Round " + bj.roundNo + " · " + bj.players.length + " players · " + (bj.config.cards === "virtual" ? "virtual cards" : "real cards") : "",
            resume: () => { S.night.setPref("last", "blackjack"); a.go("bj"); }, fresh: () => { S.night.setPref("last", "blackjack"); S.twoone.newGame(); } })),
        el("section", { class: "tonight-box", "aria-labelledby": "tn-title" },
          el("div", { class: "panel-head" }, el("h2", { id: "tn-title" }, played ? "Who's up tonight" : "Tonight's crew"),
            t.list.length ? el("button", { type: "button", class: "linkish", onclick: () => newNight() }, icon("trash", 16), "New night") : null),
          t.list.length ? tonightList(t, 6) : el("p", { class: "muted" }, "Players you add to either game show up here, and carry over to the other one."),
          played && t.list.length > 6 ? el("button", { type: "button", class: "linkish", onclick: () => tonightSheet() }, "Everyone (" + t.list.length + ")") : null),
        el("div", { class: "lobby-links" },
          el("button", { type: "button", class: "linkish", onclick: () => S.dialogs.howto() }, icon("help", 18), "How Shove! works"),
          el("button", { type: "button", class: "linkish", onclick: () => S.twoone.basics() }, icon("help", 18), "Blackjack 101"))),
      el("footer", { class: "lobby-foot" },
        el("span", null, "CARDio · one screen at the table · saved on this device"),
        el("a", { href: "../" }, "made by Raphael Talusan"))));
  }

  function tonightList(t, limit = 99) {
    return el("ol", { class: "tonight" }, t.list.slice(0, limit).map((r, i) => el("li", { style: { "--pc": r.color } },
      el("span", { class: "tn-rank" }, i + 1),
      el("span", { class: "tn-ava", html: A.avatar(r.face, r.color, i === 0 && r.total > 0 ? "win" : r.total < 0 ? "sad" : "") }),
      el("b", { class: "tn-name" }, r.name),
      el("span", { class: "tn-part" }, r.poker != null ? el("span", null, el("small", null, "Poker"), signed(r.poker)) : null, r.bj != null ? el("span", null, el("small", null, "Blackjack"), signed(r.bj)) : null),
      el("b", { class: "tn-total " + (r.total > 0 ? "up" : r.total < 0 ? "down" : "") }, signed(r.total)))));
  }

  function tonightSheet() {
    const t = S.night.tonight();
    const s = S.dialogs.sheet({ title: "Who's up tonight", eyebrow: "Poker and blackjack together", cls: "standings-sheet" });
    s.set([
      t.list.length ? tonightList(t) : el("p", { class: "lead" }, "Nobody has played yet."),
      el("p", { class: "muted small" }, "Each number is chips won minus chips bought in (rebuys included), in that game. Both games count in chips, so they add up."),
    ], [el("button", { type: "button", class: "btn cyan", onclick: () => s.close() }, "Back")]);
  }

  function newNight() {
    S.dialogs.confirm({
      title: "Start a new night?",
      text: "This clears tonight's crew and both games (the poker table and the blackjack game) from this device.",
      yes: "Clear everything", no: "Keep playing",
      onYes: () => { S.store.clear(); app().st = null; S.twoone.clear(); S.night.clear(); render(document.getElementById("app")); S.fx.toast("Fresh night. Add players in either game."); },
    });
  }

  S.home = { logo, switcher, render, tonightSheet, HEART, SPADE };
})(window.Shove = window.Shove || {});
