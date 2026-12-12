// =========================================================
// Reading deck files: JSON (with repairs for common chatbot mistakes) or
// tab-separated text; adding or updating decks; merging progress; export.
// =========================================================
(function (S) {
  "use strict";
  const { FORMAT, VERSION, now, str, txt, hash, slug, plural, toast, download, defaultPrefs, emptyProgress, load, save, mastery, askPersist, imageRefs } = S;

  /* =========================================================
     Import: text -> deck object (JSON or tab-separated) -> stored deck
     ========================================================= */
  class ImportError extends Error {}

  // LaTeX commands whose backslash JSON silently eats (\b \f \n \r \t are valid
  // JSON escapes), so "\frac" arrives as a form feed + "rac". Repaired on import.
  const TEX_WORDS = new Set(("beta bar bf big bigg boldsymbol binom bmod bot boxed bullet backslash bigcup bigcap because begin breve " +
    "frac forall flat frown fbox footnotesize " +
    "nu nabla neq ne not neg ni notin newline nearrow nwarrow nleq ngeq nmid normalsize " +
    "rho right rightarrow rangle rceil rfloor rm rbrace rvert " +
    "tau theta times tan tanh text textbf textit textrm texttt textsf textstyle tfrac tilde to top triangle therefore tiny").split(" "));

  // Walk the JSON text and repair backslashes inside strings.
  //   latex=false: only invalid escapes (\alpha, \sqrt, \underline...) -> doubled
  //   latex=true:  also \frac, \theta, \nu ... (valid escapes that are really LaTeX)
  function fixEscapes(s, latex) {
    let out = "", count = 0, inStr = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (!inStr) { if (c === '"') inStr = true; out += c; continue; }
      if (c === '"') { inStr = false; out += c; continue; }
      if (c !== "\\") { out += c; continue; }
      const e = s[i + 1] || "";
      let double = false;
      if (e === "\\" || e === '"' || e === "/") { out += c + e; i++; continue; }
      if (!"bfnrtu".includes(e)) double = true;
      else if (e === "u" && !/^[0-9a-fA-F]{4}$/.test(s.substr(i + 2, 4))) double = true;
      else if (latex && e !== "u") {
        const word = /^[A-Za-z]+/.exec(s.slice(i + 1));
        if (word && TEX_WORDS.has(word[0])) double = true;
      }
      if (double) { out += "\\\\"; count++; } else { out += c + e; i++; }
    }
    return { text: out, count };
  }

  function stripTrailingCommas(s) {
    let out = "", count = 0, inStr = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (inStr) { out += c; if (c === "\\") out += s[++i] || ""; else if (c === '"') inStr = false; continue; }
      if (c === '"') { inStr = true; out += c; continue; }
      if (c === ",") {
        let j = i + 1;
        while (j < s.length && /\s/.test(s[j])) j++;
        if (s[j] === "}" || s[j] === "]") { count++; continue; }
      }
      out += c;
    }
    return { text: out, count };
  }

  // Find where (and why) JSON is invalid, with a line and column. Works the same
  // in every browser (Safari's JSON.parse error doesn't say where).
  function locateJSONError(s) {
    let i = 0;
    const fail = msg => { throw { pos: i, msg }; };
    const ws = () => { while (i < s.length && " \t\n\r".includes(s[i])) i++; };
    const show = c => (c === "\n" ? "a line break" : "'" + c + "'");
    function value() {
      ws();
      const c = s[i];
      if (c === "{") return object();
      if (c === "[") return array();
      if (c === '"') return string();
      if (c === "-" || (c >= "0" && c <= "9")) return number();
      for (const w of ["true", "false", "null"]) if (s.startsWith(w, i)) { i += w.length; return; }
      fail(c === undefined ? "the text ends too early (something isn't closed)" : "unexpected " + show(c) + (c === "'" ? " (JSON needs double quotes)" : ""));
    }
    function object() {
      i++; ws();
      if (s[i] === "}") { i++; return; }
      for (;;) {
        ws();
        if (s[i] !== '"') fail(s[i] === "}" ? "extra comma before }" : "expected a property name in \"double quotes\"");
        string(); ws();
        if (s[i] !== ":") fail("expected : after the property name");
        i++; value(); ws();
        if (s[i] === ",") { i++; continue; }
        if (s[i] === "}") { i++; return; }
        fail("expected , or } here (missing comma?)");
      }
    }
    function array() {
      i++; ws();
      if (s[i] === "]") { i++; return; }
      for (;;) {
        value(); ws();
        if (s[i] === ",") { i++; ws(); if (s[i] === "]") fail("extra comma before ]"); continue; }
        if (s[i] === "]") { i++; return; }
        fail("expected , or ] here (missing comma?)");
      }
    }
    function string() {
      i++;
      for (;;) {
        const c = s[i];
        if (c === undefined) fail("a string is never closed (missing \")");
        if (c === '"') { i++; return; }
        if (c === "\n") fail("line break inside a string (write \\n instead)");
        if (c < " ") fail("tab or control character inside a string");
        if (c === "\\") {
          const e = s[i + 1];
          if (!'"\\/bfnrtu'.includes(e)) fail("\\" + e + " is not a JSON escape (a LaTeX backslash must be written \\\\)");
          i += e === "u" ? 6 : 2;
          continue;
        }
        i++;
      }
    }
    function number() {
      const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m) fail("bad number");
      i += m[0].length;
    }
    try { value(); ws(); if (i < s.length) fail("extra text after the end of the JSON"); return null; }
    catch (e) { if (e && typeof e.pos === "number") return e; throw e; }
  }
  function jsonErrorMessage(src) {
    const e = locateJSONError(src);
    if (!e) return "The JSON is invalid.";
    const before = src.slice(0, e.pos);
    const line = before.split("\n").length, col = e.pos - before.lastIndexOf("\n");
    const text = src.split("\n")[line - 1] || "";
    const from = Math.max(0, col - 60);
    return { message: "Line " + line + ", column " + col + ": " + e.msg + ".", snippet: text.slice(from, from + 120) + "\n" + " ".repeat(col - 1 - from) + "^" };
  }

  function parseJSONDeck(src) {
    const fixes = [];
    let text = src, value;
    try { value = JSON.parse(text); }
    catch (_) {
      const a = stripTrailingCommas(text), b = fixEscapes(a.text, false);
      try {
        value = JSON.parse(b.text);
        text = b.text;
        if (a.count) fixes.push("Removed " + plural(a.count, "extra comma") + " (JSON doesn't allow a comma before } or ]).");
        if (b.count) fixes.push("Doubled " + plural(b.count, "backslash", "backslashes") + " that JSON can't read (LaTeX like \\alpha must be written \\\\alpha).");
      } catch (_) {
        const info = jsonErrorMessage(src);
        const err = new ImportError(typeof info === "string" ? info : info.message);
        err.snippet = info.snippet;
        throw err;
      }
    }
    if (value && value.settings && value.settings.math === true) {
      const c = fixEscapes(text, true);
      if (c.count) {
        try { value = JSON.parse(c.text); fixes.push("Repaired " + plural(c.count, "LaTeX command") + " (like \\frac or \\theta) whose backslash JSON had swallowed. Write them as \\\\frac in the file."); }
        catch (_) { /* keep the first reading */ }
      }
    }
    return { value, fixes };
  }

  function parseTSV(text, filename) {
    const meta = {}, warnings = [], cards = [];
    text.split(/\r?\n/).forEach((line, k) => {
      if (!line.trim()) return;
      const m = /^#\s*(title|description|id|math)\s*:\s*(.*)$/i.exec(line.trim());
      if (m) { meta[m[1].toLowerCase()] = m[2].trim(); return; }
      if (line.trim().startsWith("#")) return;
      const parts = line.split("\t");
      if (parts.length < 2) { warnings.push("Line " + (k + 1) + " has no Tab between front and back, so it was skipped."); return; }
      cards.push({ front: parts[0], back: parts[1], tags: parts[2] ? parts[2].split(/[;,]/) : undefined });
    });
    const math = /^(true|yes|1)$/i.test(meta.math || "");
    const unescape = s => s.replace(/\\n([A-Za-z]*)/g, (all, w) => (math && TEX_WORDS.has("n" + w) ? all : "\n" + w)).trim();
    cards.forEach(c => { c.front = unescape(c.front); c.back = unescape(c.back); });
    if (!cards.length) throw new ImportError("No cards found. Each line needs a front, a Tab, then a back.");
    return { value: { title: meta.title || titleFromName(filename), description: meta.description, id: meta.id, settings: { math }, cards, autoIds: true }, warnings };
  }
  const titleFromName = name => (name || "").replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();

  // Turn whatever was parsed into a clean deck { id, title, description, settings, cards }.
  function normalize(obj, filename) {
    const warnings = [];
    if (Array.isArray(obj)) obj = { cards: obj };
    if (!obj || typeof obj !== "object") throw new ImportError("This isn't a deck: expected an object with a \"cards\" list.");
    if (obj.format && obj.format !== FORMAT) warnings.push('"format" is "' + obj.format + '" (expected "' + FORMAT + '"); imported anyway.');
    if (typeof obj.version === "number" && obj.version > VERSION) warnings.push("This file is format version " + obj.version + "; this page knows version " + VERSION + ", so newer parts may be ignored.");
    let title = str(obj.title) || str(obj.name);
    if (!title) { title = titleFromName(filename) || "Untitled deck"; warnings.push('No "title", so it is called "' + title + '".'); }
    const id = slug(str(obj.id)) || slug(title) || "deck-" + hash(title);
    if (str(obj.id) && slug(obj.id) !== obj.id) warnings.push('Deck id "' + obj.id + '" was changed to "' + id + '" (lowercase letters, digits and hyphens only).');
    const raw = obj.cards || obj.flashcards || obj.terms;
    if (!Array.isArray(raw)) throw new ImportError('No "cards" list found.');
    const cards = [], used = new Set();
    let missingIds = 0;
    raw.forEach((c, k) => {
      if (!c || typeof c !== "object") { warnings.push("Card " + (k + 1) + " isn't an object, so it was skipped."); return; }
      const front = txt(c.front != null ? c.front : c.term != null ? c.term : c.question);
      const back = txt(c.back != null ? c.back : c.definition != null ? c.definition : c.answer);
      if (!front || !back) { warnings.push("Card " + (k + 1) + " has no " + (front ? "back" : "front") + ", so it was skipped."); return; }
      let cid = String(c.id == null ? "" : c.id).trim().replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 64);
      if (!cid) { cid = "h" + hash(front.toLowerCase()); missingIds++; }
      if (used.has(cid)) {
        let n = 2;
        while (used.has(cid + "-" + n)) n++;
        if (c.id != null) warnings.push('Card id "' + c.id + '" is used more than once; card ' + (k + 1) + ' became "' + cid + "-" + n + '".');
        cid += "-" + n;
      }
      used.add(cid);
      const card = { id: cid, front, back };
      const tags = Array.isArray(c.tags) ? c.tags : typeof c.tags === "string" ? c.tags.split(/[;,]/) : [];
      const clean = [...new Set(tags.map(t => String(t).trim().slice(0, 40)).filter(Boolean))].slice(0, 10);
      if (clean.length) card.tags = clean;
      const hint = txt(c.hint);
      if (hint) card.hint = hint;
      cards.push(card);
    });
    if (!cards.length) throw new ImportError("The deck has no usable cards (each needs a front and a back).");
    if (missingIds && !obj.autoIds) warnings.push(plural(missingIds, "card has", "cards have") + " no id, so ids were made from the front text. Add ids so progress survives edits to the front.");
    const seenFront = new Set(), seenBack = new Set();
    let dupF = 0, dupB = 0;
    cards.forEach(c => {
      const f = c.front.toLowerCase(), b = c.back.toLowerCase();
      if (seenFront.has(f)) dupF++; else seenFront.add(f);
      if (seenBack.has(b)) dupB++; else seenBack.add(b);
    });
    if (dupF) warnings.push(plural(dupF, "card repeats", "cards repeat") + " another card's front.");
    if (dupB) warnings.push(plural(dupB, "card repeats", "cards repeat") + " another card's back (match and test won't pair those together).");
    const deck = { id, title: title.slice(0, 120), settings: { math: !!(obj.settings && (obj.settings.math === true || obj.settings.math === "true")) }, cards };
    const description = str(obj.description);
    if (description) deck.description = description.slice(0, 500);
    return { deck, progress: cleanProgress(obj.progress), removed: cleanRemoved(obj.removed), warnings };
  }

  // "removed": cards you deleted on the page, written by Export (see edit.js).
  function cleanRemoved(list) {
    if (!Array.isArray(list)) return [];
    const out = [], seen = new Set();
    list.forEach(r => {
      if (!r || typeof r !== "object") return;
      const cid = String(r.id == null ? "" : r.id).trim().replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 64);
      if (!cid || seen.has(cid)) return;
      seen.add(cid);
      const card = { id: cid, front: txt(r.front), back: txt(r.back) };
      if (Array.isArray(r.tags) && r.tags.length) card.tags = r.tags.map(t => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 10);
      if (txt(r.hint)) card.hint = txt(r.hint);
      out.push({ card, reason: txt(r.reason).slice(0, 200), at: typeof r.removed === "string" ? r.removed : null, progress: null });
    });
    return out;
  }

  function cleanProgress(p) {
    const out = emptyProgress();
    if (!p || typeof p !== "object") return out;
    if (p.cards && typeof p.cards === "object") {
      for (const [id, c] of Object.entries(p.cards)) {
        if (!c || typeof c !== "object") continue;
        const m = Number(c.mastery);
        const card = {
          mastery: m >= 0 && m <= 3 ? Math.round(m) : 0,
          seen: Math.max(0, Math.round(Number(c.seen) || 0)),
          history: Array.isArray(c.history) ? c.history.map(Number).filter(x => x >= 1 && x <= 3).slice(-20) : [],
          lastStudied: typeof c.lastStudied === "string" ? c.lastStudied : null,
        };
        if (c.test && typeof c.test === "object") card.test = { right: Math.max(0, Number(c.test.right) || 0), wrong: Math.max(0, Number(c.test.wrong) || 0) };
        out.cards[id] = card;
      }
    }
    if (Array.isArray(p.sessions)) out.sessions = p.sessions.filter(s => s && typeof s === "object" && s.id && s.mode).slice(-300);
    if (Number(p.bestMatch) > 0) out.bestMatch = Number(p.bestMatch);
    out.updated = typeof p.updated === "string" ? p.updated : null;
    return out;
  }

  function mergeProgress(a, b) {
    const out = { updated: a.updated, cards: Object.assign({}, a.cards), sessions: a.sessions.slice(), bestMatch: a.bestMatch };
    for (const [id, c] of Object.entries(b.cards)) {
      const cur = out.cards[id];
      if (!cur || (c.lastStudied || "") > (cur.lastStudied || "")) out.cards[id] = c;
    }
    const have = new Set(out.sessions.map(s => s.id));
    b.sessions.forEach(s => { if (!have.has(s.id)) out.sessions.push(s); });
    out.sessions.sort((x, y) => String(x.started || "").localeCompare(String(y.started || "")));
    out.sessions = out.sessions.slice(-300);
    if (b.bestMatch && (!out.bestMatch || b.bestMatch < out.bestMatch)) out.bestMatch = b.bestMatch;
    return out;
  }

  // Read one deck file's text and add or update its deck. Returns a report line.
  // base: the deck's web address, when it was fetched (lets its images load from the site).
  // example: true for "Load example decks": the deck lives in this tab only (see core.js).
  function importText(text, filename, base, example) {
    let s = String(text).replace(/^﻿/, "").trim();
    // A chatbot reply pasted whole: use what's inside the first ``` block
    if (!/^[{[]/.test(s)) {
      const fence = /```[\w-]*[ \t]*\r?\n([\s\S]*?)```/.exec(s);
      if (fence) s = fence[1].trim();
    }
    if (!/^[{[]/.test(s) && /"cards"\s*:/.test(s) && s.includes("{")) s = s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1);
    const isJSON = /^[{[]/.test(s);
    if (!isJSON && /\.json$/i.test(filename || "")) throw new ImportError("This .json file doesn't start with { so it isn't a JSON deck.");
    const parsed = isJSON ? parseJSONDeck(s) : parseTSV(s, filename);
    const n = normalize(parsed.value, filename);
    const warnings = (parsed.fixes || parsed.warnings || []).concat(n.warnings);
    let old = load(n.deck.id);
    if (base) n.deck.base = base;
    let message;
    if (example) {
      if (old && !old.example) return { ok: true, name: filename, message: '"' + n.deck.title + '" is already one of your saved decks, so the example copy was skipped.', warnings, id: n.deck.id };
      save({ deck: n.deck, progress: old ? old.progress : emptyProgress(), prefs: old ? old.prefs : defaultPrefs(), added: now(), example: true });
      return { ok: true, name: filename, message: 'Loaded example "' + n.deck.title + '": ' + plural(n.deck.cards.length, "card") + ". Not saved: it's gone when you close this tab.", warnings, id: n.deck.id };
    }
    if (old && old.example) old = null;              // your own import replaces an example copy (its progress isn't kept)
    if (old && old.deck.base && !base) n.deck.base = old.deck.base;
    const kept = keepChanges(old, n);                // your deletions and edits on the page survive the import
    if (kept.skipped) warnings.push(plural(kept.skipped, "card you deleted is", "cards you deleted are") + " in this file too and stayed deleted. Restore " + (kept.skipped === 1 ? "it" : "them") + " under Deleted cards on the deck page.");
    if (kept.edits) warnings.push("Kept your edits to " + plural(kept.edits, "card") + " (the file still has the old text).");
    if (kept.conflicts.length) warnings.push("The file changed " + plural(kept.conflicts.length, "card") + " you had also edited here; the file's version was used: " + kept.conflicts.slice(0, 5).map(f => '"' + f.slice(0, 40) + '"').join(", ") + (kept.conflicts.length > 5 ? "…" : "") + ".");
    if (kept.added) warnings.push("Kept " + plural(kept.added, "card") + " you added on the page.");
    if (!old) {
      save({ deck: n.deck, progress: n.progress, prefs: defaultPrefs(), added: now(), removed: kept.removed, edited: {} });
      message = 'Added "' + n.deck.title + '": ' + plural(n.deck.cards.length, "card") + ".";
    } else {
      const oldIds = new Set(old.deck.cards.map(c => c.id)), newIds = new Set(n.deck.cards.map(c => c.id));
      const added = n.deck.cards.filter(c => !oldIds.has(c.id)).length;
      const removed = [...oldIds].filter(x => !newIds.has(x)).length;
      old.deck = n.deck;
      old.removed = kept.removed;
      old.edited = kept.edited;
      old.progress = mergeProgress(old.progress, n.progress);
      save(old);
      const keptP = n.deck.cards.filter(c => old.progress.cards[c.id] && old.progress.cards[c.id].seen).length;
      message = 'Updated "' + n.deck.title + '": ' + plural(n.deck.cards.length, "card") + " (" + added + " new, " + removed + " removed). Progress kept for " + plural(keptP, "studied card") + ".";
    }
    askPersist();
    return { ok: true, name: filename, message, warnings, id: n.deck.id };
  }
  /* An imported file vs. what you changed on the page (edit.js keeps the record):
       - a card you deleted stays deleted, even if the file still has it
       - a card you edited keeps your text if the file still has the text from before your edit;
         if the file changed that card too, the file wins (and the notice names it)
       - a card you added on the page stays if the file doesn't have it
     Rewrites n.deck.cards; returns the merged "removed" and "edited" lists and counts. */
  function keepChanges(old, n) {
    const removed = (old ? old.removed || [] : []).slice();
    n.removed.forEach(r => { if (!removed.some(x => x.card.id === r.card.id)) removed.push(r); });
    const edited = Object.assign({}, old ? old.edited || {} : {});
    const gone = new Set(removed.map(r => r.card.id));
    const local = new Map(old ? old.deck.cards.map(c => [c.id, c]) : []);
    const fromFile = new Set(n.deck.cards.map(c => c.id));
    const out = { removed, edited, skipped: 0, edits: 0, conflicts: [], added: 0 };
    const cards = [];
    for (const c of n.deck.cards) {
      if (gone.has(c.id)) { out.skipped++; continue; }
      const e = edited[c.id], mine = local.get(c.id);
      if (e && mine) {
        if (S.cardHash(c) === S.cardHash(mine)) { delete edited[c.id]; cards.push(c); }            // the file has your version now
        else if (e.base && S.cardHash(c) === e.base) { cards.push(mine); out.edits++; }           // file unchanged since your edit
        else { delete edited[c.id]; cards.push(c); out.conflicts.push(c.front); }                 // both changed it
      } else {
        if (e) delete edited[c.id];
        cards.push(c);
      }
    }
    if (old) old.deck.cards.forEach(c => {
      const e = edited[c.id];
      if (e && e.base === null && !fromFile.has(c.id) && !gone.has(c.id)) { cards.push(c); out.added++; }
    });
    for (const id of Object.keys(edited)) if (!cards.some(c => c.id === id)) delete edited[id];
    n.deck.cards = cards;
    return out;
  }

  function tryImport(text, filename, base, example) {
    try { return importText(text, filename, base, example); }
    catch (e) {
      if (!(e instanceof ImportError)) console.error(e);
      return { ok: false, name: filename, message: e instanceof ImportError ? e.message : "Couldn't read this file (" + e.message + ").", snippet: e.snippet };
    }
  }

  function exportText(rec) {
    const ids = new Set(rec.deck.cards.map(c => c.id));
    const cards = {};
    for (const [k, v] of Object.entries(rec.progress.cards)) if (ids.has(k)) cards[k] = v;
    const out = { format: FORMAT, version: VERSION, id: rec.deck.id, title: rec.deck.title };
    if (rec.deck.description) out.description = rec.deck.description;
    out.settings = rec.deck.settings;
    out.cards = rec.deck.cards;
    if (rec.removed && rec.removed.length) {           // cards you deleted, so they don't come back (FORMAT.md, "removed")
      out.removed = rec.removed.map(r => {
        const x = { id: r.card.id, front: r.card.front, back: r.card.back };
        if (r.card.tags) x.tags = r.card.tags;
        if (r.card.hint) x.hint = r.card.hint;
        if (r.reason) x.reason = r.reason;
        if (r.at) x.removed = r.at;
        return x;
      });
    }
    out.progress = { exported: now(), updated: rec.progress.updated, cards, sessions: rec.progress.sessions, bestMatch: rec.progress.bestMatch };
    return JSON.stringify(out, null, 2) + "\n";
  }
  function exportDeck(id, auto) {
    const rec = load(id);
    if (!rec) return;
    download(rec.deck.id + ".json", exportText(rec));
    toast(auto ? "Backup downloaded: " + rec.deck.id + ".json" : "Downloaded " + rec.deck.id + ".json with your progress" + (imageRefs(rec.deck).size ? " (images stay separate)" : ""));
  }

  Object.assign(S, { ImportError, TEX_WORDS, fixEscapes, stripTrailingCommas, locateJSONError, jsonErrorMessage, parseJSONDeck, parseTSV, titleFromName, normalize, cleanRemoved, keepChanges, cleanProgress, mergeProgress, importText, tryImport, exportText, exportDeck });
})(window.Study);
