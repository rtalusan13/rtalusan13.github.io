#!/usr/bin/env bash
# setup-study.sh: adds the hidden study page (study/) to your website, then
# starts the preview server and opens it.
#
#   bash setup-study.sh                  run it inside your website folder
#   bash setup-study.sh ~/website        or give the folder's path
#   bash setup-study.sh --force          replace the page files if study/ exists
#   bash setup-study.sh --no-serve       only write the files
#   PORT=8080 bash setup-study.sh        use another port (default 8000)
#
# It only writes files inside study/. Nothing else in the site changes, and
# the portfolio has no link to the page.
set -euo pipefail

REPO="."; FORCE=0; SERVE=1; PORT="${PORT:-8000}"
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    --no-serve) SERVE=0 ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
    *) REPO="$arg" ;;
  esac
done

cd "$REPO"
if [ ! -f index.html ] || [ ! -f js/layout.js ]; then
  echo "This doesn't look like your website folder: no index.html and js/layout.js in $(pwd)" >&2
  echo "Run it from that folder, or give the path: bash setup-study.sh ~/website" >&2
  exit 1
fi
if [ -e study/index.html ] && [ "$FORCE" -ne 1 ]; then
  echo "study/ already exists. Run again with --force to replace the page files." >&2
  echo "(Your decks and progress live in the browser, so replacing the files doesn't touch them.)" >&2
  exit 1
fi

mkdir -p study/examples/images
echo "Writing the study page into $(pwd)/study"

cat > study/index.html <<'__STUDY_FILE_END__'
<!DOCTYPE html>
<html lang="en">
<!--
  STUDY PAGE (hidden): flashcards, learn, test and match from your own deck files.
  Not linked from anywhere on the portfolio and not indexed by search engines;
  open it at /study/.

  Files:
    study.js          everything the page does
    study.css         its look (dark, separate from the portfolio's styles)
    FORMAT.md         the deck file format, plus a prompt for a chatbot
    deck.schema.json  the same format as a JSON Schema
    examples/         two sample decks and an image ("Load example decks" imports them)

  Decks, images and progress are saved in this browser, never uploaded.
-->
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex, nofollow">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#0d0f13">
  <title>Study</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect x='3' y='7' width='22' height='16' rx='3' fill='%232a3040'/%3E%3Crect x='7' y='10' width='22' height='16' rx='3' fill='%238ab4ff'/%3E%3C/svg%3E">
  <link rel="stylesheet" href="study.css">
  <script src="study.js" defer></script>
</head>
<body>
  <main id="app">
    <noscript><p class="note">This page needs JavaScript.</p></noscript>
  </main>
  <div class="drop-overlay" hidden><p>Drop deck files to import</p></div>
  <div class="toast" role="status" hidden></div>
</body>
</html>
__STUDY_FILE_END__
echo "  study/index.html"

cat > study/study.css <<'__STUDY_FILE_END__'
/* =========================================================
   STUDY PAGE STYLES (dark, deliberately plain; separate from the portfolio)
   Mastery colors: m1 Learning (red), m2 Familiar (amber), m3 Mastered (green), m0 New (gray)
   ========================================================= */
:root {
  color-scheme: dark;
  --bg: #0d0f13;
  --panel: #151821;
  --panel-2: #1b1f2a;
  --line: #262b37;
  --line-2: #343b4a;
  --text: #e6e8ee;
  --muted: #a3abba;
  --faint: #6f788a;
  --accent: #8ab4ff;
  --accent-ink: #0b1020;
  --m0: #4a5163;
  --m1: #f28b82;
  --m2: #f6c453;
  --m3: #7fd1a0;
  --radius: 12px;
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }              /* "hidden" always wins over a button's display */
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
}
#app { max-width: 920px; margin: 0 auto; padding: 28px 16px 72px; }
h1, h2, h3, p { margin: 0; }
a { color: var(--accent); }
button, select, textarea, input { font: inherit; color: inherit; }
button { cursor: pointer; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.muted { color: var(--muted); }
.small { font-size: 0.875rem; }
.note { padding: 10px 14px; border-radius: 10px; background: var(--panel-2); color: var(--muted); }
.note.warn { border: 1px solid #5c4a1f; color: #f3d9a4; background: #221c0f; }
kbd { font: 600 0.75rem/1 ui-monospace, SFMono-Regular, Menlo, monospace; padding: 2px 5px; border-radius: 4px; background: rgb(255 255 255 / 0.08); }

/* ---------- Buttons ---------- */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 14px;
  border: 1px solid var(--line-2);
  border-radius: 9px;
  background: var(--panel-2);
  color: var(--text);
  font-size: 0.9375rem;
  text-decoration: none;
  white-space: nowrap;
  transition: border-color 0.15s, background-color 0.15s;
}
.btn:hover { border-color: #4b5468; background: #212634; }
.btn.primary { background: var(--accent); border-color: transparent; color: var(--accent-ink); font-weight: 600; }
.btn.primary:hover { background: #a3c4ff; }
.btn.quiet { background: transparent; color: var(--muted); }
.btn.danger { border-color: var(--m1); color: var(--m1); }
.linkish { padding: 0; border: 0; background: none; color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }
.panel { padding: 18px 20px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--panel); }

/* ---------- Deck list ---------- */
.lib-head { margin-bottom: 20px; }
.lib-head h1 { font-size: 1.75rem; letter-spacing: -0.01em; }
.lib-head p { margin-top: 4px; }
.import { display: grid; gap: 12px; margin-top: 16px; }
.import-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.sep { color: var(--faint); }
.paste summary { cursor: pointer; color: var(--muted); font-size: 0.9375rem; }
.paste textarea {
  display: block;
  width: 100%;
  margin: 10px 0;
  padding: 10px 12px;
  border: 1px solid var(--line-2);
  border-radius: 8px;
  background: var(--bg);
  font: 0.8125rem/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
  resize: vertical;
}
.report { margin-top: 12px; }
.report-box { display: grid; gap: 12px; }
.report-item { padding-left: 12px; border-left: 3px solid var(--m3); }
.report-item.bad { border-left-color: var(--m1); }
.report-item.bad b { color: var(--m1); }
.report-item.ok b { color: var(--m3); }
.warnings { margin: 6px 0 0; padding-left: 18px; color: #f3d9a4; font-size: 0.875rem; }
.snippet { margin: 8px 0 0; padding: 10px 12px; overflow-x: auto; border-radius: 8px; background: var(--bg); color: var(--muted); font: 0.8125rem/1.45 ui-monospace, SFMono-Regular, Menlo, monospace; }
.decks { display: grid; gap: 12px; margin-top: 20px; }
.empty { margin-top: 28px; text-align: center; }
.deck { display: grid; gap: 14px; }
.deck h2 { font-size: 1.125rem; }
.deck h2 a { color: var(--text); text-decoration: none; }
.deck h2 a:hover { text-decoration: underline; }
.deck-main { display: grid; gap: 6px; min-width: 0; }
.meta { color: var(--faint); }
.deck-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.deck-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; padding-top: 12px; border-top: 1px solid var(--line); color: var(--muted); }
.deck-foot .linkish { color: var(--muted); }
.deck-foot .linkish:hover { color: var(--text); }
.deck-foot .linkish.danger { color: var(--m1); }
.backup { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-left: auto; }
.backup .linkish { color: var(--accent); }
.backup input { accent-color: var(--accent); }
.warn-text { color: #f3d9a4; }
.lib-foot { margin-top: 28px; line-height: 1.5; }
@media (min-width: 760px) {
  .deck { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .deck-actions { justify-content: flex-end; max-width: 330px; }
  .deck-foot { grid-column: 1 / -1; }
}
@media (max-width: 759px) {
  .deck-actions .btn { flex: 1 1 40%; }
  .backup { margin-left: 0; }
}

/* Mastery bar */
.mastery { display: grid; gap: 6px; margin-top: 4px; }
.mbar { display: flex; height: 8px; overflow: hidden; border-radius: 99px; background: var(--m0); }
.mbar i { display: block; min-width: 3px; }
.mbar .m0 { background: var(--m0); }
.mbar .m1 { background: var(--m1); }
.mbar .m2 { background: var(--m2); }
.mbar .m3 { background: var(--m3); }
.mlegend { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 0.8125rem; color: var(--muted); }
.key { display: inline-flex; align-items: center; gap: 6px; }
.key::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--m0); }
.key.m1::before { background: var(--m1); }
.key.m2::before { background: var(--m2); }
.key.m3::before { background: var(--m3); }

/* ---------- Study screens ---------- */
.screen-head { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 8px 16px; }
.back { color: var(--muted); text-decoration: none; white-space: nowrap; }
.back:hover { color: var(--text); }
.deck-title { min-width: 0; overflow: hidden; font-size: 1.0625rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.modes { display: flex; padding: 3px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); }
.modes a { padding: 6px 12px; border-radius: 7px; color: var(--muted); font-size: 0.875rem; text-decoration: none; }
.modes a.on { background: var(--panel-2); color: var(--text); box-shadow: inset 0 0 0 1px var(--line-2); }
@media (max-width: 720px) {                         /* phones: back + title, then the four modes full width */
  .screen-head { grid-template-columns: auto 1fr; }
  .deck-title { white-space: normal; }
  .modes { grid-column: 1 / -1; }
  .modes a { flex: 1; text-align: center; padding-inline: 6px; }
}
.controls-wrap { margin: 18px 0 14px; }
.controls { display: flex; flex-wrap: wrap; gap: 10px 16px; }
.options-toggle { display: none; }
@media (max-width: 699px) {                         /* phones: menus fold away behind "Options" */
  .options-toggle { display: flex; justify-content: space-between; width: 100%; border-color: var(--line); }
  .options-toggle::after { content: "▾"; margin-left: 8px; color: var(--faint); }
  .controls-wrap.open .options-toggle::after { content: "▴"; }
  .options-toggle .muted { margin-left: auto; overflow: hidden; text-overflow: ellipsis; }
  .controls-wrap:not(.open) .controls { display: none; }
  .controls { margin-top: 10px; }
  .field select { min-width: 0; width: 100%; max-width: none; }
  .field { flex: 1 1 140px; }
}
.field { display: grid; gap: 4px; font-size: 0.75rem; color: var(--faint); letter-spacing: 0.04em; text-transform: uppercase; }
.field select {
  min-width: 150px;
  max-width: 260px;
  padding: 7px 10px;
  border: 1px solid var(--line-2);
  border-radius: 8px;
  background: var(--panel);
  font-size: 0.9375rem;
  letter-spacing: 0;
  text-transform: none;
}
.stage { position: relative; }
.empty-state { display: grid; justify-items: start; gap: 12px; }

/* Progress */
.progress { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.counter { min-width: 4.5em; color: var(--muted); font: 500 0.875rem ui-monospace, SFMono-Regular, Menlo, monospace; }
.pbar { flex: 1; height: 4px; overflow: hidden; border-radius: 4px; background: var(--line); }
.pbar i { display: block; height: 100%; background: var(--accent); transition: width 0.2s; }

/* The flashcard: two faces, flips on click */
.flash { height: clamp(260px, 52vh, 440px); perspective: 1600px; cursor: pointer; border-radius: 16px; -webkit-tap-highlight-color: transparent; }
.flash:focus-visible { outline-offset: 4px; }
.flash-inner { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; transition: transform 0.42s cubic-bezier(0.2, 0.7, 0.2, 1); }
.flash.flipped .flash-inner { transform: rotateY(180deg); }
.flash.no-anim .flash-inner { transition: none; }
.face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px 22px 16px;
  overflow-y: auto;
  border: 1px solid var(--line-2);
  border-radius: 16px;
  background: var(--panel);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}
.face.answer { transform: rotateY(180deg); background: #171b25; }
.flash.rated-1 .face { border-color: var(--m1); }
.flash.rated-2 .face { border-color: var(--m2); }
.flash.rated-3 .face { border-color: var(--m3); }
.face-top { display: flex; justify-content: space-between; gap: 10px; }
.face-label { color: var(--faint); font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase; }
.mlabel { display: inline-flex; align-items: center; gap: 6px; color: var(--faint); font-size: 0.75rem; }
.mlabel::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--m0); }
.mlabel.m1::before { background: var(--m1); }
.mlabel.m2::before { background: var(--m2); }
.mlabel.m3::before { background: var(--m3); }
.face-body { margin: auto 0; text-align: center; overflow-wrap: anywhere; }
.face-body.len-s { font-size: clamp(1.375rem, 4vw, 1.75rem); font-weight: 600; line-height: 1.3; }
.face-body.len-m { font-size: clamp(1.0625rem, 2.6vw, 1.3125rem); line-height: 1.45; }
.face-body.len-l { font-size: 1rem; line-height: 1.5; text-align: left; }
.face-body ul { display: inline-block; margin: 0; padding-left: 1.2em; text-align: left; }
.face-body li + li { margin-top: 4px; }
.face-foot { min-height: 1.4em; text-align: center; }
.hint-text { color: var(--muted); font-size: 0.9375rem; }
.card-img { display: block; max-width: 100%; max-height: 220px; margin: 6px auto; padding: 6px; border-radius: 8px; background: #fff; object-fit: contain; }
.face-body.has-img { width: 100%; }
.tile .card-img { max-height: 64px; margin: 2px auto; padding: 3px; }
.choice .card-img { max-height: 120px; margin: 4px 0; }
.img-missing { display: inline-block; margin: 4px 0; padding: 6px 10px; border: 1px dashed var(--line-2); border-radius: 8px; color: #f3d9a4; font-size: 0.8125rem; }
code { padding: 1px 5px; border-radius: 4px; background: rgb(255 255 255 / 0.08); font: 0.9em ui-monospace, SFMono-Regular, Menlo, monospace; }
.katex { font-size: 1.08em; }
.katex-display { margin: 0.4em 0; overflow-x: auto; overflow-y: hidden; }

/* Rating + navigation */
.rate-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; margin-top: 16px; }
.rate-label { width: 100%; text-align: center; }
.rate { min-width: 118px; }
.rate.m1 { border-color: rgb(242 139 130 / 0.45); }
.rate.m2 { border-color: rgb(246 196 83 / 0.45); }
.rate.m3 { border-color: rgb(127 209 160 / 0.45); }
.rate.m1:hover, .rate.m1.current { background: rgb(242 139 130 / 0.14); border-color: var(--m1); }
.rate.m2:hover, .rate.m2.current { background: rgb(246 196 83 / 0.14); border-color: var(--m2); }
.rate.m3:hover, .rate.m3.current { background: rgb(127 209 160 / 0.14); border-color: var(--m3); }
.nav-row { display: flex; justify-content: center; gap: 8px; margin-top: 12px; }
.keys { margin-top: 14px; text-align: center; }
.finish-row { margin-top: 8px; text-align: center; }
@media (hover: none) and (pointer: coarse) { .keys { display: none; } }
@media (max-width: 520px) {
  .rate { flex: 1; min-width: 0; padding-inline: 8px; }
  .rate kbd { display: none; }
  .nav-row .btn { flex: 1; }
}

/* Summary */
.summary { display: grid; gap: 14px; }
.summary .big, .match-done .big { font-size: 1.75rem; font-weight: 650; letter-spacing: -0.01em; }
.tally { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 0; padding: 0; list-style: none; color: var(--muted); }
.tally b { color: var(--text); }
.tally li { display: inline-flex; align-items: center; gap: 6px; }
.tally li::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--m0); }
.tally .m1::before { background: var(--m1); }
.tally .m2::before { background: var(--m2); }
.tally .m3::before { background: var(--m3); }
.summary-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.summary-actions .btn { white-space: normal; }

