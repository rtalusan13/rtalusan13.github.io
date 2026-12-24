// =========================================================
// TWOONE: blackjack night on one screen.
//   setup ...... players (from tonight's crew), who deals, real or virtual cards,
//                buy-in and table limits
//   table ...... bets -> the round -> payouts -> next round
//     real cards:    each hand gets big Win / Push / Lose / Blackjack / Surrender
//                    buttons with the payout written on them, plus Double, Split
//                    and Insurance toggles
//     virtual cards: TRUECOUNT's shoe engine deals; players take turns tapping
//                    Hit / Stand / Double / Split / Surrender, with a hint button
//   tips ....... every option has a (?) that explains it in plain words, and
//                "Blackjack 101" covers the whole game
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, signed, icon, uid, pick, clamp, announce } = S.util;
  const A = S.avatars;
  const B = S.bj;
  const store = S.night.bjStore;
  const TC = window.TC;
  const app = () => S.app;

  let st = null;          // the TwoOne game
  let draft = null;       // setup in progress
  let busy = 0;           // virtual round running (a token, so a redraw can't start a second loop)
  let pending = null;     // waiting for a tap in a virtual round
  let hintFor = null;

  const player = id => B.byId(st, id);
  const money = n => fmt(n);
  const halfOk = n => (Number.isInteger(n) ? fmt(n) : n.toFixed(2));
  const sleep = ms => new Promise(r => setTimeout(r, S.util.reduceMotion() ? Math.min(ms, 120) : ms));

  /* ---------- Saving + undo (same idea as Shove!'s app.commit) ---------- */
  function save() { if (st) store.save(st); }
  function commit(label, fn, after) {
    const before = JSON.parse(JSON.stringify(st));
    try { fn(st); } catch (err) { st = before; S.fx.toast(err.message, "bad"); S.sound.play("nope"); return false; }
    store.pushUndo(before, label);
    save();
    redraw();
    if (after) after();
    return true;
  }
  // a step inside a virtual round: saved, but not its own undo
  function step(fn) { fn(st); save(); redraw(); }
  function undo() {
    if (busy) { S.fx.toast("Undo works between hands of a virtual round"); return; }
    const u = store.popUndo();
    if (!u) { S.fx.toast("Nothing to undo"); return; }
    st = u.st;
    save(); redraw();
    S.sound.play("tap");
    S.fx.toast("Undid " + u.label);
  }
  const redraw = () => { if (app().screen === "bj" && st) render(document.getElementById("app")); };

  /* ---------- Tips ---------- */
  function tipText(key) {
    const c = (st && st.config) || B.DEFAULTS;
    const bet = c.minBet * 2, bj = bet * c.bjPays;
    const pays = c.bjPays === 1.5 ? "3 to 2" : c.bjPays === 1.2 ? "6 to 5" : c.bjPays + " to 1";
    const T = {
      blackjack: ["Blackjack", `An ace plus a 10, J, Q or K as your first two cards. It pays ${pays}: a ${fmt(bet)} bet wins ${halfOk(bj)}. If the dealer has one too, it's a push. A 21 made after a split or with more cards is just 21 (pays 1 to 1).`],
      win: ["Win", "Closer to 21 than the dealer without going over, or the dealer busts. Pays 1 to 1: bet 20, win 20. A doubled hand wins twice the bet."],
      push: ["Push", "You and the dealer tie. Your bet comes back; nobody wins."],
      lose: ["Lose", "You went over 21 (bust) or the dealer finished closer to 21. A doubled hand loses twice the bet."],
      double: ["Double down", "After your first two cards, put out a second bet the same size and take exactly one more card. Best on 10 or 11 when the dealer shows a smaller card. It doubles what you win or lose."],
      split: ["Split", "Two cards of the same value (two 8s, two aces, any two 10-value cards) can be played as two hands. Add a bet the same size for the second hand. Always split aces and 8s. Never split 10s or 5s. Split aces usually get one card each."],
      surrender: ["Surrender", "Give up right after the deal and keep half your bet. Smart with a hard 16 against a dealer 9, 10 or ace, or 15 against a 10. Only on your first two cards."],
      insurance: ["Insurance", "Offered when the dealer shows an ace: a side bet of half your bet that the dealer has blackjack. Pays 2 to 1. It loses money in the long run, so skip it (unless you count cards)."],
      dealer: ["How the dealer plays", "The dealer has no choices: hit on 16 or less, stand on 17 or more" + (c.h17 ? ", and hit a soft 17 (ace + 6)." : ", including soft 17.") + " The dealer acts last, so if you bust, you lose even if the dealer busts too."],
      soft: ["Soft hands", "An ace counted as 11, like A-6 (soft 17). One more card can't bust it (the ace drops to 1), so soft hands are safe to hit and great to double against a weak dealer card."],
      bank: ["The bank", st && st.dealer === "house" ? "Nobody banks: wins and losses are against the house, like a casino." : "Whoever deals covers every bet: players' wins come out of the dealer's stack and their losses go into it." + (st && st.config.dealerMode === "rotate" ? " The deal passes to the next player" + (st.config.rotateEvery ? " every " + st.config.rotateEvery + " rounds" : "") + (st.config.rotateOnBJ ? (st.config.rotateEvery ? ", or" : "") + " to anyone who hits a blackjack" : "") + "." : "")],
      hit: ["Hit", "Take another card. Keep going until you stand or go over 21 (bust)."],
      stand: ["Stand", "Keep what you have. Your turn ends."],
    };
    return T[key] || ["", ""];
  }
  function tip(key) {
    const [title, text] = tipText(key);
    const s = S.dialogs.sheet({ title, eyebrow: "Blackjack tip", cls: "small tipsheet" });
    s.set(el("p", { class: "lead" }, text), [
      el("button", { type: "button", class: "btn ghost", onclick: () => { s.close(); basics(); } }, "Blackjack 101"),
      el("button", { type: "button", class: "btn", onclick: () => s.close() }, "Got it")]);
  }
  const tipBtn = (key, label) => el("button", { type: "button", class: "tipbtn", "aria-label": "What is " + (label || key) + "?", title: "What's this?", onclick: e => { e.stopPropagation(); tip(key); } }, "?");

  function basics() {
    const c = (st && st.config) || B.DEFAULTS;
    const row = (k) => { const [t, x] = tipText(k); return el("li", null, el("b", null, t), el("p", null, x)); };
    const s = S.dialogs.sheet({ title: "Blackjack 101", eyebrow: "Everything you need, in two minutes", cls: "howto bj101" });
    s.set([
      el("ol", { class: "b101" },
        el("li", null, el("b", null, "The goal"), el("p", null, "Beat the dealer's hand without going over 21. You only play against the dealer, not the other players.")),
        el("li", null, el("b", null, "Card values"), el("p", null, "2 to 10 count as their number. J, Q and K count 10. An ace counts 1 or 11, whichever helps.")),
        el("li", null, el("b", null, "A round"), el("p", null, "Everyone bets. The dealer gives each player two cards face up and themself one up, one down. Players act one at a time, left of the dealer first. Then the dealer turns their card over and plays.")),
        row("blackjack"), row("dealer"),
        el("li", null, el("b", null, "Your options"), el("p", null, "Hit (another card), Stand (stop), Double down, Split, or Surrender. Tap any (?) in the game for details.")),
        row("double"), row("split"), row("surrender"), row("insurance"), row("soft"),
        el("li", null, el("b", null, "Five rules that cover most hands"), el("ul", null,
          el("li", null, "12 to 16 against a dealer 2 to 6: stand and let the dealer bust."),
          el("li", null, "12 to 16 against a 7 or higher: hit."),
          el("li", null, "Double 11 almost always, and 10 against anything below a 10."),
          el("li", null, "Always split aces and 8s. Never split 10s or 5s."),
          el("li", null, "17 or more: stand. 11 or less: you can't bust, so hit (or double)."))),
        el("li", null, el("b", null, "Payouts"), el("p", null, "Win 1 to 1. Blackjack " + (c.bjPays === 1.5 ? "3 to 2" : "6 to 5") + ". Insurance 2 to 1. Push: your bet back. Surrender: half back."))),
    ], [el("button", { type: "button", class: "btn", onclick: () => s.close() }, "Let's play")]);
  }

  /* ---------- Cards (virtual) ---------- */
  const RANK = "A23456789TJQK", SUIT = "shdc";
  const asCard = id => RANK[(id % 52) % 13] + SUIT[Math.floor((id % 52) / 13)];
  const cardsEl = (ids, size, hideSecond = false) => el("div", { class: "bj-cards" }, ids.map((id, i) => S.cardui.cardEl(hideSecond && i === 1 ? null : asCard(id), { size })));
  const tcRules = () => ({ decks: st.config.decks, h17: st.config.h17, surrender: st.config.surrender, bjPays: st.config.bjPays, das: true, minBet: st.config.minBet, maxBet: st.config.maxBet });

  /* ---------- Setup ---------- */
  function newGame() {
    const a = app();
    const go = () => { draft = freshDraft(); a.go("bj-setup"); askCards(); };
    if (st && st.roundNo > 0) {
      S.dialogs.confirm({ title: "Start a new blackjack game?", text: "This blackjack game (" + st.roundNo + " rounds) will be cleared from this device. Poker isn't touched.", yes: "Start fresh", no: "Keep it", onYes: () => { clear(); go(); } });
    } else go();
  }
  function clear() { st = null; store.clear(); }

  function freshDraft() {
    const roster = S.night.players();
    const players = roster.length ? roster.slice(0, 8).map(p => ({ ...p })) : [0, 1, 2].map(() => ({ id: uid(), name: "", color: null, face: A.randomFace() }));
    players.forEach((p, i) => { if (!p.color) p.color = A.nextColor(players.slice(0, i).map(x => x.color)); });
    const prefs = S.night.prefs();
    return { ...B.DEFAULTS, ...(prefs.bjConfig || {}), players, dealerMode: "fixed", dealer: "house", rotateEvery: 5, rotateOnBJ: false, cards: prefs.cards || "physical", code: S.util.tableCode() };
  }

  // Asked once, on the first visit: real or virtual cards
  function askCards(force = false) {
    if (!force && S.night.prefs().cards) return;
    const s = S.dialogs.sheet({ title: "How are you playing tonight?", eyebrow: "Blackjack · TwoOne", cls: "small cardsq" });
    const pickIt = v => { S.night.setPref("cards", v); if (draft) draft.cards = v; s.close(); if (app().screen === "bj-setup") renderSetup(document.getElementById("app")); };
    s.set(el("div", { class: "cardsq-opts" },
      el("button", { type: "button", class: "cq", onclick: () => pickIt("physical") }, el("span", { class: "cq-ic", html: S.home.SPADE }), el("b", null, "Real cards"), el("span", null, "Someone deals a real deck. Tap who won each hand and TwoOne pays it out.")),
      el("button", { type: "button", class: "cq", onclick: () => pickIt("virtual") }, el("span", { class: "cq-ic" }, icon("tv", 34)), el("b", null, "Virtual cards"), el("span", null, "No deck needed. TwoOne deals from a shuffled shoe on screen and everyone taps Hit or Stand."))),
      el("p", { class: "muted small" }, "You can change this for each game in the setup."));
  }

  function renderSetup(root) {
    const a = app();
    const d = draft || (draft = freshDraft());
    const roster = S.night.players().filter(p => !d.players.some(x => x.id === p.id));
    const list = el("ol", { class: "plist" }, d.players.map((p, i) => {
      const name = el("input", { type: "text", value: p.name, maxlength: 14, placeholder: "Player " + (i + 1), "aria-label": "Name for player " + (i + 1), autocomplete: "off", spellcheck: "false" });
      // keep the dealer list in step without redrawing (a redraw would eat the next click)
      name.addEventListener("input", () => { p.name = name.value.trimStart(); const o = root.querySelector('option[value="' + p.id + '"]'); if (o) o.textContent = p.name.trim() || "Player " + (i + 1); });
      return el("li", { class: "prow", style: { "--pc": p.color } },
        el("span", { class: "seatno", "aria-hidden": "true" }, i + 1),
        el("button", { type: "button", class: "prow-ava", "aria-label": "New face", html: A.avatar(p.face, p.color), onclick: () => { p.face = A.randomFace(); S.sound.play("tap"); renderSetup(root); } }),
        name,
        el("button", { type: "button", class: "swatch", "aria-label": "Change color", onclick: () => { const used = d.players.filter(x => x !== p).map(x => x.color); const pal = A.PALETTE.map(x => x.c); let j = pal.indexOf(p.color); for (let k = 1; k <= pal.length; k++) { const c = pal[(j + k) % pal.length]; if (!used.includes(c)) { p.color = c; break; } } renderSetup(root); } }),
        el("span"),
        el("button", { type: "button", class: "iconbtn sm danger", "aria-label": "Remove " + (p.name || "player " + (i + 1)), disabled: d.players.length <= 1, onclick: () => { d.players.splice(i, 1); if (d.dealer === p.id) d.dealer = d.dealerMode === "rotate" ? d.players[0].id : "house"; renderSetup(root); } }, icon("trash", 18)));
    }));
    const seg = (opts, get, set, label) => el("div", { class: "seg", role: "group", "aria-label": label }, opts.map(([v, t]) => el("button", { type: "button", class: get() === v ? "on" : "", "aria-pressed": String(get() === v), onclick: () => { set(v); renderSetup(root); } }, t)));
    const num = (label, key, stepBy, min, max, hint) => {
      const input = el("input", { type: "number", inputmode: "numeric", min, max, step: stepBy, value: d[key], id: "bj-" + key });
      const set = v => { d[key] = clamp(Math.round(Number(v) || 0), min, max); renderSetup(root); };
      input.addEventListener("change", () => set(input.value));
      return el("div", { class: "field" }, el("label", { for: "bj-" + key }, label, hint ? el("small", null, hint) : null),
        el("div", { class: "stepper" },
          el("button", { type: "button", class: "iconbtn sm", "aria-label": "Less " + label, onclick: () => set(d[key] - stepBy) }, icon("minus", 18)), input,
          el("button", { type: "button", class: "iconbtn sm", "aria-label": "More " + label, onclick: () => set(d[key] + stepBy) }, icon("plus", 18))));
    };
    const named = d.players.map((p, i) => ({ ...p, name: (p.name || "").trim() || "Player " + (i + 1) }));
    const dealerSel = el("select", { "aria-label": "Who deals", onchange: e => { d.dealer = e.target.value; renderSetup(root); } },
      d.dealerMode === "fixed" ? el("option", { value: "house", selected: d.dealer === "house" }, "Nobody banks (play against the house)") : null,
      named.map(p => el("option", { value: p.id, selected: d.dealer === p.id }, p.name)));
    if (d.dealerMode === "rotate" && (d.dealer === "house" || !d.players.some(p => p.id === d.dealer))) d.dealer = d.players[0].id;
    const vmax = d.cards === "virtual" && d.players.filter(p => p.id !== d.dealer).length > 7;

    root.replaceChildren(el("section", { class: "setup bj-setup" },
      el("header", { class: "setup-head" },
        el("button", { type: "button", class: "iconbtn", "aria-label": "Back", onclick: () => a.go("lobby") }, icon("left")),
        el("h1", { class: "setup-title" }, "Blackjack night"),
        S.home.switcher("blackjack")),
      el("div", { class: "setup-grid" },
        el("section", { class: "panel players-panel" },
          el("div", { class: "panel-head" }, el("h2", null, "Who's playing?"), el("span", { class: "count" }, d.players.length)),
          list,
          el("div", { class: "row gap" },
            el("button", { type: "button", class: "btn lime sm", disabled: d.players.length >= 12, onclick: () => { d.players.push({ id: uid(), name: "", color: A.nextColor(d.players.map(x => x.color)), face: A.randomFace() }); renderSetup(root); const ins = root.querySelectorAll(".plist input"); ins[ins.length - 1].focus(); } }, icon("plus", 18), "Add player"),
            roster.map(p => el("button", { type: "button", class: "chipbtn", style: { "--pc": p.color }, onclick: () => { d.players.push({ ...p }); renderSetup(root); } }, "+ " + p.name)))),
        el("section", { class: "panel rules-panel" },
          el("div", { class: "panel-head" }, el("h2", null, "The dealer"), tipBtn("bank", "the bank")),
          seg([["fixed", "One dealer all night"], ["rotate", "Take turns dealing"]], () => d.dealerMode, v => { d.dealerMode = v; }, "Dealer"),
          el("div", { class: "field" }, el("label", null, d.dealerMode === "rotate" ? "Who deals first" : "Who deals and banks", el("small", null, "The dealer covers everyone's bets")), el("span", { class: "select" }, dealerSel)),
          d.dealerMode === "rotate" ? el("div", { class: "field" }, el("label", null, "The deal passes"),
            seg([[3, "Every 3 rounds"], [5, "Every 5"], [10, "Every 10"], [0, "Only on blackjack"]], () => d.rotateEvery, v => { d.rotateEvery = v; if (!v) d.rotateOnBJ = true; }, "Pass the deal"),
            el("label", { class: "check" }, el("input", { type: "checkbox", checked: d.rotateOnBJ || !d.rotateEvery, disabled: !d.rotateEvery, onchange: e => { d.rotateOnBJ = e.target.checked; } }), el("span", null, "A player who hits blackjack takes the deal"))) : null,
          el("div", { class: "panel-head", style: { marginTop: "14px" } }, el("h2", null, "The cards")),
          seg([["physical", "Real cards"], ["virtual", "Virtual cards"]], () => d.cards, v => { d.cards = v; S.night.setPref("cards", v); }, "Cards"),
          el("p", { class: "muted small" }, d.cards === "virtual" ? "TwoOne deals a shuffled " + d.decks + "-deck shoe on screen. Players take turns tapping their moves." : "Deal a real deck. After each round, tap how every hand ended and TwoOne pays it."),
          d.cards === "virtual" ? el("div", { class: "field" }, el("label", null, "Decks in the shoe"), seg([[1, "1"], [2, "2"], [6, "6"], [8, "8"]], () => d.decks, v => { d.decks = v; }, "Decks")) : null,
          vmax ? el("p", { class: "err" }, "Virtual cards seat up to 7 players besides the dealer.") : null),
        el("section", { class: "panel" },
          el("div", { class: "panel-head" }, el("h2", null, "Chips and rules")),
          el("div", { class: "fields" },
            num("Buy-in", "buyIn", 100, 10, 1000000, "chips each"),
            num("Minimum bet", "minBet", 5, 1, 100000),
            num("Maximum bet", "maxBet", 50, 1, 1000000)),
          el("div", { class: "field" }, el("label", null, "Blackjack pays", tipBtn("blackjack")), seg([[1.5, "3 to 2"], [1.2, "6 to 5"]], () => d.bjPays, v => { d.bjPays = v; }, "Blackjack pays")),
          el("div", { class: "field" }, el("label", null, "Dealer on soft 17", tipBtn("soft", "a soft hand")), seg([[true, "Hits"], [false, "Stands"]], () => d.h17, v => { d.h17 = v; }, "Soft 17")),
          el("div", { class: "field" }, el("label", null, "Surrender allowed", tipBtn("surrender")), seg([[true, "Yes"], [false, "No"]], () => d.surrender, v => { d.surrender = v; }, "Surrender")))),
      el("footer", { class: "setup-foot" },
        el("button", { type: "button", class: "btn lg lime deal-btn", disabled: vmax, onclick: () => start() }, "Let's play", icon("right")))));
  }

  function start() {
    const d = draft;
    const players = d.players.map((p, i) => ({ id: p.id, color: p.color, face: p.face, name: (p.name || "").trim() || "Player " + (i + 1) }));
    const config = { buyIn: d.buyIn, minBet: d.minBet, maxBet: Math.max(d.minBet, d.maxBet), bjPays: d.bjPays, h17: d.h17, surrender: d.surrender, decks: d.decks, cards: d.cards, dealerMode: d.dealerMode, rotateEvery: d.rotateEvery, rotateOnBJ: d.rotateOnBJ || (d.dealerMode === "rotate" && !d.rotateEvery) };
    try { st = B.newGame({ players, config, dealer: d.dealer, code: d.code }); }
    catch (err) { S.fx.toast(err.message, "bad"); return; }
    store.clear();
    S.night.remember(players);
    S.night.setPref("bjConfig", { buyIn: d.buyIn, minBet: d.minBet, maxBet: d.maxBet, bjPays: d.bjPays, h17: d.h17, surrender: d.surrender, decks: d.decks });
    save();
    draft = null;
    S.sound.play("deal");
    app().go("bj");
    S.fx.banner("TWOONE", { color: "lime", sub: st.dealer === "house" ? "Playing the house" : player(st.dealer).name + " deals first", ms: 1300 });
  }

  /* ---------- The table ---------- */
  function render(root) {
    if (!st) { app().go("bj-setup"); return; }
    const r = st.round;
    const phase = !r ? "bet" : r.phase === "play" ? "play" : "done";
    root.replaceChildren(el("div", { class: "game bj phase-" + phase },
      topbar(), el("div", { class: "bj-stage", tabindex: "-1" }, dealerStrip(), el("div", { class: "bj-grid" }, panels())), dock()));
    if (phase === "play" && st.config.cards === "virtual" && !busy) runVirtual();
  }

  function topbar() {
    const dealer = st.dealer === "house" ? null : player(st.dealer);
    const left = st.config.dealerMode === "rotate" && st.config.rotateEvery ? st.config.rotateEvery - st.sinceRotate : null;
    return el("header", { class: "topbar" },
      S.home.switcher("blackjack"),
      el("div", { class: "topinfo" },
        el("span", { class: "pill" }, "Round ", el("b", null, st.roundNo || "–")),
        el("span", { class: "pill", style: dealer ? { "--pc": dealer.color } : null }, dealer ? [el("b", null, dealer.name), " deals"] : "House deals"),
        left != null && dealer ? el("span", { class: "pill" }, "Deal passes in ", el("b", null, left)) : null,
        el("span", { class: "pill" }, st.config.cards === "virtual" ? "Virtual cards" : "Real cards")),
      el("nav", { class: "tools", "aria-label": "Table tools" },
        el("button", { type: "button", class: "iconbtn", title: "Undo" + (store.canUndo() ? ": " + store.lastUndoLabel() : ""), "aria-label": "Undo", disabled: !store.canUndo() || !!busy, onclick: undo }, icon("undo")),
        el("button", { type: "button", class: "iconbtn", title: "Who's up tonight", "aria-label": "Who's up tonight", onclick: () => S.home.tonightSheet() }, icon("trophy")),
        el("button", { type: "button", class: "iconbtn", title: "Bank: rebuys, sitting out, who deals", "aria-label": "Bank", onclick: bank }, icon("bank")),
        el("button", { type: "button", class: "iconbtn", title: "Blackjack 101", "aria-label": "Blackjack 101", onclick: basics }, icon("help")),
        el("button", { type: "button", class: "iconbtn", title: S.sound.isMuted() ? "Sound off" : "Sound on", "aria-label": "Sound", "aria-pressed": S.sound.isMuted() ? "false" : "true", onclick: () => { S.sound.setMuted(!S.sound.isMuted()); redraw(); } }, icon(S.sound.isMuted() ? "mute" : "sound")),
        el("button", { type: "button", class: "iconbtn", title: "Menu", "aria-label": "Menu", onclick: menu }, icon("menu"))));
  }

  function dealerStrip() {
    const r = st.round;
    const d = st.dealer === "house" ? null : player(st.dealer);
    const tc = st.tc;
    const virt = st.config.cards === "virtual" && r && tc && tc.round;
    const net = d ? d.banked : null;
    let cards = null, total = null;
    if (virt) {
      const dc = tc.round.dealer.cards;
      cards = cardsEl(dc, 58, !tc.round.dealer.holeUp);
      if (dc.length) {
        const shown = tc.round.dealer.holeUp ? dc : [dc[0]];
        const inf = TC.rules.info(shown);
        total = el("span", { class: "bj-total" + (inf.bust ? " bust" : "") }, tc.round.dealer.holeUp && TC.rules.isNatural(dc, false) ? "Blackjack" : inf.bust ? "Bust " + inf.total : (inf.soft && inf.total < 21 ? "Soft " : "") + inf.total);
      }
    }
    return el("section", { class: "bj-dealer", style: { "--pc": d ? d.color : "var(--violet)" } },
      el("span", { class: "bjd-ava", html: d ? A.avatar(d.face, d.color, r && r.phase === "done" && r.dealerNet > 0 ? "win" : "") : A.chip("#a27bff", 56) }),
      el("div", { class: "bjd-who" },
        el("p", { class: "eyebrow" }, "Dealer", tipBtn("dealer", "the dealer")),
        el("b", { class: "bjd-name" }, d ? d.name : "The house"),
        d ? el("small", null, "Stack " + fmt(d.stack) + " · banked " + signed(Math.round(net)) + " tonight") : el("small", null, "Nobody banks: you're playing the house")),
      cards, total,
      r && r.phase === "done" ? el("span", { class: "bjd-net " + (r.dealerNet >= 0 ? "up" : "down") }, (st.dealer === "house" ? "House " : "") + signed(halfRound(r.dealerNet))) : null);
  }
  const halfRound = n => Math.round(n * 100) / 100;

  // One panel per player (the dealer has the strip above)
  function panels() {
    const r = st.round;
    const ids = st.players.filter(p => p.id !== st.dealer).map(p => p.id);
    return ids.map(id => {
      const p = player(id);
      const hands = r ? r.hands.map((h, i) => [h, i]).filter(([h]) => h.id === id) : [];
      const cls = ["bjp"];
      if (p.out) cls.push("away");
      if (r && r.phase !== "bet" && !hands.length) cls.push("sat");
      const virt = st.config.cards === "virtual";
      const active = virt && r && r.phase === "play" && st.tc && st.tc.phase === "play" && st.tc.round.turn >= 0 && st.tc.round.hands[st.tc.round.turn] && st.tc.round.hands[st.tc.round.turn].seat === st.seatOf[id];
      if (active) cls.push("is-turn");
      const head = el("div", { class: "bjp-head" },
        el("span", { class: "bjp-ava", html: A.avatar(p.face, p.color, r && r.phase === "done" && r.nets && r.nets[id] > 0 ? "win" : r && r.phase === "done" && r.nets && r.nets[id] < 0 ? "sad" : active ? "turn" : "") }),
        el("div", { class: "bjp-who" }, el("b", null, p.name), el("small", null, "Stack " + fmt(p.stack) + (p.out ? " · sitting out" : ""))),
        r && r.phase === "done" && r.nets && r.nets[id] != null ? el("b", { class: "bjp-net " + (r.nets[id] > 0 ? "up" : r.nets[id] < 0 ? "down" : "") }, r.nets[id] === 0 ? "±0" : signed(halfRound(r.nets[id]))) : null);
      let body;
      if (!r) body = betBox(p);
      else if (!hands.length) body = el("p", { class: "muted small" }, p.out ? "Sitting out" : "Sat this round out");
      else if (virt) body = el("div", { class: "bjp-hands" }, virtualHands(id));
      else body = el("div", { class: "bjp-hands" }, hands.map(([h, i]) => physicalHand(h, i, hands.length, r)), insuranceToggle(id, r));
      return el("article", { class: cls.join(" "), style: { "--pc": p.color }, "aria-label": p.name }, head, body);
    });
  }

  /* bets */
  function betBox(p) {
    const c = st.config;
    st.bets = st.bets || {};
    if (st.bets[p.id] == null) st.bets[p.id] = p.out ? 0 : Math.min(p.stack, st.lastBets[p.id] || c.minBet);
    const bet = st.bets[p.id];
    if (p.stack < c.minBet) return el("div", { class: "bjp-broke" }, el("span", null, "Out of chips"), el("button", { type: "button", class: "btn lime sm", onclick: () => commit("Rebuy for " + p.name, s => B.rebuy(s, p.id)) }, "Rebuy " + fmt(c.buyIn)));
    const set = v => { st.bets[p.id] = v <= 0 ? 0 : clamp(v, c.minBet, Math.min(c.maxBet, p.stack)); S.sound.play("chip"); save(); redraw(); };
    return el("div", { class: "bjp-bet" },
      el("div", { class: "bet-row" },
        el("button", { type: "button", class: "iconbtn sm", "aria-label": "Less", onclick: () => set(bet - c.minBet < c.minBet ? 0 : bet - c.minBet) }, icon("minus", 18)),
        el("b", { class: "bet-amt" + (bet ? "" : " off") }, bet ? fmt(bet) : "Sitting out"),
        el("button", { type: "button", class: "iconbtn sm", "aria-label": "More", onclick: () => set((bet || 0) + c.minBet) }, icon("plus", 18))),
      el("div", { class: "bet-quick" },
        [1, 2, 5].map(m => el("button", { type: "button", class: "chipbtn" + (bet === m * c.minBet ? " on" : ""), onclick: () => set(m * c.minBet) }, fmt(m * c.minBet))),
        el("button", { type: "button", class: "chipbtn" + (bet ? "" : " on"), onclick: () => set(0) }, "Skip")));
  }

  /* real cards: tap how it ended */
  function physicalHand(h, i, count, r) {
    const c = st.config;
    const done = r.phase === "done";
    const m = h.doubled ? 2 : 1;
    const out = (res, label, amount, cls, key) => el("button", { type: "button", class: "res res-" + cls + (h.result === res ? " on" : ""), "aria-pressed": String(h.result === res), disabled: done,
      onclick: () => commit(player(h.id).name + ": " + label.toLowerCase(), s => B.setResult(s, i, h.result === res ? null : res), () => S.sound.play(res === "lose" ? "fold" : res === "push" ? "check" : "chip")) },
      el("span", null, label), el("small", null, amount));
    const canBJ = !h.split && !h.doubled;
    return el("div", { class: "bjh" + (h.result ? " set" : "") },
      count > 1 ? el("p", { class: "bjh-label" }, "Hand " + (r.hands.filter((x, k) => x.id === h.id && k <= i).length)) : null,
      el("p", { class: "bjh-bet" }, "Bet ", el("b", null, fmt(h.bet * m)), h.doubled ? el("span", { class: "tag tag-allin" }, "Doubled") : null),
      el("div", { class: "res-grid" },
        out("win", "Win", "+" + halfOk(h.bet * m), "win"),
        out("push", "Push", "bet back", "push"),
        out("lose", "Lose", "−" + halfOk(h.bet * m), "lose"),
        canBJ ? out("blackjack", "Blackjack", "+" + halfOk(h.bet * c.bjPays), "bj") : null,
        canBJ && c.surrender ? out("surrender", "Surrender", "−" + halfOk(h.bet / 2), "sur") : null),
      done ? null : el("div", { class: "bjh-mods" },
        el("span", { class: "mod" }, el("button", { type: "button", class: "chipbtn" + (h.doubled ? " on" : ""), "aria-pressed": String(h.doubled), onclick: () => commit(player(h.id).name + (h.doubled ? " un-doubles" : " doubles"), s => B.setDouble(s, i, !h.doubled)) }, "Double"), tipBtn("double", "double down")),
        h.split && count > 1
          ? el("span", { class: "mod" }, el("button", { type: "button", class: "chipbtn", onclick: () => commit("Remove a split hand", s => B.unsplit(s, i)) }, "Remove hand"))
          : el("span", { class: "mod" }, el("button", { type: "button", class: "chipbtn", disabled: count >= 4, onclick: () => commit(player(h.id).name + " splits", s => B.split(s, i)) }, "Split"), tipBtn("split"))));
  }
  function insuranceToggle(id, r) {
    if (r.phase === "done") return r.ins[id] ? el("p", { class: "muted small" }, "Insurance " + halfOk(r.ins[id]) + (r.dealerBJ ? ": paid 2 to 1" : ": lost")) : null;
    const on = !!r.ins[id];
    return el("div", { class: "bjh-mods" }, el("span", { class: "mod" },
      el("button", { type: "button", class: "chipbtn" + (on ? " on" : ""), "aria-pressed": String(on), onclick: () => commit(player(id).name + (on ? " drops insurance" : " takes insurance"), s => B.setInsurance(s, id, !on)) }, on ? "Insured " + halfOk(r.ins[id]) : "Insurance"),
      tipBtn("insurance")));
  }

  /* virtual cards: show the hands this player has (splits make more than one) */
  function virtualHands(id) {
    const tc = st.tc;
    if (!tc || !tc.round) return [];
    const mine = tc.round.hands.filter(x => x.seat === st.seatOf[id]);
    return mine.map((th, k) => virtualHand(th, k, mine.length));
  }
  function virtualHand(th, k, count) {
    const tc = st.tc;
    const inf = TC.rules.info(th.cards);
    const turn = tc.phase === "play" && tc.round.hands[tc.round.turn] === th;
    const label = th.result ? { win: "Win", blackjack: "Blackjack!", push: "Push", lose: "Lose", bust: "Bust", surrender: "Surrendered" }[th.result]
      : th.natural ? "Blackjack!" : inf.bust ? "Bust" : th.surrendered ? "Surrendered" : (inf.soft && inf.total < 21 ? "Soft " : "") + inf.total;
    return el("div", { class: "bjh virt" + (turn ? " on-turn" : "") },
      count > 1 ? el("p", { class: "bjh-label" }, "Hand " + (k + 1)) : null,
      cardsEl(th.cards, 50),
      el("p", { class: "bjh-total" }, el("b", { class: inf.bust || th.result === "lose" || th.result === "bust" ? "down" : th.result === "win" || th.result === "blackjack" || th.natural ? "up" : "" }, label),
        el("span", null, " · bet " + fmt(th.bet)), th.doubled ? el("span", { class: "tag tag-allin" }, "Doubled") : null));
  }

  /* ---------- The dock ---------- */
  function dock() {
    const box = el("section", { class: "dock", "aria-label": "Controls" });
    const r = st.round;
    if (!r) box.append(betDock());
    else if (r.phase === "done") box.append(doneDock());
    else if (st.config.cards === "virtual") box.append(virtualDock());
    else box.append(physicalDock());
    return box;
  }

  function betDock() {
    const bets = st.bets || {};
    const n = Object.values(bets).filter(Boolean).length;
    const same = Object.keys(st.lastBets).length > 0;
    return el("div", { class: "street" },
      el("div", { class: "street-text" },
        el("p", { class: "eyebrow" }, "Round " + (st.roundNo + 1) + " · " + (st.dealer === "house" ? "against the house" : player(st.dealer).name + " deals")),
        el("h2", { class: "street-title" }, "Place your bets"),
        el("p", { class: "muted" }, "Min " + fmt(st.config.minBet) + " · max " + fmt(st.config.maxBet) + ". Blackjack pays " + (st.config.bjPays === 1.5 ? "3 to 2" : "6 to 5") + ". ", tipBtn("blackjack"))),
      same ? el("button", { type: "button", class: "btn ghost", onclick: () => { st.bets = {}; save(); redraw(); } }, "Same as last round") : null,
      el("button", { type: "button", class: "btn lg lime", disabled: !n, onclick: deal }, st.config.cards === "virtual" ? "Deal" : "Cards are out", icon("right")));
  }

  function deal() {
    const bets = { ...(st.bets || {}) };
    if (st.config.cards === "virtual") return dealVirtual(bets);
    const ok = commit("Round " + (st.roundNo + 1) + " bets", s => { B.startRound(s, bets); delete s.bets; });
    if (ok) { S.sound.play("deal"); announce("Round " + st.roundNo + ". Mark how each hand ends."); }
  }

  function physicalDock() {
    const r = st.round;
    const left = r.hands.filter(h => !h.result).length;
    const nets = B.preview(st);
    const total = Object.values(nets).reduce((a, b) => a + b, 0);
    return el("div", { class: "street" },
      el("div", { class: "street-text" },
        el("p", { class: "eyebrow" }, "Round " + r.no + " · " + (left ? left + (left === 1 ? " hand" : " hands") + " to mark" : "all hands marked")),
        el("h2", { class: "street-title" }, left ? "How did it end?" : "Pay it out"),
        el("p", { class: "muted" }, left ? "Tap each hand's result. Shortcuts:" : (st.dealer === "house" ? "The house " : player(st.dealer).name + " ") + (total > 0 ? "pays out " + halfOk(total) : total < 0 ? "collects " + halfOk(-total) : "breaks even") + ".")),
      left ? el("div", { class: "row gap" },
        el("button", { type: "button", class: "btn cyan", onclick: () => commit("Dealer busts", s => B.dealerBusts(s), () => S.sound.play("win")) }, "Dealer busted"),
        el("button", { type: "button", class: "btn pink", onclick: () => commit("Dealer blackjack", s => B.dealerBlackjack(s), () => S.sound.play("allin")) }, "Dealer blackjack")) : null,
      el("div", { class: "row gap" },
        el("button", { type: "button", class: "btn ghost sm", onclick: () => commit("Took back round " + r.no, s => B.cancelRound(s)) }, "Back to bets"),
        el("button", { type: "button", class: "btn lg lime", disabled: !!left, onclick: payout }, "Pay out", icon("right"))));
  }

  function payout() {
    const before = st.dealer;
    const ok = commit("Round " + st.round.no + " paid", s => B.settle(s));
    if (ok) celebrate(before);
  }

  function celebrate(before) {
    const r = st.round;
    const best = Object.entries(r.nets).sort((a, b) => b[1] - a[1])[0];
    const bjs = r.hands.filter(h => h.result === "blackjack").map(h => player(h.id).name);
    if (bjs.length) { S.fx.banner("BLACKJACK!", { color: "lime", sub: bjs.join(" & ") }); S.fx.confetti(60); }
    else if (best && best[1] > 0) S.fx.banner(pick(["WINNER!", "PAID!", "NICE HAND!"]), { color: "yellow", sub: player(best[0]).name + " +" + halfOk(best[1]), ms: 1200 });
    S.sound.play(best && best[1] > 0 ? "win" : "chip");
    if (r.passedTo) setTimeout(() => S.fx.banner("NEW DEALER", { color: "cyan", sub: player(r.passedTo).name + " takes the deal" }), 1300);
    announce("Round " + r.no + " paid. " + Object.entries(r.nets).map(([id, n]) => player(id).name + " " + (n >= 0 ? "plus " : "minus ") + Math.abs(n)).join(", ") + (r.passedTo ? ". " + player(r.passedTo).name + " deals next." : ""));
  }

  function doneDock() {
    const r = st.round;
    const d = st.dealer === "house" ? null : player(st.dealer);
    return el("div", { class: "street" },
      el("div", { class: "street-text" },
        el("p", { class: "eyebrow" }, "Round " + r.no + " paid"),
        el("h2", { class: "street-title" }, r.passedTo ? player(r.passedTo).name + " deals next" : (r.dealerNet > 0 ? (d ? d.name : "The house") + " wins " + halfOk(r.dealerNet) : r.dealerNet < 0 ? "The table wins " + halfOk(-r.dealerNet) : "Even round")),
        el("p", { class: "muted" }, r.passedTo ? "The bank moves on. " : "", tipBtn("bank", "the bank"))),
      el("button", { type: "button", class: "btn ghost", onclick: () => S.home.tonightSheet() }, icon("trophy", 18), "Who's up"),
      el("button", { type: "button", class: "btn lg lime", onclick: nextRound }, "Next round", icon("right")));
  }

  function nextRound() {
    commit("Next round", s => {
      if (s.tc && s.tc.round && s.tc.round.settled) TC.game.collect(s.tc);
      B.nextRound(s);
      s.bets = {};
    }, () => S.sound.play("deal"));
  }

  /* ---------- Virtual rounds ---------- */
  function ensureShoe() {
    const map = B.seatMap(st);
    if (!st.tc || JSON.stringify(map) !== JSON.stringify(st.seatOf) || st.tc.rules.decks !== st.config.decks) {
      const keep = st.tc && st.tc.rules.decks === st.config.decks ? st.tc : null;
      const seats = [0, 1, 2, 3, 4, 5, 6].map(k => { const id = Object.keys(map).find(x => map[x] === k); return id ? { kind: "guest", name: player(id).name, bankroll: 1e9 } : null; });
      if (keep) {
        keep.seats = TC.game.newGame({ rules: tcRules(), seats }).seats;
        keep.rules = { ...keep.rules, ...tcRules() };
      } else st.tc = TC.game.newGame({ rules: { ...tcRules(), penetration: 0.75, shuffle: "casino" }, seats });
      st.seatOf = map;
    }
    st.tc.rules = { ...st.tc.rules, ...tcRules() };
  }

  function dealVirtual(bets) {
    const ok = commit("Deal round " + (st.roundNo + 1), s => {
      ensureShoe();
      for (const id in s.seatOf) s.tc.seats[s.seatOf[id]].bet = bets[id] || 0;
      if (s.tc.phase === "shuffle") { TC.game.shuffle(s.tc); s.tc.justShuffled = true; }
      B.startRound(s, bets);
      TC.game.startRound(s.tc);
      delete s.bets;
    });
    if (ok && st.tc.justShuffled) { delete st.tc.justShuffled; S.fx.toast("Fresh shoe: shuffled, cut, one card burned"); S.sound.play("deal"); }
  }

  function ask(kind) { return new Promise(res => { pending = { kind, res }; }); }
  function answer(kind, v) { if (!pending || pending.kind !== kind) return false; const p = pending; pending = null; p.res(v); return true; }

  async function runVirtual() {
    const token = ++busy;
    const alive = () => busy === token && app().screen === "bj" && st && st.round && st.round.phase === "play";
    const G = TC.game;
    try {
      while (alive() && st.tc.phase === "deal") { step(() => G.dealNext(st.tc)); S.sound.play("deal"); await sleep(380); }
      if (!alive()) return;
      if (st.tc.phase === "insurance") {
        const answers = [];
        for (const seat of G.insurancePending(st.tc)) {
          const id = Object.keys(st.seatOf).find(x => st.seatOf[x] === +seat);
          pending = null;
          virtualPrompt = { kind: "ins", id, natural: st.tc.round.hands.find(h => h.seat === +seat).natural };
          redraw();
          const yes = await ask("ins");
          if (!alive() || yes == null) return;
          answers.push([+seat, !!yes]);
        }
        virtualPrompt = null;
        step(() => { for (const [seat, yes] of answers) if (st.tc.phase === "insurance") G.insure(st.tc, seat, yes); });
      }
      if (st.tc.round.peeked) { S.fx.toast(st.tc.round.dealerBJ ? "Dealer checks: blackjack." : "Dealer checks: no blackjack."); await sleep(700); }
      while (alive() && st.tc.phase === "play") {
        const L = G.legal(st.tc);
        virtualPrompt = { kind: "act", L };
        redraw();
        const a = await ask("act");
        if (!alive() || a == null) return;
        const ok = { H: L.hit, S: L.stand, D: L.double, P: L.split, R: L.surrender }[a];
        if (!ok) { S.sound.play("nope"); continue; }
        hintFor = null;
        virtualPrompt = null;
        const ev = G.act(st.tc, a);
        step(() => {});
        S.sound.play(a === "S" ? "check" : "deal");
        if (ev.length) await sleep(380 * ev.length);
      }
      virtualPrompt = null;
      if (!alive()) return;
      await sleep(350);
      while (alive() && st.tc.phase === "dealer") { const ev = G.dealerStep(st.tc); step(() => {}); if (ev) { S.sound.play("deal"); await sleep(600); } }
      if (!alive() || st.tc.phase !== "settled") return;
      const before = st.dealer;
      busy = 0;
      if (commit("Round " + st.round.no + " paid", s => { B.fromVirtual(s, s.tc.round); B.settle(s); })) celebrate(before);
    } finally {
      if (busy === token) busy = 0;
    }
  }
  let virtualPrompt = null;

  function virtualDock() {
    const p = virtualPrompt;
    const tc = st.tc;
    if (!p || !tc) return el("div", { class: "street" }, el("div", { class: "street-text" }, el("p", { class: "eyebrow" }, "Round " + st.round.no), el("h2", { class: "street-title" }, tc && tc.phase === "dealer" ? "Dealer's turn" : "Dealing")));
    if (p.kind === "ins") {
      const pl = player(p.id);
      return el("div", { class: "street" },
        el("div", { class: "street-text" },
          el("p", { class: "eyebrow" }, "Dealer shows an ace"),
          el("h2", { class: "street-title", style: { color: pl.color } }, pl.name + ": " + (p.natural ? "even money?" : "insurance?")),
          el("p", { class: "muted" }, p.natural ? "You have blackjack. Even money takes a sure 1 to 1 now. " : "A side bet of half your bet that the dealer has blackjack. Usually a bad bet. ", tipBtn("insurance"))),
        el("button", { type: "button", class: "btn ghost lg", onclick: () => answer("ins", false) }, "No thanks"),
        el("button", { type: "button", class: "btn cyan lg", onclick: () => answer("ins", true) }, p.natural ? "Take even money" : "Insure"));
    }
    const L = p.L, h = L.hand;
    const id = Object.keys(st.seatOf).find(x => st.seatOf[x] === h.seat);
    const pl = player(id);
    const up = tc.round.dealer.cards[0];
    const can = { double: L.double, split: L.split, surrender: L.surrender };
    const move = (a, label, key, ok, tk) => el("span", { class: "move-wrap" },
      el("button", { type: "button", class: "btn move " + ({ H: "cyan", S: "pink", D: "orange", P: "violet", R: "ghost" }[a]) + (hintFor === a ? " hinted" : ""), disabled: !ok, onclick: () => answer("act", a), "aria-keyshortcuts": key }, el("span", null, label), el("kbd", null, key)),
      tipBtn(tk, label));
    const hint = hintFor ? hintLine(h.cards, up, can) : null;
    return el("div", { class: "turn bj-turn", style: { "--pc": pl.color } },
      el("div", { class: "who", style: { "--pc": pl.color } },
        el("span", { class: "who-ava", html: A.avatar(pl.face, pl.color, "turn") }),
        el("div", { class: "who-text" },
          el("p", { class: "eyebrow" }, "Your move · dealer shows " + TC.cards.label(up)),
          el("h2", { class: "who-name" }, pl.name),
          el("p", { class: "who-meta" }, el("span", null, el("span", { class: "stat" }, "Hand ", el("b", null, TC.rules.describe(h.cards, h.split))), el("span", { class: "stat" }, "Bet ", el("b", null, fmt(h.bet))))))),
      el("div", { class: "moves bj-moves" },
        move("H", "Hit", "H", L.hit, "hit"), move("S", "Stand", "S", L.stand, "stand"), move("D", "Double", "D", L.double, "double"),
        move("P", "Split", "P", L.split, "split"), st.config.surrender ? move("R", "Surrender", "R", L.surrender, "surrender") : null),
      el("div", { class: "bj-hint" },
        el("button", { type: "button", class: "linkish", onclick: () => { hintFor = hintFor ? null : TC.strategy.basic(h.cards, up, tcRules(), can); redraw(); } }, icon("help", 18), hintFor ? "Hide the hint" : "What should I do?"),
        hint));
  }

  // The basic-strategy move, said plainly
  function hintLine(cards, up, can) {
    const a = TC.strategy.basic(cards, up, tcRules(), can);
    const inf = TC.rules.info(cards);
    const u = TC.cards.value(up), uw = u === 11 ? "an ace" : "a " + u;
    const pv = TC.rules.pairValue(cards);
    let why;
    if (a === "P") why = pv === 11 ? "Two aces are a weak 12 but two great starts." : pv === 8 ? "16 is the worst total; two hands starting at 8 do much better." : "Against " + uw + ", two hands from this pair win more than one.";
    else if (a === "R") why = "This hand loses well over half the time against " + uw + ". Keep half your bet.";
    else if (a === "D") why = inf.soft ? "A soft hand can't bust with one card, and " + uw + " is a weak dealer card. Get more money out." : "One more card is likely to make a strong hand, and the dealer's " + (u === 11 ? "ace" : u) + " isn't scary. Double the bet.";
    else if (a === "S") why = inf.soft ? "Soft " + inf.total + " is already a strong hand against " + uw + "." : inf.total >= 17 ? "17 or more: hitting busts too often." : "The dealer shows " + uw + " and busts a lot from there. Don't risk busting: let the dealer do it.";
    else why = inf.total <= 11 ? "You can't bust yet. Take a card." : inf.soft ? "Soft hands can't bust with one card, and this one isn't good enough yet." : "Against " + uw + " the dealer usually ends with 17 or more. You need to improve.";
    return el("p", { class: "hint-line" }, el("b", null, "Book says: " + TC.strategy.PLAY_WORD[a] + ". "), why);
  }

  /* ---------- Bank + menu ---------- */
  function bank() {
    const s = S.dialogs.sheet({ title: "The bank", eyebrow: "Between rounds", cls: "bank" });
    const draw = () => {
      const between = !st.round || st.round.phase === "done";
      s.set([
        between ? null : el("p", { class: "note" }, "Finish this round first to rebuy or change the dealer."),
        el("ol", { class: "standings" }, st.players.map(p => el("li", { style: { "--pc": p.color } },
          el("span", { class: "st-rank" }, p.id === st.dealer ? "D" : ""),
          el("span", { class: "st-ava", html: A.avatar(p.face, p.color, p.stack <= 0 ? "sad" : "") }),
          el("span", { class: "st-main" }, el("b", { class: "st-name" }, p.name, p.out ? el("small", null, " · sitting out") : null), el("small", { class: "st-sub" }, "In for " + fmt(p.bought) + " · " + signed(B.net(p)) + (p.bjs ? " · " + p.bjs + " blackjacks" : ""))),
          el("span", { class: "bank-acts" },
            el("button", { type: "button", class: "btn lime sm", disabled: !between, onclick: () => { commit("Rebuy for " + p.name, x => B.rebuy(x, p.id)); draw(); } }, "Rebuy " + fmt(st.config.buyIn)),
            el("button", { type: "button", class: "btn ghost sm", disabled: !between, onclick: () => { commit((p.out ? p.name + " is back" : p.name + " sits out"), x => B.sitOut(x, p.id, !p.out)); draw(); } }, p.out ? "Sit in" : "Sit out"),
            p.id !== st.dealer ? el("button", { type: "button", class: "btn violet sm", disabled: !between, onclick: () => { commit(p.name + " deals", x => B.setDealer(x, p.id)); draw(); } }, "Deal") : null),
          el("span", { class: "st-num" }, el("b", null, fmt(p.stack)))))),
        st.config.dealerMode === "fixed" && st.dealer !== "house" ? el("button", { type: "button", class: "linkish", disabled: !between, onclick: () => { commit("The house deals", x => B.setDealer(x, "house")); draw(); } }, "Let the house bank instead") : null,
      ], [el("button", { type: "button", class: "btn cyan", onclick: () => s.close() }, "Back to the table")]);
    };
    draw();
  }

  function menu() {
    const s = S.dialogs.sheet({ title: "Menu", eyebrow: "TwoOne · blackjack", cls: "small menu" });
    const item = (ic, label, sub, fn, cls = "") => el("button", { type: "button", class: "menu-item " + cls, onclick: () => { s.close(); fn(); } }, icon(ic), el("span", null, label, el("small", null, sub)));
    const between = !st.round || st.round.phase === "done";
    s.set(el("div", { class: "menu-list" },
      item("trophy", "Who's up tonight", "Poker and blackjack together", () => S.home.tonightSheet()),
      item("bank", "Bank", "Rebuys, sitting out, who deals", bank),
      item("help", "Blackjack 101", "The rules and the options, simply", basics),
      between ? item("shuffle", st.config.cards === "virtual" ? "Switch to real cards" : "Switch to virtual cards", "From the next round", () => commit("Switch cards", x => { x.config.cards = x.config.cards === "virtual" ? "physical" : "virtual"; S.night.setPref("cards", x.config.cards); })) : null,
      item("plus", "New blackjack game", "Same crew, fresh chips", newGame, "danger")), null);
  }

  /* ---------- Keys ---------- */
  document.addEventListener("keydown", e => {
    if (app().screen !== "bj" || !st || document.querySelector("dialog[open]") || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    let used = false;
    if ("hsdpr".includes(k) && k.length === 1) used = answer("act", k.toUpperCase());
    else if (k === "y") used = answer("ins", true);
    else if (k === "n") used = answer("ins", false);
    else if ((k === " " || k === "enter") && e.target.tagName !== "BUTTON") {
      if (!st.round && Object.values(st.bets || {}).some(Boolean)) { deal(); used = true; }
      else if (st.round && st.round.phase === "done") { nextRound(); used = true; }
    }
    if (used) e.preventDefault();
  });

  // Another window changed the blackjack game
  window.addEventListener("storage", e => {
    if (e.key === store.KEYS.undo) { store.reloadUndo(); return; }
    if (e.key !== store.KEYS.game) return;
    try { st = e.newValue ? JSON.parse(e.newValue) : null; } catch (_) { return; }
    busy = 0; pending = null; virtualPrompt = null;
    if (app().screen === "bj") { if (st) redraw(); else app().go("lobby"); }
  });

  function boot() {
    const g = store.load();
    if (g && g.v === 1 && g.kind === "twoone" && Array.isArray(g.players)) st = g;
  }
  boot();

  S.twoone = { state: () => st, clear, newGame, renderSetup, render, basics, askCards, tip };
})(window.Shove = window.Shove || {});
