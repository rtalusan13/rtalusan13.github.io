// =========================================================
// Helpers and saving. Small DOM/text helpers, localStorage for decks and
// progress, IndexedDB for images and linked backup files.
// =========================================================
(function (S) {
  "use strict";

  const FORMAT = "study-deck";
  const VERSION = 1;
  const KEY = "study:v1:";
  const app = document.getElementById("app");
  const now = () => new Date().toISOString();

  /* =========================================================
     Small helpers
     ========================================================= */
  // el("button", { class: "btn", onclick: fn }, "Text", childNode, ...)
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : String(kid));
    return n;
  }
  const mount = (...nodes) => app.replaceChildren(...nodes.flat().filter(n => n != null && n !== false));   // skips empty slots
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const str = v => (typeof v === "string" ? v.trim() : "");
  const txt = v => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
  function hash(s) {                                 // short stable fingerprint (FNV-1a, base 36)
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }
  const slug = s => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/, "");
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const plural = (n, word, many) => n + " " + (n === 1 ? word : many || word + "s");
  function clock(sec) {
    sec = Math.round(sec);
    const m = Math.floor(sec / 60), s = sec % 60;
    return m ? m + " min " + (s < 10 ? "0" : "") + s + " s" : s + " s";
  }
  function ago(iso) {
    if (!iso) return "";
    const s = (Date.now() - Date.parse(iso)) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    return plural(Math.floor(s / 86400), "day") + " ago";
  }
  function toast(msg) {
    const t = document.querySelector(".toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, 3000);
  }
  function download(name, text) {
    const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* =========================================================
     Storage. Decks: localStorage (memory if the browser blocks it).
     Images and linked backup files: IndexedDB.
     ========================================================= */
  const store = {
    ok: (() => { try { localStorage.setItem(KEY + "t", "1"); localStorage.removeItem(KEY + "t"); return true; } catch (_) { return false; } })(),
    mem: {},
    get(k) {
      try { const v = this.ok ? localStorage.getItem(KEY + k) : this.mem[k]; return v == null ? null : JSON.parse(v); } catch (_) { return null; }
    },
    set(k, v) {
      const s = JSON.stringify(v);
      if (!this.ok) { this.mem[k] = s; return true; }
      try { localStorage.setItem(KEY + k, s); return true; } catch (_) { toast("Browser storage is full: export your decks to keep progress."); return false; }
    },
    del(k) { try { if (this.ok) localStorage.removeItem(KEY + k); else delete this.mem[k]; } catch (_) { /* ignore */ } },
  };
  const idb = (() => {
    let opening = null;
    function open() {
      if (!opening) {
        opening = new Promise((ok, bad) => {
          if (!window.indexedDB) return bad(new Error("IndexedDB isn't available"));
          const req = indexedDB.open("study", 1);
          req.onupgradeneeded = () => { req.result.createObjectStore("images"); req.result.createObjectStore("handles"); };
          req.onsuccess = () => ok(req.result);
          req.onerror = () => bad(req.error);
        });
        opening.catch(() => { opening = null; });
      }
      return opening;
    }
    const run = (name, mode, fn) => open().then(db => new Promise((ok, bad) => {
      const tx = db.transaction(name, mode);
      const req = fn(tx.objectStore(name));
      tx.oncomplete = () => ok(req ? req.result : undefined);
      tx.onerror = tx.onabort = () => bad(tx.error);
    }));
    const range = prefix => IDBKeyRange.bound(prefix, prefix + "￿");
    return {
      get: (name, key) => run(name, "readonly", s => s.get(key)),
      put: (name, key, value) => run(name, "readwrite", s => s.put(value, key)),
      del: (name, key) => run(name, "readwrite", s => s.delete(key)),
      delPrefix: (name, prefix) => run(name, "readwrite", s => s.delete(range(prefix))),
      keys: (name, prefix) => run(name, "readonly", s => s.getAllKeys(range(prefix))),
    };
  })();

  const deckIds = () => (store.get("index") || []).filter(id => store.get("deck:" + id));
  const defaultPrefs = () => ({ tag: "", show: "all", order: "deck", side: "front", testCount: "10", testDir: "back", autoDownload: false });
  const emptyProgress = () => ({ updated: null, cards: {}, sessions: [], bestMatch: null });
  function load(id) {
    const rec = store.get("deck:" + id);
    if (!rec || !rec.deck) return null;
    rec.progress = Object.assign(emptyProgress(), rec.progress);
    rec.prefs = Object.assign(defaultPrefs(), rec.prefs);
    return rec;
  }
  function save(rec) {
    store.set("deck:" + rec.deck.id, rec);
    const ids = store.get("index") || [];
    if (!ids.includes(rec.deck.id)) { ids.push(rec.deck.id); store.set("index", ids); }
    S.scheduleBackup(rec.deck.id);
  }
  function removeDeck(id) {
    store.del("deck:" + id);
    store.del("backup:" + id);
    store.set("index", (store.get("index") || []).filter(x => x !== id));
    idb.delPrefix("images", id + "|").catch(() => {});
    idb.del("handles", id).catch(() => {});
    S.forgetHandle(id);
  }
  function cardProgress(rec, id) {
    return rec.progress.cards[id] || (rec.progress.cards[id] = { mastery: 0, seen: 0, history: [], lastStudied: null });
  }
  const mastery = (rec, id) => (rec.progress.cards[id] && rec.progress.cards[id].mastery) || 0;

  // Ask the browser not to clear this site's storage on its own (granted
  // silently by some browsers, ignored by others).
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(v => { S.persisted = v; }).catch(() => {});
  const askPersist = () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(v => { S.persisted = v; }).catch(() => {}); };

  Object.assign(S, { FORMAT, VERSION, KEY, app, now, el, mount, esc, str, txt, hash, slug, shuffle, plural, clock, ago, toast, download, store, idb, deckIds, defaultPrefs, emptyProgress, load, save, removeDeck, cardProgress, mastery, askPersist });
})(window.Study);
