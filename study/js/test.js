// =========================================================
// Screen 4, test (#/test/<id>): multiple choice; wrong choices come from
// other cards. A wrong answer sets that card back to Learning.
// =========================================================
(function (S) {
  "use strict";
  const { TEST_CHOICES, now, el, mount, shuffle, plural, clock, load, cardProgress, setRich, lengthClass, sessionEnded, filtered, select, filterLabel, filterControls, screenHead, newSession, recordSession, activityClock, notFound } = S;

  /* =========================================================
     Screen 4: test (multiple choice)
       Wrong choices come from other cards, same topic first. A wrong answer
       sets that card back to Learning; right answers are counted per card.
     ========================================================= */
  function viewTest(deckId) {
    const rec = load(deckId);
    if (!rec) return notFound(deckId);
    const deck = rec.deck, prefs = rec.prefs;
    document.title = deck.title + " · Test · QuizDeck";
    const tick = activityClock();
    const stage = el("div", { class: "stage" });
    let qs = [], k = 0, score = 0, answered = false, session = null, missed = [], autoNext = 0;
    const extra = set => [
      select("Questions", String(prefs.testCount), [["10", "10"], ["20", "20"], ["30", "30"], ["all", "All"]], v => set("testCount", v)),
      select("Answer with", prefs.testDir, [["back", "Definition (given the term)"], ["front", "Term (given the definition)"], ["mixed", "Mixed"]], v => set("testDir", v)),
    ];
    mount(screenHead(rec, "test"), filterControls(rec, intro, extra), stage);
    const shareTag = (a, b) => ((a.tags || []).some(t => (b.tags || []).includes(t)) ? 1 : 0);

    function build() {
      const pool = shuffle(filtered(rec, prefs).slice());
      const n = prefs.testCount === "all" ? pool.length : Math.min(Number(prefs.testCount) || 10, pool.length);
      return pool.slice(0, n).map(c => {
        const answerSide = prefs.testDir === "mixed" ? (Math.random() < 0.5 ? "back" : "front") : prefs.testDir === "front" ? "front" : "back";
        const askSide = answerSide === "back" ? "front" : "back";
        const right = c[answerSide];
        const used = new Set([right.toLowerCase()]);
        const choices = [{ text: right, ok: true }];
        const others = shuffle(deck.cards.filter(o => o.id !== c.id)).sort((a, b) => shareTag(b, c) - shareTag(a, c));
        for (const o of others) {
          if (choices.length >= TEST_CHOICES) break;
          const t = o[answerSide];
          if (used.has(t.toLowerCase())) continue;
          used.add(t.toLowerCase());
          choices.push({ text: t, ok: false });
        }
        return { c, prompt: c[askSide], askLabel: askSide === "front" ? "Term" : "Definition", answerLabel: answerSide === "front" ? "term" : "definition", right, choices: shuffle(choices) };
      }).filter(q => q.choices.length >= 2);
    }

    function intro() {
      if (session) { tick(session); commit(); session = null; }
      clearTimeout(autoNext);
      const n = build().length;
      stage.replaceChildren(el("section", { class: "panel match-intro" },
        el("h2", {}, "Test"),
        el("p", {}, "Multiple choice: pick the right answer out of " + TEST_CHOICES + ". A wrong answer marks that card Learning, so it shows up in Learn and in “Learning only”."),
        n ? el("p", { class: "muted" }, plural(n, "question") + " with the current options.") : null,
        n ? el("button", { class: "btn primary big-btn", onclick: begin }, "Start test")
          : el("p", { class: "note warn" }, "The test needs at least 2 cards with different answers.")));
      const b = stage.querySelector(".big-btn");
      if (b) b.focus();
    }
    function commit() {
      if (!session || !session.questions) return;
      recordSession(rec, session);
    }
    function begin() {
      qs = build(); k = 0; score = 0; missed = [];
      if (S.state.pendingIds) S.state.pendingIds = null;
      session = newSession("test", filterLabel(prefs) + ", " + (prefs.testDir === "mixed" ? "mixed" : prefs.testDir === "front" ? "answer with term" : "answer with definition"));
      session.questions = 0; session.correct = 0;
      tick(null);
      ask();
    }
    function ask() {
      const q = qs[k];
      answered = false;
      const prompt = el("div", { class: "test-prompt face-body " + lengthClass(q.prompt) });
      setRich(prompt, q.prompt, deck);
      const list = el("div", { class: "choices" }, q.choices.map((ch, j) => {
        const body = el("span", { class: "choice-text" });
        setRich(body, ch.text, deck);
        return el("button", { class: "choice", "data-j": j, onclick: () => answer(j) }, el("kbd", {}, String(j + 1)), body);
      }));
      stage.replaceChildren(
        el("div", { class: "progress" }, el("span", { class: "counter" }, (k + 1) + " / " + qs.length), el("div", { class: "pbar" }, el("i", { style: "width:" + ((k + 1) / qs.length * 100) + "%" })), el("span", { class: "muted small" }, score + " right")),
        el("section", { class: "panel test-q" },
          el("p", { class: "face-label" }, q.askLabel + " · choose the " + q.answerLabel), prompt),
        list,
        el("div", { class: "nav-row test-nav" },
          el("button", { class: "btn quiet", onclick: () => answer(-1) }, "Don't know"),
          el("button", { class: "btn primary next-q", hidden: true, onclick: nextQ }, k < qs.length - 1 ? "Next question →" : "See results")),
        el("p", { class: "keys muted small" }, "Keys: 1–" + q.choices.length + " choose · 0 don't know · Enter next"));
    }
    function answer(j) {
      if (answered || !session) return;
      answered = true;
      tick(session);
      const q = qs[k], ok = j >= 0 && q.choices[j].ok;
      stage.querySelectorAll(".choice").forEach((b, idx) => {
        b.disabled = true;
        b.classList.add(q.choices[idx].ok ? "right" : idx === j ? "wrong" : "dim");
      });
      const p = cardProgress(rec, q.c.id);
      p.test = p.test || { right: 0, wrong: 0 };
      p.seen++;
      p.lastStudied = now();
      if (ok) { score++; p.test.right++; }
      else { p.test.wrong++; p.mastery = 1; p.history.push(1); if (p.history.length > 20) p.history.shift(); missed.push(q); }
      session.questions = k + 1; session.correct = score;
      commit();
      const nb = stage.querySelector(".next-q");
      nb.hidden = false;
      nb.focus();
      stage.querySelector(".test-nav .quiet").hidden = true;
      if (ok) autoNext = setTimeout(nextQ, 800);
    }
    function nextQ() {
      clearTimeout(autoNext);
      if (!answered || !session) return;
      if (k < qs.length - 1) { k++; ask(); } else results();
    }
    function results() {
      tick(session);
      commit();
      const secs = session.seconds;
      session = null;
      sessionEnded(rec);
      const pct = Math.round(score / qs.length * 100);
      const missedIds = [...new Set(missed.map(q => q.c.id))];
      const list = el("ol", { class: "missed" }, missed.map(q => {
        const a = el("div", { class: "missed-q" }), b = el("div", { class: "missed-a" });
        setRich(a, q.prompt, deck);
        setRich(b, q.right, deck);
        return el("li", {}, a, b);
      }));
      stage.replaceChildren(el("section", { class: "panel summary" },
        el("h2", {}, "Test results"),
        el("p", { class: "big" }, score + " / " + qs.length + " (" + pct + "%)"),
        el("p", { class: "muted" }, "in " + clock(secs)),
        missed.length ? el("h3", { class: "small muted" }, "Missed (now marked Learning)") : el("p", {}, "No misses."),
        missed.length ? list : null,
        el("div", { class: "summary-actions" },
          missedIds.length ? el("button", { class: "btn primary", onclick: () => { S.state.pendingIds = missedIds; location.hash = "#/learn/" + encodeURIComponent(deck.id); } }, "Learn the " + plural(missedIds.length, "missed card")) : null,
          el("button", { class: "btn", onclick: begin }, "New test"),
          el("a", { class: "btn", href: "#/" }, "Back to decks"))));
      stage.querySelector(".summary-actions .btn").focus();
    }
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey || !session) return;
      if (e.target.closest("select, textarea, input")) return;
      if (!answered && /^[1-9]$/.test(e.key) && Number(e.key) <= qs[k].choices.length) answer(Number(e.key) - 1);
      else if (!answered && e.key === "0") answer(-1);
      else if (answered && (e.key === "Enter" || e.key === "ArrowRight")) { e.preventDefault(); nextQ(); }
    }
    document.addEventListener("keydown", onKey);
    S.state.cleanup = () => { document.removeEventListener("keydown", onKey); clearTimeout(autoNext); if (session) { tick(session); commit(); } };
    intro();
  }

  Object.assign(S, { viewTest });
})(window.Study);
