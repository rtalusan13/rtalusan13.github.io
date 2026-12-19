// =========================================================
// QUIZDECK SETTINGS: names, links and numbers you might want to change.
// Loaded first. Every other file in js/ reads these (and shares its own
// functions) through one object, window.Study.
// =========================================================
window.Study = {
  state: { cleanup: null, pendingIds: null },        // cleanup: ends the open screen; pendingIds: cards handed to the next screen
  persisted: false,                                  // true once the browser agrees not to clear saved data on its own
};
(function (S) {
  "use strict";

  const LEVELS = [                                   // mastery ratings (keys 1-3 on the keyboard)
    { n: 1, name: "Learning" },
    { n: 2, name: "Familiar" },
    { n: 3, name: "Mastered" },
  ];
  const LEARN_GAP = { 1: 2, 2: 5 };                  // Learn mode: a card rated Learning comes back after 2 others, Familiar after 5
  const TEST_CHOICES = 4;                            // answer choices per test question
  const MATCH_PAIRS = 6;                             // 6 terms + 6 definitions = 12 tiles
  const MATCH_PENALTY = 1;                           // seconds added for each wrong match
  const IDLE_CAP = 120;                              // seconds; longer pauses don't count as study time
  const IMAGE_MAX_MB = 8;                            // bigger image files are skipped on import
  const KATEX = {                                    // math typesetting, loaded only for decks with "math": true
    css: ["https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css", "sha384-5TcZemv2l/9On385z///+d7MSYlvIEw9FuZTIdZ14vJLqWphw7e7ZPuOiCHJcFCP"],
    js: ["https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.js", "sha384-cMkvdD8LoxVzGF/RPUKAcvmm49FQ0oxwDF3BGKtDXcEc+T1b2N+teh/OJfpU0jr6"],
    auto: ["https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/contrib/auto-render.min.js", "sha384-hCXGrW6PitJEwbkoStFjeJxv+fSOOQKOPbJxSfM6G5sWZjAyWhXiTIIAmQqnlLlh"],
  };
  const BRAND = {                                    // names and links in the nav bar, footer and About page
    app: "QuizDeck",
    author: "Raphael Talusan",
    authorUrl: "https://rtalusan13.github.io/",      // your name (top right) links here
    authorMark: "../assets/logo.png",                 // small round image beside your name; "" shows your initials
    repo: "https://github.com/rtalusan13/rtalusan13.github.io",
  };
  const EXAMPLES = ["examples/example-electronic-circuits.json", "examples/example-digital-logic.tsv", "examples/example-geol107-exam3.json"];

  Object.assign(S, { BRAND, LEVELS, LEARN_GAP, TEST_CHOICES, MATCH_PAIRS, MATCH_PENALTY, IDLE_CAP, IMAGE_MAX_MB, KATEX, EXAMPLES });
})(window.Study);
