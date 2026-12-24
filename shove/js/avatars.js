// =========================================================
// CHIP BUDDIES: each player is a poker chip with a face.
// face: a number (0-119) that picks eyes, mouth and an extra.
// mood: "" | "turn" | "folded" | "allin" | "win" | "sad" changes the expression
// to match what's happening at the table.
// =========================================================
(function (S) {
  "use strict";

  const PALETTE = [
    { name: "Hot pink", c: "#ff3d8b" }, { name: "Cyan", c: "#2be3ff" }, { name: "Lemon", c: "#ffe14d" },
    { name: "Lime", c: "#a4ff4f" }, { name: "Tangerine", c: "#ff8a3d" }, { name: "Grape", c: "#a27bff" },
    { name: "Cherry", c: "#ff5a5f" }, { name: "Mint", c: "#45f0c0" }, { name: "Sky", c: "#5aa9ff" }, { name: "Peach", c: "#ffb38a" },
  ];
  const INK = "#1b1530";
  const FACES = 6 * 5 * 4;

  const EYES = [
    '<circle cx="25" cy="30" r="3.2" fill="' + INK + '"/><circle cx="39" cy="30" r="3.2" fill="' + INK + '"/>',
    '<ellipse cx="25" cy="29.5" rx="4.4" ry="5.2" fill="#fff" stroke="' + INK + '" stroke-width="2"/><ellipse cx="39" cy="29.5" rx="4.4" ry="5.2" fill="#fff" stroke="' + INK + '" stroke-width="2"/><circle cx="26" cy="30.5" r="2.2" fill="' + INK + '"/><circle cx="40" cy="30.5" r="2.2" fill="' + INK + '"/>',
    '<path d="M21 31.5q4-5 8 0M35 31.5q4-5 8 0" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    '<path d="M21 30h8M35 30h8" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/><path d="M22 30q3 3 6 0M36 30q3 3 6 0" stroke="' + INK + '" stroke-width="2" fill="none" stroke-linecap="round"/>',
    '<circle cx="25" cy="30" r="3.2" fill="' + INK + '"/><path d="M35 31q4-4.5 8 0" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    '<rect x="18" y="25.5" width="12" height="8" rx="3" fill="' + INK + '"/><rect x="34" y="25.5" width="12" height="8" rx="3" fill="' + INK + '"/><path d="M30 28h4" stroke="' + INK + '" stroke-width="2.4"/><path d="M21 27.5l3-1" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>',
  ];
  const MOUTHS = [
    '<path d="M25 38q7 7 14 0" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    '<path d="M24 37h16q-1 8.5-8 8.5T24 37z" fill="#fff" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/><path d="M28 37.5v3M32 37.5v3.5M36 37.5v3" stroke="' + INK + '" stroke-width="1.2"/>',
    '<ellipse cx="32" cy="40" rx="3.2" ry="3.8" fill="' + INK + '"/>',
    '<path d="M26 40q6 2 12-3" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    '<path d="M26 40h12" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>',
  ];
  const EXTRAS = [
    "",
    '<ellipse cx="20" cy="37" rx="3.4" ry="2.2" fill="#ff7aa8" opacity=".75"/><ellipse cx="44" cy="37" rx="3.4" ry="2.2" fill="#ff7aa8" opacity=".75"/>',
    '<path d="M20 22.5l8 2.5M44 22.5l-8 2.5" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>',
    '<path d="M24 21.5q4-2.5 7 0M33 21.5q4-2.5 7 0" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  ];
  const SWEAT = '<path d="M46 17q4 6 0 8.5q-4-2.5 0-8.5z" fill="#7fe8ff" stroke="' + INK + '" stroke-width="1.6"/>';
  const ZZZ = '<text x="44" y="19" font-family="Bungee, sans-serif" font-size="9" fill="#fff" stroke="' + INK + '" stroke-width="2" paint-order="stroke">z</text>';
  const SPARKS = '<path d="M9 14l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#ffe14d" stroke="' + INK + '" stroke-width="1.3"/><path d="M53 8l1.4 2.8 2.8 1.4-2.8 1.4L53 16.4l-1.4-2.8-2.8-1.4 2.8-1.4z" fill="#fff" stroke="' + INK + '" stroke-width="1.1"/>';

  const parts = face => {
    const f = Math.abs(Math.floor(face)) % FACES;
    return { eyes: f % 6, mouth: Math.floor(f / 6) % 5, extra: Math.floor(f / 30) % 4 };
  };

  // Returns an <svg> string.
  function avatar(face, color, mood = "") {
    let { eyes, mouth, extra } = parts(face);
    let more = "";
    if (mood === "folded") { eyes = 3; mouth = 4; extra = 0; more = ZZZ; }
    else if (mood === "allin") { eyes = 1; mouth = 2; more = SWEAT; }
    else if (mood === "win") { eyes = 2; mouth = 1; more = SPARKS; }
    else if (mood === "sad") { eyes = 3; mouth = 3; extra = 3; }
    else if (mood === "turn" && eyes !== 5) { eyes = 1; }
    let notches = "";
    for (let i = 0; i < 8; i++) notches += '<rect x="28.5" y="3.5" width="7" height="8" rx="1.5" fill="#fff" opacity=".92" transform="rotate(' + i * 45 + ' 32 32)"/>';
    return '<svg class="buddy" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' +
      '<circle cx="32" cy="34" r="29" fill="' + INK + '" opacity=".35"/>' +
      '<circle cx="32" cy="32" r="29" fill="' + color + '" stroke="' + INK + '" stroke-width="3"/>' +
      notches +
      '<circle cx="32" cy="32" r="20.5" fill="' + color + '" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="32" cy="32" r="20.5" fill="#fff" opacity=".16"/>' +
      EXTRAS[extra] + EYES[eyes] + MOUTHS[mouth] + more +
      "</svg>";
  }

  // A plain chip (no face), used for flying chips, the logo and bet stacks.
  function chip(color, size = 24) {
    let notches = "";
    for (let i = 0; i < 6; i++) notches += '<rect x="10.4" y="1.6" width="3.2" height="4" rx=".8" fill="#fff" transform="rotate(' + i * 60 + ' 12 12)"/>';
    return '<svg class="chip" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<circle cx="12" cy="12" r="10.5" fill="' + color + '" stroke="' + INK + '" stroke-width="1.8"/>' + notches +
      '<circle cx="12" cy="12" r="6.2" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="2.4 2"/></svg>';
  }

  const randomFace = () => Math.floor(Math.random() * FACES);
  const nextColor = used => (PALETTE.find(p => !used.includes(p.c)) || PALETTE[used.length % PALETTE.length]).c;
  const colorName = c => (PALETTE.find(p => p.c === c) || {}).name || "Color";

  S.avatars = { PALETTE, FACES, avatar, chip, randomFace, nextColor, colorName };
})(window.Shove = window.Shove || {});
