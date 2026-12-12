// =========================================================
// Pieces shared by the study screens: mastery bar, topic/card filters, the
// header with the four modes, and session records.
// =========================================================
(function (S) {
  "use strict";
  const { LEVELS, IDLE_CAP, now, el, mount, save, mastery } = S;

  /* =========================================================
     Shared bits for the study screens
     ========================================================= */
  function counts(rec) {
    const c = [0, 0, 0, 0];
    rec.deck.cards.forEach(card => { c[mastery(rec, card.id)]++; });
    return c;
  }
  function masteryBar(rec) {
    const c = counts(rec);
    const bar = el("div", { class: "mbar", role: "img", "aria-label": LEVELS.map(l => c[l.n] + " " + l.name.toLowerCase()).join(", ") + ", " + c[0] + " new" });
    [3, 2, 1, 0].forEach(n => { if (c[n]) bar.append(el("i", { class: "m" + n, style: "flex-grow:" + c[n] })); });
    const legend = el("p", { class: "mlegend" },
      [3, 2, 1].map(n => el("span", { class: "key m" + n }, c[n] + " " + LEVELS[n - 1].name.toLowerCase())),
      el("span", { class: "key m0" }, c[0] + " new"));
    return el("div", { class: "mastery" }, bar, legend);
  }
  function tagsOf(deck) {
    const order = [], count = {};
    deck.cards.forEach(c => (c.tags || []).forEach(t => { if (!(t in count)) { order.push(t); count[t] = 0; } count[t]++; }));
    return order.map(t => ({ tag: t, n: count[t] }));
  }
  const SHOW = [
    ["all", "All cards"],
    ["notmastered", "Not mastered yet"],
    ["learning", "Learning only"],
    ["new", "New (never rated)"],
  ];
  function filtered(rec, prefs) {
    return rec.deck.cards.filter(c => {
      if (prefs.tag && !(c.tags || []).includes(prefs.tag)) return false;
      const m = mastery(rec, c.id);
      if (prefs.show === "notmastered") return m < 3;
      if (prefs.show === "learning") return m === 1;
      if (prefs.show === "new") return m === 0;
      return true;
    });
  }
  function select(label, value, options, onchange) {
    const s = el("select", { onchange: e => onchange(e.target.value) }, options.map(([v, t]) => el("option", { value: v }, t)));
    s.value = value;
    if (s.value !== value) s.value = options[0][0];
    return el("label", { class: "field" }, el("span", {}, label), s);
  }
  const filterLabel = p => [p.tag || "All topics", (SHOW.find(x => x[0] === p.show) || SHOW[0])[1]].join(", ");
  // Topic / Cards (+ extra) menus. On phones they fold behind an "Options" button.
  function filterControls(rec, onchange, extra) {
    const p = rec.prefs;
    const tags = tagsOf(rec.deck);
    const summary = el("span", { class: "muted" }, filterLabel(p));
    const set = (k, v) => { p[k] = v; save(rec); summary.textContent = filterLabel(p); onchange(); };
    const wrap = el("div", { class: "controls-wrap" });
    const toggle = el("button", { class: "btn quiet options-toggle", "aria-expanded": "false",
      onclick: () => toggle.setAttribute("aria-expanded", String(wrap.classList.toggle("open"))) }, el("span", {}, "Options"), summary);
    wrap.append(toggle, el("div", { class: "controls" },
      tags.length ? select("Topic", p.tag, [["", "All topics"]].concat(tags.map(t => [t.tag, t.tag + " (" + t.n + ")"])), v => set("tag", v)) : null,
      select("Cards", p.show, SHOW, v => set("show", v)),
      extra ? extra(set) : null));
    return wrap;
  }
  const MODES = [["deck", "Terms"], ["cards", "Flashcards"], ["learn", "Learn"], ["test", "Test"], ["match", "Match"]];
  function screenHead(rec, mode) {
    const id = encodeURIComponent(rec.deck.id);
    return el("header", { class: "screen-head" },
      el("a", { class: "back", href: "#/" }, "← Decks"),
      el("h1", { class: "deck-title" }, rec.deck.title),
      el("nav", { class: "modes", "aria-label": "Study mode" },
        MODES.map(([m, label]) => el("a", { href: "#/" + m + "/" + id, class: m === mode ? "on" : null, "aria-current": m === mode ? "page" : null }, label))));
  }
  function newSession(mode, filter) {
    return { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), mode, started: now(), ended: null, seconds: 0, filter };
  }
  function recordSession(rec, session) {
    session.ended = now();
    session.seconds = Math.round(session.seconds * 10) / 10;
    const at = rec.progress.sessions.findIndex(s => s.id === session.id);
    if (at >= 0) rec.progress.sessions[at] = Object.assign({}, session);
    else rec.progress.sessions.push(Object.assign({}, session));
    if (rec.progress.sessions.length > 300) rec.progress.sessions.splice(0, rec.progress.sessions.length - 300);
    rec.progress.updated = now();
    save(rec);
  }
  // Study time = time between actions, with long pauses capped.
  function activityClock() {
    let last = Date.now();
    return session => { const t = Date.now(); if (session) session.seconds += Math.min(t - last, IDLE_CAP * 1000) / 1000; last = t; };
  }

  function notFound(id) {
    mount(el("section", { class: "panel" },
      el("p", {}, 'No deck called "' + id + '" in this browser. Import its file first.'),
      el("a", { class: "btn", href: "#/" }, "Back to decks")));
  }

  Object.assign(S, { counts, masteryBar, tagsOf, SHOW, filtered, select, filterLabel, filterControls, MODES, screenHead, newSession, recordSession, activityClock, notFound });
})(window.Study);
