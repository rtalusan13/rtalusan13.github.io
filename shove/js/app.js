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
      else { app.screen = "lobby"; S.lobby.renderLobby(root); }
    },
  };

  function boot() {
    const saved = S.store.load();
    if (saved && saved.v === 1 && Array.isArray(saved.players) && saved.players.length >= 2) app.st = saved;
    app.render();
    document.documentElement.classList.add("ready");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.Shove = window.Shove || {});
