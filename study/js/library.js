// =========================================================
// Screen 1, the Decks page (#/). Top: title, import buttons, paste panel,
// and a side card ("Get started" before you have decks, "At a glance" after).
// Below: one card per deck with its four modes, export, reset, remove and
// backup. Import results appear as small notices in the corner (shell.js).
// =========================================================
(function (S) {
  "use strict";
  const { EXAMPLES, el, mount, plural, ago, toast, notify, store, deckIds, emptyProgress, load, save, removeDeck, IMAGE_EXT, storeImages, missingImages, tryImport, exportDeck, backupControl, masteryBar, counts, tagsOf } = S;

  const UPLOAD = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 12.5V3M6.2 6.8 10 3l3.8 3.8"/><path d="M3 12.5v3A1.5 1.5 0 0 0 4.5 17h11a1.5 1.5 0 0 0 1.5-1.5v-3"/></svg>';
  let firstRender = true;                            // the intro animation plays once per visit, not on every refresh
  let pasteOpen = false;
  const sep = () => el("span", { class: "sep", "aria-hidden": "true" }, "·");

  function viewLibrary() {
    document.title = "QuizDeck";
    const recs = deckIds().map(load).filter(Boolean);
    const intro = firstRender && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    firstRender = false;
    const fileInput = el("input", { type: "file", accept: ".json,.tsv,.txt,application/json,text/plain,text/tab-separated-values,image/*", multiple: true, hidden: true,
      onchange: e => { importFiles([...e.target.files]); e.target.value = ""; } });
    const folderInput = el("input", { type: "file", webkitdirectory: true, multiple: true, hidden: true,
      onchange: e => { importFiles([...e.target.files]); e.target.value = ""; } });

    // Paste panel: slides open under the buttons
    const paste = el("textarea", { id: "paste-box", rows: 7, spellcheck: "false", placeholder: "Paste the chatbot's whole reply, deck JSON, or tab-separated lines" });
    const pastePanel = el("div", { class: "paste-panel" + (pasteOpen ? " open" : ""), id: "paste-panel" },
      el("div", { class: "paste-inner" },
        paste,
        el("div", { class: "paste-actions" },
          el("button", { class: "btn primary", onclick: () => {
            if (!paste.value.trim()) { paste.focus(); return; }
            reportImport([tryImport(paste.value, "pasted text")]);
            pasteOpen = false;
            viewLibrary();
          } }, "Import pasted text"),
          el("button", { class: "btn quiet", onclick: () => setPaste(false) }, "Cancel"))));
    const pasteBtn = el("button", { class: "btn", "aria-expanded": String(pasteOpen), "aria-controls": "paste-panel", onclick: () => setPaste(!pasteOpen) }, "Paste a deck");
    function setPaste(open) {
      pasteOpen = open;
      pastePanel.classList.toggle("open", open);
      pasteBtn.setAttribute("aria-expanded", String(open));
      if (open) setTimeout(() => paste.focus(), 180);
    }

    mount(
      el("section", { class: "hero" + (intro ? " intro" : "") },
        el("div", { class: "hero-main" },
          el("p", { class: "eyebrow" }, "Your notes, four ways to study"),
          el("h1", { class: "hero-title" }, "QuizDeck"),
          el("p", { class: "hero-lede" }, "Turn course notes into a deck with any chatbot, import it here, and study it with flashcards, learn, test and match. Your decks and progress stay in this browser."),
          el("div", { class: "hero-actions" },
            el("button", { class: "btn primary big", onclick: () => fileInput.click() }, el("span", { class: "btn-icon", html: UPLOAD }), "Import a deck"),
            pasteBtn,
            "webkitdirectory" in folderInput ? el("button", { class: "btn quiet", onclick: () => folderInput.click() }, "Import a folder") : null,
            fileInput, folderInput),
          pastePanel,
          el("p", { class: "hero-links small" },
            el("button", { class: "linkish", "data-copy-prompt": "" }, "Copy chatbot prompt"), sep(),
            el("button", { class: "linkish", onclick: loadExamples }, "Load example decks"), sep(),
            el("a", { href: "guide.html" }, "How it works"),
            el("span", { class: "muted drop-hint" }, "You can also drop files anywhere on this page."))),
        recs.length ? glance(recs) : startCard(loadExamples)),
      store.ok ? null : el("p", { class: "note warn" }, "This browser is blocking storage (private window?), so progress will be lost when you close the tab. Use Export to keep it."),
      el("section", { class: "decks-sec" + (intro ? " intro" : ""), "aria-labelledby": "decks-h" },
        el("div", { class: "sec-head" },
          el("h2", { id: "decks-h" }, "Your decks"),
          recs.length ? el("span", { class: "count" }, String(recs.length)) : null),
        recs.length
          ? el("div", { class: "decks" }, recs.map((r, i) => deckRow(r, i)))
          : el("button", { class: "dropzone", onclick: () => fileInput.click() },
              el("span", { class: "dz-icon", html: UPLOAD }),
              el("b", {}, "Drop a deck file here"),
              el("span", { class: "muted small" }, "or click to choose one (.json or .tsv, plus any images)"))),
      el("p", { class: "storage-note small muted" },
        S.persisted
          ? "Progress is saved in this browser, which has agreed not to clear it on its own. "
          : "Progress is saved in this browser only, and Safari clears it after 7 days without a visit. ",
        el("a", { href: "guide.html#backups" }, "Keep it safe")));
  }

  /* ---------- Side card before any decks: three steps ---------- */
  function startCard(loadExamples) {
    const step = (n, title, text, extra) => el("li", { class: "step", style: "--i:" + n },
      el("span", { class: "step-n" }, String(n)),
      el("div", { class: "step-body" }, el("p", { class: "step-title" }, title), el("p", { class: "small muted" }, text), extra || null));
    return el("aside", { class: "side-card start", "aria-label": "Get started" },
      el("p", { class: "side-eyebrow" }, "Get started"),
      el("ol", { class: "steps" },
        step(1, "Make a deck", "Copy the prompt, paste it into a chatbot with your notes, and save the reply as a .json file.",
          el("button", { class: "btn small-btn", "data-copy-prompt": "" }, "Copy chatbot prompt")),
        step(2, "Import it", "Click Import a deck, or drop the file on this page. Anything worth knowing shows up as a small notice."),
        step(3, "Study", "Open it in Flashcards, Learn, Test or Match, and rate cards as you go.")),
      el("p", { class: "side-foot small" },
        el("button", { class: "linkish", onclick: loadExamples }, "Try the example decks"), sep(),
        el("a", { href: "guide.html" }, "Read the guide")));
  }

  /* ---------- Side card once you have decks: progress + where to pick up ---------- */
  function glance(recs) {
    let cards = 0, mastered = 0, last = null, pick = null, best = -1;
    recs.forEach(r => {
      const c = counts(r);
      cards += r.deck.cards.length;
      mastered += c[3];
      const s = r.progress.sessions, t = s.length ? s[s.length - 1].ended || s[s.length - 1].started : null;
      if (t && (!last || t > last)) last = t;
      const left = r.deck.cards.length - c[3];
      const score = left > 0 ? (t ? Date.parse(t) : 1) : -1;   // most recently studied deck that still has cards to master
      if (score > best) { best = score; pick = { r, left }; }
    });
    const pct = cards ? Math.round(mastered / cards * 100) : 0;
    const circ = 2 * Math.PI * 22;
    const stat = (v, label) => el("div", { class: "stat" }, el("b", {}, v), el("span", {}, label));
    return el("aside", { class: "side-card glance", "aria-label": "At a glance" },
      el("p", { class: "side-eyebrow" }, "At a glance"),
      el("div", { class: "ring-row" },
        el("div", { class: "ring", html: '<svg viewBox="0 0 56 56" width="64" height="64" aria-hidden="true"><circle cx="28" cy="28" r="22" class="ring-bg"/>' +
          '<circle cx="28" cy="28" r="22" class="ring-fg" style="--len:' + circ.toFixed(1) + ";--off:" + (circ * (1 - pct / 100)).toFixed(1) + '"/></svg>' }),
        el("div", {}, el("p", { class: "ring-label" }, pct + "% mastered"), el("p", { class: "small muted" }, mastered + " of " + plural(cards, "card")))),
      el("div", { class: "stats" },
        stat(String(recs.length), recs.length === 1 ? "deck" : "decks"),
        stat(String(cards), "cards"),
        stat(last ? ago(last) : "not yet", "last studied")),
      pick && best > -1
        ? el("a", { class: "btn primary resume", href: "#/learn/" + encodeURIComponent(pick.r.deck.id) },
            el("span", {}, "Continue learning →"),
            el("small", {}, pick.r.deck.title + " · " + plural(pick.left, "card") + " to master"))
        : el("p", { class: "small muted" }, "Every card is mastered. A quick test will tell you if it sticks."));
  }

  /* ---------- One deck ---------- */
  function deckRow(rec, i) {
    const id = encodeURIComponent(rec.deck.id);
    const p = rec.progress;
    const last = p.sessions.length ? p.sessions[p.sessions.length - 1].ended || p.sessions[p.sessions.length - 1].started : null;
    const tags = tagsOf(rec.deck);
    const c = counts(rec);
    const pct = rec.deck.cards.length ? Math.round(c[3] / rec.deck.cards.length * 100) : 0;
    const meta = [plural(rec.deck.cards.length, "card"), tags.length ? plural(tags.length, "topic") : null,
      last ? "studied " + ago(last) : "not studied yet", p.bestMatch ? "best match " + p.bestMatch.toFixed(1) + " s" : null].filter(Boolean).join(" · ");
    const confirmBtn = (label, ask, action) => {
      const b = el("button", { class: "linkish", onclick: () => {
        if (b.dataset.armed) { action(); return; }
        b.dataset.armed = "1"; b.textContent = ask; b.classList.add("danger");
        setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = label; b.classList.remove("danger"); } }, 3500);
      } }, label);
      return b;
    };
    const missingNote = el("p", { class: "small warn-text", hidden: true });
    missingImages(rec.deck).then(miss => {
      if (!miss.length) return;
      missingNote.textContent = plural(miss.length, "image is", "images are") + " missing: " + miss.slice(0, 4).join(", ") + (miss.length > 4 ? "…" : "") + ". Drop the image files on this page to add them.";
      missingNote.hidden = false;
    });
    return el("article", { class: "deck panel", "data-id": rec.deck.id, style: "--i:" + (i || 0) },
      el("div", { class: "deck-main" },
        el("div", { class: "deck-titlerow" },
          el("h3", {}, el("a", { href: "#/deck/" + id, title: "See, search and edit the cards" }, rec.deck.title), rec.example ? el("span", { class: "tag-example" }, "Example") : null),
          el("span", { class: "pct" + (pct === 100 ? " full" : ""), title: pct + "% of cards mastered" }, pct + "%")),
        rec.deck.description ? el("p", { class: "muted" }, rec.deck.description) : null,
        el("p", { class: "meta small" }, meta),
        masteryBar(rec),
        missingNote),
      el("div", { class: "deck-actions" },
        el("a", { class: "btn primary", href: "#/cards/" + id }, "Flashcards"),
        el("a", { class: "btn", href: "#/learn/" + id }, "Learn"),
        el("a", { class: "btn", href: "#/test/" + id }, "Test"),
        el("a", { class: "btn", href: "#/match/" + id }, "Match")),
      el("div", { class: "deck-foot small" },
        el("a", { class: "linkish", href: "#/deck/" + id }, "See & edit cards"),
        el("button", { class: "linkish", onclick: () => exportDeck(rec.deck.id), title: "Download this deck with your progress" }, "Export"),
        confirmBtn("Reset progress", "Click again to reset", () => { const r = load(rec.deck.id); r.progress = emptyProgress(); save(r); toast("Progress reset"); viewLibrary(); }),
        confirmBtn("Remove", "Click again to remove", () => { removeDeck(rec.deck.id); toast("Removed " + rec.deck.title); viewLibrary(); }),
        rec.example ? el("span", { class: "example-note" }, "Example deck: not saved, gone when you close this tab") : backupControl(rec)));
  }

  /* ---------- Import results: small notices instead of a block on the page ---------- */
  function reportImport(lines) {
    if (lines.length > 3) {                          // many files: one summary notice
      const bad = lines.filter(r => !r.ok).length;
      const notes = lines.reduce((n, r) => n + ((r.warnings || []).length), 0);
      notify({
        kind: bad ? "error" : notes ? "warn" : "ok",
        title: "Imported " + plural(lines.length - bad, "item") + (bad ? ", " + bad + " failed" : ""),
        details: lines.map(r => (r.ok ? "" : "Failed: ") + (r.name ? r.name + ": " : "") + r.message + ((r.warnings || []).length ? " (" + plural(r.warnings.length, "note") + ")" : "")),
      });
      return;
    }
    lines.forEach(r => notify({
      kind: !r.ok ? "error" : (r.warnings || []).length ? "warn" : "ok",
      title: r.ok ? r.message : "Couldn't import " + (r.name && r.name !== "pasted text" ? r.name : "the pasted text"),
      text: r.ok ? (r.name && r.name !== "pasted text" ? r.name : "") : r.message,
      details: r.warnings,
      snippet: r.snippet,
    }));
  }

  function readText(file) {
    return new Promise(ok => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => ok(null);
      r.readAsText(file);
    });
  }
  const isImageFile = f => IMAGE_EXT.test(f.name) || /^image\//.test(f.type || "");
  const isDeckFile = f => /\.(json|tsv|txt)$/i.test(f.name);
  async function importFiles(all) {
    if (S.state.cleanup) { const c = S.state.cleanup; S.state.cleanup = null; c(); }   // save the open session before decks change
    const files = all.filter(f => !/^\./.test(f.name));       // skip .DS_Store and other hidden files
    const decks = files.filter(f => !isImageFile(f) && (isDeckFile(f) || files.length === 1));
    const images = files.filter(isImageFile);
    const skipped = files.length - decks.length - images.length;
    const lines = [], newIds = [];
    for (const f of decks) {
      if (f.size > 5 * 1024 * 1024) { lines.push({ ok: false, name: f.name, message: "File is over 5 MB; is it really a deck?" }); continue; }
      const text = await readText(f);
      const r = text == null ? { ok: false, name: f.name, message: "Couldn't read the file." } : tryImport(text, f.name);
      if (r.ok) newIds.push(r.id);
      lines.push(r);
    }
    if (images.length) lines.push(await storeImages(images, newIds.length ? newIds : deckIds()));
    for (const r of lines) {
      if (!r.ok || !r.id) continue;
      const miss = await missingImages(load(r.id).deck);
      if (miss.length) r.warnings.push(plural(miss.length, "image", "images") + " not imported yet: " + miss.slice(0, 6).join(", ") + (miss.length > 6 ? "…" : "") + ". Import them with the deck (select them together, or import the folder), or drop them on the page later.");
    }
    if (skipped > 0) lines.push({ ok: true, name: "", message: "Skipped " + plural(skipped, "file") + " that " + (skipped === 1 ? "isn't" : "aren't") + " a deck (.json, .tsv, .txt) or an image." });
    reportImport(lines);
    if (location.hash && location.hash !== "#/") location.hash = "#/";   // back to the deck list
    else viewLibrary();
  }
  // Files dropped on the page, including whole folders.
  async function droppedFiles(dt) {
    const entries = [...(dt.items || [])].map(it => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null)).filter(Boolean);
    if (!entries.length) return [...dt.files];
    const out = [];
    async function walk(entry, path) {
      if (entry.isFile) {
        const f = await new Promise((ok, bad) => entry.file(ok, bad));
        f.relPath = path + f.name;
        out.push(f);
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        for (;;) {
          const batch = await new Promise((ok, bad) => reader.readEntries(ok, bad));
          if (!batch.length) break;
          for (const e of batch) await walk(e, path + entry.name + "/");
        }
      }
    }
    for (const e of entries) await walk(e, "");
    return out;
  }
  async function loadExamples() {
    const lines = [], ids = [];
    for (const path of EXAMPLES) {
      try {
        const res = await fetch(path, { cache: "no-store" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const r = tryImport(await res.text(), path.split("/").pop(), new URL(path, location.href).href, true);   // examples: this tab only
        lines.push(r);
        if (r.ok) ids.push(r.id);
      } catch (e) {
        lines.push({ ok: false, name: path, message: "Couldn't load it (" + e.message + "). Open this page through the local server or the live site, not as a file." });
      }
    }
    reportImport(lines);
    viewLibrary();
  }
  // Drop files anywhere
  let dragDepth = 0;
  const overlay = document.querySelector(".drop-overlay");
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  addEventListener("dragenter", e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; overlay.hidden = false; });
  addEventListener("dragover", e => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener("dragleave", e => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) overlay.hidden = true; });
  addEventListener("drop", e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; overlay.hidden = true;
    droppedFiles(e.dataTransfer).then(importFiles).catch(() => importFiles([...e.dataTransfer.files]));
  });

  Object.assign(S, { viewLibrary, deckRow, reportImport, readText, isImageFile, isDeckFile, importFiles, droppedFiles, loadExamples });
})(window.Study);
