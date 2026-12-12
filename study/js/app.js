// =========================================================
// Starts the page: picks the screen from the address (#/...) and switches
// screens when it changes. Loaded last.
// =========================================================
(function (S) {
  "use strict";
  const { viewLibrary, viewDeck, viewCards, viewTest, viewMatch } = S;

  /* =========================================================
     Routing
     ========================================================= */
  function route() {
    if (S.state.cleanup) { const c = S.state.cleanup; S.state.cleanup = null; c(); }
    const m = /^#\/(deck|cards|learn|test|match)\/([^/?#]+)/.exec(location.hash);
    const id = m ? decodeURIComponent(m[2]) : null;
    if (m) S.clearNotices(["ok", "info"]);              // keep the study screen clear (errors stay)
    if (!m) viewLibrary();
    else if (m[1] === "deck") viewDeck(id);
    else if (m[1] === "cards") viewCards(id, false);
    else if (m[1] === "learn") viewCards(id, true);
    else if (m[1] === "test") viewTest(id);
    else viewMatch(id);
    window.scrollTo(0, 0);
  }
  addEventListener("hashchange", route);

  // For quick checks in the browser console: Study.richHTML("**hi**"), Study.normalize({...}), ...
  Object.assign(S, { route });
  route();
})(window.Study);
