// =========================================================
// SAVING: settings, the table in play, and your training stats live in this
// browser (localStorage). Keys start with "truecount:" so they never collide
// with other pages on the same site.
// =========================================================
(function (T) {
  "use strict";
  const K = { settings: "truecount:v1:settings", game: "truecount:v1:game", stats: "truecount:v1:stats" };

  const read = (k, fallback) => {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; }
  };
  const write = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; }
  };
  const drop = k => { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } };

  // Seats run first base (0, the dealer's left, your right) to third base (6).
  const SETTINGS = {
    rules: null,                     // filled from rules.DEFAULTS
    seats: ["empty", "empty", "empty", "me", "empty", "empty", "empty"],
    names: ["", "", "", "", "", "", ""],
    bankroll: 5000,
    system: "hilo",
    showCount: false,
    coach: true,
    deviations: true,
    betCoach: true,
    checks: "shoe",                  // off | shoe | 5 | 10 | random
    speed: "normal",                 // slow | normal | fast | instant
    cut: "me",                       // me | auto
    tilt: "auto",                    // auto | low | high
    perf: "auto",                    // auto | full | lite (lite: no CSS 3D, no glows)
    trayMarks: true,
  };

  const STATS = () => ({
    since: Date.now(),
    rounds: 0, hands: 0, wagered: 0, net: 0, bought: 0,
    wins: 0, losses: 0, pushes: 0, blackjacks: 0,
    decisions: 0, correct: 0, devSeen: 0, devRight: 0,
    insSeen: 0, insRight: 0,
    betSeen: 0, betRight: 0,
    rcChecks: 0, rcRight: 0, tcChecks: 0, tcRight: 0,
    misses: {},                      // "16 vs 10" -> times missed
    shoes: 0,
  });

  T.store = {
    settings() {
      const s = { ...SETTINGS, ...read(K.settings, {}) };
      s.rules = { ...T.rules.DEFAULTS, ...(s.rules || {}) };
      if (!Array.isArray(s.seats) || s.seats.length !== 7 || s.seats.filter(x => x === "me").length !== 1) s.seats = SETTINGS.seats.slice();
      if (!Array.isArray(s.names) || s.names.length !== 7) s.names = SETTINGS.names.slice();
      return s;
    },
    saveSettings: s => write(K.settings, s),
    loadGame: () => read(K.game, null),
    saveGame: st => write(K.game, st),
    clearGame: () => drop(K.game),
    stats: () => ({ ...STATS(), ...read(K.stats, {}) }),
    saveStats: s => write(K.stats, s),
    resetStats() { const s = STATS(); write(K.stats, s); return s; },
  };
})(window.TC = window.TC || {});
