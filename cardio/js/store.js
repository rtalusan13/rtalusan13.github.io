// =========================================================
// SAVING: the game lives in this browser (localStorage), so a refresh or a
// closed tab doesn't lose the night. Keys start with "shove:" so they never
// collide with other pages on the same site.
// Undo keeps the last 40 states of the table. Two windows of the site share
// these keys, which is how a private window and a TV window stay in step.
// =========================================================
(function (S) {
  "use strict";
  const GAME = "shove:v1:game";
  const UNDO = "shove:v1:undo";
  const MAX_UNDO = 40;

  const read = (k, fallback) => {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; }
  };
  const write = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; }
  };

  let undo = read(UNDO, []);

  const store = {
    load: () => read(GAME, null),
    save: st => write(GAME, st),
    clear() {
      undo = [];
      try { localStorage.removeItem(GAME); localStorage.removeItem(UNDO); } catch (_) { /* ignore */ }
    },
    pushUndo(st, label) {
      undo.push({ label, st: JSON.stringify(st) });
      if (undo.length > MAX_UNDO) undo = undo.slice(-MAX_UNDO);
      write(UNDO, undo);
    },
    popUndo() {
      const u = undo.pop();
      write(UNDO, undo);
      return u ? { label: u.label, st: JSON.parse(u.st) } : null;
    },
    canUndo: () => undo.length > 0,
    lastUndoLabel: () => (undo.length ? undo[undo.length - 1].label : ""),
    // Another window of this site changed the game (see app.js: two-window TV setup)
    KEYS: { game: GAME, undo: UNDO },
    reloadUndo() { undo = read(UNDO, []); },
  };

  S.store = store;
})(window.Shove = window.Shove || {});
