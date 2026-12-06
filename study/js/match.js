// =========================================================
// Screen 5, match (#/match/<id>): 6 terms + 6 definitions, running timer,
// a penalty per wrong pair, best time saved.
// =========================================================
(function (S) {
  "use strict";
  const { MATCH_PAIRS, MATCH_PENALTY, el, mount, shuffle, plural, clock, load, setRich, sessionEnded, filtered, filterLabel, filterControls, screenHead, newSession, recordSession, notFound } = S;

  /* =========================================================
     Screen 5: match game
     ========================================================= */
  function viewMatch(deckId) {
    const rec = load(deckId);
    if (!rec) return notFound(deckId);
    const deck = rec.deck, prefs = rec.prefs;
    document.title = deck.title + " · Match · QuizDeck";
    const stage = el("div", { class: "stage" });
    let raf = 0, t0 = 0, penalty = 0, mistakes = 0, done = 0, pairs = 0, selected = null, playing = false, session = null;

    mount(screenHead(rec, "match"), filterControls(rec, intro), stage);

    function pick() {                                // up to 6 cards whose fronts and backs are all different
      const fronts = new Set(), backs = new Set(), chosen = [];
      for (const c of shuffle(filtered(rec, prefs).slice())) {
        const f = c.front.toLowerCase(), b = c.back.toLowerCase();
        if (fronts.has(f) || backs.has(b) || fronts.has(b) || backs.has(f)) continue;
        fronts.add(f); backs.add(b); chosen.push(c);
        if (chosen.length === MATCH_PAIRS) break;
      }
      return chosen;
    }

    function intro() {
      stop();
      const available = pick().length;
      stage.replaceChildren(el("section", { class: "panel match-intro" },
        el("h2", {}, "Match"),
        el("p", {}, "Pair each term with its definition. The clock starts when you press Start; each wrong pair adds " + MATCH_PENALTY + " s."),
        rec.progress.bestMatch ? el("p", { class: "muted" }, "Best time: " + rec.progress.bestMatch.toFixed(1) + " s") : null,
        available >= 2
          ? el("button", { class: "btn primary big-btn", onclick: play }, "Start")
          : el("p", { class: "note warn" }, "Match needs at least 2 cards with different text in the current filter."),
        available >= 2 && available < MATCH_PAIRS ? el("p", { class: "muted small" }, "Only " + available + " pairs available with these filters.") : null));
      const btn = stage.querySelector(".big-btn");
      if (btn) btn.focus();
    }

    let timerEl, statusEl, grid;
    function play() {
      const cards = pick();
      pairs = cards.length; done = 0; penalty = 0; mistakes = 0; selected = null;
      const tiles = shuffle(cards.flatMap(c => [{ c, side: "front" }, { c, side: "back" }]));
      timerEl = el("span", { class: "timer" }, "0.0");
      statusEl = el("span", { class: "muted small" });
      grid = el("div", { class: "match-grid" }, tiles.map(t => {
        const body = el("div", { class: "tile-text" });
        const b = el("button", { class: "tile", "data-id": t.c.id, "data-side": t.side, onclick: () => choose(b) }, body);
        b._ready = setRich(body, t.c[t.side], deck);
        return b;
      }));
      stage.replaceChildren(
        el("div", { class: "match-bar" }, el("span", { class: "timer-wrap" }, timerEl, el("span", { class: "unit" }, " s")), statusEl,
          el("button", { class: "linkish small", onclick: intro }, "Quit")),
        grid);
      updateStatus();
      Promise.all([...grid.children].map(b => b._ready)).then(fitAll);
      fitAll();
      session = newSession("match", filterLabel(prefs));
      t0 = performance.now();
      playing = true;
      tick();
    }
    function fit(tile) {                             // shrink the text until it fits the tile
      const body = tile.firstChild;
      let size = 16;
      body.style.fontSize = size + "px";
      while (size > 10 && (body.scrollHeight > tile.clientHeight - 14 || body.scrollWidth > tile.clientWidth - 14)) {
        size -= 1;
        body.style.fontSize = size + "px";
      }
    }
    const fitAll = () => { if (grid && grid.isConnected) [...grid.children].forEach(fit); };
    const elapsed = () => (performance.now() - t0) / 1000 + penalty;
    function tick() {
      if (!playing) return;
      timerEl.textContent = elapsed().toFixed(1);
      raf = requestAnimationFrame(tick);
    }
    function stop() { playing = false; cancelAnimationFrame(raf); }
    function updateStatus() {
      statusEl.textContent = done + " / " + pairs + " matched" + (mistakes ? " · " + plural(mistakes, "miss", "misses") + " (+" + mistakes * MATCH_PENALTY + " s)" : "");
    }

    function choose(tile) {
      if (!playing || tile.classList.contains("matched")) return;
      if (!selected) { selected = tile; tile.classList.add("sel"); return; }
      if (selected === tile) { tile.classList.remove("sel"); selected = null; return; }
      if (selected.dataset.side === tile.dataset.side) {      // two terms (or two definitions): switch the selection
        selected.classList.remove("sel"); selected = tile; tile.classList.add("sel"); return;
      }
      const a = selected, b = tile;
      selected = null;
      a.classList.remove("sel");
      if (a.dataset.id === b.dataset.id) {
        [a, b].forEach(t => { t.classList.add("matched"); t.setAttribute("aria-hidden", "true"); t.tabIndex = -1; });
        done++;
        updateStatus();
        if (done === pairs) win();
      } else {
        mistakes++;
        penalty += MATCH_PENALTY;
        updateStatus();
        [a, b].forEach(t => { t.classList.remove("wrong"); void t.offsetWidth; t.classList.add("wrong"); });
        setTimeout(() => [a, b].forEach(t => t.classList.remove("wrong")), 450);
        const pop = el("span", { class: "penalty" }, "+" + MATCH_PENALTY + " s");
        timerEl.parentNode.append(pop);
        setTimeout(() => pop.remove(), 900);
      }
    }

    function win() {
      stop();
      const total = Math.round(elapsed() * 10) / 10;
      timerEl.textContent = total.toFixed(1);
      const prevBest = rec.progress.bestMatch;
      const best = !prevBest || total < prevBest;
      if (best) rec.progress.bestMatch = total;
      session.seconds = total;
      session.pairs = pairs;
      session.mistakes = mistakes;
      recordSession(rec, session);
      session = null;
      sessionEnded(rec);
      setTimeout(() => {
        stage.append(el("div", { class: "match-done" }, el("section", { class: "panel" },
          el("h2", {}, best && prevBest ? "New best time!" : "Done!"),
          el("p", { class: "big" }, total.toFixed(1) + " s"),
          el("p", { class: "muted" }, plural(pairs, "pair") + (mistakes ? ", " + plural(mistakes, "miss", "misses") + " (+" + mistakes * MATCH_PENALTY + " s)" : ", no misses") +
            (prevBest && !best ? " · best " + prevBest.toFixed(1) + " s" : "")),
          el("div", { class: "summary-actions" },
            el("button", { class: "btn primary", onclick: play }, "Play again"),
            el("a", { class: "btn", href: "#/cards/" + encodeURIComponent(deck.id) }, "Flashcards"),
            el("a", { class: "btn", href: "#/" }, "Back to decks")))));
        const again = stage.querySelector(".match-done .btn");
        if (again) again.focus();
      }, 350);
    }

    const onResize = () => { if (playing) fitAll(); };
    addEventListener("resize", onResize);
    S.state.cleanup = () => { stop(); removeEventListener("resize", onResize); };
    intro();
  }

  Object.assign(S, { viewMatch });
})(window.Study);
