// =========================================================
// The deck page (#/deck/<id>), opened from a deck's title: every card in
// one list, with search, topic and mastery filters, and buttons to edit,
// add and delete cards (edit.js). Deleted cards wait at the bottom with
// their reason, ready to restore. "Study these" starts flashcards or learn
// on just the cards the search found.
// =========================================================
(function (S) {
  "use strict";
  const { LEVELS, el, mount, plural, ago, toast, load, save, mastery, setRich, counts, masteryBar, tagsOf, SHOW, screenHead, notFound,
    cardForm, deleteForm, restoreCard, forgetDeleted, ensureEdits } = S;

  // Search ignores case and accents; every word you type has to appear somewhere on the card.
  const fold = s => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const words = q => fold(q).split(/\s+/).filter(Boolean);
  const haystack = c => fold([c.front, c.back, c.hint || "", (c.tags || []).join(" ")].join("\n"));

  // Wrap matches in <mark>, in plain text only (never inside math or code).
  function highlight(node, ws) {
    if (!ws.length) return;
    const re = new RegExp("(" + ws.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "gi");
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
      acceptNode: t => (t.parentElement.closest(".katex, code, mark") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const texts = [];
    while (walker.nextNode()) texts.push(walker.currentNode);
    texts.forEach(t => {
      const s = t.nodeValue, f = fold(s);
      if (f.length !== s.length) return;               // accents changed the length: skip rather than misplace marks
      re.lastIndex = 0;
      let m, last = 0, frag = null;
      while ((m = re.exec(f))) {
        frag = frag || document.createDocumentFragment();
        frag.append(s.slice(last, m.index), el("mark", {}, s.slice(m.index, m.index + m[0].length)));
        last = m.index + m[0].length;
      }
      if (frag) { frag.append(s.slice(last)); t.replaceWith(frag); }
    });
  }

  function viewDeck(deckId) {
    const rec = load(deckId);
    if (!rec) return notFound(deckId);
    ensureEdits(rec);
    const deck = rec.deck;
    document.title = deck.title + " · Cards · QuizDeck";
    const st = S.state.deckView && S.state.deckView.id === deck.id ? S.state.deckView : { id: deck.id, q: "", tag: "", show: "all" };
    S.state.deckView = st;                           // search and filters survive a trip to a study mode and back
    let editing = null;                              // id of the card being edited ("new" for the add form)
    const id = encodeURIComponent(deck.id);

    /* ---------- Top: description, numbers, mastery ---------- */
    const head = el("section", { class: "deck-over panel" });
    function drawHead() {
      const tags = tagsOf(deck), c = counts(rec);
      const s = rec.progress.sessions, last = s.length ? s[s.length - 1].ended || s[s.length - 1].started : null;
      head.replaceChildren(...[
        el("div", { class: "over-main" },
          deck.description ? el("p", { class: "muted" }, deck.description) : null,
          el("p", { class: "meta small" }, [plural(deck.cards.length, "card"), tags.length ? plural(tags.length, "topic") : null,
            c[3] + " mastered", last ? "studied " + ago(last) : "not studied yet",
            rec.removed.length ? plural(rec.removed.length, "deleted card") : null].filter(Boolean).join(" · ")),
          masteryBar(rec)),
        rec.example ? el("p", { class: "small muted over-note" }, "Example deck: changes last until you close this tab.") : null].filter(Boolean));
    }

    /* ---------- Search and filters ---------- */
    const search = el("input", { type: "search", id: "deck-search", placeholder: "Search fronts, backs, hints and topics", autocomplete: "off", spellcheck: "false" });
    search.value = st.q;
    let timer = 0;
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { st.q = search.value; drawList(); }, 120); });
    search.addEventListener("keydown", e => { if (e.key === "Escape" && search.value) { e.preventDefault(); search.value = ""; st.q = ""; drawList(); } });
    const tagSel = el("select", { id: "deck-topic", onchange: e => { st.tag = e.target.value; drawList(); } });
    const showSel = el("select", { id: "deck-show", onchange: e => { st.show = e.target.value; drawList(); } }, SHOW.map(([v, t]) => el("option", { value: v }, t)));
    showSel.value = st.show;
    function fillTags() {
      const tags = tagsOf(deck);
      tagSel.replaceChildren(el("option", { value: "" }, "All topics"), ...tags.map(t => el("option", { value: t.tag }, t.tag + " (" + t.n + ")")));
      if (st.tag && !tags.some(t => t.tag === st.tag)) st.tag = "";
      tagSel.value = st.tag;
      tagSel.parentElement && (tagSel.parentElement.hidden = !tags.length);
    }
    const addBtn = el("button", { class: "btn primary", type: "button", onclick: () => { editing = "new"; drawList(); } }, "+ Add card");
    const tools = el("div", { class: "deck-tools" },
      el("label", { class: "search-field", for: "deck-search" }, el("span", { class: "sr-only" }, "Search cards"),
        el("span", { class: "search-icon", "aria-hidden": "true" }, "⌕"), search),
      el("label", { class: "field" }, el("span", {}, "Topic"), tagSel),
      el("label", { class: "field" }, el("span", {}, "Cards"), showSel),
      addBtn);

    /* ---------- The list ---------- */
    const status = el("p", { class: "list-status small muted", role: "status", "aria-live": "polite" });
    const studyRow = el("div", { class: "study-these", hidden: true });
    const list = el("ol", { class: "term-list" });
    const trash = el("section", { class: "trash", "aria-labelledby": "trash-h" });

    function matches() {
      const ws = words(st.q);
      return deck.cards.filter(c => {
        if (st.tag && !(c.tags || []).includes(st.tag)) return false;
        const m = mastery(rec, c.id);
        if (st.show === "notmastered" && m >= 3) return false;
        if (st.show === "learning" && m !== 1) return false;
        if (st.show === "new" && m !== 0) return false;
        if (ws.length) { const h = haystack(c); return ws.every(w => h.includes(w)); }
        return true;
      });
    }

    function termItem(c, ws) {
      const m = mastery(rec, c.id);
      const front = el("div", { class: "term-front" }), back = el("div", { class: "term-back" });
      Promise.all([setRich(front, c.front, deck), setRich(back, c.back, deck)]).then(() => { highlight(front, ws); highlight(back, ws); });
      const hint = c.hint ? el("p", { class: "term-hint small" }, el("span", { class: "muted" }, "Hint: "), el("span", {})) : null;
      if (hint) setRich(hint.lastChild, c.hint, deck).then(() => highlight(hint.lastChild, ws));
      const short = c.front.replace(/\s+/g, " ").slice(0, 60);
      const li = el("li", { class: "term", "data-id": c.id },
        el("div", { class: "term-texts" }, front, back),
        el("div", { class: "term-meta" },
          el("span", { class: "mlabel m" + m }, m ? LEVELS[m - 1].name : "New"),
          (c.tags || []).map(t => el("span", { class: "chip static" }, t)),
          rec.edited[c.id] ? el("span", { class: "edited-mark small", title: rec.edited[c.id].base === null ? "You added this card on the page" : "You edited this card on the page" }, rec.edited[c.id].base === null ? "added here" : "edited") : null,
          el("span", { class: "term-actions" },
            el("button", { class: "linkish", type: "button", "aria-label": "Edit card: " + short, onclick: () => { editing = c.id; drawList(); } }, "Edit"),
            el("button", { class: "linkish danger-link", type: "button", "aria-label": "Delete card: " + short, onclick: () => askDelete(li, c) }, "Delete"))),
        hint);
      return li;
    }

    function formItem(c) {
      const li = el("li", { class: "term editing", "data-id": c ? c.id : "new" });
      const form = cardForm(rec, c, {
        defaults: { tags: st.tag ? [st.tag] : [] },        // adding while a topic is picked: start with that topic
        onSave: saved => {
          editing = null;
          toast(c ? "Card saved" : "Card added");
          drawHead(); fillTags(); drawList();
          const row = list.querySelector('[data-id="' + CSS.escape(saved.id) + '"]');
          if (row) { row.classList.add("flash-in"); row.querySelector(".term-actions .linkish").focus({ preventScroll: false }); row.scrollIntoView({ block: "nearest" }); }
          else status.textContent = (c ? "Saved" : "Added") + ". The card doesn't match the current search or filters, so it isn't listed.";
        },
        onCancel: () => {
          const was = editing;
          editing = null; drawList();
          const row = was !== "new" && list.querySelector('[data-id="' + CSS.escape(was) + '"] .term-actions .linkish');
          (row || addBtn).focus();
        },
        onDelete: c ? () => askDelete(li, c) : null,
      });
      li.append(form);
      requestAnimationFrame(() => form.focusFirst());
      return li;
    }

    function askDelete(li, c) {
      editing = null;
      const form = deleteForm(rec, c, {
        onDone: entry => {
          toast('Deleted "' + c.front.slice(0, 40) + '"' + (entry.reason ? " (" + entry.reason + ")" : ""));
          drawHead(); fillTags(); drawList(); drawTrash();
          (list.querySelector(".term-actions .linkish") || addBtn).focus();
        },
        onCancel: () => { drawList(); const b = list.querySelector('[data-id="' + CSS.escape(c.id) + '"] .danger-link'); if (b) b.focus(); },
      });
      li.replaceChildren(form);
      li.classList.add("editing");
      form.focusFirst();
    }

    function drawList() {
      const ws = words(st.q);
      const found = matches();
      const filtering = ws.length || st.tag || st.show !== "all";
      status.textContent = filtering
        ? (found.length ? "Showing " + found.length + " of " + plural(deck.cards.length, "card") : "No cards match" + (ws.length ? ' "' + st.q.trim() + '"' : "") + ".")
        : plural(deck.cards.length, "card");
      const items = [];
      if (editing === "new") items.push(formItem(null));
      found.forEach(c => items.push(c.id === editing ? formItem(c) : termItem(c, ws)));
      list.replaceChildren(...items);
      list.hidden = !items.length;
      // Study just these cards
      studyRow.hidden = !filtering || !found.length;
      if (!studyRow.hidden) {
        const ids = found.map(c => c.id);
        const go = mode => () => { S.state.pendingIds = ids; location.hash = "#/" + mode + "/" + id; };
        studyRow.replaceChildren(el("span", { class: "small muted" }, "Study these " + plural(found.length, "card") + ":"),
          el("button", { class: "btn small-btn", type: "button", onclick: go("cards") }, "Flashcards"),
          el("button", { class: "btn small-btn", type: "button", onclick: go("learn") }, "Learn"));
      }
      if (!deck.cards.length && editing !== "new") status.textContent = "This deck has no cards left. Add one, or restore a deleted card below.";
    }

    function drawTrash() {
      if (!rec.removed.length) { trash.replaceChildren(); trash.hidden = true; return; }
      trash.hidden = false;
      const open = trash.querySelector("details") ? trash.querySelector("details").open : false;
      const det = el("details", { open },
        el("summary", {}, el("h2", { id: "trash-h" }, "Deleted cards"), el("span", { class: "count" }, String(rec.removed.length))),
        el("p", { class: "small muted" }, "Restore puts a card back with its progress. Deleted cards are listed in exported deck files, so a re-import or a chatbot update doesn't bring them back."),
        el("ul", { class: "trash-list" }, rec.removed.map(r => {
          const f = el("div", { class: "term-front" });
          setRich(f, r.card.front, deck);
          return el("li", {},
            el("div", {}, f,
              el("p", { class: "small muted" }, (r.reason ? "Reason: " + r.reason : "No reason given") + (r.at ? " · deleted " + ago(r.at) : ""))),
            el("span", { class: "term-actions" },
              el("button", { class: "linkish", type: "button", onclick: () => {
                restoreCard(rec, r.card.id);
                toast("Restored");
                drawHead(); fillTags(); drawList(); drawTrash();
              } }, "Restore"),
              confirmLink("Delete forever", "Click again: gone for good", () => { forgetDeleted(rec, r.card.id); drawHead(); drawTrash(); })));
        })));
      trash.replaceChildren(det);
    }
    const confirmLink = (label, ask, action) => {
      const b = el("button", { class: "linkish muted-link", type: "button", onclick: () => {
        if (b.dataset.armed) { action(); return; }
        b.dataset.armed = "1"; b.textContent = ask; b.classList.add("danger-link");
        setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = label; b.classList.remove("danger-link"); } }, 3500);
      } }, label);
      return b;
    };

    mount(screenHead(rec, "deck"), head, tools, el("div", { class: "list-head" }, status, studyRow), list, trash);
    drawHead(); fillTags(); drawList(); drawTrash();

    // "/" jumps to the search box, like many sites
    function onKey(e) {
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.target.closest("input, textarea, select, [contenteditable]")) { e.preventDefault(); search.focus(); search.select(); }
    }
    document.addEventListener("keydown", onKey);
    S.state.cleanup = () => { document.removeEventListener("keydown", onKey); clearTimeout(timer); };
    if (st.q) requestAnimationFrame(() => search.focus());
  }

  Object.assign(S, { viewDeck, foldText: fold });
})(window.Study);
