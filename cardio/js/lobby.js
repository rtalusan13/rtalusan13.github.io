// =========================================================
// TITLE SCREEN + TABLE SETUP
// Setup is a draft (not the saved game) until "Shuffle up & deal":
//   who's playing (names, faces, colors, seat order), house rules
//   (buy-in, blinds, ante) and who deals first.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, icon, uid, pick, tableCode, clamp } = S.util;
  const A = S.avatars;
  const E = S.engine;
  const app = () => S.app;

  const TAGLINES = [
    "Real cards. Fake chips. Very real bragging rights.",
    "No chip set? No problem. Shove it all in.",
    "The chips are digital. The trash talk is not.",
    "Deal the cards. We'll count the chips.",
  ];

  function logo(size = "xl") {
    const letters = ["S", "H", null, "V", "E", "!"];
    return el("span", { class: "logo logo-" + size, role: "img", "aria-label": "Shove!" },
      letters.map((ch, i) => ch
        ? el("span", { class: "logo-l", style: { "--i": i }, "aria-hidden": "true" }, ch)
        : el("span", { class: "logo-chip", style: { "--i": i }, "aria-hidden": "true", html: A.chip("#ff3d8b", 100) })));
  }

  /* ---------- Title screen ---------- */
  function renderLobby(root) {
    const a = app();
    const saved = a.st;
    const floaters = el("div", { class: "floaters", "aria-hidden": "true" },
      ["#ff3d8b", "#2be3ff", "#ffe14d", "#a4ff4f", "#ff8a3d", "#a27bff", "#ffe14d", "#2be3ff"].map((c, i) =>
        el("span", { class: "floater", style: { "--i": i, "--c": c }, html: A.chip(c, 44 + (i % 3) * 14) })));
    root.replaceChildren(el("section", { class: "lobby" }, floaters,
      el("div", { class: "lobby-inner" },
        el("p", { class: "sticker" }, "Poker night, upgraded"),
        el("h1", { class: "lobby-title" }, logo("xl")),
        el("p", { class: "tagline" }, pick(TAGLINES)),
        el("div", { class: "lobby-actions" },
          saved ? el("button", { type: "button", class: "btn cyan lg", onclick: () => a.go("game") },
            el("span", { class: "btn-stack" }, "Back to the table", el("small", null, "Table " + saved.code + " · hand " + saved.handNo + " · " + saved.players.length + " players"))) : null,
          el("button", { type: "button", class: "btn lg" + (saved ? " ghost" : ""), onclick: () => newTable() }, icon("plus"), "New table")),
        el("div", { class: "lobby-links" },
          el("button", { type: "button", class: "linkish", onclick: () => S.dialogs.howto() }, icon("help", 18), "How it works")),
        el("ol", { class: "lobby-steps", "aria-label": "How a night works" },
          el("li", null, el("b", null, "1"), "Set the table"),
          el("li", null, el("b", null, "2"), "Deal real cards"),
          el("li", null, el("b", null, "3"), "Bet on the screen"),
          el("li", null, el("b", null, "4"), "Shove! pays the pots"))),
      el("footer", { class: "lobby-foot" },
        el("span", null, "v0.1 · one screen at the table · phones joining soon"),
        el("a", { href: "../" }, "made by Raphael Talusan"))));
  }

  function newTable() {
    const a = app();
    const go = () => {
      a.draft = freshDraft();
      a.go("setup");
    };
    if (a.st && a.st.handNo > 0) {
      S.dialogs.confirm({
        title: "Start a new table?",
        text: "Table " + a.st.code + " (" + a.st.handNo + " hands) will be cleared from this device.",
        yes: "Clear it, start fresh", no: "Keep it",
        onYes: () => { S.store.clear(); a.st = null; go(); },
      });
    } else go();
  }

  function freshDraft() {
    // start from tonight's crew (CARDio shares players between games)
    const players = S.night.players().slice(0, 10).map(p => ({ ...p }));
    while (players.length < 2) players.push(newPlayer(players));
    return { code: tableCode(), players, buyIn: 1000, sb: 5, bb: 10, ante: 0, button: "random" };
  }
  function newPlayer(list) {
    return { id: uid(), name: "", color: A.nextColor(list.map(p => p.color)), face: A.randomFace() };
  }

  /* ---------- Setup ---------- */
  const PRESETS = [
    { label: "Casual", buyIn: 1000, sb: 5, bb: 10 },
    { label: "Quick", buyIn: 500, sb: 10, bb: 20 },
    { label: "Deep", buyIn: 2000, sb: 5, bb: 10 },
  ];

  function renderSetup(root) {
    const a = app();
    const d = a.draft || (a.draft = freshDraft());
    const list = el("ol", { class: "plist" });
    const preview = el("div", { class: "preview-box" });
    const count = el("span", { class: "count" });
    const dealBtn = el("button", { type: "button", class: "btn lg deal-btn", onclick: () => start() }, "Shuffle up & deal", icon("right"));
    const bbNote = el("p", { class: "muted small rules-note" });
    const dealerSel = el("select", { id: "first-dealer", "aria-label": "First dealer" });

    function refresh() {
      count.textContent = d.players.length + "/10";
      const addBtn = root.querySelector(".add-btn");
      if (addBtn) { addBtn.disabled = d.players.length >= 10; addBtn.title = addBtn.disabled ? "The table seats ten" : ""; }
      dealBtn.disabled = d.players.length < 2;
      const btnId = d.button === "random" ? null : d.button;
      preview.replaceChildren(S.table.mini(d.players, btnId));
      const bbs = d.bb ? Math.floor(d.buyIn / d.bb) : 0;
      bbNote.textContent = "Everyone starts with " + fmt(d.buyIn) + " chips = " + fmt(bbs) + " big blinds." + (bbs < 20 ? " That's short: expect lots of all-ins." : bbs > 300 ? " Deep! This could take a while." : "");
      dealerSel.replaceChildren(el("option", { value: "random" }, "Random"), ...d.players.map((p, i) => el("option", { value: p.id }, p.name || "Player " + (i + 1))));
      dealerSel.value = d.players.some(p => p.id === d.button) ? d.button : "random";
      if (dealerSel.value === "random") d.button = "random";
    }

    function rows() {
      list.replaceChildren(...d.players.map((p, i) => {
        const nameIn = el("input", { type: "text", value: p.name, maxlength: 14, placeholder: "Player " + (i + 1), "aria-label": "Name for seat " + (i + 1), autocomplete: "off", spellcheck: "false" });
        nameIn.addEventListener("input", () => { p.name = nameIn.value.trimStart(); refresh(); });
        nameIn.addEventListener("keydown", e => { if (e.key === "Enter") { const next = list.querySelectorAll("input")[i + 1]; if (next) next.focus(); else if (d.players.length < 10) { add(); } } });
        return el("li", { class: "prow", style: { "--pc": p.color } },
          el("span", { class: "seatno", "aria-hidden": "true" }, i + 1),
          el("button", { type: "button", class: "prow-ava", title: "New face", "aria-label": "New face for " + (p.name || "player " + (i + 1)), html: A.avatar(p.face, p.color), onclick: e => { p.face = A.randomFace(); S.sound.play("tap"); e.currentTarget.innerHTML = A.avatar(p.face, p.color); e.currentTarget.animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], { duration: 400, easing: "cubic-bezier(.3,1.4,.5,1)" }); refresh(); } }),
          nameIn,
          el("button", { type: "button", class: "swatch", title: "Color: " + A.colorName(p.color), "aria-label": "Change color, now " + A.colorName(p.color), onclick: () => { cycleColor(p); rows(); refresh(); } }),
          el("span", { class: "prow-move" },
            el("button", { type: "button", class: "iconbtn sm", "aria-label": "Move up", disabled: i === 0, onclick: () => { move(i, -1); } }, icon("up", 18)),
            el("button", { type: "button", class: "iconbtn sm", "aria-label": "Move down", disabled: i === d.players.length - 1, onclick: () => { move(i, 1); } }, icon("down", 18))),
          el("button", { type: "button", class: "iconbtn sm danger", "aria-label": "Remove " + (p.name || "player " + (i + 1)), disabled: d.players.length <= 2, onclick: () => { d.players.splice(i, 1); if (d.button === p.id) d.button = "random"; rows(); refresh(); } }, icon("trash", 18)));
      }));
    }
    function cycleColor(p) {
      const used = d.players.filter(x => x !== p).map(x => x.color);
      const pal = A.PALETTE.map(x => x.c);
      let j = pal.indexOf(p.color);
      for (let k = 1; k <= pal.length; k++) { const c = pal[(j + k) % pal.length]; if (!used.includes(c)) { p.color = c; break; } }
      S.sound.play("tap");
    }
    function move(i, dir) {
      const j = i + dir;
      [d.players[i], d.players[j]] = [d.players[j], d.players[i]];
      S.sound.play("tap");
      rows(); refresh();
      list.querySelectorAll(".prow")[j]?.querySelector(dir < 0 ? '[aria-label="Move up"]' : '[aria-label="Move down"]')?.focus();
    }
    function add() {
      if (d.players.length >= 10) return;
      d.players.push(newPlayer(d.players));
      S.sound.play("chip");
      rows(); refresh();
      const inputs = list.querySelectorAll("input");
      inputs[inputs.length - 1].focus();
    }
    function shuffleSeats() {
      for (let i = d.players.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d.players[i], d.players[j]] = [d.players[j], d.players[i]]; }
      S.sound.play("deal");
      rows(); refresh();
    }

    // Number field with − / + buttons
    function stepper(label, key, step, min, max, hint) {
      const input = el("input", { type: "number", inputmode: "numeric", min, max, step, value: d[key], id: "f-" + key });
      const set = v => { d[key] = clamp(Math.round(Number(v) || 0), min, max); input.value = d[key]; refresh(); };
      input.addEventListener("change", () => set(input.value));
      input.addEventListener("input", () => { const v = Number(input.value); if (input.value !== "" && v >= min && v <= max) { d[key] = Math.round(v); refresh(); } });
      return el("div", { class: "field" },
        el("label", { for: "f-" + key }, label, hint ? el("small", null, hint) : null),
        el("div", { class: "stepper" },
          el("button", { type: "button", class: "iconbtn sm", "aria-label": "Less " + label, onclick: () => set(d[key] - step) }, icon("minus", 18)),
          input,
          el("button", { type: "button", class: "iconbtn sm", "aria-label": "More " + label, onclick: () => set(d[key] + step) }, icon("plus", 18))));
    }

    dealerSel.addEventListener("change", () => { d.button = dealerSel.value; refresh(); });

    function spin() {
      if (d.players.length < 2) return;
      const winner = Math.floor(Math.random() * d.players.length);
      const steps = d.players.length * 2 + winner + 1;
      let k = 0;
      const tick = () => {
        const i = k % d.players.length;
        preview.querySelectorAll(".seat").forEach((s, j) => s.classList.toggle("spin-on", j === i));
        S.sound.play("tap");
        k++;
        if (k < steps) setTimeout(tick, 60 + k * 9);
        else setTimeout(() => { d.button = d.players[winner].id; refresh(); S.sound.play("win"); S.fx.toast((d.players[winner].name || "Player " + (winner + 1)) + " deals first"); }, 260);
      };
      if (S.util.reduceMotion()) { d.button = d.players[winner].id; refresh(); return; }
      tick();
    }

    function start() {
      if (d.players.length < 2) return;
      if (d.sb > d.bb) { S.fx.toast("The small blind can't be bigger than the big blind", "bad"); return; }
      if (d.bb < 1) { S.fx.toast("The big blind has to be at least 1", "bad"); return; }
      const players = d.players.map((p, i) => ({ ...p, name: (p.name || "").trim() || "Player " + (i + 1) }));
      const button = d.button === "random" ? pick(players).id : d.button;
      try {
        a.st = E.newGame({ players, sb: d.sb, bb: d.bb, buyIn: d.buyIn, ante: d.ante, code: d.code, button });
      } catch (err) { S.fx.toast(err.message, "bad"); return; }
      S.store.clear();
      S.night.remember(players);
      a.save();
      a.draft = null;
      S.sound.play("deal");
      a.go("game");
      S.fx.banner("TABLE " + a.st.code, { color: "cyan", sub: "Let's play", ms: 1300 });
    }

    rows();
    root.replaceChildren(el("section", { class: "setup" },
      el("header", { class: "setup-head" },
        el("button", { type: "button", class: "iconbtn", "aria-label": "Back", onclick: () => a.go("lobby") }, icon("left")),
        el("h1", { class: "setup-title" }, "Set the table"),
        el("span", { class: "pill code", title: "Table code" }, "Table ", el("b", null, d.code)),
        S.home.switcher("poker")),
      el("div", { class: "setup-grid" },
        el("section", { class: "panel players-panel", "aria-labelledby": "who-title" },
          el("div", { class: "panel-head" }, el("h2", { id: "who-title" }, "Who's playing?"), count),
          el("p", { class: "muted small" }, "Seat order goes clockwise from the bottom of the table. Tap a face for a new one."),
          list,
          el("div", { class: "row gap" },
            el("button", { type: "button", class: "btn lime sm add-btn", onclick: () => add() }, icon("plus", 18), "Add player"),
            el("button", { type: "button", class: "btn ghost sm", onclick: () => shuffleSeats() }, icon("shuffle", 18), "Shuffle seats"))),
        el("section", { class: "panel rules-panel", "aria-labelledby": "rules-title" },
          el("div", { class: "panel-head" }, el("h2", { id: "rules-title" }, "House rules")),
          el("div", { class: "presets-row", role: "group", "aria-label": "Presets" }, PRESETS.map(pr => el("button", { type: "button", class: "chipbtn", onclick: () => { Object.assign(d, { buyIn: pr.buyIn, sb: pr.sb, bb: pr.bb }); renderSetup(root); S.sound.play("chip"); } }, pr.label, el("small", null, fmt(pr.buyIn) + " · " + pr.sb + "/" + pr.bb)))),
          el("div", { class: "fields" },
            stepper("Buy-in", "buyIn", 100, 1, 1000000, "chips each"),
            stepper("Small blind", "sb", 1, 0, 100000),
            stepper("Big blind", "bb", 5, 1, 100000),
            stepper("Ante", "ante", 1, 0, 100000, "optional")),
          bbNote,
          el("div", { class: "field" },
            el("label", { for: "first-dealer" }, "First dealer"),
            el("div", { class: "row gap" }, el("span", { class: "select" }, dealerSel), el("button", { type: "button", class: "btn violet sm", onclick: () => spin() }, icon("dice", 18), "Spin")))),
        el("section", { class: "panel preview-panel", "aria-label": "Seating preview" },
          el("div", { class: "panel-head" }, el("h2", null, "The table")),
          preview)),
      el("footer", { class: "setup-foot" }, dealBtn)));
    refresh();
  }

  S.lobby = { logo, renderLobby, renderSetup, newTable };
})(window.Shove = window.Shove || {});
