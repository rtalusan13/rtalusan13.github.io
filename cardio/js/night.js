// =========================================================
// THE NIGHT: what both games share.
//   roster ......... tonight's players (name, face, color). Set them up once;
//                    Shove! and TwoOne both start from this list, and a
//                    player keeps the same id in both, so "who's up tonight"
//                    can add their poker and blackjack results together.
//   prefs .......... small choices (real or virtual blackjack cards, last game)
//   bjStore ........ TwoOne's saved game + undo (Shove! keeps its own, see store.js)
// =========================================================
(function (S) {
  "use strict";
  const KEY = "cardio:v1:night", PREFS = "cardio:v1:prefs";

  const read = (k, fallback) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
  const drop = k => { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } };

  const night = {
    get: () => read(KEY, { players: [], started: Date.now() }),
    players: () => night.get().players,
    // Add or update players (matched by id)
    remember(list) {
      const n = night.get();
      for (const p of list) {
        const i = n.players.findIndex(x => x.id === p.id);
        const keep = { id: p.id, name: p.name, color: p.color, face: p.face };
        if (i >= 0) n.players[i] = keep; else n.players.push(keep);
      }
      write(KEY, n);
    },
    forget(id) { const n = night.get(); n.players = n.players.filter(p => p.id !== id); write(KEY, n); },
    clear() { write(KEY, { players: [], started: Date.now() }); },
    prefs: () => read(PREFS, {}),
    setPref(k, v) { const p = night.prefs(); p[k] = v; write(PREFS, p); },
  };

  // A saved game + undo stack under one prefix (the same idea as Shove's store.js)
  function makeStore(prefix, max = 40) {
    const GAME = prefix + ":game", UNDO = prefix + ":undo";
    let undo = read(UNDO, []);
    return {
      KEYS: { game: GAME, undo: UNDO },
      load: () => read(GAME, null),
      save: st => write(GAME, st),
      clear() { undo = []; drop(GAME); drop(UNDO); },
      pushUndo(st, label) { undo.push({ label, st: JSON.stringify(st) }); if (undo.length > max) undo = undo.slice(-max); write(UNDO, undo); },
      popUndo() { const u = undo.pop(); write(UNDO, undo); return u ? { label: u.label, st: JSON.parse(u.st) } : null; },
      canUndo: () => undo.length > 0,
      lastUndoLabel: () => (undo.length ? undo[undo.length - 1].label : ""),
      reloadUndo() { undo = read(UNDO, []); },
    };
  }
  const bjStore = makeStore("twoone:v1");

  // Everyone's result tonight across both games (chips won minus chips bought)
  function tonight() {
    const poker = S.app && S.app.st ? S.app.st : S.store.load();
    const bj = S.twoone && S.twoone.state() ? S.twoone.state() : bjStore.load();
    const rows = new Map();
    const row = p => { if (!rows.has(p.id)) rows.set(p.id, { id: p.id, name: p.name, color: p.color, face: p.face, poker: null, bj: null }); return rows.get(p.id); };
    night.players().forEach(row);
    if (poker && poker.players) for (const p of poker.players) {
      const inPot = poker.hand && !poker.hand.result ? poker.hand.contrib[p.id] || 0 : 0;
      row(p).poker = p.stack + inPot - p.bought;
    }
    if (bj && bj.players) for (const p of bj.players) row(p).bj = p.stack - p.bought;   // TwoOne takes bets only when a round is paid
    const list = [...rows.values()].map(r => ({ ...r, total: (r.poker || 0) + (r.bj || 0) }));
    list.sort((a, b) => b.total - a.total);
    return { list, poker: !!(poker && poker.players), bj: !!(bj && bj.players) };
  }

  S.night = { ...night, tonight, makeStore, bjStore };
})(window.Shove = window.Shove || {});
