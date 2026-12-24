// =========================================================
// UTILITIES: building elements, numbers, icons, small helpers
// =========================================================
(function (S) {
  "use strict";

  // el("button", { class: "btn", onclick: fn }, "Label", childNode, [more])
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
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

  const fmt = n => (Math.round(Number(n)) || 0).toLocaleString("en-US");
  const signed = n => (n > 0 ? "+" : n < 0 ? "−" : "±") + fmt(Math.abs(n));
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const uid = () => Math.random().toString(36).slice(2, 9);
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const plural = (n, word) => fmt(n) + " " + word + (n === 1 ? "" : "s");

  // Pronounceable 4-letter table codes: ZUKA, MIPO ...
  function tableCode() {
    const C = "BDFGJKLMNPRSTVZ", V = "AEIOU";
    const blocked = /^(BUTT|DUMB|FUKA|KIKE|NIGA|PUTA|PENI|POOP|SUKA|TITI|DIKE|DAMN|GODS)$/;
    let code;
    do code = pick(C) + pick(V) + pick(C) + pick(V); while (blocked.test(code));
    return code;
  }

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
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 3 4"/><path d="M17 6h2.5a2.5 2.5 0 0 1-3 4"/><path d="M12 14v4"/><path d="M8 20h8"/>',
    bank: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    mute: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/>',
    menu: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    close: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    right: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    left: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="m6 7 1 13h10l1-13"/>',
    shuffle: '<path d="M3 7h3.5c4 0 5 10 9 10H21"/><path d="M3 17h3.5c1.6 0 2.7-1.5 3.6-3.4"/><path d="M14 9.4c.8-1.4 1.8-2.4 3.5-2.4H21"/><path d="m18 4 3 3-3 3"/><path d="m18 14 3 3-3 3"/>',
    pause: '<path d="M8 5v14"/><path d="M16 5v14"/>',
    crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 1-1 1.7v.5"/><circle cx="12" cy="17" r=".6"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
    keyboard: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.3a6.5 6.5 0 0 1 3.5 5.7"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8"/><path d="M12 8v12"/><path d="M12 8c-3-4-6.5-2-5 0z"/><path d="M12 8c3-4 6.5-2 5 0z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/><circle cx="12" cy="15.5" r="1.2"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7"/><path d="M12 16.5V20"/>',
    window: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18"/><circle cx="6.5" cy="6.5" r=".6"/><circle cx="9" cy="6.5" r=".6"/>',
  };
  const icon = (name, size = 22) => svg('<svg class="icon" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (PATHS[name] || "") + "</svg>");

  S.util = { el, add, svg, fmt, signed, clamp, pick, uid, reduceMotion, plural, tableCode, announce, icon };
})(window.Shove = window.Shove || {});
