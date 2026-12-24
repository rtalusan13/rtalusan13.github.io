// =========================================================
// SECRET CARDS: players type their hole cards in private, any time during
// the hand. Shove! scores the showdown from them and only turns over the
// hands that win (or all of them, if the table prefers).
//
// The hard part is a TV. If the TV mirrors the laptop, the TV shows exactly
// what the laptop shows: no web page can draw something on one and not the
// other. So on a single window, nothing about the cards is ever drawn:
// typing goes into a blind box (keys are read directly, nothing is echoed,
// no text field for autocorrect or predictions to show), then typed again to
// confirm. Only "card 1 / card 2 received" lights up.
//
// With two windows (TV window + a private window on the laptop screen), the
// private window can show the cards while you pick them, because the TV never
// sees it. Both windows share the saved game, so they stay in step.
// =========================================================
(function (S) {
  "use strict";
  const { el, icon, fmt } = S.util;
  const E = S.engine;
  const A = S.avatars;
  const C = S.cards;
  const app = () => S.app;

  const isPrivate = () => /(^|[#&])private\b/.test(location.hash);
  const touchOnly = () => matchMedia("(hover: none) and (pointer: coarse)").matches;
  const liveIds = st => (st.hand ? E.liveIds(st) : []);
  const canSeal = st => !!(st && st.hand && !st.hand.result && (st.phase === "betting" || st.phase === "street" || st.phase === "showdown"));

  /* ---------- Win chances (cached: the random part should not flicker) ---------- */
  let oddsKey = "", oddsVal = null;
  function odds(board, holes) {
    const ids = Object.keys(holes);
    if (ids.length < 2 || board.length > 4) return null;
    const key = board.join() + "|" + ids.map(id => id + ":" + holes[id].join()).join("|");
    if (key !== oddsKey) { oddsKey = key; oddsVal = E.equity(board, holes, { samples: ids.length > 2 ? 2500 : 4000 }); }
    return oddsVal;
  }

  function oddsBars(st, r, title) {
    if (!r) return null;
    const ids = Object.keys(r.share).sort((x, y) => r.share[y] - r.share[x]);
    return el("section", { class: "odds", "aria-label": title },
      el("p", { class: "odds-title" }, title, el("small", null, r.exact ? "every possible card" : "from " + fmt(r.boards) + " random boards")),
      ids.map(id => {
        const p = E.byId(st, id), pc = Math.round(r.share[id] * 100);
        return el("div", { class: "odds-row", style: { "--pc": p.color, "--w": (r.share[id] * 100).toFixed(1) + "%" } },
          el("span", { class: "odds-name" }, p.name),
          el("span", { class: "odds-bar", "aria-hidden": "true" }, el("i")),
          el("b", { class: "odds-pc" }, pc + "%"));
      }),
      r.tie >= 0.005 ? el("p", { class: "odds-tie" }, "Split pot " + Math.round(r.tie * 100) + "%") : null);
  }

  /* ---------- The blind box: reads keys, shows nothing ---------- */
  function blindBox({ onEnter, onCount }) {
    let buf = "";
    const slots = [0, 1].map(() => el("span", { class: "pcard back", style: { "--w": "54px" } }));
    const count = () => Math.min(2, C.parse(buf).cards.length);
    const paint = () => {
      const n = count();
      slots.forEach((s, i) => s.classList.toggle("got", i < n));
      status.textContent = n === 0 ? (buf ? "Keep typing" : "Waiting for your cards") : n === 1 ? "First card in" : "Both cards in. Press Enter";
      if (onCount) onCount(n);
    };
    const status = el("p", { class: "blind-status", "aria-live": "polite" });
    let box, input = null;
    const handle = key => {
      if (key === "Enter") { onEnter(buf); return true; }
      if (key === "Backspace") { buf = buf.slice(0, -1); paint(); return true; }
      if (key.length === 1 && /[0-9a-z♠♥♦♣ ]/i.test(key) && buf.length < 24) { buf += key; paint(); return true; }
      return false;
    };
    if (touchOnly()) {
      // touch screens need a real field to bring up the keyboard; the text in it is invisible
      input = el("input", { type: "text", class: "blind-input", autocomplete: "off", autocorrect: "off", autocapitalize: "off", spellcheck: "false", writingsuggestions: "false", enterkeyhint: "done", "aria-label": "Your two cards. Nothing you type is shown.", "data-1p-ignore": "", "data-lpignore": "true", placeholder: "Tap here and type" });
      input.addEventListener("input", () => { buf = input.value; paint(); });
      input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); onEnter(buf); } });
      box = el("div", { class: "blind-box touch" }, input);
    } else {
      // keys are read straight off the keyboard: no text field, so autocorrect,
      // predictions and the like have nothing to show on the TV
      box = el("div", { class: "blind-box", tabindex: "0", role: "textbox", "aria-label": "Your two cards. Nothing you type is shown." },
        el("span", { class: "blind-hint" }, icon("lock", 18), el("span", { class: "off-focus" }, "Click here, then type"), el("span", { class: "on-focus" }, "Typing, hidden")));
      box.addEventListener("keydown", e => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (handle(e.key)) e.preventDefault();
      });
      box.addEventListener("paste", e => e.preventDefault());
    }
    paint();
    return {
      node: el("div", { class: "blind" }, box, el("div", { class: "blind-slots", "aria-hidden": "true" }, slots), status),
      focus: () => { (input || box).focus(); setTimeout(() => { if (document.activeElement !== (input || box)) (input || box).focus(); }, 40); },
      clear: () => { buf = ""; if (input) input.value = ""; paint(); },
    };
  }

  // Turn what was typed into two cards, or say what's wrong without repeating it
  function readHand(text, board) {
    const { cards, bad } = C.parse(text);
    if (bad.length || cards.length !== 2) return { err: cards.length > 2 ? "That's more than two cards. Start again." : "That wasn't two cards. Rank then suit, like As Td." };
    if (cards[0] === cards[1]) return { err: "That's the same card twice. Start again." };
    if (cards.some(c => board.includes(c))) return { err: "One of those is on the board. Start again." };
    return { cards };
  }

  /* ---------- The seal sheet ---------- */
  let open = null;

  function seal(startId) {
    const a = app();
    if (!canSeal(a.st)) { S.fx.toast("Cards can be sealed once a hand is dealt"); return; }
    if (open) open.close();
    const priv = isPrivate();
    const s = S.dialogs.sheet({
      title: "Seal your cards", cls: "sealer", eyebrow: priv ? "Private window" : "Nothing you type shows on screen",
      onClose: () => { open = null; },
    });
    open = s;
    const ui = { step: startId ? "type" : "who", id: startId || null, first: null, err: "" };
    const st = () => a.st;
    const name = id => E.byId(st(), id).name;

    const go = (step, extra = {}) => { Object.assign(ui, { step, err: "" }, extra); draw(); };

    function draw() {
      if (!canSeal(st())) { s.close(); return; }
      const h = st().hand;
      if (ui.id && (!h.ids.includes(ui.id) || h.folded[ui.id])) go("who", { id: null });

      if (ui.step === "who") {
        const ids = liveIds(st());
        s.title("Seal your cards", priv ? "Private window" : "Nothing you type shows on screen");
        s.set([
          el("p", { class: "lead" }, "Step up, tap your name, and type your two cards. They stay hidden until showdown, and only the winning hand gets turned over."),
          el("div", { class: "who-pick" }, ids.map(id => {
            const p = E.byId(st(), id), sealed = !!(h.sealed && h.sealed[id]);
            return el("button", { type: "button", class: sealed ? "is-sealed" : "", style: { "--pc": p.color }, onclick: () => go("type", { id }) },
              el("span", { class: "wp-ava", html: A.avatar(p.face, p.color, sealed ? "win" : "") }),
              el("b", null, p.name),
              el("small", null, sealed ? "Sealed · tap to redo" : "Not sealed"));
          })),
          priv ? null : el("button", { type: "button", class: "linkish", onclick: () => tvHelp() }, icon("tv", 18), "Playing on a TV? How to keep this off it"),
        ], [el("button", { type: "button", class: "btn ghost", onclick: () => s.close() }, "Done")]);
        return;
      }

      if (ui.step === "done") {
        s.title("Sealed", name(ui.id));
        s.set([
          el("div", { class: "sealed-done" }, el("span", { class: "sd-lock" }, icon("lock", 40)),
            el("p", { class: "lead" }, el("b", null, name(ui.id) + "'s"), " cards are locked in. They stay hidden until showdown.")),
        ], [
          el("button", { type: "button", class: "btn ghost", onclick: () => go("who", { id: null }) }, "Seal another"),
          el("button", { type: "button", class: "btn", onclick: () => s.close() }, "Done")]);
        return;
      }

      const already = !!(h.sealed && h.sealed[ui.id]);
      const remove = already ? el("button", { type: "button", class: "btn ghost sm", onclick: () => {
        if (a.commit(name(ui.id) + " unsealed their cards", x => E.unseal(x, ui.id))) { S.fx.toast(name(ui.id) + "'s sealed cards are cleared"); go("who", { id: null }); }
      } }, "Clear my sealed cards") : null;

      if (priv) {
        // Private window: pick or type with the cards in view, then seal. No retyping needed.
        ui.pick = ui.pick && ui.pick.id === ui.id ? ui.pick : { id: ui.id, cards: [null, null] };
        const slots = [0, 1].map(k => ({ label: (k ? "Second" : "First") + " card", get: () => ui.pick.cards[k], set: c => { ui.pick.cards[k] = c; } }));
        const typed = el("input", { type: "text", class: "type-cards", placeholder: "or type: As Td", "aria-label": "Type your cards", autocomplete: "off", spellcheck: "false" });
        typed.addEventListener("keydown", e => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const r = C.parse(typed.value);
          if (r.cards.length === 2 && !r.bad.length) { ui.pick.cards = r.cards.slice(); draw(); } else { ui.err = "Type two cards, like As Td."; draw(); }
        });
        const both = ui.pick.cards.every(Boolean);
        s.title(name(ui.id) + "'s cards", "Private window: the TV can't see this");
        s.set([
          already ? el("p", { class: "note" }, "This replaces the cards " + name(ui.id) + " already sealed.") : null,
          el("div", { class: "seal-pick" }, slots.map((sl, i) => S.cardui.slotEl(sl.get(), { size: 64, label: sl.label, onclick: () => S.cardui.openPicker(slots, i, draw) })), typed),
          ui.err ? el("p", { class: "err" }, ui.err) : null,
          remove,
        ], [
          el("button", { type: "button", class: "btn ghost", onclick: () => go("who", { id: null }) }, "Back"),
          el("button", { type: "button", class: "btn lime", disabled: !both, onclick: () => doSeal(ui.pick.cards) }, icon("lock", 18), "Seal")]);
        return;
      }

      // Single window: type blind, then type again to confirm
      const confirm = ui.step === "confirm";
      const blind = blindBox({ onEnter: text => {
        const r = readHand(text, h.board);
        if (r.err) { S.sound.play("nope"); go("type", { err: r.err, first: null }); return; }
        if (!confirm) { S.sound.play("tap"); go("confirm", { first: r.cards }); return; }
        const same = r.cards.slice().sort().join() === ui.first.slice().sort().join();
        if (!same) { S.sound.play("nope"); go("type", { err: "Those didn't match, so nothing was saved. Type them again.", first: null }); return; }
        doSeal(r.cards);
      } });
      s.title(name(ui.id) + (confirm ? ": once more" : ": your two cards"), confirm ? "Type the same two cards again to be sure" : "Nothing you type shows on screen");
      s.set([
        already && !confirm ? el("p", { class: "note" }, "This replaces the cards " + name(ui.id) + " already sealed.") : null,
        blind.node,
        ui.err ? el("p", { class: "err", role: "alert" }, ui.err) : null,
        el("p", { class: "muted small seal-how" }, "Rank, then suit: ", el("b", null, "A K Q J 10 9 … 2"), " and ", el("b", null, "s h d c"), ". Like ", el("code", null, "As Td"), " or ", el("code", null, "10h9h"), ". Backspace fixes a slip, Enter when done."),
        touchOnly() ? el("p", { class: "note" }, "On a phone or tablet, the on-screen keyboard shows each key you press. If this screen is mirrored to a TV, use a private window or a real keyboard instead.") : null,
        remove,
      ], [
        el("button", { type: "button", class: "btn ghost", onclick: () => go("who", { id: null }) }, "Back"),
        el("button", { type: "button", class: "btn ghost", onclick: () => { blind.clear(); blind.focus(); } }, "Clear")]);
      blind.focus();
    }

    function doSeal(cards) {
      const who = name(ui.id);
      const ok = a.commit(who + " sealed their cards", x => E.seal(x, ui.id, cards));
      if (ok) { S.sound.play("chip"); S.util.announce(who + "'s cards are sealed."); go("done"); }
    }

    draw();
  }

  /* ---------- Private window + TV help ---------- */
  function openPrivateWindow() {
    const url = location.href.split("#")[0] + "#private";
    const w = window.open(url, "shove-private", "popup=yes,width=560,height=860");
    if (!w) S.fx.toast("The browser blocked the new window. Allow pop-ups for this site and try again.", "bad");
    else S.fx.toast("Private window open. Keep it on your laptop screen, off the TV.");
  }

  function tvHelp() {
    const row = (ic, title, text) => el("li", null, el("span", { class: "hs-ic" }, icon(ic)), el("div", null, el("b", null, title), el("p", null, text)));
    const s = S.dialogs.sheet({ title: "Cards and a TV", eyebrow: "Keeping hands off the big screen", cls: "howto" });
    s.set([
      el("p", { class: "lead" }, "If the TV mirrors your screen, it shows exactly what you see. No website can hide part of a mirrored screen, so Shove! never draws the cards at all: you type blind and confirm."),
      el("ol", { class: "howto-steps" },
        row("lock", "One screen, mirrored (AirPlay mirror, HDMI duplicate, SharePlay or FaceTime full-screen share)", "Use Seal cards. Each player types their hand on the laptop keyboard. Nothing appears; type it twice to confirm. Anyone watching the TV sees only that a hand was sealed."),
        row("window", "Two screens (the best setup)", "Set the TV as a separate display instead of a mirror: on a Mac, System Settings → Displays (or the AirPlay menu: Use As Separate Display); on Windows, press Win+P → Extend. Put this window on the TV in full screen and open a private window on the laptop. Both stay in sync."),
        row("tv", "Chromecast or sharing one window", "In Chrome, Cast → Sources → Cast tab, and cast the TV window only. In FaceTime, Zoom, Teams or Discord, share this window instead of the whole screen. The private window stays yours."),
        row("users", "Physical privacy still counts", "Turn the laptop away from the table while someone types. On a tablet, the on-screen keyboard shows every key, so mirrored tablets need a private window or a keyboard.")),
    ], [
      isPrivate() ? null : el("button", { type: "button", class: "btn ghost", onclick: () => { s.close(); openPrivateWindow(); } }, icon("window", 18), "Open a private window"),
      el("button", { type: "button", class: "btn", onclick: () => s.close() }, "Got it")]);
  }

  S.secret = { seal, odds, oddsBars, isPrivate, openPrivateWindow, tvHelp, canSeal };
})(window.Shove = window.Shove || {});
