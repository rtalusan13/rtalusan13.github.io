// =========================================================
// Screens 2 and 3, flashcards (#/cards/<id>) and learn (#/learn/<id>).
// Same card; flashcards go through once, learn repeats cards until Mastered.
// =========================================================
(function (S) {
  "use strict";
  const { LEVELS, LEARN_GAP, now, el, mount, shuffle, plural, clock, load, save, cardProgress, mastery, setRich, lengthClass, sessionEnded, counts, masteryBar, filtered, select, filterLabel, filterControls, screenHead, newSession, recordSession, activityClock, notFound } = S;

  /* =========================================================
     Screens 2 and 3: flashcards and learn (same card, different queue)
       Flashcards: one pass in order; rating moves on.
       Learn: rate 3 and the card is done; 1 or 2 and it comes back later
              (LEARN_GAP), until every card is Mastered.
     ========================================================= */
  function viewCards(deckId, learn) {
    const rec = load(deckId);
    if (!rec) return notFound(deckId);
    const deck = rec.deck, prefs = rec.prefs;
    document.title = deck.title + (learn ? " · Learn" : " · Flashcards") + " · QuizDeck";
    const tick = activityClock();
    let queue = [], i = 0, flipped = false, session = null, rated = {}, viewed = new Set(), reviewIds = null, busy = false;
    let goal = 0, done = new Set(), attempts = { 1: 0, 2: 0, 3: 0 };

    const stage = el("div", { class: "stage" });
    const extra = set => [
      select("Order", prefs.order, [["deck", "Deck order"], ["shuffle", "Shuffled"], ["weak", "Weakest first"]], v => set("order", v)),
      select("Show first", prefs.side, [["front", "Term (front)"], ["back", "Definition (back)"]], v => set("side", v)),
    ];
    mount(screenHead(rec, learn ? "learn" : "cards"), filterControls(rec, () => start(null), extra), stage);

    const touch = () => tick(session);
    function commit() {
      if (!session || !viewed.size) return;
      session.viewed = viewed.size;
      if (learn) { session.rated = Object.assign({}, attempts); session.mastered = done.size; session.goal = goal; }
      else { session.rated = { 1: 0, 2: 0, 3: 0 }; Object.values(rated).forEach(n => { session.rated[n]++; }); }
      recordSession(rec, session);
    }

    function start(ids) {
      if (session) { touch(); commit(); }
      if (ids == null && S.state.pendingIds) { ids = S.state.pendingIds; S.state.pendingIds = null; }
      reviewIds = ids;
      let cards = ids ? deck.cards.filter(c => ids.includes(c.id)) : filtered(rec, prefs);
      if (prefs.order === "shuffle") cards = shuffle(cards.slice());
      if (prefs.order === "weak") {
        const rank = { 1: 0, 0: 1, 2: 2, 3: 3 };
        cards = shuffle(cards.slice()).sort((a, b) => rank[mastery(rec, a.id)] - rank[mastery(rec, b.id)]);
      }
      queue = cards; i = 0; rated = {}; viewed = new Set(); busy = false;
      goal = cards.length; done = new Set(); attempts = { 1: 0, 2: 0, 3: 0 };
      tick(null);
      session = newSession(learn ? "learn" : "flashcards", ids ? "Review of " + plural(ids.length, "card") : filterLabel(prefs));
      if (!queue.length) {
        stage.replaceChildren(el("div", { class: "panel empty-state" },
          el("p", {}, "No cards match these filters."),
          el("button", { class: "btn", onclick: () => { prefs.tag = ""; prefs.show = "all"; save(rec); S.route(); } }, "Show all cards")));
        return;
      }
      buildCard();
      show();
    }

    // Card markup (built once per session; the text changes per card)
    let card, qFace, aFace, qBody, aBody, qLabel, aLabel, hintBtn, hintText, counter, barFill, rateBtns, mLabel;
    function buildCard() {
      qLabel = el("p", { class: "face-label" });
      aLabel = el("p", { class: "face-label" });
      qBody = el("div", { class: "face-body" });
      aBody = el("div", { class: "face-body" });
      hintText = el("p", { class: "hint-text", hidden: true });
      hintBtn = el("button", { class: "linkish small hint-btn", onclick: e => { e.stopPropagation(); showHint(); } }, "Show hint");
      mLabel = el("span", { class: "mlabel" });
      qFace = el("div", { class: "face question" }, el("div", { class: "face-top" }, qLabel, mLabel), qBody, el("div", { class: "face-foot" }, hintBtn, hintText));
      aFace = el("div", { class: "face answer" }, el("div", { class: "face-top" }, aLabel), aBody);
      card = el("div", { class: "flash", tabindex: "0", role: "button", "aria-label": "Flashcard: press Space to flip", onclick: flip },
        el("div", { class: "flash-inner" }, qFace, aFace));
      counter = el("span", { class: "counter" });
      barFill = el("i");
      rateBtns = LEVELS.map(l => el("button", { class: "btn rate m" + l.n, "data-level": l.n, onclick: () => rate(l.n) },
        el("kbd", {}, String(l.n)), " " + l.name));
      stage.replaceChildren(
        el("div", { class: "progress" }, counter, el("div", { class: "pbar" }, barFill)),
        card,
        el("div", { class: "rate-row" }, el("span", { class: "muted small rate-label" }, learn ? "Rate it: Mastered cards are done, the others come back" : "How well did you know it?"), rateBtns),
        el("div", { class: "nav-row" },
          learn ? null : el("button", { class: "btn", onclick: prev, "aria-label": "Previous card" }, "← Back"),
          el("button", { class: "btn", onclick: flip }, "Flip"),
          el("button", { class: "btn", onclick: next, "aria-label": learn ? "Show this card later" : "Next card" }, learn ? "Later →" : "Skip →")),
        el("p", { class: "keys muted small" }, "Keys: Space flip · " + (learn ? "→ later" : "← → move") + " · 1 2 3 rate · H hint · E edit · F finish"),
        el("div", { class: "finish-row" },
          el("button", { class: "linkish small", onclick: editCurrent }, "Edit this card"),
          el("span", { class: "sep", "aria-hidden": "true" }, "·"),
          el("button", { class: "linkish small", onclick: finish }, "Finish session")));
      // Swipe left/right on phones
      let sx = 0, sy = 0, swiped = false;
      card.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; swiped = false; }, { passive: true });
      card.addEventListener("touchend", e => {
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; dx < 0 ? next() : prev(); }
      });
      card.addEventListener("click", e => { if (swiped) { e.stopImmediatePropagation(); swiped = false; } }, true);
    }

    function show() {
      const c = queue[i];
      const termFirst = prefs.side !== "back";
      // Turn back to the question side without animating, so the next card's answer never flashes
      card.classList.add("no-anim");
      card.classList.remove("flipped");
      flipped = false;
      qLabel.textContent = termFirst ? "Term" : "Definition";
      aLabel.textContent = termFirst ? "Definition" : "Term";
      const q = termFirst ? c.front : c.back, a = termFirst ? c.back : c.front;
      qBody.className = "face-body " + lengthClass(q);
      aBody.className = "face-body " + lengthClass(a);
      setRich(qBody, q, deck);
      setRich(aBody, a, deck);
      qFace.scrollTop = 0; aFace.scrollTop = 0;
      hintBtn.hidden = !c.hint;
      hintText.hidden = true;
      hintText.textContent = "";
      const m = mastery(rec, c.id);
      mLabel.textContent = m ? LEVELS[m - 1].name : "New";
      mLabel.className = "mlabel m" + m;
      rateBtns.forEach(b => b.classList.toggle("current", !learn && Number(b.dataset.level) === rated[c.id]));
      if (learn) {
        counter.textContent = done.size + " / " + goal + " mastered";
        barFill.style.width = (done.size / goal * 100) + "%";
      } else {
        counter.textContent = (i + 1) + " / " + queue.length;
        barFill.style.width = ((i + 1) / queue.length * 100) + "%";
      }
      void card.offsetWidth;                         // apply the instant turn before re-enabling animation
      card.classList.remove("no-anim");
      if (stage.contains(document.activeElement) && document.activeElement !== card) card.focus({ preventScroll: true });
    }
    // A card counts as studied once you flip it, rate it or move past it
    // (just landing on it, e.g. after changing a filter, doesn't count).
    function markSeen() {
      const c = queue[i];
      if (!c || viewed.has(c.id)) return;
      viewed.add(c.id);
      const p = cardProgress(rec, c.id);
      p.seen++;
      p.lastStudied = now();
    }
    function flip() {
      if (!queue.length || !session) return;
      touch();
      flipped = !flipped;
      card.classList.toggle("flipped", flipped);
      if (flipped) { markSeen(); commit(); }
    }
    function showHint() {
      const c = queue[i];
      if (!c || !c.hint) return;
      setRich(hintText, c.hint, deck);
      hintText.hidden = false;
      hintBtn.hidden = true;
    }
    function rate(n) {
      if (busy || !session || !queue.length) return;
      const c = queue[i];
      busy = true;
      touch();
      markSeen();
      const p = cardProgress(rec, c.id);
      if (!learn && rated[c.id]) p.history[p.history.length - 1] = n;   // flashcards: changed your mind about this card
      else { p.history.push(n); if (p.history.length > 20) p.history.shift(); }
      rated[c.id] = n;
      attempts[n]++;
      p.mastery = n;
      p.lastStudied = now();
      commit();
      rateBtns.forEach(b => b.classList.toggle("current", Number(b.dataset.level) === n));
      card.classList.add("rated-" + n);
      setTimeout(() => {                             // a moment to see the choice, then move on
        busy = false;
        card.classList.remove("rated-" + n);
        if (!session || queue[i] !== c) return;
        if (learn) learnMove(c, n); else next();
      }, 170);
    }
    function learnMove(c, n) {                       // Learn: done, or back into the queue a few cards later
      queue.splice(i, 1);
      if (n === 3) done.add(c.id);
      else queue.splice(Math.min(i + LEARN_GAP[n], queue.length), 0, c);
      if (!queue.length) return finish();
      if (i >= queue.length) i = 0;
      show();
    }
    function next() {
      if (!queue.length || !session) return;
      touch();
      markSeen();
      commit();
      if (learn) {                                   // "Later": the card goes back a few places, unrated
        if (queue.length > 1) { const c = queue.splice(i, 1)[0]; queue.splice(Math.min(i + LEARN_GAP[2], queue.length), 0, c); if (i >= queue.length) i = 0; }
        show();
        return;
      }
      if (i < queue.length - 1) { i++; show(); } else finish();
    }
    function prev() {
      if (learn || !queue.length || i === 0 || !session) return;
      touch();
      i--; show();
    }

    // Fix a card without leaving the session (edit.js). Saving redraws it; deleting takes it out of the queue.
    function editCurrent() {
      const c = queue[i];
      if (!c || !session || document.querySelector("dialog[open]")) return;
      touch();
      S.editDialog(rec, c, {
        onSave: () => { if (session && queue[i] === c) show(); },
        onDelete: () => {
          const at = queue.indexOf(c);
          if (at >= 0) queue.splice(at, 1);
          if (learn) { if (done.has(c.id)) done.delete(c.id); goal = Math.max(0, goal - 1); }
          delete rated[c.id];
          viewed.delete(c.id);
          if (!session) return;
          if (!queue.length) { finish(); return; }
          if (at >= 0 && at < i) i--;
          if (i >= queue.length) i = learn ? 0 : queue.length - 1;
          show();
        },
      });
    }

    function finish() {
      if (!session) return;
      touch();
      if (flipped) markSeen();
      commit();
      const secs = session.seconds;
      session = null;
      sessionEnded(rec);
      const again = el("button", { class: "btn", onclick: () => start(reviewIds) }, "Go again");
      if (learn) {
        const left = queue.filter(c => !done.has(c.id)).map(c => c.id);
        const total = attempts[1] + attempts[2] + attempts[3];
        stage.replaceChildren(el("section", { class: "panel summary" },
          el("h2", {}, left.length ? "Learn session paused" : "Every card mastered"),
          el("p", { class: "big" }, done.size + " / " + goal + " mastered in " + clock(secs)),
          el("p", { class: "muted" }, plural(total, "rating") + " in all: " + attempts[1] + " Learning, " + attempts[2] + " Familiar, " + attempts[3] + " Mastered."),
          el("h3", { class: "small muted" }, "Whole deck now"),
          masteryBar(rec),
          el("div", { class: "summary-actions" },
            left.length ? el("button", { class: "btn primary", onclick: () => start(left) }, "Keep going with the " + plural(left.length, "card") + " left") : null,
            again,
            el("a", { class: "btn", href: "#/test/" + encodeURIComponent(deck.id) }, "Take a test"),
            el("a", { class: "btn", href: "#/" }, "Back to decks"))));
      } else {
        const r = { 1: 0, 2: 0, 3: 0 };
        Object.values(rated).forEach(n => { r[n]++; });
        const toReview = queue.filter(c => rated[c.id] === 1 || rated[c.id] === 2).map(c => c.id);
        const skipped = viewed.size - Object.keys(rated).length;
        stage.replaceChildren(el("section", { class: "panel summary" },
          el("h2", {}, "Session complete"),
          el("p", { class: "big" }, plural(viewed.size, "card") + " in " + clock(secs)),
          el("ul", { class: "tally" },
            LEVELS.map(l => el("li", { class: "m" + l.n }, el("b", {}, String(r[l.n])), " " + l.name)),
            el("li", { class: "m0" }, el("b", {}, String(skipped)), " not rated")),
          el("h3", { class: "small muted" }, "Whole deck now"),
          masteryBar(rec),
          el("div", { class: "summary-actions" },
            toReview.length ? el("button", { class: "btn primary", onclick: () => start(toReview) }, "Review the " + plural(toReview.length, "card") + " you marked Learning or Familiar") : null,
            toReview.length ? el("button", { class: "btn", onclick: () => { S.state.pendingIds = toReview; location.hash = "#/learn/" + encodeURIComponent(deck.id); } }, "Learn them until mastered") : null,
            again,
            el("a", { class: "btn", href: "#/match/" + encodeURIComponent(deck.id) }, "Play Match"),
            el("a", { class: "btn", href: "#/" }, "Back to decks"))));
      }
      stage.querySelector(".summary-actions .btn").focus();
    }

    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey || !session || !queue.length) return;
      if (e.target.closest("select, textarea, input, dialog") || document.querySelector("dialog[open]")) return;
      const k = e.key;
      if ((k === " " || k === "Enter") && e.target !== card && e.target.closest("button, a")) return;   // let buttons work normally
      if (k === " " || (k === "Enter" && e.target === card)) { e.preventDefault(); flip(); }
      else if (k === "ArrowRight") { e.preventDefault(); next(); }
      else if (k === "ArrowLeft") { e.preventDefault(); prev(); }
      else if (k === "1" || k === "2" || k === "3") rate(Number(k));
      else if (k === "h" || k === "H") showHint();
      else if (k === "e" || k === "E") { e.preventDefault(); editCurrent(); }
      else if (k === "f" || k === "F") finish();
    }
    document.addEventListener("keydown", onKey);
    const onHide = () => { if (document.visibilityState === "hidden" && session) { touch(); commit(); } };
    document.addEventListener("visibilitychange", onHide);
    S.state.cleanup = () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHide);
      if (session) { touch(); commit(); }
    };
    start(null);
  }

  Object.assign(S, { viewCards });
})(window.Study);
