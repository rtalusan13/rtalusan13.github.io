// =========================================================
// TABLE: runs the game at the speed of a real dealer and draws the controls.
//
// The engine (game.js) does one real-world step per call; this file walks
// through the phases, waits for you where a player would, lets the bots
// play basic strategy, and asks the coach to grade your decisions.
// =========================================================
(function (T) {
  "use strict";
  const { el, icon, fmt, money, signedMoney, num1, int, sleep, announce } = T.util;
  const G = T.game, K = T.cards, R = T.rules, ST = T.strategy, CO = T.coach, SC = T.scene;

  const SPEEDS = {
    slow: { deal: 640, bot: 1100, dealer: 950 },
    normal: { deal: 420, bot: 720, dealer: 700 },
    fast: { deal: 240, bot: 400, dealer: 420 },
    instant: { deal: 0, bot: 40, dealer: 0 },
  };
  const BOT_NAMES = ["ARC", "VOLT", "NOVA", "ION", "HEX", "ZED", "QUBE"];

  let st = null, S = null, stats = null, gen = 0, pending = null, onExit = null;
  let dom = {};
  let betSeat = -1;
  let toastTimer = 0;

  const meIdx = () => st.seats.findIndex(s => s.kind === "me");
  const human = k => st.seats[k] && (st.seats[k].kind === "me" || st.seats[k].kind === "guest");
  const who = k => (st.seats[k].kind === "me" ? "You" : st.seats[k].name);
  const speed = () => SPEEDS[S.speed] || SPEEDS.normal;
  const alive = g => g === gen;
  const unit = () => st.rules.minBet;
  const viewOpts = () => ({ tilt: S.tilt, speed: S.speed, trayMarks: S.trayMarks, perf: T.ui.isLite() ? "lite" : "full" });

  /* ---------- Building a table from settings ---------- */

  function newGame(settings) {
    const seats = settings.seats.map((kind, k) => {
      if (kind === "empty") return { kind: "empty" };
      const name = (settings.names[k] || "").trim().slice(0, 10).toUpperCase();
      if (kind === "me") return { kind, name: name || "", bet: settings.rules.minBet };
      if (kind === "guest") return { kind, name: name || "GUEST " + (k + 1), bet: settings.rules.minBet };
      return { kind, name: name || BOT_NAMES[k], bet: settings.rules.minBet * [1, 1, 2, 1, 3, 1, 2][k], bankroll: 1e9 };
    });
    return G.newGame({ rules: settings.rules, seats, bankroll: settings.bankroll });
  }

  // Seats can change between rounds without a new shoe (players come and go)
  function reseat(settings, g = st) {
    if (!g || g.round) return false;
    const fresh = newGame(settings).seats;
    g.seats = fresh.map((s, k) => {
      const old = g.seats[k];
      if (old && old.kind === s.kind && s.kind !== "empty") return { ...old, name: s.name || old.name };
      return s;
    });
    return true;
  }

  /* ---------- Screen ---------- */

  function open(host, game, settings, statsObj, exit) {
    gen++;
    st = game; S = settings; stats = statsObj; onExit = exit;
    betSeat = meIdx();
    host.replaceChildren();
    const countBtn = el("button", { class: "ibtn", type: "button", "aria-pressed": String(!!S.showCount), "aria-label": "Show the count (C)", title: "Show the count (C)", onclick: toggleCount }, icon(S.showCount ? "eye" : "eyeoff"));
    const soundBtn = el("button", { class: "ibtn", type: "button", "aria-pressed": String(!T.sound.isMuted()), "aria-label": "Sound", title: "Sound", onclick: () => { T.sound.setMuted(!T.sound.isMuted()); soundBtn.setAttribute("aria-pressed", String(!T.sound.isMuted())); soundBtn.replaceChildren(icon(T.sound.isMuted() ? "mute" : "sound")); } }, icon(T.sound.isMuted() ? "mute" : "sound"));
    dom.info = el("div", { class: "tinfo" });
    dom.bank = el("b", { class: "num" });
    dom.countBtn = countBtn;
    const bar = el("header", { class: "tbar" },
      el("button", { class: "brand", type: "button", onclick: () => exit(), title: "Back to the lobby" }, icon("home", 18), el("span", null, "TRUECOUNT"), el("span", { class: "sr-only" }, " lobby")),
      dom.info,
      el("div", { class: "bank", "aria-live": "off" }, el("small", null, "Bank"), dom.bank),
      el("div", { class: "tools" },
        countBtn,
        el("button", { class: "ibtn", type: "button", "aria-label": "The Book (B)", title: "The Book (B)", onclick: () => T.ui.openBook() }, icon("book")),
        el("button", { class: "ibtn", type: "button", "aria-label": "Drills", title: "Drills", onclick: () => T.ui.openDrills() }, icon("target")),
        el("button", { class: "ibtn", type: "button", "aria-label": "Stats", title: "Stats", onclick: () => T.ui.openStats() }, icon("chart")),
        el("button", { class: "ibtn", type: "button", "aria-label": "Table settings", title: "Table settings", onclick: () => T.ui.openSettings() }, icon("gear")),
        soundBtn));
    dom.vp = el("div", { class: "viewport", role: "img", "aria-label": "The blackjack table" });
    dom.sceneHost = el("div", { style: { position: "absolute", inset: "0" } });
    dom.count = el("div", { class: "countpanel", hidden: !S.showCount, "aria-label": "Count" });
    dom.readout = el("p", { class: "sr-only" });
    dom.vp.append(dom.sceneHost, dom.count, dom.readout);
    dom.coach = el("div", { class: "coach", "aria-live": "polite" });
    dom.dock = el("footer", { class: "dock" });
    host.append(el("h1", { class: "sr-only" }, "TRUECOUNT blackjack table"), bar, dom.vp, dom.coach, dom.dock);

    SC.build(dom.sceneHost, st, viewOpts());
    if (dom.ro) dom.ro.disconnect();
    dom.ro = new ResizeObserver(() => SC.fit());
    dom.ro.observe(dom.vp);
    idleCoach();
    refresh();
    run(gen);
  }

  function close() {
    gen++;
    if (pending) { const p = pending; pending = null; p.resolve(null); }
    if (dom.ro) dom.ro.disconnect();
    save();
  }

  function save() { if (st) { T.store.saveGame(st); T.store.saveStats(stats); } }

  function refresh() {
    SC.sync(st);
    const me = st.seats[meIdx()];
    dom.bank.textContent = money(me.bankroll);
    const c = G.count(st, S.system);
    dom.info.replaceChildren(
      el("span", null, "Shoe ", el("b", null, st.shoeNo || "–")),
      el("span", null, "Round ", el("b", null, st.roundNo)),
      el("span", { class: "rules" }, R.summary(st.rules).split(" · ").slice(0, 5).join(" · ")));
    drawCount(c);
    dom.readout.textContent = SC.describe(st);
  }

  function drawCount(c) {
    if (dom.count.hidden) return;
    const sys = K.SYSTEMS[S.system];
    const tcHilo = CO.hiloTC(st);
    dom.count.replaceChildren(
      el("div", null, el("small", null, sys.name + " RC"), el("b", null, int(c.rc))),
      el("div", null, el("small", null, "True count"), el("b", null, sys.balanced ? num1(c.tc) : "—")),
      el("div", null, el("small", null, "Decks left"), el("b", null, c.decksLeft.toFixed(1))),
      el("div", { class: "ramp" }, "Ramp at Hi-Lo TC " + num1(tcHilo) + ": " + ST.betUnits(tcHilo) + (ST.betUnits(tcHilo) === 1 ? " unit" : " units") + " (" + money(ST.betUnits(tcHilo) * unit()) + ")"));
  }

  function toggleCount() {
    S.showCount = !S.showCount;
    T.store.saveSettings(S);
    dom.count.hidden = !S.showCount;
    dom.countBtn.setAttribute("aria-pressed", String(S.showCount));
    dom.countBtn.replaceChildren(icon(S.showCount ? "eye" : "eyeoff"));
    refresh();
  }

  function toast(text, kind = "", ms = 1800) {
    const old = dom.vp.querySelector(".toast");
    if (old) old.remove();
    clearTimeout(toastTimer);
    const t = el("div", { class: "toast " + kind, role: "status" }, text);
    dom.vp.append(t);
    toastTimer = setTimeout(() => t.remove(), ms);
  }

  function setCoach(kind, ...kids) {
    dom.coach.className = "coach" + (kind ? " " + kind : "");
    dom.coach.replaceChildren();
    T.util.add(dom.coach, kids);
  }
  function idleCoach() {
    setCoach("", el("span", { class: "why" }, "Keys: ", el("span", { class: "kbd" }, "H"), " hit  ", el("span", { class: "kbd" }, "S"), " stand  ", el("span", { class: "kbd" }, "D"), " double  ",
      el("span", { class: "kbd" }, "P"), " split  ", el("span", { class: "kbd" }, "R"), " surrender  ", el("span", { class: "kbd" }, "Space"), " deal / next  ", el("span", { class: "kbd" }, "C"), " count"));
  }
  function verdictLine(ok, main, why) {
    setCoach(ok ? "good" : "bad", el("span", { class: "mark", "aria-hidden": "true" }, icon(ok ? "check" : "x", 14)),
      el("span", { class: "txt" }, ...main), why ? el("span", { class: "why" }, " " + why) : null);
  }

  /* ---------- Waiting for the player ---------- */

  function ask(kind) {
    return new Promise(resolve => { pending = { kind, resolve }; });
  }
  function answer(kind, value) {
    if (!pending || pending.kind !== kind) return false;
    const p = pending; pending = null;
    p.resolve(value);
    return true;
  }

  function dock(...kids) { dom.dock.replaceChildren(); T.util.add(dom.dock, kids); }
  const keyBtn = (label, key, onclick, cls = "btn", attrs = {}) => el("button", { class: cls, type: "button", onclick, ...attrs }, el("span", null, label), key ? el("kbd", null, key) : null);

  /* ---------- The loop ---------- */

  async function run(g) {
    try {
      while (alive(g)) {
        const ph = st.phase;
        if (ph === "shuffle") await shufflePhase(g);
        else if (ph === "bet") await betPhase(g);
        else if (ph === "deal") await dealPhase(g);
        else if (ph === "insurance") await insurancePhase(g);
        else if (ph === "play") await playPhase(g);
        else if (ph === "dealer") await dealerPhase(g);
        else if (ph === "settled") await settledPhase(g);
        if (alive(g)) save();
      }
    } catch (err) {
      console.error(err);
      if (alive(g)) toast("Something went wrong: " + err.message, "or", 4000);
    }
  }

  async function shufflePhase(g) {
    dock(el("span", { class: "msg" }, "Shuffling"));
    const cutAt = await CO.shuffleFlow(dom.vp, st, S);
    if (!alive(g)) return;
    G.shuffle(st, cutAt);
    stats.shoes++;
    refresh();
    SC.burn();
    announce("New shoe. One card burned.");
    await sleep(Math.min(700, speed().deal + 300));
  }

  async function betPhase(g) {
    if (T.ui.pendingSeats && reseat(T.ui.pendingSeats)) { T.ui.pendingSeats = null; SC.build(dom.sceneHost, st, viewOpts()); betSeat = meIdx(); }
    // bots keep a stake
    st.seats.forEach(s => { if (s.kind === "bot" && s.bankroll < st.rules.maxBet) s.bankroll = 1e9; });
    if (!human(betSeat)) betSeat = meIdx();
    drawBetDock();
    refresh();
    for (;;) {
      const v = await ask("deal");
      if (!alive(g) || v == null) return;
      const me = meIdx();
      const myBet = st.seats[me].bet;
      const tcBefore = CO.hiloTC(st);
      try { G.startRound(st); } catch (e) { toast(e.message, "or"); T.sound.play("nope"); continue; }
      T.sound.play("chip");
      if (myBet > 0 && st.round.hands.some(h => h.seat === me)) {
        if (S.betCoach && S.deviations) {
          const j = CO.judgeBet({ ...st, round: null }, myBet, unit());
          stats.betSeen++; if (j.ok) stats.betRight++;
          verdictLine(j.ok, [el("b", null, fmt(j.units) + (j.units === 1 ? " unit" : " units")), " at TC " + num1(tcBefore) + (j.ok ? "." : ". Ramp says " + j.want + ".")], j.ok ? "" : "1 unit below +2, then 2, 4, 6, 8 units at +2, +3, +4, +5.");
        } else idleCoach();
      }
      return;
    }
  }

  function drawBetDock() {
    const humans = st.seats.map((s, k) => k).filter(human);
    const s = st.seats[betSeat];
    const val = el("b", { class: "num" }, s.bet > 0 ? money(s.bet) : "Sit out");
    const set = n => {
      const max = Math.min(st.rules.maxBet, s.bankroll);
      if (n > 0) n = Math.min(max, Math.max(st.rules.minBet, n));
      s.bet = Math.max(0, n);
      val.textContent = s.bet > 0 ? money(s.bet) : "Sit out";
      T.sound.play("chip");
      SC.sync(st);
    };
    dom.betSet = set;
    const u = unit();
    const chips = [1, 4, 20].map(m => el("button", { class: "chipbtn c" + (m === 1 ? "25" : m === 4 ? "100" : "500"), type: "button", "aria-label": "Add " + money(m * u), onclick: () => set((s.bet || 0) + m * u) }, fmt(m * u)));
    const parts = [];
    if (humans.length > 1) parts.push(el("div", { class: "whobets", role: "group", "aria-label": "Betting for" }, humans.map(k =>
      el("button", { type: "button", "aria-pressed": String(k === betSeat), onclick: () => { betSeat = k; drawBetDock(); } }, who(k)))));
    const broke = s.bankroll < st.rules.minBet;
    parts.push(el("div", { class: "betbox" },
      el("button", { class: "chipbtn minus", type: "button", "aria-label": "Take back one unit", onclick: () => set(s.bet - u < st.rules.minBet ? 0 : s.bet - u) }, "−"),
      ...chips,
      el("div", { class: "betval", "aria-live": "polite" }, el("small", null, (s.kind === "me" ? "Your" : s.name + "'s") + " bet"), val)));
    parts.push(el("div", { class: "betbox" },
      el("button", { class: "btn small", type: "button", onclick: () => set(st.rules.minBet) }, "Min"),
      el("button", { class: "btn small", type: "button", onclick: () => set(0) }, "Sit out"),
      broke ? el("button", { class: "btn warn small", type: "button", onclick: () => { s.bankroll += S.bankroll; if (s.kind === "me") stats.bought += S.bankroll; refresh(); drawBetDock(); toast("Bought in for " + money(S.bankroll)); } }, "Buy in " + money(S.bankroll)) : null,
      keyBtn("Deal", "Space", () => answer("deal", true), "btn primary big deal")));
    dock(...parts);
  }

  // First deal of the visit on Auto graphics: if it runs below ~25 frames a second, offer Lite.
  let probed = false;
  function probeFrames() {
    if (probed || S.perf !== "auto" || T.ui.isLite() || T.util.reduceMotion()) return;
    probed = true;
    const gaps = [];
    let last = performance.now();
    const end = last + 2500;
    const tick = now => {
      gaps.push(now - last); last = now;
      if (now < end) { requestAnimationFrame(tick); return; }
      gaps.sort((a, b) => a - b);
      const median = gaps[Math.floor(gaps.length / 2)] || 0;
      if (median > 40) setCoach("bad", el("span", { class: "txt" }, "The table looks choppy on this computer. "),
        el("button", { class: "btn small", type: "button", onclick: () => { S.perf = "lite"; T.store.saveSettings(S); T.ui.applyPerf(); T.ui.reopen(); } }, "Switch to Lite graphics"));
    };
    requestAnimationFrame(tick);
  }

  async function dealPhase(g) {
    dock(el("span", { class: "msg" }, "Dealing"));
    probeFrames();
    while (alive(g) && st.phase === "deal") {
      G.dealNext(st);
      refresh();
      T.sound.play("deal");
      await sleep(speed().deal);
    }
    if (!alive(g)) return;
    const up = st.round.dealer.cards[0];
    announce("Dealer shows " + K.label(up) + ". " + myHandsText());
    if (st.round.peeked) await showPeek(g);
  }

  async function showPeek(g) {
    toast(st.round.dealerBJ ? "Dealer checks the hole card: blackjack." : "Dealer checks the hole card: no blackjack.", st.round.dealerBJ ? "or" : "");
    await sleep(speed().dealer + 200);
    if (alive(g)) refresh();
  }

  function myHandsText() {
    const me = meIdx();
    const hs = st.round ? st.round.hands.filter(h => h.seat === me) : [];
    return hs.map(h => "Your hand: " + h.cards.map(K.label).join(", ") + ", " + R.describe(h.cards, h.split) + ".").join(" ");
  }

  async function insurancePhase(g) {
    const answers = [];
    for (const seat of G.insurancePending(st)) {
      if (!human(seat)) { answers.push([seat, false]); continue; }
      const h = st.round.hands.find(x => x.seat === seat);
      const even = h.natural;
      dock(el("span", { class: "msg" }, (st.seats[seat].kind === "me" ? "" : who(seat) + ": ") + (even ? "Even money?" : "Insurance? ") + (even ? "" : "Costs " + money(h.bet / 2) + ".")),
        el("div", { class: "actions" }, keyBtn(even ? "Take even money" : "Insure", "Y", () => answer("ins", true), "btn act"), keyBtn("No", "N", () => answer("ins", false), "btn act")));
      announce("Dealer shows an ace. " + (even ? "Even money?" : "Insurance?"));
      const yes = await ask("ins");
      if (!alive(g) || yes == null) return;
      if (yes && h.bet / 2 > st.seats[seat].bankroll) { toast("Not enough chips to insure.", "or"); answers.push([seat, false]); continue; }
      if (st.seats[seat].kind === "me") {
        const j = CO.judgeInsurance(st, yes);
        stats.insSeen++; if (j.ok) stats.insRight++;
        if (S.coach) verdictLine(j.ok, [el("b", null, yes ? (even ? "Even money" : "Insured") : "No insurance"), j.ok ? "." : ": book says " + (j.want ? "take it" : "no") + "."], j.why);
      }
      answers.push([seat, yes]);
    }
    for (const [seat, yes] of answers) if (st.phase === "insurance") G.insure(st, seat, yes);
    await showPeek(g);
  }

  async function playPhase(g) {
    while (alive(g) && st.phase === "play") {
      const L = G.legal(st);
      const h = L.hand, seat = h.seat;
      refresh();
      let action;
      if (!human(seat)) {
        dock(el("span", { class: "msg" }, el("b", null, who(seat)), " is playing ", CO.handName(h.cards, st.round.dealer.cards[0])));
        await sleep(speed().bot);
        if (!alive(g)) return;
        action = G.botMove(st);
      } else {
        drawActions(L, seat);
        announce((st.seats[seat].kind === "me" ? "Your turn. " : who(seat) + "'s turn. ") + h.cards.map(K.label).join(", ") + ", " + R.describe(h.cards, h.split) + ", against " + K.label(st.round.dealer.cards[0]) + ".");
        for (;;) {
          action = await ask("act");
          if (!alive(g) || action == null) return;
          const ok = { H: L.hit, S: L.stand, D: L.double, P: L.split, R: L.surrender }[action];
          if (ok) break;
          T.sound.play("nope");
          toast(({ D: "You can only double on your first two cards" + (h.split && !st.rules.das ? " (and not after a split here)" : "") + ".", P: "Only a pair can be split" + (h.split ? " (up to " + st.rules.maxHands + " hands)" : "") + ".", R: "Surrender is only on your first two cards, before anything else.", H: "That hand can't take another card." })[action] || "Not allowed.", "or");
        }
        if (st.seats[seat].kind === "me" || S.coachGuests !== false) {
          const j = CO.judgeAction(st, action, L, S.deviations);
          if (st.seats[seat].kind === "me") {
            stats.decisions++; if (j.ok) stats.correct++;
            if (j.devApplies) { stats.devSeen++; if (j.ok) stats.devRight++; }
            if (!j.ok) stats.misses[j.name] = (stats.misses[j.name] || 0) + 1;
          }
          if (S.coach) verdictLine(j.ok, [st.seats[seat].kind === "me" ? "" : who(seat) + ": ", el("b", null, j.name), " · " + j.text + "."], j.why);
        }
      }
      const events = G.act(st, action);
      T.sound.play(action === "S" ? "tap" : "deal");
      refresh();
      if (events.length) await sleep(speed().deal * Math.max(1, events.length));
    }
  }

  function drawActions(L, seat) {
    const mine = st.seats[seat].kind === "me";
    const btn = (label, key, a, can) => keyBtn(label, key, () => answer("act", a), "btn act", { disabled: !can, "aria-keyshortcuts": key });
    dock(el("span", { class: "msg sr-only" }, mine ? "Your move" : who(seat) + "'s move"),
      st.seats[seat].kind === "guest" ? el("span", { class: "msg" }, el("b", null, who(seat))) : null,
      el("div", { class: "actions" },
        btn("Hit", "H", "H", L.hit), btn("Stand", "S", "S", L.stand), btn("Double", "D", "D", L.double),
        btn("Split", "P", "P", L.split), btn("Surrender", "R", "R", L.surrender)));
  }

  async function dealerPhase(g) {
    dock(el("span", { class: "msg" }, "Dealer's turn"));
    await sleep(speed().dealer * 0.6);
    while (alive(g) && st.phase === "dealer") {
      const ev = G.dealerStep(st);
      refresh();
      if (ev) { T.sound.play(ev.to === "flip" ? "flip" : "deal"); await sleep(speed().dealer); }
    }
  }

  async function settledPhase(g) {
    const r = st.round;
    const me = meIdx();
    const mine = r.hands.filter(h => h.seat === me);
    if (!r.statsDone) {
      r.statsDone = true;
      if (mine.length) {
        stats.rounds++;
        stats.hands += mine.length;
        stats.wagered += mine.reduce((a, h) => a + h.bet, 0);
        stats.net += r.net[me] || 0;
        for (const h of mine) {
          if (h.result === "blackjack") { stats.blackjacks++; stats.wins++; }
          else if (h.result === "win") stats.wins++;
          else if (h.result === "push") stats.pushes++;
          else stats.losses++;
        }
        const net = r.net[me] || 0;
        T.sound.play(mine.some(h => h.result === "blackjack") && net > 0 ? "bj" : net > 0 ? "win" : net < 0 ? "lose" : "tap");
      }
      save();
    }
    refresh();
    const net = mine.length ? r.net[me] || 0 : null;
    const d = R.info(r.dealer.cards);
    const dealerText = r.dealerBJ ? "Dealer blackjack" : d.bust ? "Dealer busts (" + d.total + ")" : "Dealer has " + d.total;
    dock(el("span", { class: "msg" }, dealerText + (net == null ? "" : " · You "), net == null ? null : el("b", { class: net > 0 ? "win" : net < 0 ? "loss" : "" }, net === 0 ? "push" : signedMoney(net))),
      st.lastRound ? el("span", { class: "msg or" }, "Cut card is out: last round") : null,
      keyBtn("Next", "Space", () => answer("next", true), "btn primary big"));
    announce(dealerText + ". " + (net == null ? "" : net > 0 ? "You win " + money(net) : net < 0 ? "You lose " + money(-net) : "Push") + ".");
    const v = await ask("next");
    if (!alive(g) || v == null) return;
    G.collect(st);
    T.sound.play("deal");
    refresh();
    save();
    await sleep(Math.min(500, speed().deal + 100));
    // count checks
    const shoeEnd = st.phase === "shuffle";
    const due = S.checks === "5" ? st.roundNo % 5 === 0 : S.checks === "10" ? st.roundNo % 10 === 0 : S.checks === "random" ? Math.random() < 0.15 : false;
    if (S.checks !== "off" && (due || shoeEnd)) {
      dock(el("span", { class: "msg" }, "Count check"));
      const res = await CO.countCheck(dom.vp, st, S.system, shoeEnd ? "The cut card is out, so the shoe is done." : "Spot check.");
      if (!alive(g)) return;
      stats.rcChecks++; if (res.rc) stats.rcRight++;
      if (res.tc != null) { stats.tcChecks++; if (res.tc) stats.tcRight++; }
      save();
    }
    idleCoach();
  }

  /* ---------- Keys ---------- */

  function onKey(e) {
    if (!st || !dom.dock || !dom.dock.isConnected) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector("dialog[open]") || dom.vp.querySelector(".overlay")) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    const k = e.key.toLowerCase();
    let used = false;
    if (k === " " || k === "enter") {
      if (tag === "BUTTON" && k === "enter") return;
      used = answer("deal", true) || answer("next", true);
      if (used && tag === "BUTTON") e.target.blur();
    } else if ("hsdpr".includes(k) && k.length === 1) used = answer("act", k.toUpperCase());
    else if (k === "y" || k === "i") used = answer("ins", true);
    else if (k === "n") used = answer("ins", false);
    else if (k === "c") { toggleCount(); used = true; }
    else if (k === "b") { T.ui.openBook(); used = true; }
    else if (pending && pending.kind === "deal" && dom.betSet) {
      const s = st.seats[betSeat];
      if (k === "arrowup" || k === "+" || k === "=") { dom.betSet((s.bet || 0) + unit()); used = true; }
      else if (k === "arrowdown" || k === "-") { dom.betSet(s.bet - unit() < st.rules.minBet ? 0 : s.bet - unit()); used = true; }
      else if (k === "1" || k === "2" || k === "3") { dom.betSet((s.bet || 0) + [1, 4, 20][+k - 1] * unit()); used = true; }
    }
    if (used) e.preventDefault();
  }
  document.addEventListener("keydown", onKey);

  T.table = {
    open, close, newGame, reseat, save,
    get state() { return st; },
    applyView(settings) { S = settings; if (st && dom.sceneHost) { SC.configure(viewOpts()); dom.count.hidden = !S.showCount; refresh(); } },
    rebuildScene() { if (st && dom.sceneHost) { SC.build(dom.sceneHost, st, viewOpts()); refresh(); } },
    inBet: () => !!(pending && pending.kind === "deal"),
    redrawBet() { if (pending && pending.kind === "deal") { betSeat = meIdx(); drawBetDock(); refresh(); } },
  };
})(window.TC = window.TC || {});
