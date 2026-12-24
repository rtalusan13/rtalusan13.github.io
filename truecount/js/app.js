// =========================================================
// APP: the lobby, the dialogs (Book, Drills, Stats, Settings) and wiring.
// =========================================================
(function (T) {
  "use strict";
  const { el, icon, fmt, money, signedMoney, pct } = T.util;
  const K = T.cards, R = T.rules;

  let S = T.store.settings();
  let softGL = null;
  const isLite = () => S.perf === "lite" || (S.perf === "auto" && (softGL == null ? (softGL = T.scene.softwareRendering()) : softGL));
  const applyPerf = () => document.body.classList.toggle("lite", isLite());
  applyPerf();
  let stats = T.store.stats();
  let game = loadGame();
  const app = document.getElementById("app");

  function loadGame() {
    const g = T.store.loadGame();
    if (!g || g.v !== 1 || !Array.isArray(g.seats) || g.seats.length !== 7 || !g.rules || g.seats.filter(s => s.kind === "me").length !== 1) return null;
    return g;
  }

  /* ---------- Lobby ---------- */

  function lobby() {
    T.table.close();
    const seatDots = el("div", { class: "lobby-seats", "aria-hidden": "true" }, S.seats.slice().reverse().map(k => el("i", { class: k })));
    const players = S.seats.filter(k => k !== "empty").length;
    const sit = el("button", { class: "btn primary big", type: "button", onclick: () => sitDown(false) }, icon("play", 18), game ? "Resume shoe" : "Sit down");
    app.replaceChildren(el("section", { id: "lobby", class: "screen" },
      el("div", { class: "lobby-top" },
        el("h1", { class: "wordmark" }, "TRUE", el("span", { class: "t2" }, "COUNT")),
        el("p", { class: "tagline" }, "A card-counting trainer that deals like a real shoe. You're in the chair, not above the table."),
        el("div", { class: "rules-chip" }, R.summary(S.rules).split(" · ").map(t => el("span", null, t))),
        seatDots,
        el("p", { class: "mute", style: { fontSize: "0.8rem", margin: "6px 0 0" } }, players === 1 ? "Just you and the dealer" : players + " players at the table")),
      el("div", { class: "horizon", "aria-hidden": "true" }),
      el("div", { class: "lobby-bottom" },
        el("div", { class: "gridfloor", "aria-hidden": "true" }),
        el("div", { class: "lobby-actions" },
          sit,
          el("div", { class: "row" },
            game ? el("button", { class: "btn", type: "button", onclick: () => sitDown(true) }, icon("shuffle", 18), "New shoe") : null,
            el("button", { class: "btn", type: "button", onclick: () => openSettings("table") }, icon("users", 18), "Table setup"),
            el("button", { class: "btn", type: "button", onclick: () => openBook() }, icon("book", 18), "The Book"),
            el("button", { class: "btn", type: "button", onclick: () => openDrills() }, icon("target", 18), "Drills"),
            el("button", { class: "btn", type: "button", onclick: () => openStats() }, icon("chart", 18), "Stats"))),
        el("p", { class: "lobby-foot" }, "Keys at the table: H S D P R to play · Space to deal · C to show the count"),
        perfToggle())));
    document.title = "TRUECOUNT · Blackjack card counting trainer";
    setTimeout(() => sit.focus(), 30);
  }

  // Graphics switch, also on the lobby so a slow computer can fix it before sitting down
  function perfToggle() {
    const seg = el("div", { class: "seg", role: "group", "aria-label": "Graphics" });
    const draw = () => seg.replaceChildren(...[["auto", "Auto"], ["full", "Full 3D"], ["lite", "Lite"]].map(([v, t]) =>
      el("button", { type: "button", "aria-pressed": String(S.perf === v), onclick: () => { S.perf = v; T.store.saveSettings(S); applyPerf(); draw(); note.textContent = isLite() ? "Lite is on" : "Full 3D is on"; } }, t)));
    const note = el("span", { class: "mute" }, isLite() ? "Lite is on" : "Full 3D is on");
    draw();
    return el("div", { class: "perf-toggle" }, el("span", null, "Graphics"), seg, note);
  }

  function sitDown(fresh) {
    if (fresh || !game) { game = T.table.newGame(S); T.store.saveGame(game); }
    const host = el("section", { id: "table", class: "screen" });
    app.replaceChildren(host);
    document.title = "TRUECOUNT · At the table";
    T.table.open(host, game, S, stats, () => { game = T.table.state; lobby(); });
  }

  /* ---------- Dialog shell ---------- */

  let dlg = null;
  function dialog(title, { tabs = null, tab = null, render, narrow = false, foot = null, onClose = null }) {
    if (dlg) dlg.close();
    const body = el("div", { class: "dlg-body", tabindex: "0" });
    let current = tab || (tabs && tabs[0][0]);
    const tabBar = tabs ? el("div", { class: "tabs", role: "tablist" }) : null;
    const draw = () => {
      if (tabBar) tabBar.replaceChildren(...tabs.map(([id, label]) => el("button", { type: "button", role: "tab", "aria-selected": String(id === current), onclick: () => { current = id; draw(); body.scrollTop = 0; } }, label)));
      body.replaceChildren(render(current));
    };
    const d = el("dialog", { class: "dlg" + (narrow ? " narrow" : ""), "aria-label": title },
      el("div", { class: "dlg-head" }, el("h2", null, title), el("button", { class: "ibtn", type: "button", "aria-label": "Close", onclick: () => d.close() }, icon("close"))),
      tabBar, body);
    if (foot) d.append(el("div", { class: "dlg-foot" }, foot(d)));
    d.addEventListener("close", () => { d.remove(); if (dlg === d) dlg = null; if (onClose) onClose(); });
    d.addEventListener("click", e => { if (e.target === d) d.close(); });
    document.body.append(d);
    draw();
    dlg = d;
    d.showModal();
    return { d, body, redraw: draw };
  }

  /* ---------- The Book ---------- */

  function openBook(tab) {
    const rules = (T.table.state && T.table.state.rules) || S.rules;
    dialog("The Book", { tabs: T.book.TABS, tab, render: t => T.book.render(t, rules) });
  }

  /* ---------- Drills ---------- */

  function openDrills() {
    const { body } = dialog("Drills", { render: () => el("div"), onClose: () => T.drills.stop() });
    T.drills.mount(body, S);
  }

  /* ---------- Stats ---------- */

  function openStats() {
    const render = () => {
      const s = stats;
      const box = (label, value, sub) => el("div", { class: "stat" }, el("small", null, label), el("b", null, value), sub ? el("span", null, sub) : null);
      const misses = Object.entries(s.misses || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const net = s.net;
      return el("div", null,
        el("div", { class: "statgrid" },
          box("Hands", fmt(s.hands), fmt(s.rounds) + " rounds · " + fmt(s.shoes) + " shoes"),
          box("Net", el("span", { class: net > 0 ? "win" : net < 0 ? "loss" : "" }, signedMoney(net)), s.wagered ? (net >= 0 ? "+" : "") + ((100 * net) / s.wagered).toFixed(2) + "% of " + money(s.wagered) + " bet" : "nothing bet yet"),
          box("Wins", pct(s.wins, s.hands), fmt(s.blackjacks) + " blackjacks · " + fmt(s.pushes) + " pushes"),
          box("Book plays", pct(s.correct, s.decisions), fmt(s.correct) + " of " + fmt(s.decisions) + " decisions"),
          box("Index plays", pct(s.devRight, s.devSeen), fmt(s.devRight) + " of " + fmt(s.devSeen) + " count-based spots"),
          box("Insurance", pct(s.insRight, s.insSeen), fmt(s.insRight) + " of " + fmt(s.insSeen) + " calls"),
          box("Bet ramp", pct(s.betRight, s.betSeen), fmt(s.betRight) + " of " + fmt(s.betSeen) + " bets"),
          box("Running count", pct(s.rcRight, s.rcChecks), fmt(s.rcRight) + " of " + fmt(s.rcChecks) + " checks"),
          box("True count", pct(s.tcRight, s.tcChecks), fmt(s.tcRight) + " of " + fmt(s.tcChecks) + " checks")),
        el("div", { class: "prose", style: { marginTop: "18px" } },
          el("h3", null, "Most missed"),
          misses.length ? el("table", { class: "list", style: { maxWidth: "460px" } }, el("tbody", null, misses.map(([k, v]) => el("tr", null, el("td", null, k), el("td", { class: "n" }, v + "×")))))
            : el("p", { class: "mute" }, "No misses yet."),
          el("p", { class: "mute", style: { fontSize: "0.82rem" } }, "Since " + new Date(s.since).toLocaleDateString() + ". Stats count your seat only, not guests or bots.")));
    };
    dialog("Stats", { render, narrow: true, foot: d => [el("button", { class: "btn warn small", type: "button", onclick: () => { stats = T.store.resetStats(); reopen(); d.close(); openStats(); } }, "Reset stats")] });
  }

  /* ---------- Settings ---------- */

  function openSettings(tab = "table") {
    const draft = JSON.parse(JSON.stringify(S));
    const seg = (options, get, set, label) => {
      const box = el("div", { class: "seg", role: "group", "aria-label": label });
      const draw = () => box.replaceChildren(...options.map(([v, t]) => el("button", { type: "button", "aria-pressed": String(get() === v), onclick: () => { set(v); draw(); onChange(); } }, t)));
      draw();
      return box;
    };
    const row = (label, hint, control) => el("div", { class: "frow" }, el("div", { class: "lbl" }, label, hint ? el("span", { class: "hint" }, hint) : null), control);
    const note = el("p", { class: "note", style: { margin: "0" }, hidden: true });
    const onChange = () => {
      const g = T.table.state;
      const rulesChanged = g && JSON.stringify({ ...g.rules }) !== JSON.stringify({ ...draft.rules });
      note.hidden = !rulesChanged;
      note.textContent = rulesChanged ? "Rule changes start a new shoe when you apply them." : "";
    };

    const seatsPanel = () => {
      const grid = el("div", { class: "seatgrid" });
      const POS = ["1st base", "Seat 2", "Seat 3", "Seat 4", "Seat 5", "Seat 6", "3rd base"];
      const draw = () => grid.replaceChildren(...draft.seats.map((kind, k) => {
        const cycle = () => { draft.seats[k] = { empty: "bot", bot: "guest", guest: "empty" }[kind]; draw(); onChange(); };
        const kindBtn = el("button", { class: "kind " + kind, type: "button", onclick: kind === "me" ? null : cycle, "aria-label": POS[k] + ": " + (kind === "me" ? "you" : kind === "empty" ? "open seat" : kind) + (kind === "me" ? "" : ". Change") },
          icon(kind === "me" ? "user" : kind === "bot" ? "bot" : kind === "guest" ? "users" : "plus", 18), kind === "me" ? "You" : kind === "bot" ? "Bot" : kind === "guest" ? "Guest" : "Open");
        const name = kind === "bot" || kind === "guest" ? el("input", { type: "text", maxlength: "10", value: draft.names[k] || "", placeholder: kind === "bot" ? ["ARC", "VOLT", "NOVA", "ION", "HEX", "ZED", "QUBE"][k] : "Name", "aria-label": POS[k] + " name", oninput: e => { draft.names[k] = e.target.value; } }) : null;
        const sitHere = kind !== "me" ? el("button", { class: "sit", type: "button", onclick: () => { const m = draft.seats.indexOf("me"); draft.seats[m] = "empty"; draft.seats[k] = "me"; draw(); onChange(); } }, "Sit here") : null;
        return el("div", null, el("span", { class: "pos" }, POS[k]), kindBtn, name, sitHere);
      }));
      draw();
      const preset = (label, seats) => el("button", { class: "btn small", type: "button", onclick: () => { draft.seats = seats.slice(); draw(); onChange(); } }, label);
      return el("div", { class: "form" },
        el("div", { class: "fieldset" },
          el("p", { class: "mute", style: { margin: "0 0 10px", fontSize: "0.88rem" } }, "Laid out as you see the table: first base is on the dealer's left, so it's on your right. Bots play perfect basic strategy at a flat bet. Guests are real people taking turns on this screen. Your view turns toward the dealer from whichever seat you take."),
          grid,
          el("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "12px" } },
            preset("Just me", ["empty", "empty", "empty", "me", "empty", "empty", "empty"]),
            preset("Me + 2 bots", ["empty", "empty", "bot", "me", "bot", "empty", "empty"]),
            preset("Third base, full table", ["bot", "bot", "bot", "bot", "bot", "bot", "me"]),
            preset("Full table", ["bot", "bot", "bot", "me", "bot", "bot", "bot"]))),
        el("div", { class: "fieldset" },
          row("Starting bankroll", "Also what a buy-in adds", seg([[1000, "$1k"], [5000, "$5k"], [10000, "$10k"], [25000, "$25k"]], () => draft.bankroll, v => { draft.bankroll = v; }, "Bankroll"))));
    };

    const rulesPanel = () => {
      const r = draft.rules;
      const pen = el("input", { type: "range", min: "60", max: "90", step: "5", value: String(Math.round(r.penetration * 100)), "aria-label": "Penetration", oninput: e => { r.penetration = +e.target.value / 100; penOut.textContent = e.target.value + "%"; onChange(); } });
      const penOut = el("b", { class: "num" }, Math.round(r.penetration * 100) + "%");
      return el("div", { class: "form" }, el("div", { class: "fieldset" },
        row("Decks", null, seg([[4, "4"], [6, "6"], [8, "8"]], () => r.decks, v => { r.decks = v; }, "Decks")),
        row("Soft 17", "Hitting soft 17 costs you about 0.2%", seg([[true, "Dealer hits"], [false, "Dealer stands"]], () => r.h17, v => { r.h17 = v; }, "Soft 17")),
        row("Double after split", null, seg([[true, "Yes"], [false, "No"]], () => r.das, v => { r.das = v; }, "Double after split")),
        row("Surrender", "Late surrender, after the dealer checks for blackjack", seg([[true, "Late"], [false, "None"]], () => r.surrender, v => { r.surrender = v; }, "Surrender")),
        row("Blackjack pays", "6 to 5 costs you about 1.4%. Walk away from those tables.", seg([[1.5, "3 to 2"], [1.2, "6 to 5"]], () => r.bjPays, v => { r.bjPays = v; }, "Blackjack pays")),
        row("Penetration", "Where the cut card goes. Deeper is better for counters.", el("div", { style: { display: "flex", gap: "10px", alignItems: "center" } }, pen, penOut)),
        row("Shuffle", "The hand shuffle leaves clumps like a real one. The machine is perfectly random.", seg([["casino", "Casino hand shuffle"], ["random", "Machine (perfect)"]], () => r.shuffle, v => { r.shuffle = v; }, "Shuffle")),
        row("Table minimum", "The maximum is 40 times the minimum", seg([[10, "$10"], [25, "$25"], [50, "$50"], [100, "$100"]], () => r.minBet, v => { r.minBet = v; r.maxBet = v * 40; }, "Table minimum"))),
        el("p", { class: "mute", style: { fontSize: "0.85rem", margin: 0 } }, "House edge with perfect basic strategy at these rules: ", el("b", null, T.book.houseEdge(r)), "."));
    };

    const trainingPanel = () => el("div", { class: "form" },
      el("div", { class: "fieldset" },
        row("Count system", K.SYSTEMS[draft.system].note, el("select", { class: "input", "aria-label": "Count system", onchange: e => { draft.system = e.target.value; redraw(); } },
          Object.entries(K.SYSTEMS).map(([id, s]) => el("option", { value: id, selected: id === draft.system }, s.name + (s.balanced ? "" : " (unbalanced)"))))),
        row("Show the count", "Off is how you practice. Press C at the table to peek.", seg([[false, "Hidden"], [true, "Shown"]], () => draft.showCount, v => { draft.showCount = v; }, "Show the count")),
        row("Count checks", "The game stops and asks for your count", seg([["off", "Off"], ["shoe", "End of shoe"], ["10", "Every 10"], ["5", "Every 5"], ["random", "Random"]], () => draft.checks, v => { draft.checks = v; }, "Count checks")),
        row("Coach", "Grades every decision against the book", seg([[true, "On"], [false, "Off"]], () => draft.coach, v => { draft.coach = v; }, "Coach")),
        row("Index plays", "Off grades you on basic strategy only", seg([[true, "I18 + Fab 4"], [false, "Basic only"]], () => draft.deviations, v => { draft.deviations = v; }, "Index plays")),
        row("Bet coach", "Checks your bet against the ramp", seg([[true, "On"], [false, "Off"]], () => draft.betCoach, v => { draft.betCoach = v; }, "Bet coach")),
        row("The cut", null, seg([["me", "I cut"], ["auto", "Someone else"]], () => draft.cut, v => { draft.cut = v; }, "Who cuts"))),
      el("div", { class: "fieldset" },
        row("Graphics", "Lite draws the same table without 3D effects, glows or blur. Use it if dealing stutters. Auto picks Lite when the browser has no graphics acceleration.", seg([["auto", "Auto"], ["full", "Full 3D"], ["lite", "Lite"]], () => draft.perf, v => { draft.perf = v; }, "Graphics")),
        row("Deal speed", null, seg([["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"], ["instant", "Instant"]], () => draft.speed, v => { draft.speed = v; }, "Deal speed")),
        row("Table angle", "Auto lowers it on phones so the dealer stays readable", seg([["auto", "Auto"], ["low", "Low"], ["high", "High"]], () => draft.tilt, v => { draft.tilt = v; }, "Table angle")),
        row("Deck marks on the tray", "Lines at each deck, to learn the estimate", seg([[true, "On"], [false, "Off"]], () => draft.trayMarks, v => { draft.trayMarks = v; }, "Tray marks"))));

    const render = t => t === "rules" ? rulesPanel() : t === "training" ? trainingPanel() : seatsPanel();
    const { d, redraw } = dialog("Settings", {
      tabs: [["table", "Table"], ["rules", "Rules"], ["training", "Training"]], tab, render,
      foot: dd => [note, el("button", { class: "btn", type: "button", onclick: () => dd.close() }, "Cancel"), el("button", { class: "btn primary", type: "button", onclick: () => { apply(draft); dd.close(); } }, "Apply")],
    });
    onChange();
    return d;
  }

  function apply(draft) {
    const g = T.table.state || game;
    const onTable = !!document.getElementById("table");
    const rulesChanged = !!g && JSON.stringify(g.rules) !== JSON.stringify(draft.rules);
    const seatsChanged = JSON.stringify(S.seats) !== JSON.stringify(draft.seats) || JSON.stringify(S.names) !== JSON.stringify(draft.names);
    S = draft;
    T.store.saveSettings(S);
    applyPerf();
    if (!g) { if (!onTable) lobby(); return; }
    if (rulesChanged) {
      game = T.table.newGame(S);
      T.store.saveGame(game);
      if (onTable) sitDown(false); else lobby();
      return;
    }
    if (seatsChanged) {
      // players come and go between rounds; mid-round, the change waits for the next bet
      if (!g.round && (!onTable || T.table.inBet())) { T.table.reseat(S, g); T.ui.pendingSeats = null; T.store.saveGame(g); }
      else T.ui.pendingSeats = S;
    }
    game = g;
    if (onTable) reopen(); else lobby();
  }

  function reopen() {
    const host = document.getElementById("table");
    if (host && T.table.state) T.table.open(host, T.table.state, S, stats, () => { game = T.table.state; lobby(); });
  }

  T.ui = { openBook, openDrills, openStats, openSettings, pendingSeats: null, isLite, applyPerf, reopen };
  lobby();
})(window.TC = window.TC || {});
