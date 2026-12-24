// =========================================================
// DRILLS: short reps away from the table.
//   countdown   count down one deck; the last card stays face down
//   truecount   running count + discard tray -> true count
//   flash       hand vs up card at a given count -> the book play
// =========================================================
(function (T) {
  "use strict";
  const { el, int, num1, sleep, pct } = T.util;
  const K = T.cards, ST = T.strategy, R = T.rules, Sh = T.shoe, RNG = T.rng;

  let host = null, settings = null, keyHandler = null, timer = 0, token = 0;

  function stop() { token++; clearTimeout(timer); keyHandler = null; }
  // keys go to the drill while its dialog is open, wherever focus is
  function onKey(e) {
    if (!keyHandler || !host || !host.isConnected) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT") return;
    keyHandler(e);
  }
  document.addEventListener("keydown", onKey);

  function menu() {
    stop();
    const pick = (id, title, text) => el("button", { type: "button", onclick: () => start(id) }, el("b", null, title), el("span", null, text));
    host.replaceChildren(el("div", { class: "drillpick" },
      pick("countdown", "Deck countdown", "Count a single deck. The last card stays face down: your count tells you what it is."),
      pick("truecount", "True count", "Running count plus a look at the discard tray. Convert it, fast."),
      pick("flash", "Strategy flash", "A hand, the dealer's card and a true count. Make the book play, index plays included.")));
  }

  function start(id) {
    stop();
    if (id === "countdown") countdown();
    else if (id === "truecount") trueCount();
    else flash();
  }

  const back = () => el("button", { class: "btn small", type: "button", onclick: menu }, "All drills");

  /* ---------- Deck countdown ---------- */

  function countdown() {
    const my = token;
    const sys = settings.system === "ko" ? "hilo" : settings.system;
    const paceSel = el("div", { class: "seg", role: "group", "aria-label": "Pace" });
    let pace = 0, per = 1;
    const paces = [[0, "Tap"], [1000, "1.0s"], [600, "0.6s"], [350, "0.35s"]];
    const pers = [[1, "1 card"], [2, "2 cards"]];
    const perSel = el("div", { class: "seg", role: "group", "aria-label": "Cards at a time" });
    const seg = (box, list, get, set) => { box.replaceChildren(...list.map(([v, t]) => el("button", { type: "button", "aria-pressed": String(get() === v), onclick: () => { set(v); seg(box, list, get, set); } }, t))); };
    seg(paceSel, paces, () => pace, v => { pace = v; });
    seg(perSel, pers, () => per, v => { per = v; });
    host.replaceChildren(el("div", { class: "drill" },
      el("p", { class: "prose", style: { textAlign: "center" } }, "One deck, " + K.SYSTEMS[sys].name + ". Keep the running count as the cards go by. ", el("b", null, "Tap"), " mode: press Space (or tap the cards) for the next ones."),
      el("div", { style: { display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "center" } }, paceSel, perSel),
      el("div", { class: "btns", style: { display: "flex", gap: "10px" } }, back(), el("button", { class: "btn primary", type: "button", onclick: () => run() }, "Start"))));

    async function run() {
      const rng = RNG.make(RNG.newSeed());
      const deck = Sh.fisherYates(K.newDeckOrder(0), rng);
      const flashBox = el("div", { class: "flash", role: "img", "aria-label": "Cards" });
      const status = el("div", { class: "drillstat" });
      host.replaceChildren(el("div", { class: "drill" }, flashBox, status, el("div", null, back())));
      const t0 = performance.now();
      let i = 0;
      const shown = 51;
      const next = () => new Promise(res => {
        if (pace) { timer = setTimeout(res, pace); return; }
        keyHandler = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); keyHandler = null; res(); } };
        flashBox.onclick = () => { keyHandler = null; flashBox.onclick = null; res(); };
      });
      while (i < shown && my === token) {
        const batch = deck.slice(i, Math.min(shown, i + per));
        flashBox.replaceChildren(...batch.map(id => T.scene.staticCard(id)));
        status.replaceChildren(el("span", null, "Card ", el("b", null, Math.min(shown, i + per)), " of 51"));
        i += batch.length;
        await next();
      }
      if (my !== token) return;
      const secs = (performance.now() - t0) / 1000;
      const seen = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      deck.slice(0, shown).forEach(c => seen[K.bucket(c)]++);
      const rc = K.runningCount(sys, seen, 1);
      const last = deck[51];
      const input = el("input", { type: "text", inputmode: "numeric", "aria-label": "Your running count", autocomplete: "off" });
      const verdict = el("div");
      const form = el("form", null, el("div", { class: "numin" }, input), el("button", { class: "btn primary", type: "submit" }, "Check"), verdict);
      flashBox.replaceChildren(T.scene.staticCard(last, false));
      status.replaceChildren(el("span", null, "Running count after 51 cards?"), el("span", null, "Time ", el("b", null, secs.toFixed(1) + "s")));
      host.querySelector(".drill").insertBefore(form, status.nextSibling);
      setTimeout(() => input.focus(), 30);
      form.addEventListener("submit", e => {
        e.preventDefault();
        const v = parseInt(input.value.replace("−", "-"), 10);
        if (!isFinite(v)) return;
        const ok = v === rc;
        T.sound.play(ok ? "good" : "nope");
        flashBox.replaceChildren(T.scene.staticCard(last, true));
        const tagLast = K.tag(sys, last);
        verdict.className = "verdict " + (ok ? "good" : "bad");
        verdict.replaceChildren(el("b", null, ok ? "Right: " + int(rc) + "." : "It was " + int(rc) + "."),
          el("p", null, "The face-down card was the " + K.name(last) + " (tag " + int(tagLast) + "), which brings the full deck to " + int(rc + tagLast) + (sys === "hilo" ? ", as it always must." : ".")),
          el("p", null, secs < 25 && ok ? "Under 25 seconds and right. Table-ready speed." : "Target: right, in under 25 seconds."),
          el("button", { class: "btn small", type: "button", onclick: () => run(), style: { marginTop: "8px" } }, "Again"));
        input.disabled = true;
      }, { once: true });
    }
  }

  /* ---------- True count ---------- */

  function trueCount() {
    const decks = settings.rules.decks;
    let right = 0, asked = 0, streak = 0;
    const box = el("div", { class: "drill" });
    host.replaceChildren(box);
    const q = () => {
      const left = Math.max(0.5, Math.round((0.5 + Math.random() * (decks - 0.75)) * 2) / 2);
      const tcTarget = Math.round((Math.random() * 10 - 3) * 2) / 2;
      let rc = Math.round(tcTarget * left + (Math.random() * 2 - 1));
      if (rc === 0) rc = Math.random() < 0.5 ? -(1 + Math.floor(Math.random() * 4)) : 2 + Math.floor(Math.random() * 6);
      const exact = rc / left;
      const fill = el("div", { class: "fill", style: { height: (((decks - left) / decks) * 136).toFixed(1) + "px" } });
      const input = el("input", { type: "text", inputmode: "decimal", "aria-label": "True count", autocomplete: "off" });
      const verdict = el("div");
      const form = el("form", null, el("div", { class: "numin" }, input), el("button", { class: "btn primary", type: "submit" }, "Check"));
      const statLine = el("div", { class: "drillstat" }, el("span", null, "Right ", el("b", null, right + " / " + asked)), el("span", null, "Streak ", el("b", null, streak)));
      box.replaceChildren(
        el("div", { style: { display: "flex", gap: "28px", alignItems: "flex-end", justifyContent: "center" } },
          el("div", null, el("div", { class: "tray-pic", role: "img", "aria-label": (decks - left) + " decks in the discard tray out of " + decks }, fill), el("small", { class: "mute" }, "Discard tray (" + decks + "-deck shoe)")),
          el("div", { class: "betval" }, el("small", null, "Running count"), el("b", null, int(rc)))),
        form, verdict,
        statLine,
        back());
      setTimeout(() => input.focus(), 30);
      form.addEventListener("submit", e => {
        e.preventDefault();
        const v = parseFloat(input.value.replace("−", "-"));
        if (!isFinite(v)) return;
        asked++;
        const ok = Math.abs(v - exact) < 1;
        if (ok) { right++; streak++; } else streak = 0;
        T.sound.play(ok ? "good" : "nope");
        verdict.className = "verdict " + (ok ? "good" : "bad");
        verdict.replaceChildren(el("b", null, (ok ? "Yes. " : "No. ") + int(rc) + " ÷ " + left + " decks left = " + num1(exact)),
          el("p", null, (decks - left) + (decks - left === 1 ? " deck was" : " decks were") + " in the tray, so " + left + (left === 1 ? " deck was" : " decks were") + " left."));
        statLine.replaceChildren(el("span", null, "Right ", el("b", null, right + " / " + asked)), el("span", null, "Streak ", el("b", null, streak)));
        input.disabled = true;
        form.querySelector("button").textContent = "Next";
        form.addEventListener("submit", ev => { ev.preventDefault(); q(); }, { once: true });
        setTimeout(() => form.querySelector("button").focus(), 20);
      }, { once: true });
    };
    q();
  }

  /* ---------- Strategy flash ---------- */

  function flash() {
    const r = settings.rules;
    let right = 0, asked = 0, devAsked = 0, devRight = 0;
    const box = el("div", { class: "drill" });
    host.replaceChildren(box);
    const rng = RNG.make(RNG.newSeed());
    const cardOf = (value) => {                    // a random card with this value (10 = any ten)
      const rIdx = value === 11 ? 0 : value === 10 ? 9 + rng.int(4) : value - 1;
      return rng.int(4) * 13 + rIdx + 52 * rng.int(r.decks);
    };
    const q = () => {
      let hand, up, tc;
      const devs = ST.DEVIATIONS.filter(d => d.kind !== "ins" && ST.indexFor(d, r) != null && (d.kind !== "sur" || r.surrender));
      if (rng.float() < 0.45) {
        // an index-play hand, with the count near its index
        const d = devs[rng.int(devs.length)];
        up = cardOf(d.up);
        if (d.kind === "pair") hand = [cardOf(10), cardOf(10)];
        else {
          const t = d.total;
          let a = 2 + rng.int(Math.min(8, t - 3));
          let b = t - a;
          if (b > 10) { b = 10; a = t - 10; }
          if (a === b && d.kind !== "pair") { a -= 1; b += 1; }
          if (b === 11 || a < 2) { a = 2; b = t - 2; }
          hand = [cardOf(a), cardOf(Math.min(10, b))];
        }
        tc = Math.round((ST.indexFor(d, r) + (rng.float() * 4 - 2)) * 2) / 2;
      } else {
        const a = 2 + rng.int(10), b = 2 + rng.int(10);
        hand = [cardOf(a === 11 ? 11 : a), cardOf(b === 11 ? 11 : b)];
        if (R.info(hand).total === 21) hand[1] = cardOf(9);
        up = cardOf(2 + rng.int(10));
        tc = Math.round((rng.float() * 8 - 2) * 2) / 2;
      }
      const can = { double: true, split: !!R.pairValue(hand), surrender: r.surrender };
      const dec = ST.decide(hand, up, r, can, settings.deviations ? tc : null);
      const verdict = el("div");
      const answerIt = a => {
        if (verdict.dataset.done) return;
        verdict.dataset.done = "1";
        asked++;
        const isDev = dec.action !== dec.basic;
        if (isDev) devAsked++;
        const ok = a === dec.action;
        if (ok) { right++; if (isDev) devRight++; }
        T.sound.play(ok ? "good" : "nope");
        verdict.className = "verdict " + (ok ? "good" : "bad");
        verdict.replaceChildren(el("b", null, (ok ? "Right: " : "Book says ") + ST.PLAY_WORD[dec.action] + "."),
          el("p", null, dec.dev ? (isDev ? `Index play, ${dec.dev.label}: ${ST.PLAY_WORD[dec.dev.play].toLowerCase()} at TC ${int(dec.dev.index)} or higher.` : `${dec.dev.label} index is ${int(dec.dev.index)}; at ${num1(tc)} the chart play stands.`) : "Basic strategy."),
          el("button", { class: "btn small", type: "button", style: { marginTop: "8px" }, onclick: q }, "Next"));
        keyHandler = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); q(); } };
        stat.replaceChildren(...stats());
      };
      const stats = () => [el("span", null, "Right ", el("b", null, right + " / " + asked)), el("span", null, "Index plays ", el("b", null, devRight + " / " + devAsked))];
      const stat = el("div", { class: "drillstat" }, ...stats());
      const btn = (a, label) => el("button", { class: "btn act", type: "button", onclick: () => answerIt(a), disabled: (a === "P" && !can.split) || (a === "R" && !can.surrender) }, el("span", null, label), el("kbd", null, a));
      box.replaceChildren(
        el("div", { class: "drillstat" }, el("span", null, "Hi-Lo true count ", el("b", { style: { fontSize: "1.3rem" } }, num1(tc))), el("span", null, R.summary(r).split(" · ").slice(1, 4).join(" · "))),
        el("div", { class: "flash mini" }, el("div", { class: "handrow" }, hand.map(id => T.scene.staticCard(id))), el("span", { class: "vs" }, "VS"), T.scene.staticCard(up)),
        el("div", { class: "actions" }, btn("H", "Hit"), btn("S", "Stand"), btn("D", "Double"), btn("P", "Split"), btn("R", "Surrender")),
        verdict, stat, back());
      keyHandler = e => { const k = e.key.toUpperCase(); if ("HSDPR".includes(k) && k.length === 1) { e.preventDefault(); answerIt(k); } };
    };
    q();
  }

  function mount(container, s) {
    host = container; settings = s;
    menu();
  }

  T.drills = { mount, stop };
})(window.TC = window.TC || {});
