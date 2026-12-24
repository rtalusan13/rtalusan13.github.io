// =========================================================
// SCENE: the table, seen from your chair.
//
// One flat 1600 x 1000 "plane" is tipped back in CSS 3D (rotateX), so the
// dealer is far away and your cards are close. Everything on the table is
// placed in plane units:
//
//   C = the dealer's spot at the middle of the straight edge
//   seats sit on an arc around C; your seat is turned to the bottom middle
//   (the whole table layer rotates, like turning your head toward the dealer)
//
// Cards are keyed by card id. sync(state) works out where every card on the
// table should be and moves it there: new cards fly out of the shoe, cards
// that left the table fly to the discard tray. So the picture is always a
// redraw of the game state, never a separate story that can drift.
// Things that need to be read (hand totals, the shoe, the tray, the dealer)
// stand up off the table as "billboards" that face you.
// =========================================================
(function (T) {
  "use strict";
  const { el } = T.util;
  const K = T.cards, R = T.rules;

  const W = 1600, H = 1000;
  const C = { x: 800, y: 150 };
  const R_RAIL = 880, R_SPOT = 664, R_CARD = 524, SPACING = 21;
  const SHOE = { x: C.x + 440, y: C.y + 26 }, TRAY = { x: C.x - 440, y: C.y + 26 };
  const DEALER_ROW = C.y + 126;
  const rad = d => (d * Math.PI) / 180;
  const polar = (r, deg) => ({ x: C.x + r * Math.cos(rad(deg)), y: C.y + r * Math.sin(rad(deg)) });
  const local = (o, rot, dx, dy) => ({ x: o.x + dx * Math.cos(rad(rot)) - dy * Math.sin(rad(rot)), y: o.y + dx * Math.sin(rad(rot)) + dy * Math.cos(rad(rot)) });
  const seatAngle = k => 90 + (k - 3) * SPACING;           // seat 0 (first base) is on your right

  let root, stage, plane, layer, cardLayer, fitbox, holoBB;
  let seatEls = [], shoeEl, trayEl, dealerTag;
  let theta = 0, shiftX = 0;
  let lite = false, tiltNow = 52;                   // lite: no CSS 3D at all (see "Lite renderer" below)
  const bbs = [];                                   // billboards and where they stand
  const cards = new Map();           // id -> element
  const tags = new Map();            // "h3" -> billboard element
  let opts = { tilt: "auto", speed: "normal", trayMarks: true };
  let decks = 6;

  /* ---------- Building ---------- */

  function feltSvg(rules) {
    const arc = (r, sweepFromDeg = 180, toDeg = 0) => {
      const a = polar(r, sweepFromDeg), b = polar(r, toDeg);
      return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${r} ${r} 0 0 0 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    };
    const textArc = (r, a0, a1) => { const a = polar(r, a0), b = polar(r, a1); return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${r} ${r} 0 0 0 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`; };
    const bj = rules.bjPays === 1.5 ? "BLACKJACK PAYS 3 TO 2" : "BLACKJACK PAYS 6 TO 5";
    const s17 = rules.h17 ? "DEALER MUST HIT SOFT 17" : "DEALER MUST STAND ON ALL 17s";
    const surface = `M ${C.x + R_RAIL} ${C.y} A ${R_RAIL} ${R_RAIL} 0 0 1 ${C.x - R_RAIL} ${C.y} Z`;
    return `<svg class="felt" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="feltGrad" cx="${C.x}" cy="${C.y}" r="${R_RAIL}" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#0b2433"/><stop offset="0.55" stop-color="#05121c"/><stop offset="1" stop-color="#02080e"/>
        </radialGradient>
        <path id="arcBJ" d="${textArc(258, 160, 20)}"/>
        <path id="arcS17" d="${textArc(226, 158, 22)}"/>
        <path id="arcINS" d="${textArc(308, 150, 30)}"/>
      </defs>
      <path class="surface" d="${surface}"/>
      <path class="glow" d="${arc(R_RAIL - 8)}"/>
      <path class="rail" d="${arc(R_RAIL - 8)}"/>
      <path class="rail-2" d="${arc(R_RAIL - 30)}"/>
      <path class="glow-or" d="M ${C.x - R_RAIL + 8} ${C.y} L ${C.x + R_RAIL - 8} ${C.y}"/>
      <path class="edge" d="M ${C.x - R_RAIL + 8} ${C.y} L ${C.x + R_RAIL - 8} ${C.y}"/>
      <path class="arc-line" d="${textArc(288, 162, 18)}"/>
      <path class="arc-line" d="${textArc(326, 162, 18)}"/>
      <text class="t-big"><textPath href="#arcBJ" startOffset="50%" text-anchor="middle">${bj}</textPath></text>
      <text class="t-small"><textPath href="#arcS17" startOffset="50%" text-anchor="middle">${s17}</textPath></text>
      <text class="t-ins"><textPath href="#arcINS" startOffset="50%" text-anchor="middle">INSURANCE PAYS 2 TO 1</textPath></text>
    </svg>`;
  }

  const HOLO = `<svg viewBox="0 0 300 300" aria-hidden="true" focusable="false">
      <defs><clipPath id="holoClip"><path d="M150 26a38 44 0 1 1 0 88a38 44 0 1 1 0-88zM58 300c0-58 10-104 40-128 14-10 32-16 52-16s38 6 52 16c30 24 40 70 40 128z"/></clipPath></defs>
      <g class="flick">
        <path class="fig-glow" d="M150 26a38 44 0 1 1 0 88a38 44 0 1 1 0-88zM58 300c0-58 10-104 40-128 14-10 32-16 52-16s38 6 52 16c30 24 40 70 40 128"/>
        <path class="fig" d="M150 26a38 44 0 1 1 0 88a38 44 0 1 1 0-88zM58 300c0-58 10-104 40-128 14-10 32-16 52-16s38 6 52 16c30 24 40 70 40 128"/>
        <path class="fig" d="M116 68h68" stroke-width="5"/>
        <g clip-path="url(#holoClip)">${Array.from({ length: 30 }, (_, i) => `<path class="scan" d="M0 ${20 + i * 10}h300"/>`).join("")}</g>
        <path class="fig" d="M104 210l-16 90M196 210l16 90M150 156v30"/>
      </g>
    </svg>`;

  function build(container, st, o) {
    opts = { ...opts, ...o };
    lite = opts.perf === "lite";
    decks = st.rules.decks;
    root = container;
    root.innerHTML = "";
    cards.clear(); tags.clear(); bbs.length = 0;
    fitbox = el("div", { class: "fitbox" });
    layer = el("div", { class: "tlayer" });
    cardLayer = el("div", { class: "obj", style: { transform: lite ? "none" : "translateZ(0)" } });
    plane = el("div", { class: "plane" }, el("div", { class: "floor" }), layer, fitbox);
    stage = el("div", { class: "stage" }, el("div", { class: "scene" }, plane));
    root.append(stage);

    feltRules = st.rules;
    layer.insertAdjacentHTML("beforeend", lite ? "<svg></svg>" : feltSvg(st.rules));
    feltEl = layer.firstElementChild;

    // dealer hologram, shoe and discard tray stand up at the far edge
    holoBB = bb(C.x, C.y - 30, "holo-bb");
    holoBB.append(el("div", { class: "holo", html: HOLO }));
    dealerTag = el("div", { class: "tag", hidden: true });
    const dt = bb(C.x, C.y + 34, "total dealer");
    dt.append(dealerTag);
    tags.set("dealer", dt);

    shoeEl = el("div", { class: "shoe" }, el("div", { class: "box" }), el("div", { class: "fill" }), el("div", { class: "cutmark" }), el("div", { class: "objlabel" }, "SHOE"));
    bb(SHOE.x, SHOE.y, "").append(shoeEl);
    const ticks = el("div", { class: "ticks" });
    trayEl = el("div", { class: "tray" }, el("div", { class: "box" }), el("div", { class: "fill" }), ticks, el("div", { class: "objlabel" }, "DISCARDS"));
    bb(TRAY.x, TRAY.y, "").append(trayEl);
    const boxH = shoeH();
    [shoeEl, trayEl].forEach(e => { e.style.height = boxH + "px"; });
    if (opts.trayMarks) for (let d = 1; d < decks; d++) ticks.append(el("i", { style: { bottom: ((d / decks) * (boxH - 12)).toFixed(1) + "px" }, "data-n": d }));

    // seats
    seatEls = [];
    for (let k = 0; k < 7; k++) {
      const a = seatAngle(k), p = polar(R_SPOT, a);
      const chips = el("div", { class: "chips" });
      const ins = el("div", { class: "chips ins", hidden: true });
      const plate = el("div", { class: "plate" });
      const seat = el("div", { class: "obj seat", style: { transform: lite ? "none" : `translate3d(${p.x}px, ${p.y}px, 0.5px)` } },
        el("div", { class: "spot" }, chips), ins, plate);
      layer.append(seat);
      seatEls.push({ seat, chips, ins, plate, a });
    }
    layer.append(cardLayer);
    if (lite) tiltNow = tiltFor();
    setSeat(st.seats.findIndex(s => s.kind === "me"));
    applyOpts();
    sync(st, { instant: true });
    fit();
  }
  let feltRules = null, feltEl = null;

  const shoeH = () => Math.round(40 + decks * 13);

  function bb(x, y, cls) {
    const b = el("div", { class: "bb " + cls, style: { "--z": "1px", "--rz": -theta + "deg" } });
    layer.append(b);
    posBB(b, x, y);
    return b;
  }
  function posBB(b, x, y) {
    b._x = x; b._y = y;
    if (!bbs.includes(b)) bbs.push(b);
    if (lite) b.style.transform = upM({ x, y });
    else { b.style.setProperty("--x", x.toFixed(1) + "px"); b.style.setProperty("--y", y.toFixed(1) + "px"); }
  }

  /* ---------- Lite renderer ----------
     Same picture, no CSS 3D: every point is projected here in JS with the
     same math the browser uses (tilt the plane about its near edge, then
     perspective), and each card, seat and billboard gets a flat 2D matrix that
     matches the projection where it sits. Flat 2D layers are cheap even when
     the browser has no GPU help. */
  const PERSP = 1250, PO = { x: 800, y: 300 };
  function toPlane(p) {
    const c = Math.cos(rad(theta)), sn = Math.sin(rad(theta)), dx = p.x - C.x, dy = p.y - C.y;
    return { x: C.x + dx * c - dy * sn + shiftX, y: C.y + dx * sn + dy * c };
  }
  function proj3(x, y, z) {
    const t = rad(tiltNow), dy = y - H;
    const Y = H + dy * Math.cos(t) - z * Math.sin(t), Z = dy * Math.sin(t) + z * Math.cos(t);
    const k = PERSP / (PERSP - Z);
    return { x: PO.x + (x - PO.x) * k, y: PO.y + (Y - PO.y) * k };
  }
  const mat = (o, u, v) => `matrix(${(u.x - o.x).toFixed(4)}, ${(u.y - o.y).toFixed(4)}, ${(v.x - o.x).toFixed(4)}, ${(v.y - o.y).toFixed(4)}, ${o.x.toFixed(2)}, ${o.y.toFixed(2)})`;
  // something lying on the table at p, turned rotDeg, lifted z
  function flatM(p, rotDeg = 0, z = 1) {
    const r = rad(rotDeg);
    const P = q => { const w = toPlane(q); return proj3(w.x, w.y, z); };
    return mat(P(p), P({ x: p.x + Math.cos(r), y: p.y + Math.sin(r) }), P({ x: p.x - Math.sin(r), y: p.y + Math.cos(r) }));
  }
  // something standing up at p, facing you
  function upM(p) {
    const w = toPlane(p), t = rad(tiltNow);
    return mat(proj3(w.x, w.y, 1), proj3(w.x + 1, w.y, 1), proj3(w.x, w.y + Math.cos(t), 1 - Math.sin(t)));
  }
  function feltLite(rules) {
    const P = (x, y) => { const w = toPlane({ x, y }); return proj3(w.x, w.y, 0); };
    const arc = (r, a0, a1, n = 72) => {
      let d = "";
      for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, q = polar(r, a), pt = P(q.x, q.y); d += (i ? " L " : "M ") + pt.x.toFixed(1) + " " + pt.y.toFixed(1); }
      return d;
    };
    const line = (x0, y0, x1, y1) => { const a = P(x0, y0), b = P(x1, y1); return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`; };
    const kAt = r => { const q = polar(r, 90), a = P(q.x, q.y), b = P(q.x + 1, q.y); return Math.hypot(b.x - a.x, b.y - a.y); };
    const bj = rules.bjPays === 1.5 ? "BLACKJACK PAYS 3 TO 2" : "BLACKJACK PAYS 6 TO 5";
    const s17 = rules.h17 ? "DEALER MUST HIT SOFT 17" : "DEALER MUST STAND ON ALL 17s";
    return `<svg class="felt" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="feltGradL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b2433"/><stop offset="1" stop-color="#03090f"/></linearGradient>
        <path id="arcBJL" d="${arc(258, 160, 20)}"/><path id="arcS17L" d="${arc(226, 158, 22)}"/><path id="arcINSL" d="${arc(308, 150, 30)}"/>
      </defs>
      <path d="${arc(R_RAIL, 0, 180)} Z" fill="url(#feltGradL)"/>
      <path class="rail" d="${arc(R_RAIL - 8, 180, 0)}"/>
      <path class="rail-2" d="${arc(R_RAIL - 30, 180, 0)}"/>
      <path class="edge" d="${line(C.x - R_RAIL + 8, C.y, C.x + R_RAIL - 8, C.y)}"/>
      <path class="arc-line" d="${arc(288, 162, 18)}"/><path class="arc-line" d="${arc(326, 162, 18)}"/>
      <text class="t-big" style="font-size:${(25 * kAt(258)).toFixed(1)}px"><textPath href="#arcBJL" startOffset="50%" text-anchor="middle">${bj}</textPath></text>
      <text class="t-small" style="font-size:${(16 * kAt(226)).toFixed(1)}px"><textPath href="#arcS17L" startOffset="50%" text-anchor="middle">${s17}</textPath></text>
      <text class="t-ins" style="font-size:${(16 * kAt(308)).toFixed(1)}px"><textPath href="#arcINSL" startOffset="50%" text-anchor="middle">INSURANCE PAYS 2 TO 1</textPath></text>
    </svg>`;
  }
  // tilt or seat changed: put everything back where the projection says
  function relayoutLite() {
    const fresh = T.util.svg(feltLite(feltRules));
    if (feltEl) feltEl.replaceWith(fresh); else layer.prepend(fresh);
    feltEl = fresh;
    seatEls.forEach(se => { se.seat.style.transform = flatM(polar(R_SPOT, se.a), -theta, 0.5); });
    bbs.forEach(b => { b.style.transform = upM({ x: b._x, y: b._y }); });
    for (const e of cards.values()) if (e._p) { e.classList.remove("go"); e.style.transform = place(e._p); }
  }

  // From an end seat you turn partly toward the dealer and partly toward the
  // table: the table turns 60% of the way and slides so your seat stays near
  // the middle of the view. (Turning all the way leaves half the screen empty.)
  function setSeat(me) {
    theta = (3 - Math.max(0, me)) * SPACING * 0.6;
    const seat = polar(R_SPOT, seatAngle(Math.max(0, me)) + theta);
    const dx = (C.x - seat.x) * 0.6;
    shiftX = dx;
    if (layer && lite) { relayoutLite(); return; }
    if (layer) {
      layer.style.transformOrigin = `${C.x}px ${C.y}px`;
      layer.style.transform = `translateX(${dx.toFixed(1)}px) rotate(${theta}deg)`;
      layer.querySelectorAll(".bb").forEach(b => b.style.setProperty("--rz", -theta + "deg"));
      seatEls.forEach(s => {
        const p = polar(R_SPOT, s.a);
        s.seat.style.transform = `translate3d(${p.x}px, ${p.y}px, 0.5px) rotate(${-theta}deg)`;
      });
    }
  }

  function tiltFor() {
    const vw = root.clientWidth || 1, vh = root.clientHeight || 1;
    if (opts.tilt === "low") return 40;
    if (opts.tilt === "high") return 58;
    return vw / vh < 0.9 ? 38 : vw / vh < 1.3 ? 46 : 54;
  }

  function applyOpts() {
    const sp = { slow: [480, 320], normal: [320, 230], fast: [190, 150], instant: [0, 0] }[opts.speed] || [320, 230];
    const reduce = T.util.reduceMotion();
    plane.style.setProperty("--deal", (reduce ? 0 : sp[0]) + "ms");
    plane.style.setProperty("--flip", (reduce ? 0 : sp[1]) + "ms");
  }

  function configure(o) { opts = { ...opts, ...o }; if (plane) { applyOpts(); fit(); } }

  // Scale the stage so the table fills the viewport (2D scale after the 3D projection)
  function fit() {
    if (!root || !stage) return;
    const vw = root.clientWidth, vh = root.clientHeight;
    if (!vw || !vh) return;
    const tilt = tiltFor();
    plane.style.setProperty("--tilt", tilt + "deg");
    if (lite) { if (tilt !== tiltNow) { tiltNow = tilt; relayoutLite(); } return fitLite(vw, vh); }
    // narrow screens look at the middle of the table, wide screens see all of it
    const fw = Math.max(620, Math.min(1600, (1600 * (vw / vh)) / 1.55));
    fitbox.style.left = (800 - fw / 2) + "px";
    fitbox.style.width = fw + "px";
    fitbox.style.top = "0px";
    fitbox.style.height = "940px";
    stage.style.transform = "none";
    const r0 = root.getBoundingClientRect();
    const a = fitbox.getBoundingClientRect();
    // tall phone screens let the hologram's head run under the top bar rather than shrink the table
    const b = vw / vh < 0.9 ? a : holoBB.firstChild.getBoundingClientRect();
    const box = { l: Math.min(a.left, b.left) - r0.left, t: Math.min(a.top, b.top) - r0.top, r: Math.max(a.right, b.right) - r0.left, b: a.bottom - r0.top };
    const bw = box.r - box.l, bh = box.b - box.t;
    const pad = 8;
    const s = Math.min((vw - pad * 2) / bw, (vh - pad * 2) / bh);
    const tx = (vw - bw * s) / 2 - box.l * s;
    const ty = vh - pad - bh * s - box.t * s - Math.max(0, (vh - pad * 2 - bh * s) * 0.35);
    stage.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(4)})`;
  }

  function fitLite(vw, vh) {
    const fw = Math.max(620, Math.min(1600, (1600 * (vw / vh)) / 1.55));
    const pts = [[800 - fw / 2, 0], [800 + fw / 2, 0], [800 - fw / 2, 940], [800 + fw / 2, 940]].map(([x, y]) => proj3(x, y, 0));
    if (vw / vh >= 0.9) {
      const w = toPlane({ x: C.x, y: C.y - 30 }), t = rad(tiltNow);
      pts.push(proj3(w.x - 150, w.y - 300 * Math.cos(t), 300 * Math.sin(t)), proj3(w.x + 150, w.y - 300 * Math.cos(t), 300 * Math.sin(t)));
    }
    const box = { l: Math.min(...pts.map(p => p.x)), r: Math.max(...pts.map(p => p.x)), t: Math.min(...pts.map(p => p.y)), b: Math.max(...pts.slice(0, 4).map(p => p.y)) };
    const bw = box.r - box.l, bh = box.b - box.t, pad = 8;
    const s = Math.min((vw - pad * 2) / bw, (vh - pad * 2) / bh);
    const tx = (vw - bw * s) / 2 - box.l * s;
    const ty = vh - pad - bh * s - box.t * s - Math.max(0, (vh - pad * 2 - bh * s) * 0.35);
    stage.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${s.toFixed(4)})`;
  }

  /* ---------- Cards ---------- */

  function cardFace(id) {
    const r = K.label(id), su = K.suit(id), ten = r === "10";
    return [
      el("div", { class: "ix top" + (ten ? " ten" : "") }, el("b", null, r), T.util.suitSvg(su)),
      el("div", { class: "ix bot" + (ten ? " ten" : "") }, el("b", null, r), T.util.suitSvg(su)),
      el("div", { class: "mid" + (ten ? " ten" : "") }, el("b", null, r), T.util.suitSvg(su)),
    ];
  }

  function makeCard(id) {
    const front = el("div", { class: "face front" });
    const e = el("div", { class: "card down" + (K.red(id) ? " red" : ""), dataset: { id } },
      el("div", { class: "inner" }, front, el("div", { class: "face back" })));
    e._front = front;
    e._shown = false;
    return e;
  }
  function show(e, id, up) {
    if (up && !e._shown) { e._front.append(...cardFace(id)); e._shown = true; e.setAttribute("aria-label", K.name(id)); }
    e.classList.toggle("down", !up);
  }

  const place = (p) => lite ? flatM(p, p.rot || 0, p.z || 1) : `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, ${(p.z || 1).toFixed(2)}px) rotate(${(p.rot || 0).toFixed(2)}deg)`;
  const fromShoe = { x: SHOE.x - 40, y: SHOE.y + 40, z: 60, rot: -28 };

  // Where every card on the table belongs right now
  function layout(st) {
    const out = new Map();
    const r = st.round;
    if (!r) return out;
    const n = r.dealer.cards.length;
    r.dealer.cards.forEach((id, i) => {
      out.set(id, { x: C.x - 37 * (n - 1) + 74 * i, y: DEALER_ROW, z: 2 + i * 0.8, rot: 0, up: i !== 1 || r.dealer.holeUp, hole: i === 1 && !r.dealer.holeUp });
    });
    const bySeat = {};
    r.hands.forEach((h, idx) => { (bySeat[h.seat] = bySeat[h.seat] || []).push(idx); });
    for (const seat in bySeat) {
      const list = bySeat[seat], a = seatAngle(+seat), rot = a - 90;
      const anchor = polar(R_CARD, a);
      list.forEach((idx, j) => {
        const gap = list.length === 2 ? 150 : 132;
        const base = local(anchor, rot, ((list.length - 1) / 2 - j) * gap, list.length > 1 ? 16 : 0);
        const h = r.hands[idx], m = h.cards.length;
        const step = m > 4 ? 120 / (m - 1) : 40;
        h.cards.forEach((id, i) => {
          const p = local(base, rot, i * 20 * (step / 40), -i * step);
          // a double-down card goes in sideways, as dealers do it
          const side = h.doubled && i === 2;
          out.set(id, { x: p.x, y: p.y, z: 2 + i * 0.8, rot: rot + (side ? 90 : 0), up: true, hand: idx, hrot: rot, side });
        });
      });
    }
    return out;
  }

  function sync(st, { instant = false } = {}) {
    if (!layer) return;
    const want = layout(st);
    const fresh = [];
    for (const [id, p] of want) {
      let e = cards.get(id);
      if (!e) {
        e = makeCard(id);
        cards.set(id, e);
        cardLayer.append(e);
        if (!instant) { e.style.transform = place(fromShoe); fresh.push(e); }
      }
      e.classList.toggle("hole", !!p.hole);
      e._target = place(p);
      e._p = p;
      e._up = p.up;
      e._id = id;
    }
    if (fresh.length) void cardLayer.offsetWidth;          // start new cards at the shoe, then animate
    for (const [id, e] of cards) {
      if (want.has(id)) {
        e.classList.toggle("go", !instant);
        e.style.transform = e._target;
        show(e, id, e._up);
      } else if (!e._leaving) {
        e._leaving = true;
        cards.delete(id);
        if (instant) { e.remove(); continue; }
        e.classList.add("go");
        e.style.transform = place({ x: TRAY.x, y: TRAY.y + 30, z: 40, rot: 20 });
        e.style.opacity = "0";
        e.style.transition = "transform var(--deal) var(--ease), opacity var(--deal) ease-in";
        setTimeout(() => e.remove(), 700);
      }
    }
    drawSeats(st);
    drawShoe(st);
    // totals change when the card lands, not when it leaves the shoe
    clearTimeout(totalsTimer);
    lastState = st;
    if (fresh.length && !instant) {
      const ms = parseFloat(getComputedStyle(plane).getPropertyValue("--deal")) || 0;
      totalsTimer = setTimeout(() => drawTotals(lastState, layout(lastState)), ms * 0.85);
    } else drawTotals(st, want);
  }
  let totalsTimer = 0, lastState = null;

  function drawSeats(st) {
    const r = st.round, done = r && r.settled;
    const cur = r && st.phase === "play" && r.turn >= 0 ? r.hands[r.turn] : null;
    st.seats.forEach((s, k) => {
      const S = seatEls[k];
      S.seat.className = "obj seat " + s.kind + (cur && cur.seat === k ? " turn" : "");
      S.plate.textContent = s.kind === "empty" ? "OPEN" : s.kind === "me" ? (s.name || "YOU") : s.name;
      const hands = r ? r.hands.filter(h => h.seat === k) : [];
      S.chips.className = "chips";
      S.chips.innerHTML = "";
      if (s.kind === "empty") return;
      if (done && hands.length) {
        const net = (r.net && r.net[k]) || 0;
        const insured = r.dealerBJ && r.insurance[k] > 0;
        const res = insured ? "insured" : hands.length === 1 ? hands[0].result : net > 0 ? "win" : net < 0 ? "lose" : "push";
        const word = { win: "WIN", blackjack: "BLACKJACK", push: "PUSH", lose: "LOSE", bust: "BUST", surrender: "SURRENDER", insured: "INSURED" }[res] || "";
        S.chips.classList.add(net > 0 ? "win" : net < 0 ? "loss" : "push");
        S.chips.append(T.util.signed(net), el("small", null, word));
      } else if (hands.length) {
        const total = hands.reduce((a, h) => a + h.bet, 0);
        S.chips.append(T.util.fmt(total), el("small", null, hands.some(h => h.doubled) ? "DOUBLED" : hands.length > 1 ? hands.length + " HANDS" : "BET"));
      } else if (s.bet > 0 && st.phase === "bet") {
        S.chips.append(T.util.fmt(s.bet), el("small", null, "BET"));
        S.chips.style.opacity = "0.7";
      } else {
        S.chips.append(el("small", null, s.bet > 0 ? "" : "SITTING OUT"));
      }
      if (!(s.bet > 0 && st.phase === "bet" && !hands.length)) S.chips.style.opacity = "";
      const insAmt = r && r.insurance[k];
      S.ins.hidden = !insAmt;
      if (insAmt) S.ins.textContent = "INS " + T.util.fmt(insAmt);
    });
  }

  function tagFor(key) {
    let b = tags.get(key);
    if (!b) { b = bb(0, 0, "total"); b.append(el("div", { class: "tag" })); tags.set(key, b); }
    return b;
  }

  function drawTotals(st, want) {
    const r = st.round;
    const used = new Set(["dealer"]);
    if (r) {
      r.hands.forEach((h, idx) => {
        if (!h.cards.length) return;
        // the total floats just past the top card of the hand
        const p = want.get(h.cards[h.cards.length - 1]);
        if (!p) return;
        const key = "h" + idx;
        used.add(key);
        const b = tagFor(key);
        const at = local(p, p.hrot, 0, -(p.side ? 60 : 80));
        posBB(b, at.x, at.y);
        const inf = R.info(h.cards);
        const nat = h.natural;
        b.className = "bb total" + (inf.bust ? " bust" : nat ? " bj" : inf.soft && inf.total < 21 ? " soft" : "") + (st.phase === "play" && r.turn === idx ? " active" : "");
        b.firstChild.textContent = nat ? "BJ" : inf.bust ? "BUST" : (inf.soft && inf.total < 21 && !h.done ? inf.total - 10 + "/" : "") + inf.total;
      });
      const d = r.dealer;
      if (d.cards.length) {
        const shown = d.holeUp ? d.cards : [d.cards[0]];
        const inf = R.info(shown);
        dealerTag.hidden = false;
        dealerTag.textContent = (d.holeUp && R.isNatural(d.cards, false)) ? "BJ" : inf.bust ? "BUST " + inf.total : inf.total;
        tags.get("dealer").className = "bb total dealer" + (inf.bust ? " bust" : "");
      } else dealerTag.hidden = true;
    } else dealerTag.hidden = true;
    for (const [key, b] of tags) if (!used.has(key)) { b.remove(); tags.delete(key); const i = bbs.indexOf(b); if (i >= 0) bbs.splice(i, 1); }
  }

  function drawShoe(st) {
    const n = st.rules.decks * 52;
    const left = st.shoe ? st.shoe.cards.length - st.shoe.pos : 0;
    const h = shoeH() - 12;
    shoeEl.querySelector(".fill").style.height = ((left / n) * h).toFixed(1) + "px";
    const cut = shoeEl.querySelector(".cutmark");
    if (st.shoe && st.shoe.pos < st.shoe.cutCard) {
      cut.hidden = false;
      cut.style.bottom = (6 + ((n - st.shoe.cutCard) / n) * h).toFixed(1) + "px";
    } else cut.hidden = true;
    trayEl.querySelector(".fill").style.height = ((st.discards.length / n) * h).toFixed(1) + "px";
  }

  // The burn card: off the top of a fresh shoe, face down, straight into the discards
  function burn() {
    if (!cardLayer || T.util.reduceMotion() || opts.speed === "instant") return;
    const e = el("div", { class: "card down go" }, el("div", { class: "inner" }, el("div", { class: "face front" }), el("div", { class: "face back" })));
    e.style.transform = place(fromShoe);
    cardLayer.append(e);
    void e.offsetWidth;
    e.style.transform = place({ x: C.x, y: DEALER_ROW + 40, z: 30, rot: 10 });
    setTimeout(() => {
      e.style.transition = "transform var(--deal) var(--ease), opacity var(--deal) ease-in";
      e.style.transform = place({ x: TRAY.x, y: TRAY.y + 30, z: 40, rot: 20 });
      e.style.opacity = "0";
      setTimeout(() => e.remove(), 700);
    }, 520);
  }

  // Plain-text picture of the table for screen readers
  function describe(st) {
    const r = st.round;
    if (!r) return "No cards on the table.";
    const d = r.dealer;
    const parts = [];
    if (d.cards.length) parts.push("Dealer: " + (d.holeUp ? d.cards : [d.cards[0]]).map(K.label).join(", ") + (d.holeUp ? " (" + R.describe(d.cards, false) + ")" : ", hole card down") + ".");
    r.hands.forEach(h => {
      const s = st.seats[h.seat];
      const who = s.kind === "me" ? "You" : s.name;
      parts.push(who + ": " + h.cards.map(K.label).join(", ") + " (" + R.describe(h.cards, h.split) + ")" + (h.result ? ", " + h.result : "") + ".");
    });
    return parts.join(" ");
  }

  // A loose card for the drills and the book
  function staticCard(id, up = true) { const e = makeCard(id); show(e, id, up); return e; }

  // Does this browser look like it's drawing without a graphics chip? (hardware
  // acceleration off, remote desktop, very old GPU). Then Lite is the better default.
  function softwareRendering() {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) return true;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
      return /swiftshader|llvmpipe|software|basic render/i.test(name);
    } catch (_) { return false; }
  }

  T.scene = { build, sync, fit, configure, setSeat, burn, describe, staticCard, softwareRendering, SPACING };
})(window.TC = window.TC || {});
