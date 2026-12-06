// =========================================================
// Screen 1, the deck list (#/): import (files, folders, paste, drop),
// examples, chatbot prompt, and per deck: modes, export, reset, remove, backup.
// =========================================================
(function (S) {
  "use strict";
  const { EXAMPLES, FORMAT, app, now, el, mount, txt, plural, ago, toast, store, deckIds, emptyProgress, load, save, removeDeck, IMAGE_EXT, storeImages, missingImages, tryImport, exportDeck, backupControl, masteryBar, tagsOf, select } = S;

  /* =========================================================
     Screen 1: deck list + import
     ========================================================= */
  let lastReport = [];
  function viewLibrary() {
    document.title = "Study";
    const ids = deckIds();
    const fileInput = el("input", { type: "file", accept: ".json,.tsv,.txt,application/json,text/plain,text/tab-separated-values,image/*", multiple: true, hidden: true,
      onchange: e => { importFiles([...e.target.files]); e.target.value = ""; } });
    const folderInput = el("input", { type: "file", webkitdirectory: true, multiple: true, hidden: true,
      onchange: e => { importFiles([...e.target.files]); e.target.value = ""; } });
    const paste = el("textarea", { rows: 7, spellcheck: "false", placeholder: "Paste a deck here: the JSON (or a chatbot reply containing it), or tab-separated lines" });
    mount(
      el("header", { class: "lib-head" },
        el("h1", {}, "Study"),
        el("p", { class: "muted" }, "Flashcards, learn, test and match from your own deck files. Decks and progress stay in this browser.")),
      store.ok ? null : el("p", { class: "note warn" }, "This browser is blocking storage (private window?), so progress will be lost when you close the tab. Use Export to keep it."),
      el("section", { class: "panel import" },
        el("div", { class: "import-row" },
          el("button", { class: "btn primary", onclick: () => fileInput.click() }, "Import files"),
          "webkitdirectory" in folderInput ? el("button", { class: "btn", onclick: () => folderInput.click() }, "Import a folder") : null,
          el("span", { class: "muted small" }, "or drop deck files (and their images) anywhere on this page"),
          fileInput, folderInput),
        el("details", { class: "paste" },
          el("summary", {}, "Paste text instead"),
          paste,
          el("button", { class: "btn", onclick: () => { if (paste.value.trim()) { showReport([tryImport(paste.value, "pasted text")]); paste.value = ""; } } }, "Import pasted text")),
        el("div", { class: "import-row small" },
          el("button", { class: "linkish", onclick: loadExamples }, "Load example decks"),
          el("span", { class: "sep" }, "·"),
          el("button", { class: "linkish", onclick: copyPrompt }, "Copy chatbot prompt"),
          el("span", { class: "sep" }, "·"),
          el("a", { href: "FORMAT.md", target: "_blank", rel: "noopener" }, "File format"))),
      el("div", { class: "report" }),
      ids.length
        ? el("section", { class: "decks", "aria-label": "Your decks" }, ids.map(id => deckRow(load(id))))
        : el("p", { class: "empty muted" }, "No decks yet. Import a deck file, paste one, or load the examples to try it out."),
      el("footer", { class: "lib-foot small muted" },
        S.persisted
          ? "Progress is saved in this browser, and the browser has agreed not to clear it on its own. Export or auto-save keeps a copy elsewhere."
          : "Progress is saved in this browser only. Safari clears a site's saved data after 7 days of browsing without visiting it, so turn on a backup below each deck or Export now and then."));
    renderReport();
    fetchPrompt().catch(() => {});
  }

  function deckRow(rec) {
    const id = encodeURIComponent(rec.deck.id);
    const p = rec.progress;
    const last = p.sessions.length ? p.sessions[p.sessions.length - 1].ended || p.sessions[p.sessions.length - 1].started : null;
    const tags = tagsOf(rec.deck);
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
    return el("article", { class: "deck panel", "data-id": rec.deck.id },
      el("div", { class: "deck-main" },
        el("h2", {}, el("a", { href: "#/cards/" + id }, rec.deck.title)),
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
        el("button", { class: "linkish", onclick: () => exportDeck(rec.deck.id), title: "Download this deck with your progress" }, "Export"),
        confirmBtn("Reset progress", "Click again to reset", () => { const r = load(rec.deck.id); r.progress = emptyProgress(); save(r); toast("Progress reset"); viewLibrary(); }),
        confirmBtn("Remove", "Click again to remove", () => { removeDeck(rec.deck.id); toast("Removed " + rec.deck.title); viewLibrary(); }),
        backupControl(rec)));
  }

  function showReport(lines) { lastReport = lines; viewLibrary(); }
  function renderReport() {
    const box = app.querySelector(".report");
    if (!box || !lastReport.length) return;
    box.append(el("div", { class: "panel report-box" },
      lastReport.map(r => el("div", { class: "report-item " + (r.ok ? "ok" : "bad") },
        el("p", {}, el("b", {}, r.ok ? "Imported" : "Not imported"), " ", r.name && r.name !== "pasted text" ? el("span", { class: "muted" }, r.name + ": ") : null, r.message),
        r.snippet ? el("pre", { class: "snippet" }, r.snippet) : null,
        (r.warnings || []).length ? el("ul", { class: "warnings" }, r.warnings.map(w => el("li", {}, w))) : null)),
      el("button", { class: "linkish small", onclick: () => { lastReport = []; box.replaceChildren(); } }, "Dismiss")));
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
    lastReport = lines;
    if (location.hash && location.hash !== "#/") location.hash = "#/";   // the deck list shows the report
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
        const r = tryImport(await res.text(), path.split("/").pop(), new URL(path, location.href).href);
        lines.push(r);
        if (r.ok) ids.push(r.id);
      } catch (e) {
        lines.push({ ok: false, name: path, message: "Couldn't load it (" + e.message + "). Open this page through the local server or the live site, not as a file." });
      }
    }
    showReport(lines);
  }
  // The prompt lives in FORMAT.md; it's fetched when the deck list opens, so the
  // click can copy straight away (Safari only allows copying right after a click).
  let promptText = null;
  function fetchPrompt() {
    if (promptText) return Promise.resolve(promptText);
    return fetch("FORMAT.md", { cache: "no-store" }).then(r => (r.ok ? r.text() : Promise.reject(new Error("HTTP " + r.status)))).then(md => {
      const block = /<!-- prompt:start -->\s*````?[a-z]*\n([\s\S]*?)\n````?\s*<!-- prompt:end -->/.exec(md);
      promptText = (block ? block[1] : md).trim() + "\n\n";
      return promptText;
    });
  }
  function copyPrompt() {
    const fail = () => toast("Couldn't copy; open File format and copy the prompt at the bottom");
    const done = () => toast("Prompt copied: paste it into a chatbot, then add your notes");
    if (!navigator.clipboard) return fail();
    if (promptText) navigator.clipboard.writeText(promptText).then(done, fail);
    else fetchPrompt().then(t => navigator.clipboard.writeText(t)).then(done, fail);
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

  Object.assign(S, { viewLibrary, deckRow, showReport, renderReport, readText, isImageFile, isDeckFile, importFiles, droppedFiles, loadExamples, fetchPrompt, copyPrompt, overlay, hasFiles });
})(window.Study);
