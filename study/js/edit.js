// =========================================================
// Changing cards on the page: edit, add, delete (with an optional reason)
// and restore. Used by the deck page (deck.js) and by flashcards/learn
// (the "Edit" button and the E key open the same form in a dialog).
//
// What is remembered so a later import doesn't undo your changes:
//   rec.edited[cardId] = { at, base }   base: fingerprint of the card before your
//                                        first edit (null for a card you added here)
//   rec.removed = [{ card, reason, at, progress, pos }]   your deleted cards
// decks.js uses both when you import a new version of the deck, and exports the
// deleted cards as the file's "removed" list.
// =========================================================
(function (S) {
  "use strict";
  const { now, el, hash, plural, save, toast, setRich, tagsOf } = S;

  const LIMITS = { front: 2000, back: 2000, hint: 300, tags: 10, tag: 40 };   // same limits as FORMAT.md
  const REASONS = ["Wrong or inaccurate", "Duplicate", "Not on the exam", "Too easy"];

  // Fingerprint of what a card says (not its progress), to tell whether it changed.
  const cardHash = c => hash(JSON.stringify([c.front, c.back, c.hint || "", (c.tags || []).join("\u0001")]));
  function ensure(rec) {
    if (!Array.isArray(rec.removed)) rec.removed = [];
    if (!rec.edited || typeof rec.edited !== "object") rec.edited = {};
    return rec;
  }
  const cleanTags = list => [...new Set(list.map(t => String(t).trim().slice(0, LIMITS.tag)).filter(Boolean))].slice(0, LIMITS.tags);
  function setFields(card, f) {
    card.front = f.front;
    card.back = f.back;
    if (f.hint) card.hint = f.hint; else delete card.hint;
    const tags = cleanTags(f.tags || []);
    if (tags.length) card.tags = tags; else delete card.tags;
  }

  /* ---------- Changes to the deck ---------- */
  function updateCard(rec, id, fields) {
    ensure(rec);
    const card = rec.deck.cards.find(c => c.id === id);
    if (!card) return null;
    if (!rec.edited[id]) rec.edited[id] = { base: cardHash(card) };
    setFields(card, fields);
    rec.edited[id].at = now();
    if (rec.edited[id].base && cardHash(card) === rec.edited[id].base) delete rec.edited[id];   // changed back to the original
    save(rec);
    return card;
  }
  function addCard(rec, fields, at) {
    ensure(rec);
    const used = new Set(rec.deck.cards.map(c => c.id).concat(rec.removed.map(r => r.card.id)));
    let id;
    do { id = "my-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); } while (used.has(id));
    const card = { id };
    setFields(card, fields);
    rec.deck.cards.splice(at == null ? rec.deck.cards.length : at, 0, card);
    rec.edited[id] = { base: null, at: now() };
    save(rec);
    return card;
  }
  function deleteCard(rec, id, reason) {
    ensure(rec);
    const pos = rec.deck.cards.findIndex(c => c.id === id);
    if (pos < 0) return null;
    const card = rec.deck.cards.splice(pos, 1)[0];
    const entry = { card, reason: String(reason || "").trim().slice(0, 200), at: now(), progress: rec.progress.cards[id] || null, pos };
    if (rec.edited[id]) entry.edited = rec.edited[id];
    delete rec.progress.cards[id];
    delete rec.edited[id];
    rec.removed.unshift(entry);
    save(rec);
    return entry;
  }
  function restoreCard(rec, id) {
    ensure(rec);
    const k = rec.removed.findIndex(r => r.card.id === id);
    if (k < 0) return null;
    const r = rec.removed.splice(k, 1)[0];
    if (rec.deck.cards.some(c => c.id === id)) { save(rec); return null; }   // already back (re-imported)
    const at = Number.isInteger(r.pos) ? Math.min(r.pos, rec.deck.cards.length) : rec.deck.cards.length;
    rec.deck.cards.splice(at, 0, r.card);
    if (r.progress) rec.progress.cards[id] = r.progress;
    if (r.edited) rec.edited[id] = r.edited;
    save(rec);
    return r.card;
  }
  function forgetDeleted(rec, id) {
    ensure(rec);
    rec.removed = rec.removed.filter(r => r.card.id !== id);
    save(rec);
  }

  /* ---------- The form (deck page inline, or inside a dialog) ----------
     cardForm(rec, card or null, { onSave(card), onCancel(), onDelete() }) */
  function autoGrow(t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight + 2, 360) + "px"; }
  let formCount = 0;
  function cardForm(rec, card, opts) {
    opts = opts || {};
    const n = ++formCount;
    const field = (label, input, note) => el("label", { class: "cf-field" }, el("span", { class: "cf-label" }, label, note ? el("small", {}, note) : null), input);
    const area = (name, value, rows, max) => {
      const t = el("textarea", { name, rows, maxlength: max, spellcheck: "true", oninput: e => { autoGrow(e.target); preview(); } });
      t.value = value || "";
      return t;
    };
    const front = area("front", card && card.front, 2, LIMITS.front);
    const back = area("back", card && card.back, 3, LIMITS.back);
    const hint = el("input", { name: "hint", type: "text", maxlength: LIMITS.hint, oninput: () => preview() });
    hint.value = (card && card.hint) || "";
    const listId = "cf-topics-" + n;
    const tags = el("input", { name: "tags", type: "text", list: listId, autocomplete: "off", placeholder: "Unit 4, Amplifiers" });
    tags.value = ((card && card.tags) || (opts.defaults && opts.defaults.tags) || []).join(", ");
    const known = tagsOf(rec.deck).map(t => t.tag);
    const datalist = el("datalist", { id: listId }, known.map(t => el("option", { value: t })));
    const err = el("p", { class: "cf-error", role: "alert", hidden: true });
    const pvFront = el("div", { class: "cf-pv-body" }), pvBack = el("div", { class: "cf-pv-body" });
    const pv = el("div", { class: "cf-preview", "aria-hidden": "true" },
      el("div", { class: "cf-pv" }, el("span", { class: "cf-pv-label" }, "Front"), pvFront),
      el("div", { class: "cf-pv" }, el("span", { class: "cf-pv-label" }, "Back"), pvBack));
    let timer = 0;
    function preview() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setRich(pvFront, front.value.trim() || " ", rec.deck);
        setRich(pvBack, back.value.trim() || " ", rec.deck);
      }, 150);
    }
    function submit(e) {
      if (e) e.preventDefault();
      const f = { front: front.value.trim(), back: back.value.trim(), hint: hint.value.trim(), tags: tags.value.split(/[;,]/) };
      const missing = !f.front ? front : !f.back ? back : null;
      if (missing) { err.textContent = (missing === front ? "The front" : "The back") + " can't be empty."; err.hidden = false; missing.focus(); return; }
      const dup = rec.deck.cards.find(c => c.id !== (card && card.id) && c.front.trim().toLowerCase() === f.front.toLowerCase());
      if (dup && !form.dataset.dupOk) {
        err.textContent = "Another card already has this front. Save again to keep both.";
        err.hidden = false; form.dataset.dupOk = "1"; return;
      }
      const saved = card ? updateCard(rec, card.id, f) : addCard(rec, f, opts.at);
      if (opts.onSave) opts.onSave(saved);
    }
    const form = el("form", { class: "card-form", onsubmit: submit, "aria-label": card ? "Edit card" : "New card" },
      field("Front", front, "term or question"),
      field("Back", back, "definition or answer"),
      el("div", { class: "cf-row" },
        field("Hint", hint, "optional"),
        field("Topics", tags, "comma-separated"), datalist),
      el("details", { class: "cf-help small muted" }, el("summary", {}, "Preview and formatting"),
        el("p", {}, "**bold**, *italic*, `code`, lines starting with \"- \" for bullets, ![description](images/file.png) for an image" + (rec.deck.settings && rec.deck.settings.math ? ", and $math$ or $$display math$$." : ".")),
        pv),
      err,
      el("div", { class: "cf-actions" },
        el("button", { class: "btn primary", type: "submit" }, card ? "Save card" : "Add card"),
        el("button", { class: "btn quiet", type: "button", onclick: () => opts.onCancel && opts.onCancel() }, "Cancel"),
        card && opts.onDelete ? el("button", { class: "btn quiet cf-delete", type: "button", onclick: () => opts.onDelete() }, "Delete card…") : null,
        el("span", { class: "cf-keys small muted" }, el("kbd", {}, navigator.platform && /Mac/.test(navigator.platform) ? "⌘" : "Ctrl"), " ", el("kbd", {}, "Enter"), " saves · ", el("kbd", {}, "Esc"), " cancels")));
    form.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); }
      else if (e.key === "Escape" && !form.closest("dialog")) { e.preventDefault(); if (opts.onCancel) opts.onCancel(); }
      e.stopPropagation();                             // typing never triggers study-screen shortcuts
    });
    form.querySelector("details").addEventListener("toggle", preview);
    requestAnimationFrame(() => { [front, back].forEach(autoGrow); });
    form.focusFirst = () => { front.focus(); front.setSelectionRange(front.value.length, front.value.length); };
    return form;
  }

  /* ---------- Delete, with an optional reason ----------
     deleteForm(rec, card, { onDone(entry), onCancel() }) */
  function deleteForm(rec, card, opts) {
    opts = opts || {};
    const n = ++formCount;
    const reason = el("input", { type: "text", id: "df-reason-" + n, maxlength: 200, placeholder: "Why? (optional)" });
    const chips = el("div", { class: "df-chips", role: "group", "aria-label": "Common reasons" },
      REASONS.map(r => el("button", { type: "button", class: "chip", onclick: e => {
        reason.value = r;
        chips.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(c === e.currentTarget)));
        reason.focus();
      }, "aria-pressed": "false" }, r)));
    const form = el("form", { class: "delete-form", "aria-label": "Delete card", onsubmit: e => {
      e.preventDefault();
      const entry = deleteCard(rec, card.id, reason.value);
      if (opts.onDone) opts.onDone(entry);
    } },
      el("p", { class: "df-title" }, "Delete this card?"),
      el("p", { class: "small muted" }, "It moves to Deleted cards on the deck page, where you can restore it. A later import of the deck won't bring it back."),
      el("label", { class: "cf-field", for: "df-reason-" + n }, el("span", { class: "cf-label" }, "Reason", el("small", {}, "optional, saved with the deck"))),
      chips, reason,
      el("div", { class: "cf-actions" },
        el("button", { class: "btn danger", type: "submit" }, "Delete card"),
        el("button", { class: "btn quiet", type: "button", onclick: () => opts.onCancel && opts.onCancel() }, "Cancel")));
    form.addEventListener("keydown", e => {
      if (e.key === "Escape" && !form.closest("dialog")) { e.preventDefault(); if (opts.onCancel) opts.onCancel(); }
      e.stopPropagation();
    });
    form.focusFirst = () => reason.focus();
    return form;
  }

  /* ---------- The same forms in a dialog (study screens) ----------
     editDialog(rec, card, { onSave(card), onDelete(entry), onClose() }) */
  function editDialog(rec, card, opts) {
    opts = opts || {};
    const back = document.activeElement;
    const dlg = el("dialog", { class: "edit-dialog", "aria-label": "Edit card" });
    let closedBy = null;
    const close = how => { closedBy = how; dlg.close(); };
    function showEdit() {
      const f = cardForm(rec, card, {
        onSave: c => { close("save"); toast("Card saved"); if (opts.onSave) opts.onSave(c); },
        onCancel: () => close("cancel"),
        onDelete: () => showDelete(),
      });
      dlg.replaceChildren(el("h2", { class: "dlg-title" }, "Edit card"), f);
      f.focusFirst();
    }
    function showDelete() {
      const f = deleteForm(rec, card, {
        onDone: entry => { close("delete"); toast("Card deleted. Restore it from the deck page."); if (opts.onDelete) opts.onDelete(entry); },
        onCancel: () => showEdit(),
      });
      dlg.replaceChildren(f);
      f.focusFirst();
    }
    dlg.addEventListener("close", () => {
      dlg.remove();
      if (back && back.isConnected) back.focus({ preventScroll: true });
      if (opts.onClose) opts.onClose(closedBy || "cancel");
    });
    dlg.addEventListener("click", e => { if (e.target === dlg) close("cancel"); });   // click on the backdrop
    document.body.append(dlg);
    showEdit();
    dlg.showModal();
    dlg.querySelector("textarea").focus();
    return dlg;
  }

  Object.assign(S, { EDIT_LIMITS: LIMITS, REASONS, cardHash, ensureEdits: ensure, updateCard, addCard, deleteCard, restoreCard, forgetDeleted, cardForm, deleteForm, editDialog });
})(window.Study);