/* ---------- Test ---------- */
.test-q { display: grid; gap: 10px; min-height: 150px; }
.test-prompt { margin: auto 0; }
.choices { display: grid; gap: 8px; margin-top: 12px; }
@media (min-width: 760px) { .choices { grid-template-columns: 1fr 1fr; } }
.choice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--line-2);
  border-radius: 10px;
  background: var(--panel);
  text-align: left;
  line-height: 1.4;
  transition: border-color 0.12s, background-color 0.12s, opacity 0.12s;
}
.choice:hover:not([disabled]) { border-color: #4b5468; background: var(--panel-2); }
.choice kbd { flex: none; margin-top: 2px; }
.choice-text { min-width: 0; overflow-wrap: anywhere; }
.choice-text ul { margin: 0; padding-left: 1.1em; }
.choice[disabled] { cursor: default; }
.choice.right { border-color: var(--m3); background: #14261d; }
.choice.wrong { border-color: var(--m1); background: #2a1719; }
.choice.dim { opacity: 0.5; }
.test-nav { justify-content: flex-end; }
.missed { display: grid; gap: 10px; margin: 0; padding-left: 1.3em; }
.missed li { padding: 8px 0; border-bottom: 1px solid var(--line); }
.missed-a { margin-top: 4px; color: var(--m3); }

/* ---------- Match ---------- */
.match-intro { display: grid; justify-items: start; gap: 12px; }
.big-btn { min-width: 160px; min-height: 48px; font-size: 1.0625rem; }
.match-bar { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 18px; margin-bottom: 12px; }
.timer-wrap { position: relative; font: 650 1.75rem/1 ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.timer-wrap .unit { color: var(--faint); font-size: 1rem; }
.match-bar .linkish { margin-left: auto; }
.penalty { position: absolute; left: 100%; top: -6px; margin-left: 30px; color: var(--m1); font-size: 0.9375rem; animation: float-up 0.9s ease-out forwards; pointer-events: none; }
@keyframes float-up { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-16px); } }
.match-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.tile {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 128px;
  padding: 10px;
  overflow: hidden;
  border: 1px solid var(--line-2);
  border-radius: 10px;
  background: var(--panel);
  text-align: center;
  line-height: 1.3;
  transition: border-color 0.12s, background-color 0.12s, opacity 0.25s 0.12s, transform 0.25s 0.12s;
  -webkit-tap-highlight-color: transparent;
}
.tile:hover { border-color: #4b5468; }
.tile-text { max-width: 100%; overflow-wrap: anywhere; }
.tile-text ul { margin: 0; padding-left: 1.1em; text-align: left; }
.tile.sel { border-color: var(--accent); background: #18213a; box-shadow: inset 0 0 0 1px var(--accent); }
.tile.wrong { border-color: var(--m1); background: #2a1719; animation: shake 0.4s; }
.tile.matched { border-color: var(--m3); background: #14261d; opacity: 0; transform: scale(0.94); pointer-events: none; }
@keyframes shake { 20%, 60% { transform: translateX(-5px); } 40%, 80% { transform: translateX(5px); } }
@media (max-width: 640px) {
  .match-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .tile { height: 112px; padding: 8px; }
}
@media (max-width: 380px) { .tile { height: 100px; } }
.match-done { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; background: rgb(13 15 19 / 0.6); }
.match-done .panel { display: grid; gap: 10px; width: min(420px, 100%); text-align: center; box-shadow: 0 20px 60px rgb(0 0 0 / 0.5); }
.match-done .summary-actions { justify-content: center; }

/* ---------- Overlays ---------- */
.drop-overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; background: rgb(13 15 19 / 0.85); border: 3px dashed var(--accent); }
.drop-overlay[hidden], .toast[hidden] { display: none; }
.drop-overlay p { font-size: 1.25rem; font-weight: 600; }
.toast {
  position: fixed;
  left: 50%;
  bottom: max(20px, env(safe-area-inset-bottom));
  z-index: 60;
  max-width: calc(100vw - 32px);
  padding: 10px 16px;
  border: 1px solid var(--line-2);
  border-radius: 10px;
  background: #222736;
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.45);
  font-size: 0.9375rem;
  transform: translateX(-50%);
}

@media (prefers-reduced-motion: reduce) {
  .flash-inner, .tile, .pbar i { transition: none; }
  .tile.wrong { animation: none; }
}
__STUDY_FILE_END__
echo "  study/study.css"

cat > study/study.js <<'__STUDY_FILE_END__'
// =========================================================
// STUDY PAGE: flashcards, learn, test and match from your own deck files.
// The deck format is documented in FORMAT.md (and deck.schema.json).
//
// Screens (the part after # in the address):
//   #/                 deck list: import, export, backups, progress per deck
//   #/cards/<deck-id>  flashcards: flip, rate mastery 1-3, session summary
//   #/learn/<deck-id>  learn: cards you don't know keep coming back until Mastered
//   #/test/<deck-id>   test: multiple choice, score, missed cards
//   #/match/<deck-id>  match: 6 terms + 6 definitions against the clock
//
// Where things are saved (this browser only, never uploaded):
//   localStorage "study:v1:index"       list of deck ids
//   localStorage "study:v1:deck:<id>"   { deck, progress, prefs, added }
//   IndexedDB "study" / images          image files imported with a deck ("<id>|<path>")
//   IndexedDB "study" / handles         linked auto-save files (Chrome/Edge)
// Export downloads the deck file with a "progress" section; importing that
// file anywhere merges the progress back in (newest result per card wins).
// =========================================================
(function () {
  "use strict";

  /* ---------- Settings you might want to change ---------- */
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
  const EXAMPLES = ["examples/example-electronic-circuits.json", "examples/example-digital-logic.tsv"];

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
    scheduleBackup(rec.deck.id);
  }
  function removeDeck(id) {
    store.del("deck:" + id);
    store.del("backup:" + id);
    store.set("index", (store.get("index") || []).filter(x => x !== id));
    idb.delPrefix("images", id + "|").catch(() => {});
    idb.del("handles", id).catch(() => {});
    handles.delete(id);
  }
  function cardProgress(rec, id) {
    return rec.progress.cards[id] || (rec.progress.cards[id] = { mastery: 0, seen: 0, history: [], lastStudied: null });
  }
  const mastery = (rec, id) => (rec.progress.cards[id] && rec.progress.cards[id].mastery) || 0;

  // Ask the browser not to clear this site's storage on its own (granted
  // silently by some browsers, ignored by others).
  let persisted = false;
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(v => { persisted = v; }).catch(() => {});
  const askPersist = () => { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(v => { persisted = v; }).catch(() => {}); };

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
    return { deck, progress: cleanProgress(obj.progress), warnings };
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
  function importText(text, filename, base) {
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
    const old = load(n.deck.id);
    if (base) n.deck.base = base;
    else if (old && old.deck.base) n.deck.base = old.deck.base;
    let message;
    if (!old) {
      save({ deck: n.deck, progress: n.progress, prefs: defaultPrefs(), added: now() });
      message = 'Added "' + n.deck.title + '": ' + plural(n.deck.cards.length, "card") + ".";
    } else {
      const oldIds = new Set(old.deck.cards.map(c => c.id)), newIds = new Set(n.deck.cards.map(c => c.id));
      const added = n.deck.cards.filter(c => !oldIds.has(c.id)).length;
      const removed = [...oldIds].filter(x => !newIds.has(x)).length;
      old.deck = n.deck;
      old.progress = mergeProgress(old.progress, n.progress);
      save(old);
      const kept = n.deck.cards.filter(c => old.progress.cards[c.id] && old.progress.cards[c.id].seen).length;
      message = 'Updated "' + n.deck.title + '": ' + plural(n.deck.cards.length, "card") + " (" + added + " new, " + removed + " removed). Progress kept for " + plural(kept, "studied card") + ".";
    }
    askPersist();
    return { ok: true, name: filename, message, warnings, id: n.deck.id };
  }
  function tryImport(text, filename, base) {
    try { return importText(text, filename, base); }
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
    out.progress = { exported: now(), updated: rec.progress.updated, cards, sessions: rec.progress.sessions, bestMatch: rec.progress.bestMatch };
    return JSON.stringify(out, null, 2) + "\n";
  }
  function exportDeck(id, auto) {
    const rec = load(id);
    if (!rec) return;
    download(rec.deck.id + ".json", exportText(rec));
    toast(auto ? "Backup downloaded: " + rec.deck.id + ".json" : "Downloaded " + rec.deck.id + ".json with your progress" + (imageRefs(rec.deck).size ? " (images stay separate)" : ""));
  }

  /* =========================================================
     Automatic backups
       Chrome/Edge: link a file once; every change is saved into it.
       Other browsers: optionally download a backup after each session.
     ========================================================= */
  const canLink = typeof window.showSaveFilePicker === "function";
  const backupTimers = {};
  const handles = new Map();                         // linked files, kept in memory during a visit (and in IndexedDB between visits)
  function getHandle(id) {
    if (handles.has(id)) return Promise.resolve(handles.get(id));
    return idb.get("handles", id).then(h => { if (h) handles.set(id, h); return h || null; });
  }
  async function writeBackup(id, handle) {
    const rec = load(id);
    if (!rec) return;
    const w = await handle.createWritable();
    await w.write(exportText(rec));
    await w.close();
    store.set("backup:" + id, { name: handle.name, at: now() });
  }
  function scheduleBackup(id) {
    if (!canLink) return;
    clearTimeout(backupTimers[id]);
    backupTimers[id] = setTimeout(async () => {
      try {
        const handle = await getHandle(id);
        if (!handle || (await handle.queryPermission({ mode: "readwrite" })) !== "granted") return;   // "Resume" in the deck list asks again
        await writeBackup(id, handle);
      } catch (_) { /* file moved or deleted: the deck list shows it */ }
    }, 1500);
  }
  async function linkBackup(id) {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: id + ".json", types: [{ description: "Study deck", accept: { "application/json": [".json"] } }] });
      handles.set(id, handle);
      await idb.put("handles", id, handle).catch(() => {});   // remembered for later visits where the browser allows it
      await writeBackup(id, handle);
      toast("Auto-saving to " + handle.name);
    } catch (e) {
      if (e.name !== "AbortError") toast("Couldn't link the file (" + e.message + ")");
    }
    if (!location.hash || location.hash === "#/") viewLibrary();
  }
  function sessionEnded(rec) {                       // the end of any study session
    if (!canLink && rec.prefs.autoDownload) exportDeck(rec.deck.id, true);
  }
  function backupControl(rec) {
    const id = rec.deck.id;
    if (!canLink) {
      const cb = el("input", { type: "checkbox", onchange: e => {
        const fresh = load(id);
        fresh.prefs.autoDownload = e.target.checked;
        save(fresh);
        toast(e.target.checked ? "A backup file will download when you finish each session" : "Automatic backup downloads off");
      } });
      cb.checked = !!rec.prefs.autoDownload;
      return el("label", { class: "backup" }, cb, " Download a backup after each session");
    }
    const box = el("span", { class: "backup" }, "Auto-save: …");
    getHandle(id).then(async handle => {
      if (!handle) {
        box.replaceChildren("Auto-save off · ", el("button", { class: "linkish", onclick: () => linkBackup(id) }, "Save progress to a file automatically"));
        return;
      }
      const perm = await handle.queryPermission({ mode: "readwrite" });
      const info = store.get("backup:" + id);
      box.replaceChildren(...[
        "Auto-saving to ", el("b", {}, handle.name), info && info.at ? " (" + ago(info.at) + ")" : "", " · ",
        perm === "granted" ? null : el("button", { class: "linkish", onclick: async () => {
          if ((await handle.requestPermission({ mode: "readwrite" })) === "granted") { await writeBackup(id, handle).catch(() => toast("Couldn't write to " + handle.name)); viewLibrary(); }
        } }, "Resume"),
        perm === "granted" ? null : " · ",
        el("button", { class: "linkish", onclick: async () => { handles.delete(id); await idb.del("handles", id).catch(() => {}); store.del("backup:" + id); viewLibrary(); } }, "Stop"),
      ].filter(x => x != null));
    }).catch(() => box.replaceChildren("Auto-save isn't available here"));
    return box;
  }

  /* =========================================================
     Images: ![description](path or https:// link) inside card text.
     Paths point at image files imported with the deck (kept in IndexedDB).
     ========================================================= */
  const IMG_RE = /!\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?\s*\)/g;
  const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
  const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", bmp: "image/bmp" };
  const isLink = src => /^(https?:\/\/|data:image\/)/i.test(src);
  const isRelImage = src => IMAGE_EXT.test(src) && !/(^|\/)\.\.(\/|$)/.test(src) && !/^[a-z][a-z0-9+.-]*:/i.test(src);
  const normPath = p => String(p).trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/^\/+/, "").toLowerCase();
  function imageRefs(deck) {                         // relative image paths the deck uses
    const refs = new Set();
    deck.cards.forEach(c => [c.front, c.back, c.hint || ""].forEach(t => {
      for (const m of t.matchAll(IMG_RE)) if (!isLink(m[2]) && isRelImage(m[2])) refs.add(normPath(m[2]));
    }));
    return refs;
  }
  const urlCache = new Map();
  function forgetURL(key) { if (urlCache.has(key)) { URL.revokeObjectURL(urlCache.get(key)); urlCache.delete(key); } }
  function resolveImages(node, deck) {
    return Promise.all([...node.querySelectorAll("img[data-src]")].map(img => {
      const src = img.getAttribute("data-src");
      img.removeAttribute("data-src");
      const settled = () => new Promise(ok => {
        if (img.complete && img.naturalWidth) return ok();
        img.addEventListener("load", ok, { once: true });
        img.addEventListener("error", ok, { once: true });
      });
      const missing = why => { if (img.isConnected || img.parentNode) img.replaceWith(el("span", { class: "img-missing" }, why + ": " + src)); };
      const show = url => { img.addEventListener("error", () => missing("Image didn't load"), { once: true }); img.src = url; return settled(); };
      if (isLink(src)) return show(src);
      const key = deck.id + "|" + normPath(src);
      if (urlCache.has(key)) return show(urlCache.get(key));
      return idb.get("images", key).catch(() => null).then(blob => {
        if (blob) { const url = URL.createObjectURL(blob); urlCache.set(key, url); return show(url); }
        if (deck.base) return show(new URL(src, deck.base).href);
        missing("Image not imported yet");
      });
    }));
  }
  const relPathOf = f => normPath(f.relPath || f.webkitRelativePath || f.name);
  // Store image files for the decks that mention them (matched by path, then by file name).
  async function storeImages(files, ids) {
    const decks = ids.map(load).filter(Boolean).map(r => ({ deck: r.deck, refs: [...imageRefs(r.deck)] }));
    let stored = 0;
    const unmatched = [], tooBig = [], failed = [];
    for (const f of files) {
      if (f.size > IMAGE_MAX_MB * 1048576) { tooBig.push(f.name); continue; }
      const rel = relPathOf(f), base = rel.split("/").pop();
      const hits = [];
      decks.forEach(({ deck, refs }) => refs.forEach(ref => {
        if (ref === rel || rel.endsWith("/" + ref) || ref.endsWith("/" + rel) || ref.split("/").pop() === base) hits.push(deck.id + "|" + ref);
      }));
      if (!hits.length) { unmatched.push(f.name); continue; }
      try {
        const ext = (base.split(".").pop() || "").toLowerCase();
        const blob = new Blob([await f.arrayBuffer()], { type: MIME[ext] || f.type || "application/octet-stream" });
        for (const key of hits) { await idb.put("images", key, blob); forgetURL(key); }
        stored++;
      } catch (e) { failed.push(f.name); }
    }
    const warnings = [];
    if (unmatched.length) warnings.push("Not used by any deck: " + unmatched.slice(0, 8).join(", ") + (unmatched.length > 8 ? " and " + (unmatched.length - 8) + " more" : "") + ".");
    if (tooBig.length) warnings.push("Over " + IMAGE_MAX_MB + " MB, skipped: " + tooBig.join(", ") + ".");
    if (failed.length) warnings.push("Couldn't save (storage full or blocked?): " + failed.join(", ") + ".");
    return { ok: stored > 0, name: plural(files.length, "image file"), message: stored ? "Stored " + plural(stored, "image") + "." : "No images stored.", warnings };
  }
  async function missingImages(deck) {
    const refs = [...imageRefs(deck)];
    if (!refs.length || deck.base) return [];
    const have = new Set(await idb.keys("images", deck.id + "|").catch(() => []));
    return refs.filter(r => !have.has(deck.id + "|" + r));
  }

  /* =========================================================
     Card text: plain text + **bold**, *italic*, `code`, "- " bullets,
     line breaks, images, and $math$ when the deck has "math": true.
     Everything is HTML-escaped first, so deck files can't inject markup.
     ========================================================= */
  function richHTML(text, math) {
    const kept = [];
    const keep = html => "\u0000" + (kept.push(html) - 1) + "\u0000";
    let s = String(text).replace(/\u0000/g, "");
    s = s.replace(IMG_RE, (all, alt, src) => keep(isLink(src) || isRelImage(src)
      ? '<img class="card-img" alt="' + esc(alt) + '" data-src="' + esc(src) + '" draggable="false">'
      : esc(all)));
    if (math) s = s.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$/g, m => keep(esc(m)));
    s = s.replace(/`([^`\n]+)`/g, (m, c) => keep("<code>" + esc(c) + "</code>"));
    s = esc(s)
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g, "$1<em>$2</em>");
    let html = "", list = false;
    s.split("\n").forEach((line, k, all) => {
      const bullet = /^\s*[-•]\s+(.*)$/.exec(line);
      if (bullet) { html += (list ? "" : "<ul>") + "<li>" + bullet[1] + "</li>"; list = true; return; }
      if (list) { html += "</ul>"; list = false; }
      html += line + (k < all.length - 1 && !/^\s*[-•]\s+/.test(all[k + 1]) ? "<br>" : "");
    });
    if (list) html += "</ul>";
    return html.replace(/\u0000(\d+)\u0000/g, (m, i) => kept[i]);
  }

  let katexLoading = null;
  function loadKatex() {
    if (window.renderMathInElement) return Promise.resolve();
    if (katexLoading) return katexLoading;
    const script = ([src, sri]) => new Promise((ok, bad) => {
      document.head.append(el("script", { src, integrity: sri, crossorigin: "anonymous", onload: ok, onerror: bad }));
    });
    if (!document.querySelector("link[data-katex]")) document.head.append(el("link", { rel: "stylesheet", href: KATEX.css[0], integrity: KATEX.css[1], crossorigin: "anonymous", "data-katex": "" }));
    katexLoading = script(KATEX.js).then(() => script(KATEX.auto)).catch(err => {
      katexLoading = null;
      toast("Math couldn't load (offline?), so formulas show as plain text.");
      throw err;
    });
    return katexLoading;
  }
  // Fill an element with card text; the promise settles once math and images are drawn.
  function setRich(node, text, deck) {
    const math = !!(deck.settings && deck.settings.math);
    node.innerHTML = richHTML(text, math);
    const jobs = [resolveImages(node, deck)];
    if (math && /[$\\]/.test(text)) {
      jobs.push(loadKatex().then(() => {
        if (!node.isConnected) return;
        window.renderMathInElement(node, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "\\[", right: "\\]", display: true },
            { left: "$", right: "$", display: false },
            { left: "\\(", right: "\\)", display: false },
          ],
          throwOnError: false,
          strict: "ignore",
          trust: false,
        });
      }).catch(() => {}));
    }
    return Promise.all(jobs).catch(() => {});
  }
  const lengthClass = t => (/!\[[^\]\n]*\]\(/.test(t) ? "len-m has-img" : t.length < 60 ? "len-s" : t.length < 220 ? "len-m" : "len-l");

  /* =========================================================
     Shared bits for the study screens
     ========================================================= */
  function counts(rec) {
    const c = [0, 0, 0, 0];
    rec.deck.cards.forEach(card => { c[mastery(rec, card.id)]++; });
    return c;
  }
  function masteryBar(rec) {
    const c = counts(rec);
    const bar = el("div", { class: "mbar", role: "img", "aria-label": LEVELS.map(l => c[l.n] + " " + l.name.toLowerCase()).join(", ") + ", " + c[0] + " new" });
    [3, 2, 1, 0].forEach(n => { if (c[n]) bar.append(el("i", { class: "m" + n, style: "flex-grow:" + c[n] })); });
    const legend = el("p", { class: "mlegend" },
      [3, 2, 1].map(n => el("span", { class: "key m" + n }, c[n] + " " + LEVELS[n - 1].name.toLowerCase())),
      el("span", { class: "key m0" }, c[0] + " new"));
    return el("div", { class: "mastery" }, bar, legend);
  }
  function tagsOf(deck) {
    const order = [], count = {};
    deck.cards.forEach(c => (c.tags || []).forEach(t => { if (!(t in count)) { order.push(t); count[t] = 0; } count[t]++; }));
    return order.map(t => ({ tag: t, n: count[t] }));
  }
  const SHOW = [
    ["all", "All cards"],
    ["notmastered", "Not mastered yet"],
    ["learning", "Learning only"],
    ["new", "New (never rated)"],
  ];
  function filtered(rec, prefs) {
    return rec.deck.cards.filter(c => {
      if (prefs.tag && !(c.tags || []).includes(prefs.tag)) return false;
      const m = mastery(rec, c.id);
      if (prefs.show === "notmastered") return m < 3;
      if (prefs.show === "learning") return m === 1;
      if (prefs.show === "new") return m === 0;
      return true;
    });
  }
  function select(label, value, options, onchange) {
    const s = el("select", { onchange: e => onchange(e.target.value) }, options.map(([v, t]) => el("option", { value: v }, t)));
    s.value = value;
    if (s.value !== value) s.value = options[0][0];
    return el("label", { class: "field" }, el("span", {}, label), s);
  }
  const filterLabel = p => [p.tag || "All topics", (SHOW.find(x => x[0] === p.show) || SHOW[0])[1]].join(", ");
  // Topic / Cards (+ extra) menus. On phones they fold behind an "Options" button.
  function filterControls(rec, onchange, extra) {
    const p = rec.prefs;
    const tags = tagsOf(rec.deck);
    const summary = el("span", { class: "muted" }, filterLabel(p));
    const set = (k, v) => { p[k] = v; save(rec); summary.textContent = filterLabel(p); onchange(); };
    const wrap = el("div", { class: "controls-wrap" });
    const toggle = el("button", { class: "btn quiet options-toggle", "aria-expanded": "false",
      onclick: () => toggle.setAttribute("aria-expanded", String(wrap.classList.toggle("open"))) }, el("span", {}, "Options"), summary);
    wrap.append(toggle, el("div", { class: "controls" },
      tags.length ? select("Topic", p.tag, [["", "All topics"]].concat(tags.map(t => [t.tag, t.tag + " (" + t.n + ")"])), v => set("tag", v)) : null,
      select("Cards", p.show, SHOW, v => set("show", v)),
      extra ? extra(set) : null));
    return wrap;
  }
  const MODES = [["cards", "Flashcards"], ["learn", "Learn"], ["test", "Test"], ["match", "Match"]];
  function screenHead(rec, mode) {
    const id = encodeURIComponent(rec.deck.id);
    return el("header", { class: "screen-head" },
      el("a", { class: "back", href: "#/" }, "← Decks"),
      el("h1", { class: "deck-title" }, rec.deck.title),
      el("nav", { class: "modes", "aria-label": "Study mode" },
        MODES.map(([m, label]) => el("a", { href: "#/" + m + "/" + id, class: m === mode ? "on" : null, "aria-current": m === mode ? "page" : null }, label))));
  }
  function newSession(mode, filter) {
    return { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), mode, started: now(), ended: null, seconds: 0, filter };
  }
  function recordSession(rec, session) {
    session.ended = now();
    session.seconds = Math.round(session.seconds * 10) / 10;
    const at = rec.progress.sessions.findIndex(s => s.id === session.id);
    if (at >= 0) rec.progress.sessions[at] = Object.assign({}, session);
    else rec.progress.sessions.push(Object.assign({}, session));
    if (rec.progress.sessions.length > 300) rec.progress.sessions.splice(0, rec.progress.sessions.length - 300);
    rec.progress.updated = now();
    save(rec);
  }
  // Study time = time between actions, with long pauses capped.
  function activityClock() {
    let last = Date.now();
    return session => { const t = Date.now(); if (session) session.seconds += Math.min(t - last, IDLE_CAP * 1000) / 1000; last = t; };
  }
  let pendingIds = null;                             // a set of cards handed from one screen to the next (e.g. missed test questions -> Learn)

  /* =========================================================
     Screen 1: deck list + import
     ========================================================= */
  let lastReport = [];
  function viewLibrary() {
    document.title = "Study";
    const ids = deckIds();
    const fileInput = el("input", { type: "file", accept: ".json,.tsv,.txt,application/json,text/plain,text/tab-separated-values,image/*", multiple: true, hidden: true,
      onchange: e => { importFiles([...e.target.files]); e.target.value = ""; } });
    const folderInput = el("input", { type: "file", webkitdirectory: true, multiple: true, hidden: true,
      onchange: e => { importFiles([...e.target.files]); e.target.value = ""; } });
    const paste = el("textarea", { rows: 7, spellcheck: "false", placeholder: "Paste a deck here: the JSON (or a chatbot reply containing it), or tab-separated lines" });
    mount(
      el("header", { class: "lib-head" },
        el("h1", {}, "Study"),
        el("p", { class: "muted" }, "Flashcards, learn, test and match from your own deck files. Decks and progress stay in this browser.")),
      store.ok ? null : el("p", { class: "note warn" }, "This browser is blocking storage (private window?), so progress will be lost when you close the tab. Use Export to keep it."),
      el("section", { class: "panel import" },
        el("div", { class: "import-row" },
          el("button", { class: "btn primary", onclick: () => fileInput.click() }, "Import files"),
          "webkitdirectory" in folderInput ? el("button", { class: "btn", onclick: () => folderInput.click() }, "Import a folder") : null,
          el("span", { class: "muted small" }, "or drop deck files (and their images) anywhere on this page"),
          fileInput, folderInput),
        el("details", { class: "paste" },
          el("summary", {}, "Paste text instead"),
          paste,
          el("button", { class: "btn", onclick: () => { if (paste.value.trim()) { showReport([tryImport(paste.value, "pasted text")]); paste.value = ""; } } }, "Import pasted text")),
        el("div", { class: "import-row small" },
          el("button", { class: "linkish", onclick: loadExamples }, "Load example decks"),
          el("span", { class: "sep" }, "·"),
          el("button", { class: "linkish", onclick: copyPrompt }, "Copy chatbot prompt"),
          el("span", { class: "sep" }, "·"),
          el("a", { href: "FORMAT.md", target: "_blank", rel: "noopener" }, "File format"))),
      el("div", { class: "report" }),
      ids.length
        ? el("section", { class: "decks", "aria-label": "Your decks" }, ids.map(id => deckRow(load(id))))
        : el("p", { class: "empty muted" }, "No decks yet. Import a deck file, paste one, or load the examples to try it out."),
      el("footer", { class: "lib-foot small muted" },
        persisted
          ? "Progress is saved in this browser, and the browser has agreed not to clear it on its own. Export or auto-save keeps a copy elsewhere."
          : "Progress is saved in this browser only. Safari clears a site's saved data after 7 days of browsing without visiting it, so turn on a backup below each deck or Export now and then."));
    renderReport();
    fetchPrompt().catch(() => {});
  }

  function deckRow(rec) {
    const id = encodeURIComponent(rec.deck.id);
    const p = rec.progress;
    const last = p.sessions.length ? p.sessions[p.sessions.length - 1].ended || p.sessions[p.sessions.length - 1].started : null;
    const tags = tagsOf(rec.deck);
    const meta = [plural(rec.deck.cards.length, "card"), tags.length ? plural(tags.length, "topic") : null,
      last ? "studied " + ago(last) : "not studied yet", p.bestMatch ? "best match " + p.bestMatch.toFixed(1) + " s" : null].filter(Boolean).join(" · ");
    const confirmBtn = (label, ask, action) => {
      const b = el("button", { class: "linkish", onclick: () => {
        if (b.dataset.armed) { action(); return; }
        b.dataset.armed = "1"; b.textContent = ask; b.classList.add("danger");
        setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = label; b.classList.remove("danger"); } }, 3500);
      } }, label);
      return b;
    };
    const missingNote = el("p", { class: "small warn-text", hidden: true });
    missingImages(rec.deck).then(miss => {
      if (!miss.length) return;
      missingNote.textContent = plural(miss.length, "image is", "images are") + " missing: " + miss.slice(0, 4).join(", ") + (miss.length > 4 ? "…" : "") + ". Drop the image files on this page to add them.";
      missingNote.hidden = false;
    });
    return el("article", { class: "deck panel", "data-id": rec.deck.id },
      el("div", { class: "deck-main" },
        el("h2", {}, el("a", { href: "#/cards/" + id }, rec.deck.title)),
        rec.deck.description ? el("p", { class: "muted" }, rec.deck.description) : null,
        el("p", { class: "meta small" }, meta),
        masteryBar(rec),
        missingNote),
      el("div", { class: "deck-actions" },
        el("a", { class: "btn primary", href: "#/cards/" + id }, "Flashcards"),
        el("a", { class: "btn", href: "#/learn/" + id }, "Learn"),
        el("a", { class: "btn", href: "#/test/" + id }, "Test"),
        el("a", { class: "btn", href: "#/match/" + id }, "Match")),
      el("div", { class: "deck-foot small" },
        el("button", { class: "linkish", onclick: () => exportDeck(rec.deck.id), title: "Download this deck with your progress" }, "Export"),
        confirmBtn("Reset progress", "Click again to reset", () => { const r = load(rec.deck.id); r.progress = emptyProgress(); save(r); toast("Progress reset"); viewLibrary(); }),
        confirmBtn("Remove", "Click again to remove", () => { removeDeck(rec.deck.id); toast("Removed " + rec.deck.title); viewLibrary(); }),
        backupControl(rec)));
  }

  function showReport(lines) { lastReport = lines; viewLibrary(); }
  function renderReport() {
    const box = app.querySelector(".report");
    if (!box || !lastReport.length) return;
    box.append(el("div", { class: "panel report-box" },
      lastReport.map(r => el("div", { class: "report-item " + (r.ok ? "ok" : "bad") },
        el("p", {}, el("b", {}, r.ok ? "Imported" : "Not imported"), " ", r.name && r.name !== "pasted text" ? el("span", { class: "muted" }, r.name + ": ") : null, r.message),
        r.snippet ? el("pre", { class: "snippet" }, r.snippet) : null,
        (r.warnings || []).length ? el("ul", { class: "warnings" }, r.warnings.map(w => el("li", {}, w))) : null)),
      el("button", { class: "linkish small", onclick: () => { lastReport = []; box.replaceChildren(); } }, "Dismiss")));
  }

  function readText(file) {
    return new Promise(ok => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => ok(null);
      r.readAsText(file);
    });
  }
  const isImageFile = f => IMAGE_EXT.test(f.name) || /^image\//.test(f.type || "");
  const isDeckFile = f => /\.(json|tsv|txt)$/i.test(f.name);
  async function importFiles(all) {
    if (cleanup) { const c = cleanup; cleanup = null; c(); }   // save the open session before decks change
    const files = all.filter(f => !/^\./.test(f.name));       // skip .DS_Store and other hidden files
    const decks = files.filter(f => !isImageFile(f) && (isDeckFile(f) || files.length === 1));
    const images = files.filter(isImageFile);
    const skipped = files.length - decks.length - images.length;
    const lines = [], newIds = [];
    for (const f of decks) {
      if (f.size > 5 * 1024 * 1024) { lines.push({ ok: false, name: f.name, message: "File is over 5 MB; is it really a deck?" }); continue; }
      const text = await readText(f);
      const r = text == null ? { ok: false, name: f.name, message: "Couldn't read the file." } : tryImport(text, f.name);
      if (r.ok) newIds.push(r.id);
      lines.push(r);
    }
    if (images.length) lines.push(await storeImages(images, newIds.length ? newIds : deckIds()));
    for (const r of lines) {
      if (!r.ok || !r.id) continue;
      const miss = await missingImages(load(r.id).deck);
      if (miss.length) r.warnings.push(plural(miss.length, "image", "images") + " not imported yet: " + miss.slice(0, 6).join(", ") + (miss.length > 6 ? "…" : "") + ". Import them with the deck (select them together, or import the folder), or drop them on the page later.");
    }
    if (skipped > 0) lines.push({ ok: true, name: "", message: "Skipped " + plural(skipped, "file") + " that " + (skipped === 1 ? "isn't" : "aren't") + " a deck (.json, .tsv, .txt) or an image." });
    lastReport = lines;
    if (location.hash && location.hash !== "#/") location.hash = "#/";   // the deck list shows the report
    else viewLibrary();
  }
  // Files dropped on the page, including whole folders.
  async function droppedFiles(dt) {
    const entries = [...(dt.items || [])].map(it => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null)).filter(Boolean);
    if (!entries.length) return [...dt.files];
    const out = [];
    async function walk(entry, path) {
      if (entry.isFile) {
        const f = await new Promise((ok, bad) => entry.file(ok, bad));
        f.relPath = path + f.name;
        out.push(f);
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        for (;;) {
          const batch = await new Promise((ok, bad) => reader.readEntries(ok, bad));
          if (!batch.length) break;
          for (const e of batch) await walk(e, path + entry.name + "/");
        }
      }
    }
    for (const e of entries) await walk(e, "");
    return out;
  }
  async function loadExamples() {
    const lines = [], ids = [];
    for (const path of EXAMPLES) {
      try {
        const res = await fetch(path, { cache: "no-store" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const r = tryImport(await res.text(), path.split("/").pop(), new URL(path, location.href).href);
        lines.push(r);
        if (r.ok) ids.push(r.id);
      } catch (e) {
        lines.push({ ok: false, name: path, message: "Couldn't load it (" + e.message + "). Open this page through the local server or the live site, not as a file." });
      }
    }
    showReport(lines);
  }
  // The prompt lives in FORMAT.md; it's fetched when the deck list opens, so the
  // click can copy straight away (Safari only allows copying right after a click).
  let promptText = null;
  function fetchPrompt() {
    if (promptText) return Promise.resolve(promptText);
    return fetch("FORMAT.md", { cache: "no-store" }).then(r => (r.ok ? r.text() : Promise.reject(new Error("HTTP " + r.status)))).then(md => {
      const block = /<!-- prompt:start -->\s*````?[a-z]*\n([\s\S]*?)\n````?\s*<!-- prompt:end -->/.exec(md);
      promptText = (block ? block[1] : md).trim() + "\n\n";
      return promptText;
    });
  }
  function copyPrompt() {
    const fail = () => toast("Couldn't copy; open File format and copy the prompt at the bottom");
    const done = () => toast("Prompt copied: paste it into a chatbot, then add your notes");
    if (!navigator.clipboard) return fail();
    if (promptText) navigator.clipboard.writeText(promptText).then(done, fail);
    else fetchPrompt().then(t => navigator.clipboard.writeText(t)).then(done, fail);
  }

  // Drop files anywhere
  let dragDepth = 0;
  const overlay = document.querySelector(".drop-overlay");
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  addEventListener("dragenter", e => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; overlay.hidden = false; });
  addEventListener("dragover", e => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener("dragleave", e => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) overlay.hidden = true; });
  addEventListener("drop", e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; overlay.hidden = true;
    droppedFiles(e.dataTransfer).then(importFiles).catch(() => importFiles([...e.dataTransfer.files]));
  });

  /* =========================================================
     Screens 2 and 3: flashcards and learn (same card, different queue)
       Flashcards: one pass in order; rating moves on.
       Learn: rate 3 and the card is done; 1 or 2 and it comes back later
              (LEARN_GAP), until every card is Mastered.
     ========================================================= */
  function viewCards(deckId, learn) {
    const rec = load(deckId);
    if (!rec) return notFound(deckId);
    const deck = rec.deck, prefs = rec.prefs;
    document.title = (learn ? "Learn · " : "Flashcards · ") + deck.title;
    const tick = activityClock();
    let queue = [], i = 0, flipped = false, session = null, rated = {}, viewed = new Set(), reviewIds = null, busy = false;
    let goal = 0, done = new Set(), attempts = { 1: 0, 2: 0, 3: 0 };

    const stage = el("div", { class: "stage" });
    const extra = set => [
      select("Order", prefs.order, [["deck", "Deck order"], ["shuffle", "Shuffled"], ["weak", "Weakest first"]], v => set("order", v)),
      select("Show first", prefs.side, [["front", "Term (front)"], ["back", "Definition (back)"]], v => set("side", v)),
    ];
    mount(screenHead(rec, learn ? "learn" : "cards"), filterControls(rec, () => start(null), extra), stage);

    const touch = () => tick(session);
    function commit() {
      if (!session || !viewed.size) return;
      session.viewed = viewed.size;
      if (learn) { session.rated = Object.assign({}, attempts); session.mastered = done.size; session.goal = goal; }
      else { session.rated = { 1: 0, 2: 0, 3: 0 }; Object.values(rated).forEach(n => { session.rated[n]++; }); }
      recordSession(rec, session);
    }

    function start(ids) {
      if (session) { touch(); commit(); }
      if (ids == null && pendingIds) { ids = pendingIds; pendingIds = null; }
      reviewIds = ids;
      let cards = ids ? deck.cards.filter(c => ids.includes(c.id)) : filtered(rec, prefs);
      if (prefs.order === "shuffle") cards = shuffle(cards.slice());
      if (prefs.order === "weak") {
        const rank = { 1: 0, 0: 1, 2: 2, 3: 3 };
        cards = shuffle(cards.slice()).sort((a, b) => rank[mastery(rec, a.id)] - rank[mastery(rec, b.id)]);
      }
      queue = cards; i = 0; rated = {}; viewed = new Set(); busy = false;
      goal = cards.length; done = new Set(); attempts = { 1: 0, 2: 0, 3: 0 };
      tick(null);
      session = newSession(learn ? "learn" : "flashcards", ids ? "Review of " + plural(ids.length, "card") : filterLabel(prefs));
      if (!queue.length) {
        stage.replaceChildren(el("div", { class: "panel empty-state" },
          el("p", {}, "No cards match these filters."),
          el("button", { class: "btn", onclick: () => { prefs.tag = ""; prefs.show = "all"; save(rec); route(); } }, "Show all cards")));
        return;
      }
      buildCard();
      show();
    }

    // Card markup (built once per session; the text changes per card)
    let card, qFace, aFace, qBody, aBody, qLabel, aLabel, hintBtn, hintText, counter, barFill, rateBtns, mLabel;
    function buildCard() {
      qLabel = el("p", { class: "face-label" });
      aLabel = el("p", { class: "face-label" });
      qBody = el("div", { class: "face-body" });
      aBody = el("div", { class: "face-body" });
      hintText = el("p", { class: "hint-text", hidden: true });
      hintBtn = el("button", { class: "linkish small hint-btn", onclick: e => { e.stopPropagation(); showHint(); } }, "Show hint");
      mLabel = el("span", { class: "mlabel" });
      qFace = el("div", { class: "face question" }, el("div", { class: "face-top" }, qLabel, mLabel), qBody, el("div", { class: "face-foot" }, hintBtn, hintText));
      aFace = el("div", { class: "face answer" }, el("div", { class: "face-top" }, aLabel), aBody);
      card = el("div", { class: "flash", tabindex: "0", role: "button", "aria-label": "Flashcard: press Space to flip", onclick: flip },
        el("div", { class: "flash-inner" }, qFace, aFace));
      counter = el("span", { class: "counter" });
      barFill = el("i");
      rateBtns = LEVELS.map(l => el("button", { class: "btn rate m" + l.n, "data-level": l.n, onclick: () => rate(l.n) },
        el("kbd", {}, String(l.n)), " " + l.name));
      stage.replaceChildren(
        el("div", { class: "progress" }, counter, el("div", { class: "pbar" }, barFill)),
        card,
        el("div", { class: "rate-row" }, el("span", { class: "muted small rate-label" }, learn ? "Rate it: Mastered cards are done, the others come back" : "How well did you know it?"), rateBtns),
        el("div", { class: "nav-row" },
          learn ? null : el("button", { class: "btn", onclick: prev, "aria-label": "Previous card" }, "← Back"),
          el("button", { class: "btn", onclick: flip }, "Flip"),
          el("button", { class: "btn", onclick: next, "aria-label": learn ? "Show this card later" : "Next card" }, learn ? "Later →" : "Skip →")),
        el("p", { class: "keys muted small" }, "Keys: Space flip · " + (learn ? "→ later" : "← → move") + " · 1 2 3 rate · H hint · F finish"),
        el("div", { class: "finish-row" }, el("button", { class: "linkish small", onclick: finish }, "Finish session")));
      // Swipe left/right on phones
      let sx = 0, sy = 0, swiped = false;
      card.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; swiped = false; }, { passive: true });
      card.addEventListener("touchend", e => {
        const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; dx < 0 ? next() : prev(); }
      });
      card.addEventListener("click", e => { if (swiped) { e.stopImmediatePropagation(); swiped = false; } }, true);
    }

    function show() {
      const c = queue[i];
      const termFirst = prefs.side !== "back";
      // Turn back to the question side without animating, so the next card's answer never flashes
      card.classList.add("no-anim");
      card.classList.remove("flipped");
      flipped = false;
      qLabel.textContent = termFirst ? "Term" : "Definition";
      aLabel.textContent = termFirst ? "Definition" : "Term";
      const q = termFirst ? c.front : c.back, a = termFirst ? c.back : c.front;
      qBody.className = "face-body " + lengthClass(q);
      aBody.className = "face-body " + lengthClass(a);
      setRich(qBody, q, deck);
      setRich(aBody, a, deck);
      qFace.scrollTop = 0; aFace.scrollTop = 0;
      hintBtn.hidden = !c.hint;
      hintText.hidden = true;
      hintText.textContent = "";
      const m = mastery(rec, c.id);
      mLabel.textContent = m ? LEVELS[m - 1].name : "New";
      mLabel.className = "mlabel m" + m;
      rateBtns.forEach(b => b.classList.toggle("current", !learn && Number(b.dataset.level) === rated[c.id]));
      if (learn) {
        counter.textContent = done.size + " / " + goal + " mastered";
        barFill.style.width = (done.size / goal * 100) + "%";
      } else {
        counter.textContent = (i + 1) + " / " + queue.length;
        barFill.style.width = ((i + 1) / queue.length * 100) + "%";
      }
      void card.offsetWidth;                         // apply the instant turn before re-enabling animation
      card.classList.remove("no-anim");
      if (stage.contains(document.activeElement) && document.activeElement !== card) card.focus({ preventScroll: true });
    }
    // A card counts as studied once you flip it, rate it or move past it
    // (just landing on it, e.g. after changing a filter, doesn't count).
    function markSeen() {
      const c = queue[i];
      if (!c || viewed.has(c.id)) return;
      viewed.add(c.id);
      const p = cardProgress(rec, c.id);
      p.seen++;
      p.lastStudied = now();
    }
    function flip() {
      if (!queue.length || !session) return;
      touch();
      flipped = !flipped;
      card.classList.toggle("flipped", flipped);
      if (flipped) { markSeen(); commit(); }
    }
    function showHint() {
      const c = queue[i];
      if (!c || !c.hint) return;
      setRich(hintText, c.hint, deck);
      hintText.hidden = false;
      hintBtn.hidden = true;
    }
    function rate(n) {
      if (busy || !session || !queue.length) return;
      const c = queue[i];
      busy = true;
      touch();
      markSeen();
      const p = cardProgress(rec, c.id);
      if (!learn && rated[c.id]) p.history[p.history.length - 1] = n;   // flashcards: changed your mind about this card
      else { p.history.push(n); if (p.history.length > 20) p.history.shift(); }
      rated[c.id] = n;
      attempts[n]++;
      p.mastery = n;
      p.lastStudied = now();
      commit();
      rateBtns.forEach(b => b.classList.toggle("current", Number(b.dataset.level) === n));
      card.classList.add("rated-" + n);
      setTimeout(() => {                             // a moment to see the choice, then move on
        busy = false;
        card.classList.remove("rated-" + n);
        if (!session || queue[i] !== c) return;
        if (learn) learnMove(c, n); else next();
      }, 170);
    }
    function learnMove(c, n) {                       // Learn: done, or back into the queue a few cards later
      queue.splice(i, 1);
      if (n === 3) done.add(c.id);
      else queue.splice(Math.min(i + LEARN_GAP[n], queue.length), 0, c);
      if (!queue.length) return finish();
      if (i >= queue.length) i = 0;
      show();
    }
    function next() {
      if (!queue.length || !session) return;
      touch();
      markSeen();
      commit();
      if (learn) {                                   // "Later": the card goes back a few places, unrated
        if (queue.length > 1) { const c = queue.splice(i, 1)[0]; queue.splice(Math.min(i + LEARN_GAP[2], queue.length), 0, c); if (i >= queue.length) i = 0; }
        show();
        return;
      }
      if (i < queue.length - 1) { i++; show(); } else finish();
    }
    function prev() {
      if (learn || !queue.length || i === 0 || !session) return;
      touch();
      i--; show();
    }

    function finish() {
      if (!session) return;
      touch();
      if (flipped) markSeen();
      commit();
      const secs = session.seconds;
      session = null;
      sessionEnded(rec);
      const again = el("button", { class: "btn", onclick: () => start(reviewIds) }, "Go again");
      if (learn) {
        const left = queue.filter(c => !done.has(c.id)).map(c => c.id);
        const total = attempts[1] + attempts[2] + attempts[3];
        stage.replaceChildren(el("section", { class: "panel summary" },
          el("h2", {}, left.length ? "Learn session paused" : "Every card mastered"),
          el("p", { class: "big" }, done.size + " / " + goal + " mastered in " + clock(secs)),
          el("p", { class: "muted" }, plural(total, "rating") + " in all: " + attempts[1] + " Learning, " + attempts[2] + " Familiar, " + attempts[3] + " Mastered."),
          el("h3", { class: "small muted" }, "Whole deck now"),
          masteryBar(rec),
          el("div", { class: "summary-actions" },
            left.length ? el("button", { class: "btn primary", onclick: () => start(left) }, "Keep going with the " + plural(left.length, "card") + " left") : null,
            again,
            el("a", { class: "btn", href: "#/test/" + encodeURIComponent(deck.id) }, "Take a test"),
            el("a", { class: "btn", href: "#/" }, "Back to decks"))));
      } else {
        const r = { 1: 0, 2: 0, 3: 0 };
        Object.values(rated).forEach(n => { r[n]++; });
        const toReview = queue.filter(c => rated[c.id] === 1 || rated[c.id] === 2).map(c => c.id);
        const skipped = viewed.size - Object.keys(rated).length;
        stage.replaceChildren(el("section", { class: "panel summary" },
          el("h2", {}, "Session complete"),
          el("p", { class: "big" }, plural(viewed.size, "card") + " in " + clock(secs)),
          el("ul", { class: "tally" },
            LEVELS.map(l => el("li", { class: "m" + l.n }, el("b", {}, String(r[l.n])), " " + l.name)),
            el("li", { class: "m0" }, el("b", {}, String(skipped)), " not rated")),
          el("h3", { class: "small muted" }, "Whole deck now"),
          masteryBar(rec),
          el("div", { class: "summary-actions" },
            toReview.length ? el("button", { class: "btn primary", onclick: () => start(toReview) }, "Review the " + plural(toReview.length, "card") + " you marked Learning or Familiar") : null,
            toReview.length ? el("button", { class: "btn", onclick: () => { pendingIds = toReview; location.hash = "#/learn/" + encodeURIComponent(deck.id); } }, "Learn them until mastered") : null,
            again,
            el("a", { class: "btn", href: "#/match/" + encodeURIComponent(deck.id) }, "Play Match"),
            el("a", { class: "btn", href: "#/" }, "Back to decks"))));
      }
      stage.querySelector(".summary-actions .btn").focus();
    }

    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey || !session || !queue.length) return;
      if (e.target.closest("select, textarea, input")) return;
      const k = e.key;
      if ((k === " " || k === "Enter") && e.target !== card && e.target.closest("button, a")) return;   // let buttons work normally
      if (k === " " || (k === "Enter" && e.target === card)) { e.preventDefault(); flip(); }
      else if (k === "ArrowRight") { e.preventDefault(); next(); }
      else if (k === "ArrowLeft") { e.preventDefault(); prev(); }
      else if (k === "1" || k === "2" || k === "3") rate(Number(k));
      else if (k === "h" || k === "H") showHint();
      else if (k === "f" || k === "F") finish();
    }
    document.addEventListener("keydown", onKey);
    const onHide = () => { if (document.visibilityState === "hidden" && session) { touch(); commit(); } };
    document.addEventListener("visibilitychange", onHide);
    cleanup = () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onHide);
      if (session) { touch(); commit(); }
    };
    start(null);
  }

  /* =========================================================
     Screen 4: test (multiple choice)
       Wrong choices come from other cards, same topic first. A wrong answer
       sets that card back to Learning; right answers are counted per card.
     ========================================================= */
  function viewTest(deckId) {
    const rec = load(deckId);
    if (!rec) return notFound(deckId);
    const deck = rec.deck, prefs = rec.prefs;
    document.title = "Test · " + deck.title;
    const tick = activityClock();
    const stage = el("div", { class: "stage" });
    let qs = [], k = 0, score = 0, answered = false, session = null, missed = [], autoNext = 0;
    const extra = set => [
      select("Questions", String(prefs.testCount), [["10", "10"], ["20", "20"], ["30", "30"], ["all", "All"]], v => set("testCount", v)),
      select("Answer with", prefs.testDir, [["back", "Definition (given the term)"], ["front", "Term (given the definition)"], ["mixed", "Mixed"]], v => set("testDir", v)),
    ];
    mount(screenHead(rec, "test"), filterControls(rec, intro, extra), stage);
    const shareTag = (a, b) => ((a.tags || []).some(t => (b.tags || []).includes(t)) ? 1 : 0);

    function build() {
      const pool = shuffle(filtered(rec, prefs).slice());
      const n = prefs.testCount === "all" ? pool.length : Math.min(Number(prefs.testCount) || 10, pool.length);
      return pool.slice(0, n).map(c => {
        const answerSide = prefs.testDir === "mixed" ? (Math.random() < 0.5 ? "back" : "front") : prefs.testDir === "front" ? "front" : "back";
        const askSide = answerSide === "back" ? "front" : "back";
        const right = c[answerSide];
        const used = new Set([right.toLowerCase()]);
        const choices = [{ text: right, ok: true }];
        const others = shuffle(deck.cards.filter(o => o.id !== c.id)).sort((a, b) => shareTag(b, c) - shareTag(a, c));
        for (const o of others) {
          if (choices.length >= TEST_CHOICES) break;
          const t = o[answerSide];
          if (used.has(t.toLowerCase())) continue;
          used.add(t.toLowerCase());
          choices.push({ text: t, ok: false });
        }
        return { c, prompt: c[askSide], askLabel: askSide === "front" ? "Term" : "Definition", answerLabel: answerSide === "front" ? "term" : "definition", right, choices: shuffle(choices) };
      }).filter(q => q.choices.length >= 2);
    }

    function intro() {
      if (session) { tick(session); commit(); session = null; }
      clearTimeout(autoNext);
      const n = build().length;
      stage.replaceChildren(el("section", { class: "panel match-intro" },
        el("h2", {}, "Test"),
        el("p", {}, "Multiple choice: pick the right answer out of " + TEST_CHOICES + ". A wrong answer marks that card Learning, so it shows up in Learn and in “Learning only”."),
        n ? el("p", { class: "muted" }, plural(n, "question") + " with the current options.") : null,
        n ? el("button", { class: "btn primary big-btn", onclick: begin }, "Start test")
          : el("p", { class: "note warn" }, "The test needs at least 2 cards with different answers.")));
      const b = stage.querySelector(".big-btn");
      if (b) b.focus();
    }
    function commit() {
      if (!session || !session.questions) return;
      recordSession(rec, session);
    }
    function begin() {
      qs = build(); k = 0; score = 0; missed = [];
      if (pendingIds) pendingIds = null;
      session = newSession("test", filterLabel(prefs) + ", " + (prefs.testDir === "mixed" ? "mixed" : prefs.testDir === "front" ? "answer with term" : "answer with definition"));
      session.questions = 0; session.correct = 0;
      tick(null);
      ask();
    }
    function ask() {
      const q = qs[k];
      answered = false;
      const prompt = el("div", { class: "test-prompt face-body " + lengthClass(q.prompt) });
      setRich(prompt, q.prompt, deck);
      const list = el("div", { class: "choices" }, q.choices.map((ch, j) => {
        const body = el("span", { class: "choice-text" });
        setRich(body, ch.text, deck);
        return el("button", { class: "choice", "data-j": j, onclick: () => answer(j) }, el("kbd", {}, String(j + 1)), body);
      }));
      stage.replaceChildren(
        el("div", { class: "progress" }, el("span", { class: "counter" }, (k + 1) + " / " + qs.length), el("div", { class: "pbar" }, el("i", { style: "width:" + ((k + 1) / qs.length * 100) + "%" })), el("span", { class: "muted small" }, score + " right")),
        el("section", { class: "panel test-q" },
          el("p", { class: "face-label" }, q.askLabel + " · choose the " + q.answerLabel), prompt),
        list,
        el("div", { class: "nav-row test-nav" },
          el("button", { class: "btn quiet", onclick: () => answer(-1) }, "Don't know"),
          el("button", { class: "btn primary next-q", hidden: true, onclick: nextQ }, k < qs.length - 1 ? "Next question →" : "See results")),
        el("p", { class: "keys muted small" }, "Keys: 1–" + q.choices.length + " choose · 0 don't know · Enter next"));
    }
    function answer(j) {
      if (answered || !session) return;
      answered = true;
      tick(session);
      const q = qs[k], ok = j >= 0 && q.choices[j].ok;
      stage.querySelectorAll(".choice").forEach((b, idx) => {
        b.disabled = true;
        b.classList.add(q.choices[idx].ok ? "right" : idx === j ? "wrong" : "dim");
      });
      const p = cardProgress(rec, q.c.id);
      p.test = p.test || { right: 0, wrong: 0 };
      p.seen++;
      p.lastStudied = now();
      if (ok) { score++; p.test.right++; }
      else { p.test.wrong++; p.mastery = 1; p.history.push(1); if (p.history.length > 20) p.history.shift(); missed.push(q); }
      session.questions = k + 1; session.correct = score;
      commit();
      const nb = stage.querySelector(".next-q");
      nb.hidden = false;
      nb.focus();
      stage.querySelector(".test-nav .quiet").hidden = true;
      if (ok) autoNext = setTimeout(nextQ, 800);
    }
    function nextQ() {
      clearTimeout(autoNext);
      if (!answered || !session) return;
      if (k < qs.length - 1) { k++; ask(); } else results();
    }
    function results() {
      tick(session);
      commit();
      const secs = session.seconds;
      session = null;
      sessionEnded(rec);
      const pct = Math.round(score / qs.length * 100);
      const missedIds = [...new Set(missed.map(q => q.c.id))];
      const list = el("ol", { class: "missed" }, missed.map(q => {
        const a = el("div", { class: "missed-q" }), b = el("div", { class: "missed-a" });
        setRich(a, q.prompt, deck);
        setRich(b, q.right, deck);
        return el("li", {}, a, b);
      }));
      stage.replaceChildren(el("section", { class: "panel summary" },
        el("h2", {}, "Test results"),
        el("p", { class: "big" }, score + " / " + qs.length + " (" + pct + "%)"),
        el("p", { class: "muted" }, "in " + clock(secs)),
        missed.length ? el("h3", { class: "small muted" }, "Missed (now marked Learning)") : el("p", {}, "No misses."),
        missed.length ? list : null,
        el("div", { class: "summary-actions" },
          missedIds.length ? el("button", { class: "btn primary", onclick: () => { pendingIds = missedIds; location.hash = "#/learn/" + encodeURIComponent(deck.id); } }, "Learn the " + plural(missedIds.length, "missed card")) : null,
          el("button", { class: "btn", onclick: begin }, "New test"),
          el("a", { class: "btn", href: "#/" }, "Back to decks"))));
      stage.querySelector(".summary-actions .btn").focus();
    }
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey || !session) return;
      if (e.target.closest("select, textarea, input")) return;
      if (!answered && /^[1-9]$/.test(e.key) && Number(e.key) <= qs[k].choices.length) answer(Number(e.key) - 1);
      else if (!answered && e.key === "0") answer(-1);
      else if (answered && (e.key === "Enter" || e.key === "ArrowRight")) { e.preventDefault(); nextQ(); }
    }
    document.addEventListener("keydown", onKey);
    cleanup = () => { document.removeEventListener("keydown", onKey); clearTimeout(autoNext); if (session) { tick(session); commit(); } };
    intro();
  }

  /* =========================================================
     Screen 5: match game
     ========================================================= */
  function viewMatch(deckId) {
    const rec = load(deckId);
    if (!rec) return notFound(deckId);
    const deck = rec.deck, prefs = rec.prefs;
    document.title = "Match · " + deck.title;
    const stage = el("div", { class: "stage" });
    let raf = 0, t0 = 0, penalty = 0, mistakes = 0, done = 0, pairs = 0, selected = null, playing = false, session = null;

    mount(screenHead(rec, "match"), filterControls(rec, intro), stage);

    function pick() {                                // up to 6 cards whose fronts and backs are all different
      const fronts = new Set(), backs = new Set(), chosen = [];
      for (const c of shuffle(filtered(rec, prefs).slice())) {
        const f = c.front.toLowerCase(), b = c.back.toLowerCase();
        if (fronts.has(f) || backs.has(b) || fronts.has(b) || backs.has(f)) continue;
        fronts.add(f); backs.add(b); chosen.push(c);
        if (chosen.length === MATCH_PAIRS) break;
      }
      return chosen;
    }

    function intro() {
      stop();
      const available = pick().length;
      stage.replaceChildren(el("section", { class: "panel match-intro" },
        el("h2", {}, "Match"),
        el("p", {}, "Pair each term with its definition. The clock starts when you press Start; each wrong pair adds " + MATCH_PENALTY + " s."),
        rec.progress.bestMatch ? el("p", { class: "muted" }, "Best time: " + rec.progress.bestMatch.toFixed(1) + " s") : null,
        available >= 2
          ? el("button", { class: "btn primary big-btn", onclick: play }, "Start")
          : el("p", { class: "note warn" }, "Match needs at least 2 cards with different text in the current filter."),
        available >= 2 && available < MATCH_PAIRS ? el("p", { class: "muted small" }, "Only " + available + " pairs available with these filters.") : null));
      const btn = stage.querySelector(".big-btn");
      if (btn) btn.focus();
    }

    let timerEl, statusEl, grid;
    function play() {
      const cards = pick();
      pairs = cards.length; done = 0; penalty = 0; mistakes = 0; selected = null;
      const tiles = shuffle(cards.flatMap(c => [{ c, side: "front" }, { c, side: "back" }]));
      timerEl = el("span", { class: "timer" }, "0.0");
      statusEl = el("span", { class: "muted small" });
      grid = el("div", { class: "match-grid" }, tiles.map(t => {
        const body = el("div", { class: "tile-text" });
        const b = el("button", { class: "tile", "data-id": t.c.id, "data-side": t.side, onclick: () => choose(b) }, body);
        b._ready = setRich(body, t.c[t.side], deck);
        return b;
      }));
      stage.replaceChildren(
        el("div", { class: "match-bar" }, el("span", { class: "timer-wrap" }, timerEl, el("span", { class: "unit" }, " s")), statusEl,
          el("button", { class: "linkish small", onclick: intro }, "Quit")),
        grid);
      updateStatus();
      Promise.all([...grid.children].map(b => b._ready)).then(fitAll);
      fitAll();
      session = newSession("match", filterLabel(prefs));
      t0 = performance.now();
      playing = true;
      tick();
    }
    function fit(tile) {                             // shrink the text until it fits the tile
      const body = tile.firstChild;
      let size = 16;
      body.style.fontSize = size + "px";
      while (size > 10 && (body.scrollHeight > tile.clientHeight - 14 || body.scrollWidth > tile.clientWidth - 14)) {
        size -= 1;
        body.style.fontSize = size + "px";
      }
    }
    const fitAll = () => { if (grid && grid.isConnected) [...grid.children].forEach(fit); };
    const elapsed = () => (performance.now() - t0) / 1000 + penalty;
    function tick() {
      if (!playing) return;
      timerEl.textContent = elapsed().toFixed(1);
      raf = requestAnimationFrame(tick);
    }
    function stop() { playing = false; cancelAnimationFrame(raf); }
    function updateStatus() {
      statusEl.textContent = done + " / " + pairs + " matched" + (mistakes ? " · " + plural(mistakes, "miss", "misses") + " (+" + mistakes * MATCH_PENALTY + " s)" : "");
    }

    function choose(tile) {
      if (!playing || tile.classList.contains("matched")) return;
      if (!selected) { selected = tile; tile.classList.add("sel"); return; }
      if (selected === tile) { tile.classList.remove("sel"); selected = null; return; }
      if (selected.dataset.side === tile.dataset.side) {      // two terms (or two definitions): switch the selection
        selected.classList.remove("sel"); selected = tile; tile.classList.add("sel"); return;
      }
      const a = selected, b = tile;
      selected = null;
      a.classList.remove("sel");
      if (a.dataset.id === b.dataset.id) {
        [a, b].forEach(t => { t.classList.add("matched"); t.setAttribute("aria-hidden", "true"); t.tabIndex = -1; });
        done++;
        updateStatus();
        if (done === pairs) win();
      } else {
        mistakes++;
        penalty += MATCH_PENALTY;
        updateStatus();
        [a, b].forEach(t => { t.classList.remove("wrong"); void t.offsetWidth; t.classList.add("wrong"); });
        setTimeout(() => [a, b].forEach(t => t.classList.remove("wrong")), 450);
        const pop = el("span", { class: "penalty" }, "+" + MATCH_PENALTY + " s");
        timerEl.parentNode.append(pop);
        setTimeout(() => pop.remove(), 900);
      }
    }

    function win() {
      stop();
      const total = Math.round(elapsed() * 10) / 10;
      timerEl.textContent = total.toFixed(1);
      const prevBest = rec.progress.bestMatch;
      const best = !prevBest || total < prevBest;
      if (best) rec.progress.bestMatch = total;
      session.seconds = total;
      session.pairs = pairs;
      session.mistakes = mistakes;
      recordSession(rec, session);
      session = null;
      sessionEnded(rec);
      setTimeout(() => {
        stage.append(el("div", { class: "match-done" }, el("section", { class: "panel" },
          el("h2", {}, best && prevBest ? "New best time!" : "Done!"),
          el("p", { class: "big" }, total.toFixed(1) + " s"),
          el("p", { class: "muted" }, plural(pairs, "pair") + (mistakes ? ", " + plural(mistakes, "miss", "misses") + " (+" + mistakes * MATCH_PENALTY + " s)" : ", no misses") +
            (prevBest && !best ? " · best " + prevBest.toFixed(1) + " s" : "")),
          el("div", { class: "summary-actions" },
            el("button", { class: "btn primary", onclick: play }, "Play again"),
            el("a", { class: "btn", href: "#/cards/" + encodeURIComponent(deck.id) }, "Flashcards"),
            el("a", { class: "btn", href: "#/" }, "Back to decks")))));
        const again = stage.querySelector(".match-done .btn");
        if (again) again.focus();
      }, 350);
    }

    const onResize = () => { if (playing) fitAll(); };
    addEventListener("resize", onResize);
    cleanup = () => { stop(); removeEventListener("resize", onResize); };
    intro();
  }

  function notFound(id) {
    mount(el("section", { class: "panel" },
      el("p", {}, 'No deck called "' + id + '" in this browser. Import its file first.'),
      el("a", { class: "btn", href: "#/" }, "Back to decks")));
  }

  /* =========================================================
     Routing
     ========================================================= */
  let cleanup = null;
  function route() {
    if (cleanup) { const c = cleanup; cleanup = null; c(); }
    const m = /^#\/(cards|learn|test|match)\/([^/?#]+)/.exec(location.hash);
    const id = m ? decodeURIComponent(m[2]) : null;
    if (!m) viewLibrary();
    else if (m[1] === "cards") viewCards(id, false);
    else if (m[1] === "learn") viewCards(id, true);
    else if (m[1] === "test") viewTest(id);
    else viewMatch(id);
    window.scrollTo(0, 0);
  }
  addEventListener("hashchange", route);
  route();

  // For quick checks in the browser console
  window.StudyDebug = { richHTML, fixEscapes, locateJSONError, normalize, parseTSV, imageRefs };
})();
__STUDY_FILE_END__
echo "  study/study.js"

cat > study/FORMAT.md <<'__STUDY_FILE_END__'
# Study deck file format (version 1)

The study page (`study/index.html`) turns a deck file into flashcards and a
match game. This file is the exact specification. Give it, or just the prompt
at the bottom, to a chatbot along with your notes and it will produce a file
the page can import.

The page accepts two kinds of file:

1. **JSON deck** (`.json`): the full format, described first. Use this one.
2. **Tab-separated list** (`.tsv` or `.txt`): a quick format with one card per line.

A machine-checkable version of the JSON rules is in `study/deck.schema.json`
(JSON Schema, draft 2020-12).

---

## 1. JSON deck

### Complete example

```json
{
  "format": "study-deck",
  "version": 1,
  "id": "ece342-final-unit4",
  "title": "ECE 342 Final: Unit 4, MOSFET amplifiers",
  "description": "Small-signal models and single-stage amplifiers.",
  "settings": { "math": true },
  "cards": [
    {
      "id": "cs-gain",
      "front": "Common-source amplifier voltage gain",
      "back": "$A_v = -g_m (R_D \\parallel r_o)$",
      "tags": ["Unit 4", "Amplifiers"],
      "hint": "Transconductance times the total resistance at the drain"
    },
    {
      "id": "sat-condition",
      "front": "NMOS saturation conditions",
      "back": "- $V_{GS} > V_t$\n- $V_{DS} \\ge V_{GS} - V_t$",
      "tags": ["Unit 4", "MOSFETs"]
    }
  ]
}
```

### Top-level fields

| Field | Required | Type | Rules |
|---|---|---|---|
| `format` | yes | string | Always exactly `"study-deck"`. |
| `version` | yes | number | Always exactly `1`. |
| `id` | yes | string | Lowercase letters, digits and single hyphens, up to 64 characters, for example `"ece342-final-unit4"`. Unique per deck. Importing a file whose `id` matches a deck you already have **updates** that deck and keeps your progress. |
| `title` | yes | string | 1 to 120 characters. Shown in the deck list. |
| `description` | no | string | Up to 500 characters. |
| `settings` | no | object | Only one setting so far: `"math"` (`true` or `false`, default `false`). See section 3. |
| `cards` | yes | array | 1 to 2000 card objects, in the order you want to study them. |
| `progress` | no | object | **Written only by the study page** when you export. Never write it by hand or with a chatbot. |

No other top-level fields are allowed.

### Card fields

| Field | Required | Type | Rules |
|---|---|---|---|
| `id` | yes | string | Letters, digits, `-` and `_`, up to 64 characters, unique within the deck, for example `"cs-gain"`. Progress is saved per card `id`, so **never change or reuse an id** once you have studied the deck. A new card gets a new id. |
| `front` | yes | string | The term or question. 1 to 2000 characters. |
| `back` | yes | string | The definition or answer. 1 to 2000 characters. Keep it under about 200 characters when you can: long answers get tiny text in the match game. |
| `tags` | no | array of strings | Up to 10 topics, each 1 to 40 characters, for example `["Unit 4", "Amplifiers"]`. The page lets you study one tag at a time, so use the same spelling every time. |
| `hint` | no | string | Up to 300 characters, shown only when you ask for it. |

No other card fields are allowed.

## 2. Text inside `front`, `back` and `hint`

Text is plain text with a few extras. HTML is **not** allowed; it shows up as
literal characters.

| Write | You get |
|---|---|
| `\n` inside the JSON string | a line break |
| a line that starts with `- ` | a bullet point |
| `**words**` | **bold** |
| `*words*` | *italic* |
| a pair of backticks around words | `code` font |
| `![description](images/bode.png)` | an image (see section 4) |

## 3. Math (`"settings": { "math": true }`)

With math turned on, LaTeX between dollar signs is typeset:

* `$...$` for math inside a sentence, for example `$g_m = 2I_D / V_{OV}$`
* `$$...$$` for a formula on its own line

**Backslashes must be doubled inside JSON strings.** Write `"$\\frac{a}{b}$"`,
not `"$\frac{a}{b}$"`. A single backslash is a JSON escape: `\f`, `\b`, `\n`,
`\r` and `\t` silently turn into control characters, so `\frac` loses its
backslash and `\theta` becomes a tab. (The page repairs the common cases
on import and tells you, but a correct file is better.)

With math off, dollar signs are ordinary text, so prices like $5 are safe.

## 4. Images

Put an image anywhere in `front`, `back` or `hint` with Markdown image syntax:

```text
![Bode plot of the amplifier](images/amp-bode.png)
![Op-amp symbol](https://example.com/opamp.svg)
```

* The part in square brackets describes the image; it shows if the image
  can't load.
* The part in parentheses is either a **path** to an image file you import
  with the deck, written relative to the deck file (for example
  `images/amp-bode.png` when the images sit in an `images` folder next to the
  deck), or a full **web address** starting with `https://`.
* File types: `.png`, `.jpg`/`.jpeg`, `.gif`, `.webp`, `.svg`, `.avif`, `.bmp`.
  Keep each file under 8 MB (under 1 MB is plenty for a diagram).
* Put the image on its own line with `\n` after it when the card also has text.
* Images get a white background, so black-on-transparent diagrams stay readable
  in the dark theme.

**Importing image files.** Select the deck file and its images together, use
**Import a folder** on the folder that holds both, or drop the folder onto the
page. Images are matched to the paths in the deck (or by file name), stored in
the browser with the deck, and the page lists any image that is still missing.
You can drop missing images on the page later. Web-address images aren't
stored; they load from the web each time.

## 5. Writing good cards

* One fact per card. Split a list of five things into five cards, or keep it as
  one card with five bullets only if you must recall them together.
* Every `front` should be unique, and every `back` should be unique. The match
  game skips cards whose text repeats another card's.
* Put the cue on the front and the answer on the back. Don't repeat the answer
  inside the question.
* Tag every card with its unit or lecture, so you can study one part of the
  exam at a time.
* Prefer short answers (under about 200 characters). Put long explanations in
  a second card or in the hint.

## 6. Tab-separated list (quick format)

One card per line: front, a **Tab** character, back, and optionally another Tab
and tags separated by commas.

```text
# title: Digital logic basics
# id: digital-logic-basics
# math: false
De Morgan's law (AND form)	NOT(A AND B) = (NOT A) OR (NOT B)	Boolean algebra
Half adder outputs	Sum = A XOR B\nCarry = A AND B	Adders
```

* Lines starting with `#` are comments, except the optional `# title:`,
  `# id:`, `# description:` and `# math:` lines at the top.
* `\n` (backslash and n) makes a line break.
* Card ids are made automatically from the front text, so progress is kept as
  long as you don't edit a card's front.
* Spreadsheet apps and Quizlet's export ("between term and definition: Tab")
  produce this format.

## 7. Updating a deck later

Import the new file. When its `id` matches a deck you already have, the page
replaces the cards and keeps progress for every card id that still exists, then
tells you how many cards were added and removed. So when a chatbot extends your
deck, ask it to **keep every existing card id** and add new ids for new cards.

## 8. What the page saves

Progress (mastery levels, how often you saw each card, test results, study
sessions and your best match time) is saved in your browser, on that device
only. Imported image files are saved there too.

* **Export** (below each deck) downloads the deck file with a `progress`
  section added. Import that file on another device or browser to carry your
  progress over; if the same card was studied in both places, the more recent
  result wins. Image files are not inside the export, so keep your images
  folder next to it.
* **Automatic backup** (below each deck): in Chrome or Edge, link a file once
  and every change is saved into it. In Safari and Firefox, tick "Download a
  backup after each session" instead.
* Safari deletes a site's saved data when you go 7 days of browsing without
  opening it, so keep a backup if you might take a break.

---

## Prompt for a chatbot

Copy everything inside the box below (the study page's "Copy chatbot prompt"
button does this), then paste your notes or slides underneath it.

<!-- prompt:start -->
```text
You are making flashcards for my exam. Turn the course material I paste below
into ONE deck file for my study page. Reply with only the JSON, inside a
single JSON code block, with nothing after it.

EXACT FORMAT (study-deck, version 1):
{
  "format": "study-deck",
  "version": 1,
  "id": "short-lowercase-id-with-hyphens",
  "title": "Course: topic",
  "description": "One sentence about what the deck covers.",
  "settings": { "math": true },
  "cards": [
    {
      "id": "short-unique-card-id",
      "front": "Term or question",
      "back": "Definition or answer",
      "tags": ["Unit name"],
      "hint": "Optional hint"
    }
  ]
}

RULES
1. Valid JSON only: double quotes, no comments, no trailing commas.
2. Allowed top-level fields: format, version, id, title, description, settings,
   cards. Allowed card fields: id, front, back, tags, hint. Nothing else, and
   never a "progress" field.
3. "id" (deck): lowercase letters, digits and single hyphens, max 64 chars.
4. Card "id": letters, digits, "-" or "_", max 64 chars, unique in the deck,
   and descriptive (for example "cs-gain", not "1"). If I give you an existing
   deck to extend, keep every existing card id exactly as it is.
5. "front" is the term or question; "back" is the answer. One fact per card.
   Every front and every back must be unique. Keep backs under about 200
   characters; split longer content into more cards.
6. "tags": the unit, chapter or lecture each card comes from, spelled the same
   way every time. Use them on every card.
7. "hint": optional, only when a nudge helps; never the answer itself.
8. Formatting inside text: \n for a line break, lines starting with "- " for
   bullets, **bold**, *italic*, `code`. No HTML.
   Images: only if I give you image file names or https:// links. Write them
   as ![short description](images/file-name.png) using exactly the paths or
   links I give, on their own line. Never invent image files or links.
9. Math: set "settings": {"math": true} if any card has formulas, and write
   LaTeX between $...$ (inline) or $$...$$ (display). Inside JSON strings every
   LaTeX backslash MUST be doubled: "$\\frac{1}{2}$", "$\\theta$", "$\\Omega$".
   If there is no math, set "math": false and use $ freely.
10. Cover every concept, definition, formula and key relationship in the
    material. Do not invent facts that are not in the material or standard for
    the course.

MY COURSE MATERIAL (paste below this line):
```
<!-- prompt:end -->
__STUDY_FILE_END__
echo "  study/FORMAT.md"

cat > study/deck.schema.json <<'__STUDY_FILE_END__'
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://rtalusan13.github.io/study/deck.schema.json",
  "title": "Study deck",
  "description": "A flashcard deck for the study page (study/index.html). See study/FORMAT.md for the rules in plain words.",
  "type": "object",
  "required": [
    "format",
    "version",
    "id",
    "title",
    "cards"
  ],
  "additionalProperties": false,
  "properties": {
    "format": {
      "const": "study-deck"
    },
    "version": {
      "const": 1
    },
    "id": {
      "description": "Unique name for the deck. Importing a file with the same id updates that deck and keeps its progress.",
      "type": "string",
      "pattern": "^[a-z0-9]+(-[a-z0-9]+)*$",
      "maxLength": 64
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "description": {
      "type": "string",
      "maxLength": 500
    },
    "settings": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "math": {
          "description": "true: text between $...$ (inline) or $$...$$ (display) is drawn as LaTeX math.",
          "type": "boolean",
          "default": false
        }
      }
    },
    "cards": {
      "type": "array",
      "minItems": 1,
      "maxItems": 2000,
      "items": {
        "$ref": "#/$defs/card"
      }
    },
    "progress": {
      "description": "Written by the study page when you export. Never write this by hand or with a chatbot.",
      "type": "object"
    }
  },
  "$defs": {
    "card": {
      "type": "object",
      "required": [
        "id",
        "front",
        "back"
      ],
      "additionalProperties": false,
      "properties": {
        "id": {
          "description": "Unique within the deck, and never changed once used: progress is saved per card id.",
          "type": "string",
          "pattern": "^[A-Za-z0-9_-]+$",
          "maxLength": 64
        },
        "front": {
          "description": "The term or question. Plain text with \\n line breaks, '- ' bullets, **bold**, *italic*, `code`, ![alt](path-or-https-url) images, and $math$ when settings.math is true.",
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "back": {
          "description": "The definition or answer, same formatting as front. Under 200 characters works best in the match game and test.",
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        },
        "tags": {
          "description": "Topics for filtering, such as the lecture or unit.",
          "type": "array",
          "maxItems": 10,
          "uniqueItems": true,
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "hint": {
          "description": "Optional hint, shown on request on the question side.",
          "type": "string",
          "minLength": 1,
          "maxLength": 300
        }
      }
    }
  }
}
__STUDY_FILE_END__
echo "  study/deck.schema.json"

cat > study/examples/example-electronic-circuits.json <<'__STUDY_FILE_END__'
{
  "format": "study-deck",
  "version": 1,
  "id": "example-electronic-circuits",
  "title": "Example: Electronic circuits basics",
  "description": "A sample deck with math, an image, tags, hints and bullets. Delete it once your own decks are in.",
  "settings": {
    "math": true
  },
  "cards": [
    {
      "id": "nmos-sat",
      "front": "NMOS saturation conditions",
      "back": "- $V_{GS} > V_t$\n- $V_{DS} \\ge V_{GS} - V_t$, that is $V_{DS} \\ge V_{OV}$",
      "tags": [
        "MOSFETs"
      ],
      "hint": "Channel on, and pinched off at the drain end"
    },
    {
      "id": "nmos-id-sat",
      "front": "NMOS drain current in saturation (square law, ignoring channel-length modulation)",
      "back": "$I_D = \\tfrac{1}{2}\\mu_n C_{ox}\\tfrac{W}{L}(V_{GS}-V_t)^2$",
      "tags": [
        "MOSFETs"
      ]
    },
    {
      "id": "mos-gm",
      "front": "MOSFET transconductance $g_m$ (saturation)",
      "back": "$g_m = \\mu_n C_{ox}\\tfrac{W}{L}V_{OV} = \\dfrac{2I_D}{V_{OV}}$",
      "tags": [
        "MOSFETs"
      ],
      "hint": "Slope of $I_D$ versus $V_{GS}$ at the bias point"
    },
    {
      "id": "mos-ro",
      "front": "MOSFET output resistance $r_o$",
      "back": "$r_o = \\dfrac{1}{\\lambda I_D} = \\dfrac{V_A}{I_D}$",
      "tags": [
        "MOSFETs"
      ],
      "hint": "Comes from channel-length modulation"
    },
    {
      "id": "mos-intrinsic-gain",
      "front": "Intrinsic gain of a MOSFET",
      "back": "$A_0 = g_m r_o = \\dfrac{2V_A}{V_{OV}}$",
      "tags": [
        "MOSFETs"
      ]
    },
    {
      "id": "bjt-ic",
      "front": "BJT collector current in the active region",
      "back": "$I_C = I_S\\, e^{V_{BE}/V_T}$, with $V_T \\approx 25\\text{ mV}$ at room temperature",
      "tags": [
        "BJTs"
      ]
    },
    {
      "id": "bjt-gm",
      "front": "BJT transconductance $g_m$",
      "back": "$g_m = \\dfrac{I_C}{V_T}$",
      "tags": [
        "BJTs"
      ]
    },
    {
      "id": "bjt-rpi",
      "front": "BJT small-signal input resistance $r_\\pi$",
      "back": "$r_\\pi = \\dfrac{\\beta}{g_m}$",
      "tags": [
        "BJTs"
      ],
      "hint": "Seen looking into the base"
    },
    {
      "id": "cs-gain",
      "front": "Common-source amplifier voltage gain",
      "back": "$A_v = -g_m (R_D \\parallel r_o)$",
      "tags": [
        "Amplifiers"
      ],
      "hint": "Transconductance times the total resistance at the drain"
    },
    {
      "id": "cs-degen-gain",
      "front": "Common-source gain with source degeneration $R_S$ (ignoring $r_o$)",
      "back": "$A_v \\approx -\\dfrac{g_m R_D}{1 + g_m R_S}$",
      "tags": [
        "Amplifiers"
      ]
    },
    {
      "id": "sf-gain",
      "front": "Source follower (common drain): gain and output resistance, ignoring body effect",
      "back": "- Gain $= \\dfrac{g_m R_L'}{1 + g_m R_L'}$, just under 1, where $R_L' = R_L \\parallel r_o$\n- $R_{out} \\approx 1/g_m$",
      "tags": [
        "Amplifiers"
      ]
    },
    {
      "id": "cg-rin",
      "front": "Common-gate amplifier input resistance (ignoring $r_o$ and body effect)",
      "back": "$R_{in} \\approx \\dfrac{1}{g_m}$",
      "tags": [
        "Amplifiers"
      ]
    },
    {
      "id": "active-load",
      "front": "Why use a current-mirror (active) load?",
      "back": "Its high small-signal resistance gives a large gain without a large resistor or DC drop.\n- Gain becomes $-g_m (r_{o1} \\parallel r_{o2})$",
      "tags": [
        "Amplifiers"
      ]
    },
    {
      "id": "diff-ad",
      "front": "Differential pair with resistive loads: differential gain (differential output, ignoring $r_o$)",
      "back": "$|A_d| = g_m R_D$",
      "tags": [
        "Amplifiers"
      ]
    },
    {
      "id": "cmrr",
      "front": "Common-mode rejection ratio (CMRR)",
      "back": "$\\text{CMRR} = \\dfrac{|A_d|}{|A_{cm}|}$, often given in dB as $20\\log_{10}\\dfrac{|A_d|}{|A_{cm}|}$",
      "tags": [
        "Amplifiers"
      ]
    },
    {
      "id": "miller",
      "front": "Miller effect: input capacitance of an inverting stage with gain $-A$ and feedback capacitor $C_{gd}$",
      "back": "$C_{in} = C_{gd}(1 + A)$\nThe feedback capacitor looks $(1+A)$ times larger at the input.",
      "tags": [
        "Frequency response"
      ]
    },
    {
      "id": "ft",
      "front": "Unity-gain frequency $f_T$ of a MOSFET",
      "back": "$f_T = \\dfrac{g_m}{2\\pi (C_{gs} + C_{gd})}$",
      "tags": [
        "Frequency response"
      ]
    },
    {
      "id": "dominant-pole",
      "front": "Dominant-pole approximation",
      "back": "If the lowest pole is far below every other pole and zero (about 4 times or more), the upper 3-dB frequency is approximately that pole.",
      "tags": [
        "Frequency response"
      ]
    },
    {
      "id": "rc-lowpass-bode",
      "front": "![Bode magnitude plot of a first-order response](images/rc-lowpass-bode.svg)\nWhich first-order circuit has this magnitude response, and where is its corner?",
      "back": "An RC low-pass filter: flat at 0 dB, then falling 20 dB per decade above $f_c = \\dfrac{1}{2\\pi RC}$, where it is 3 dB down.",
      "tags": [
        "Frequency response"
      ],
      "hint": "Look at which side of the corner the response is flat"
    }
  ]
}
__STUDY_FILE_END__
echo "  study/examples/example-electronic-circuits.json"

cat > study/examples/example-digital-logic.tsv <<'__STUDY_FILE_END__'
# title: Example: Digital logic basics
# id: example-digital-logic
# description: A sample tab-separated deck with no math.
De Morgan's law (AND form)	NOT(A AND B) = (NOT A) OR (NOT B)	Boolean algebra
De Morgan's law (OR form)	NOT(A OR B) = (NOT A) AND (NOT B)	Boolean algebra
Universal gates	NAND and NOR: either one alone can build any logic function	Gates
Half adder outputs	Sum = A XOR B\nCarry = A AND B	Arithmetic
Full adder carry-out	Cout = AB + Cin(A XOR B)	Arithmetic
Two's complement of a binary number	Invert every bit, then add 1	Number systems
Range of an n-bit two's complement number	-2^(n-1) to 2^(n-1) - 1	Number systems
Mealy vs Moore machine	Mealy: outputs depend on state and inputs\nMoore: outputs depend on state only	Sequential logic
D flip-flop behavior	On the active clock edge, Q takes the value of D and holds it until the next edge	Sequential logic
Setup time	How long the input must be stable before the clock edge	Timing
Hold time	How long the input must stay stable after the clock edge	Timing
Multiplexer with n select lines	Chooses 1 of 2^n inputs to pass to the output	Combinational logic
__STUDY_FILE_END__
echo "  study/examples/example-digital-logic.tsv"

cat > study/examples/images/rc-lowpass-bode.svg <<'__STUDY_FILE_END__'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 186" width="380" height="186" font-family="Helvetica, Arial, sans-serif" font-size="11" fill="#222">
  <title>Bode magnitude plot of a first-order low-pass response</title>
  <rect width="380" height="186" fill="#fff"/>
  <g stroke="#e3e3e3" stroke-width="1">
    <line x1="60.0" y1="20" x2="60.0" y2="138.0"/><line x1="130.0" y1="20" x2="130.0" y2="138.0"/>
    <line x1="200.0" y1="20" x2="200.0" y2="138.0"/><line x1="270.0" y1="20" x2="270.0" y2="138.0"/>
    <line x1="340.0" y1="20" x2="340.0" y2="138.0"/>
    <line x1="60.0" y1="92.0" x2="340.0" y2="92.0"/><line x1="60.0" y1="138.0" x2="340.0" y2="138.0"/>
  </g>
  <line x1="60.0" y1="20" x2="60.0" y2="138.0" stroke="#555"/>
  <line x1="60.0" y1="46.0" x2="340.0" y2="46.0" stroke="#555"/>
  <polyline points="60.0,46.0 200.0,46.0 340.0,138.0" fill="none" stroke="#999" stroke-width="1.5" stroke-dasharray="5 4"/>
  <polyline points="60.0,46.0 61.4,46.0 62.8,46.0 64.2,46.0 65.6,46.0 67.0,46.0 68.4,46.0 69.8,46.0 71.2,46.0 72.6,46.0 74.0,46.0 75.4,46.0 76.8,46.0 78.2,46.0 79.6,46.0 81.0,46.0 82.4,46.0 83.8,46.0 85.2,46.0 86.6,46.0 88.0,46.0 89.4,46.0 90.8,46.0 92.2,46.0 93.6,46.0 95.0,46.0 96.4,46.0 97.8,46.0 99.2,46.0 100.6,46.0 102.0,46.0 103.4,46.0 104.8,46.0 106.2,46.0 107.6,46.0 109.0,46.0 110.4,46.0 111.8,46.0 113.2,46.0 114.6,46.0 116.0,46.0 117.4,46.0 118.8,46.0 120.2,46.1 121.6,46.1 123.0,46.1 124.4,46.1 125.8,46.1 127.2,46.1 128.6,46.1 130.0,46.1 131.4,46.1 132.8,46.1 134.2,46.1 135.6,46.1 137.0,46.2 138.4,46.2 139.8,46.2 141.2,46.2 142.6,46.2 144.0,46.2 145.4,46.3 146.8,46.3 148.2,46.3 149.6,46.4 151.0,46.4 152.4,46.4 153.8,46.5 155.2,46.5 156.6,46.6 158.0,46.6 159.4,46.7 160.8,46.7 162.2,46.8 163.6,46.9 165.0,47.0 166.4,47.0 167.8,47.1 169.2,47.2 170.6,47.3 172.0,47.5 173.4,47.6 174.8,47.7 176.2,47.9 177.6,48.1 179.0,48.2 180.4,48.4 181.8,48.6 183.2,48.9 184.6,49.1 186.0,49.3 187.4,49.6 188.8,49.9 190.2,50.2 191.6,50.5 193.0,50.9 194.4,51.3 195.8,51.6 197.2,52.0 198.6,52.5 200.0,52.9 201.4,53.4 202.8,53.9 204.2,54.4 205.6,54.9 207.0,55.5 208.4,56.1 209.8,56.7 211.2,57.3 212.6,57.9 214.0,58.5 215.4,59.2 216.8,59.9 218.2,60.6 219.6,61.3 221.0,62.0 222.4,62.8 223.8,63.5 225.2,64.3 226.6,65.1 228.0,65.9 229.4,66.7 230.8,67.5 232.2,68.3 233.6,69.1 235.0,70.0 236.4,70.8 237.8,71.6 239.2,72.5 240.6,73.3 242.0,74.2 243.4,75.1 244.8,76.0 246.2,76.8 247.6,77.7 249.0,78.6 250.4,79.5 251.8,80.4 253.2,81.3 254.6,82.2 256.0,83.0 257.4,83.9 258.8,84.8 260.2,85.7 261.6,86.7 263.0,87.6 264.4,88.5 265.8,89.4 267.2,90.3 268.6,91.2 270.0,92.1 271.4,93.0 272.8,93.9 274.2,94.8 275.6,95.7 277.0,96.7 278.4,97.6 279.8,98.5 281.2,99.4 282.6,100.3 284.0,101.2 285.4,102.2 286.8,103.1 288.2,104.0 289.6,104.9 291.0,105.8 292.4,106.7 293.8,107.7 295.2,108.6 296.6,109.5 298.0,110.4 299.4,111.3 300.8,112.3 302.2,113.2 303.6,114.1 305.0,115.0 306.4,115.9 307.8,116.8 309.2,117.8 310.6,118.7 312.0,119.6 313.4,120.5 314.8,121.4 316.2,122.4 317.6,123.3 319.0,124.2 320.4,125.1 321.8,126.0 323.2,127.0 324.6,127.9 326.0,128.8 327.4,129.7 328.8,130.6 330.2,131.6 331.6,132.5 333.0,133.4 334.4,134.3 335.8,135.2 337.2,136.2 338.6,137.1 340.0,138.0" fill="none" stroke="#1d4ed8" stroke-width="2.2"/>
  <circle cx="200.0" cy="52.9" r="3" fill="#1d4ed8"/>
  <text x="194" y="67" text-anchor="end">−3 dB at fc</text>
  <text x="284" y="88">−20 dB/decade</text>
  <g text-anchor="end"><text x="54" y="50.0">0 dB</text><text x="54" y="96.0">−20</text><text x="54" y="142.0">−40</text></g>
  <g text-anchor="middle"><text x="60.0" y="154.0">fc/100</text><text x="130.0" y="154.0">fc/10</text><text x="200.0" y="154.0">fc</text><text x="270.0" y="154.0">10 fc</text><text x="340.0" y="154.0">100 fc</text></g>
  <text x="200.0" y="178" text-anchor="middle" fill="#555">frequency (log scale)</text>
  <text x="14" y="92.0" text-anchor="middle" fill="#555" transform="rotate(-90 14 92.0)">|H| (dB)</text>
</svg>
__STUDY_FILE_END__
echo "  study/examples/images/rc-lowpass-bode.svg"

echo
echo "Done: the study page is in study/ (not linked from anywhere on the portfolio)."
echo "  Format guide for your chatbot: study/FORMAT.md"
echo "  Publish it: git add study && git commit -m \"Add study page\" && git push"
echo "  Then it lives at: https://rtalusan13.github.io/study/"

if [ "$SERVE" -eq 1 ]; then
  URL="http://localhost:$PORT/study/"
  open_url() { if command -v open >/dev/null 2>&1; then open "$1"; elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$1"; fi; }
  if command -v lsof >/dev/null 2>&1 && lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    echo
    echo "Port $PORT is already in use (your preview server may already be running): opening $URL"
    open_url "$URL" >/dev/null 2>&1 || true
    exit 0
  fi
  echo
  echo "Starting the preview server at $URL  (press Ctrl+C to stop it)"
  ( sleep 1; open_url "$URL" ) >/dev/null 2>&1 &
  exec python3 dev/serve.py "$PORT"
fi
