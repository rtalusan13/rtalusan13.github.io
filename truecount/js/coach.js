// =========================================================
// COACH: checks your play against the book, asks for the count, runs the
// shuffle and the cut.
//
// The book is Hi-Lo basic strategy for the table's rules plus the
// Illustrious 18 and Fab 4 index plays. Index plays are judged on the exact
// Hi-Lo true count (running count / exact decks left). When the count is
// within half a point of an index, either play is accepted: that is the
// rounding every real counter does when they eyeball the discard tray.
// =========================================================
(function (T) {
  "use strict";
  const { el, num1, int, sleep } = T.util;
  const K = T.cards, ST = T.strategy, R = T.rules, G = T.game;

  // Hi-Lo true count right now (always Hi-Lo: the index numbers are Hi-Lo numbers)
  function hiloTC(st) {
    const c = G.count(st, "hilo");
    return c.tc;
  }

  const handName = (ids, up) => {
    const pv = R.pairValue(ids), inf = R.info(ids);
    const u = K.value(up) === 11 ? "A" : K.value(up);
    if (pv && ids.length === 2) return (pv === 11 ? "A,A" : pv === 10 ? "10,10" : pv + "," + pv) + " vs " + u;
    return (inf.soft && inf.total < 21 ? "Soft " : "") + inf.total + " vs " + u;
  };

  /**
   * Judge one decision. legal = engine.legal() before the move.
   * Returns { ok, close, want, basic, dev, text, why, key }
   */
  function judgeAction(st, action, legal, deviations) {
    const h = legal.hand, up = st.round.dealer.cards[0];
    const can = { double: legal.double, split: legal.split, surrender: legal.surrender };
    const tc = deviations ? hiloTC(st) : null;
    const d = ST.decide(h.cards, up, st.rules, can, tc);
    const name = handName(h.cards, up);
    let ok = action === d.action, lenient = false;
    if (!ok && tc != null) {
      // within half a point of an index, the play on either side of it is accepted
      const lo = ST.decide(h.cards, up, st.rules, can, tc - 0.5).action, hi = ST.decide(h.cards, up, st.rules, can, tc + 0.5).action;
      lenient = action === lo || action === hi;
      ok = lenient;
    }
    const W = ST.PLAY_WORD;
    let why;
    if (d.dev) {
      const idx = int(d.dev.index);
      if (lenient) why = `TC ${num1(tc)} is right at the ${d.dev.label} index (${idx}), so either play is fine.`;
      else if (d.action !== d.basic && !d.dev.below) why = `Index play, ${d.dev.label}: at TC ${idx} or higher, ${W[d.dev.play].toLowerCase()}. TC is ${num1(tc)}.`;
      else if (d.dev.below) why = `${d.dev.label}: ${W[d.dev.play].toLowerCase()} only at TC ${idx} or higher. TC is ${num1(tc)}.`;
      else why = `${d.dev.label} index is ${idx}; at TC ${num1(tc)} the basic play stands.`;
    } else {
      why = "Basic strategy, " + (st.rules.h17 ? "H17" : "S17") + (legal.surrender || !st.rules.surrender ? "" : " (no surrender after the first two cards)") + ".";
    }
    return { ok, lenient, want: d.action, basic: d.basic, dev: d.dev, name, tc, why, devApplies: d.action !== d.basic, text: ok ? W[action] : `${W[action]}: book says ${W[d.action]}` };
  }

  function judgeInsurance(st, took) {
    const tc = hiloTC(st);
    const want = ST.insurance(tc);
    const close = Math.abs(tc - 3) < 0.5;
    return { ok: took === want || close, want, tc, close, why: `Insurance is a bet that the hole card is a ten. Take it at Hi-Lo TC +3 or higher. TC is ${num1(tc)}.` };
  }

  function judgeBet(st, bet, unit) {
    const tc = hiloTC(st);
    const u = ST.betUnits(tc);
    const lo = Math.min(ST.betUnits(tc - 0.5), u), hi = Math.max(ST.betUnits(tc + 0.5), u);
    const units = bet / unit;
    return { ok: units >= lo && units <= hi, units, want: u, lo, hi, tc };
  }

  /* ---------- Overlays ---------- */

  function overlay(host, ...kids) {
    const panel = el("div", { class: "panel", role: "dialog", "aria-modal": "true" }, ...kids);
    const h = panel.querySelector("h2");
    if (h) { h.id = "ov-" + Math.random().toString(36).slice(2, 8); panel.setAttribute("aria-labelledby", h.id); }
    const o = el("div", { class: "overlay" }, panel);
    host.append(o);
    return { o, panel, close: () => o.remove() };
  }

  // Number entry: typed, or with − / + buttons. Resolves with a number.
  function numberField(label, initial = 0, step = 1) {
    const input = el("input", { type: "text", inputmode: "decimal", value: String(initial), "aria-label": label, autocomplete: "off" });
    const nudge = d => { const v = parseFloat(input.value.replace("−", "-")) || 0; input.value = String(Math.round((v + d) * 2) / 2); input.focus(); };
    const box = el("div", { class: "numin" },
      el("button", { class: "chipbtn minus", type: "button", "aria-label": "Minus " + step, onclick: () => nudge(-step) }, "−"),
      input,
      el("button", { class: "chipbtn minus", type: "button", "aria-label": "Plus " + step, onclick: () => nudge(step) }, "+"));
    const value = () => { const v = parseFloat(String(input.value).replace("−", "-").replace(",", ".")); return isFinite(v) ? v : null; };
    return { box, input, value };
  }

  /**
   * Ask for the running count, then the true count. Resolves { rc: bool, tc: bool|null }.
   */
  function countCheck(host, st, system, reason) {
    return new Promise(resolve => {
      const sys = K.SYSTEMS[system];
      const c = G.count(st, system);
      const balanced = sys.balanced;
      const rcField = numberField("Your running count");
      const h2 = el("h2", null, "Count check");
      const sub = el("p", { class: "sub" }, reason + " What's the " + sys.name + " running count?");
      const verdict = el("div");
      const go = el("button", { class: "btn primary", type: "submit" }, "Check");
      const form = el("form", null, rcField.box, verdict, el("div", { class: "btns" }, go));
      const ov = overlay(host, h2, sub, form);
      let stage = "rc", out = { rc: false, tc: null };
      let tcField = null;
      setTimeout(() => { rcField.input.focus(); rcField.input.select(); }, 30);
      form.addEventListener("submit", e => {
        e.preventDefault();
        if (stage === "rc") {
          const v = rcField.value();
          if (v == null) { rcField.input.focus(); return; }
          out.rc = v === c.rc;
          T.sound.play(out.rc ? "good" : "nope");
          verdict.className = "verdict " + (out.rc ? "good" : "bad");
          verdict.replaceChildren(el("b", null, out.rc ? "Right. Running count " + int(c.rc) + "." : "It's " + int(c.rc) + ", you said " + int(v) + "."),
            el("p", null, c.seen + " cards seen since the shuffle."));
          rcField.input.disabled = true;
          if (balanced) {
            stage = "tc";
            tcField = numberField("Your true count", 0, 1);
            sub.textContent = "Now the true count: running count ÷ decks left. Look at the discard tray.";
            form.insertBefore(tcField.box, verdict.nextSibling);
            go.textContent = "Check";
            setTimeout(() => { tcField.input.focus(); tcField.input.select(); }, 30);
          } else { stage = "done"; go.textContent = "Continue"; }
          return;
        }
        if (stage === "tc") {
          const v = tcField.value();
          if (v == null) { tcField.input.focus(); return; }
          out.tc = Math.abs(v - c.tc) < 1;
          T.sound.play(out.tc ? "good" : "nope");
          const v2 = el("div", { class: "verdict " + (out.tc ? "good" : "bad") },
            el("b", null, (out.tc ? "Good. " : "Off. ") + "True count " + num1(c.tc) + "."),
            el("p", null, `${int(c.rc)} ÷ ${c.decksLeft.toFixed(2)} decks left (${c.cardsLeft} cards). Anything within 1 of the exact figure counts, since you're estimating the decks.`));
          tcField.input.disabled = true;
          form.insertBefore(v2, verdict.nextSibling.nextSibling);
          stage = "done";
          go.textContent = "Continue";
          go.focus();
          return;
        }
        ov.close();
        resolve(out);
      });
    });
  }

  /**
   * The shuffle, the cut, the cut card and the burn, shown step by step.
   * Resolves with the cut position (0..1 inside the allowed zone) or null for a random cut.
   */
  function shuffleFlow(host, st, settings) {
    return new Promise(async resolve => {
      const first = !st.shoe;
      const model = st.rules.shuffle === "random" ? "machine" : "casino";
      const names = (first ? ["New decks", "Wash"] : ["Pick up"]).concat(model === "casino" ? ["Riffle", "Strip", "Riffle"] : ["Machine shuffle"]).concat(["Cut", "Cut card", "Burn"]);
      const steps = el("div", { class: "steps", "aria-hidden": "true" }, names.map(n => el("span", null, n)));
      const sub = el("p", { class: "sub" }, first
        ? st.rules.decks + " fresh decks come out in new-deck order, get washed face down on the table, then shuffled."
        : "The leftover shoe and the discards are picked up and shuffled together.");
      const body = el("div");
      const ov = overlay(host, el("h2", null, "Shuffle"), sub, steps, body);
      const mark = i => [...steps.children].forEach((s, j) => { s.className = j < i ? "done" : j === i ? "on" : ""; });
      const fast = T.util.reduceMotion() || settings.speed === "instant";
      const cutIdx = names.indexOf("Cut");
      T.sound.play("shuffle");
      for (let i = 0; i < cutIdx; i++) { mark(i); await sleep(fast ? 60 : 420); }
      mark(cutIdx);

      const finish = async cutAt => {
        mark(cutIdx + 1);
        sub.textContent = "The dealer puts the cut card about " + Math.round(st.rules.penetration * 100) + "% of the way in. When it comes out, that round is the last one.";
        await sleep(fast ? 60 : 900);
        mark(cutIdx + 2);
        sub.textContent = "One card is burned face down. You never see it.";
        await sleep(fast ? 60 : 700);
        ov.close();
        resolve(cutAt);
      };

      if (settings.cut !== "me") { sub.textContent = "Another player cuts."; await sleep(fast ? 60 : 500); return finish(null); }

      // You cut: drag the yellow card into the stack (20% to 80% only)
      sub.textContent = "Your cut. Slide the cut card into the stack (not too close to either end), then cut.";
      let p = 0.35 + Math.random() * 0.3;
      const marker = el("div", { class: "cut" });
      const bar = el("div", { class: "stackbar", role: "slider", tabindex: "0", "aria-label": "Where to cut", "aria-valuemin": "20", "aria-valuemax": "80" },
        el("div", { class: "zone", style: { left: "0", width: "20%" } }), el("div", { class: "zone", style: { right: "0", width: "20%" } }), marker);
      const setP = v => { p = Math.min(0.8, Math.max(0.2, v)); marker.style.left = (p * 100).toFixed(1) + "%"; bar.setAttribute("aria-valuenow", Math.round(p * 100)); bar.setAttribute("aria-valuetext", Math.round(p * 100) + "% into the stack"); };
      setP(p);
      const fromX = x => { const r = bar.getBoundingClientRect(); setP((x - r.left) / r.width); };
      bar.addEventListener("pointerdown", e => { bar.setPointerCapture(e.pointerId); fromX(e.clientX); });
      bar.addEventListener("pointermove", e => { if (bar.hasPointerCapture(e.pointerId)) fromX(e.clientX); });
      bar.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") { setP(p - 0.02); e.preventDefault(); }
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { setP(p + 0.02); e.preventDefault(); }
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); done(); }
      });
      const done = () => { T.sound.play("chip"); body.replaceChildren(); finish((p - 0.2) / 0.6); };
      body.append(bar, el("div", { class: "stacklabels" }, el("span", null, "Top"), el("span", null, st.rules.decks * 52 + " cards"), el("span", null, "Bottom")),
        el("div", { class: "btns" }, el("button", { class: "btn", type: "button", onclick: () => { setP(0.2 + Math.random() * 0.6); done(); } }, "Random"), el("button", { class: "btn primary", type: "button", onclick: done }, "Cut here")));
      setTimeout(() => bar.focus(), 30);
    });
  }

  T.coach = { hiloTC, judgeAction, judgeInsurance, judgeBet, countCheck, shuffleFlow, overlay, handName };
})(window.TC = window.TC || {});
