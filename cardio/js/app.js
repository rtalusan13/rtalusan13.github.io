// =========================================================
// APP: holds the game, saves it, undoes it, and draws the right screen.
//   app.st ......... the game (see engine.js); saved after every change
//   app.screen ..... "lobby" | "setup" | "game"
//   app.commit(label, fn, after)   change the game with undo + save + redraw
//   app.undo()       step back one change
// Loads last (after every other script).
// =========================================================
(function (S) {
  "use strict";

  const app = S.app = {
    st: null,
    screen: "lobby",
    draft: null,
    ui: { raise: null, showdown: null },

    save() { if (app.st) S.store.save(app.st); },

    commit(label, fn, after) {
      const before = JSON.parse(JSON.stringify(app.st));
      try {
        fn(app.st);
      } catch (err) {
        app.st = before;                       // a failed change leaves no half-done state
        S.fx.toast(err.message, "bad");
        S.sound.play("nope");
        return false;
      }
      S.store.pushUndo(before, label);
      app.save();
      app.render();
      if (after) after();
      return true;
    },

    undo() {
      const u = S.store.popUndo();
      if (!u) { S.fx.toast("Nothing to undo"); return; }
      app.st = u.st;
      app.ui.raise = null;
      app.save();
      app.render();
      document.querySelectorAll("dialog.showdown[open]").forEach(d => d.close());
      S.sound.play("tap");
      S.fx.toast("Undid " + u.label);
      S.util.announce("Undid " + u.label);
    },

    go(screen) {
      app.screen = screen;
      // the address remembers which game you're in, so a refresh comes back to it
      if (!S.secret.isPrivate()) {
        const hash = screen === "game" || screen === "setup" ? "#poker" : screen === "bj" || screen === "bj-setup" ? "#blackjack" : "";
        if (location.hash !== hash) history.replaceState(null, "", location.pathname + location.search + hash);
      }
      app.render();
      window.scrollTo(0, 0);
      const main = document.getElementById("app");
      if (main) main.focus({ preventScroll: true });
    },

    render() {
      const root = document.getElementById("app");
      document.body.dataset.screen = app.screen;
      if (app.screen === "setup") S.lobby.renderSetup(root);
      else if (app.screen === "game" && app.st) S.table.render(root);
      else if (app.screen === "bj-setup") S.twoone.renderSetup(root);
      else if (app.screen === "bj" && S.twoone.state()) S.twoone.render(root);
      else { app.screen = "lobby"; S.home.render(root); }
    },
  };

  const valid = g => g && g.v === 1 && Array.isArray(g.players) && g.players.length >= 2;

  function boot() {
    const saved = S.store.load();
    if (valid(saved)) app.st = saved;
    const h = location.hash;
    if (S.secret.isPrivate()) { document.documentElement.classList.add("is-private"); if (app.st) app.screen = "game"; }
    else if (/poker/.test(h)) app.screen = app.st ? "game" : "lobby";
    else if (/blackjack/.test(h)) app.screen = S.twoone.state() ? "bj" : "bj-setup";
    document.body.dataset.screen = app.screen;
    app.render();
    if (app.screen === "bj-setup") S.twoone.askCards();
    document.documentElement.classList.add("ready");
  }

  // Two windows on one computer (a TV window and a private one) share the saved
  // game. When the other window changes it, pick up the change here.
  window.addEventListener("storage", e => {
    if (e.key === S.store.KEYS.undo) { S.store.reloadUndo(); return; }
    if (e.key !== S.store.KEYS.game) return;
    let next = null;
    try { next = e.newValue ? JSON.parse(e.newValue) : null; } catch (_) { /* half-written: wait for the next one */ return; }
    const prev = app.st;
    app.st = valid(next) ? next : null;
    app.ui.raise = null;
    if (!app.st) { if (app.screen === "game") app.screen = "lobby"; }
    if (!app.st || app.st.phase !== "showdown") document.querySelectorAll("dialog.showdown[open]").forEach(d => d.close());
    if (app.screen !== "game" && app.screen !== "lobby") return;
    app.render();
    S.table.mirrorEffects(prev, app.st);
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.Shove = window.Shove || {});
