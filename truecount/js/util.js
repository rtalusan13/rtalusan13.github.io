// =========================================================
// UTILITIES: building elements, numbers, icons, small helpers
// =========================================================
(function (T) {
  "use strict";

  // el("button", { class: "btn", onclick: fn }, "Label", childNode, [more])
  function el(tag, attrs, ...kids) {
    const e = tag.startsWith("svg:") ? document.createElementNS("http://www.w3.org/2000/svg", tag.slice(4)) : document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") e.setAttribute("class", v);
      else if (k === "style" && typeof v === "object") {
        for (const [p, val] of Object.entries(v)) {
          if (val == null) continue;
          if (p.startsWith("--")) e.style.setProperty(p, val); else e.style[p] = val;
        }
      } else if (k === "dataset") Object.assign(e.dataset, v);
      else if (k === "html") e.innerHTML = v;
      else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, "");
      else e.setAttribute(k, v);
    }
    add(e, kids);
    return e;
  }
  function add(parent, kids) {
    for (const k of [kids].flat(Infinity)) {
      if (k == null || k === false || k === "") continue;
      parent.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return parent;
  }
  const svg = markup => { const t = document.createElement("template"); t.innerHTML = markup.trim(); return t.content.firstChild; };

  // whole numbers stay whole; half-dollar payouts (3:2 on odd bets, surrender) show cents
  const fmt = n => { const v = Math.round((Number(n) || 0) * 100) / 100; return v.toLocaleString("en-US", Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const money = n => "$" + fmt(Math.abs(n));
  const signed = n => (n > 0 ? "+" : n < 0 ? "−" : "±") + fmt(Math.abs(n));
  const signedMoney = n => (n > 0 ? "+" : n < 0 ? "−" : "±") + "$" + fmt(Math.abs(n));
  const num1 = n => (n == null || !isFinite(n) ? "—" : (n > 0.049 ? "+" : n < -0.049 ? "−" : "") + Math.abs(n).toFixed(1));
  const int = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const plural = (n, word) => fmt(n) + " " + word + (n === 1 ? "" : "s");
  const sleep = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "—");

  // Screen-reader announcements
  let liveTimer;
  function announce(text) {
    const live = document.getElementById("live");
    if (!live) return;
    live.textContent = "";
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { live.textContent = text; }, 40);
  }

  /* ---------- Icons (24x24, stroked with currentColor) ---------- */
  const PATHS = {
    sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    mute: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/>',
    close: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.6A10.6 10.6 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-3.1 3.9"/><path d="M6.6 6.6C3.8 8.3 2 12 2 12s3.6 6.5 10 6.5c1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a2.8 2.8 0 0 0 4.2 4.2"/>',
    book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3"/><path d="M8 7h8"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-5"/><path d="M12 16V8"/><path d="M16 16v-3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/>',
    shuffle: '<path d="M3 7h3.5c4 0 5 10 9 10H21"/><path d="M3 17h3.5c1.6 0 2.7-1.5 3.6-3.4"/><path d="M14 9.4c.8-1.4 1.8-2.4 3.5-2.4H21"/><path d="m18 4 3 3-3 3"/><path d="m18 14 3 3-3 3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    right: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    left: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    bot: '<rect x="5" y="8" width="14" height="11" rx="2.5"/><path d="M12 4v4"/><circle cx="12" cy="3.5" r="1"/><path d="M9 13h.01M15 13h.01"/><path d="M10 16h4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.3a6.5 6.5 0 0 1 3.5 5.7"/>',
    keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 1-1 1.7v.5"/><circle cx="12" cy="17" r=".6"/>',
  };
  const icon = (name, size = 20) => svg('<svg class="icon" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (PATHS[name] || "") + "</svg>");

  // Suit symbols drawn as paths (fonts render ♥ as an emoji on some phones)
  const SUIT_PATH = {
    s: "M12 2C9 6.5 4 9.3 4 13.4c0 2.6 2 4.3 4.2 4.3 1.3 0 2.4-.6 3-1.5-.3 2-1.1 3.6-2.6 5.3h6.8c-1.5-1.7-2.3-3.3-2.6-5.3.6.9 1.7 1.5 3 1.5 2.2 0 4.2-1.7 4.2-4.3C20 9.3 15 6.5 12 2z",
    h: "M12 21C8.5 17.7 3 13.4 3 8.7 3 5.9 5.1 4 7.5 4c2 0 3.6 1.2 4.5 2.9C12.9 5.2 14.5 4 16.5 4 18.9 4 21 5.9 21 8.7c0 4.7-5.5 9-9 12.3z",
    d: "M12 2.5 19 12l-7 9.5L5 12z",
    c: "M12 3a4 4 0 0 0-3.6 5.7A4 4 0 1 0 10.6 16c-.3 1.9-1.1 3.4-2.6 5h8c-1.5-1.6-2.3-3.1-2.6-5a4 4 0 1 0 2.2-7.3A4 4 0 0 0 12 3z",
  };
  const suitSvg = (s, cls = "suit") => svg('<svg class="' + cls + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + SUIT_PATH[s] + '" fill="currentColor"/></svg>');

  T.util = { el, add, svg, fmt, money, signed, signedMoney, num1, int, clamp, pick, reduceMotion, plural, sleep, pct, announce, icon, suitSvg, SUIT_PATH };
})(window.TC = window.TC || {});
