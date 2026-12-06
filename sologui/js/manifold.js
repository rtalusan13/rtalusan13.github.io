// =========================================================
// 3D Manifold (Tab 4): a metric as a surface over laser Angle and Power.
// Interpolated like griddata(..., 'linear') on a 50 x 50 grid and drawn on a
// canvas you can turn: drag it, or focus it and use the arrow keys.
// "Top view" turns it into a flat map. The table under it lists every
// measured point (the canvas itself can't be read by a screen reader).
// Without Angle/Power values it falls back to the metric over sessions, as the GUI did.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  const st = S.stats;
  let sec;
  const opt = { animal: "All", metric: "AccuracyLaser" };
  const cam = { az: -35, el: 30 };                    // MATLAB view(-35, 30)
  const N = 50;
  let ro = null;

  /* ---------- Color ramps (sequential blue; diverging blue-gray-red for differences) ---------- */
  const SEQ = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];
  const DIV_L = ["#0e3d7e", "#2370cd", "#84b9f3", "#efefef", "#f4a09f", "#ec4647", "#a3201f"];
  const DIV_D = ["#84b9f3", "#338ced", "#1757ac", "#383838", "#a3201f", "#eb6263", "#f6b3b3"];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function ramp(stops, t) {
    t = Math.max(0, Math.min(1, t));
    const p = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)), f = p - i;
    const a = hex(stops[i]), b = hex(stops[i + 1]);
    return a.map((v, k) => v + (b[k] - v) * f);
  }
  const dark = () => matchMedia && matchMedia("(prefers-color-scheme: dark)").matches && !matchMedia("print").matches;

  function render() {
    sec.textContent = "";
    const ids = S.options().ids;
    if (opt.animal !== "All" && !ids.includes(opt.animal)) opt.animal = "All";
    sec.append(ui.head("manifold", "3D Manifold", "How a measure changes with laser angle and power. Points are measured averages; the surface fills in between them.",
      ui.select("mf-animal", "Animal", ["All"].concat(ids), opt.animal, v => { opt.animal = v; render(); }),
      ui.select("mf-metric", "Height (z)", S.MANIFOLD_METRICS.map(k => [k, S.METRICS[k].label]), opt.metric, v => { opt.metric = v; render(); })));
    if (!state.rows.length) return void sec.append(ui.empty("the manifold"));
    let T = state.view;
    if (opt.animal !== "All") T = T.filter(r => r.ID === opt.animal);
    if (!T.length) return void sec.append(ui.none());

    const meta = S.METRICS[opt.metric];
    const zOf = r => opt.metric === "DeltaAccuracy" ? r.AccuracyLaser - r.AccuracyNonLaser : r[opt.metric];
    const f = v => meta.unit === "%" ? fmt.pct(v, meta.digits) : fmt.sec(v, meta.digits);
    const hasAP = T.some(r => st.isNum(r.Angle)) && T.some(r => st.isNum(r.Power));

    if (!hasAP) {                                        // the GUI's fallback: metric over session index
      sec.append(el("p", { class: "note-warn" }, "Angle and Power are empty for these sessions, so there is no surface yet. Fill them in on the ", el("a", { href: "#/sessions" }, "Sessions"), " page or load an Angle/Power sheet on the ", el("a", { href: "#/data" }, "Data"), " page. Showing the measure over sessions instead."));
      const host = el("div", { style: "margin-top:14px" }); sec.append(host);
      S.charts.xy(host, {
        title: meta.label + " over sessions", subtitle: opt.animal === "All" ? "All animals" : "Animal " + opt.animal, height: 300,
        summary: meta.label + " for " + fmt.plural(T.length, "session") + ".",
        x: { type: "linear", label: "Session number", integer: true, domain: [0.5, T.length + 0.5] }, y: { label: meta.label + " (" + meta.unit + ")" },
        legend: [], layers: [{ kind: "dots", cls: ui.seriesCls(meta.group), points: T.map((r, i) => ({ x: i + 1, y: zOf(r) })) }],
        tipXs: T.map((_, i) => i + 1), tip: i => ({ title: "Session " + (i + 1) + " · " + T[i].ID + " · " + fmt.date(T[i].Date), rows: [{ cls: ui.seriesCls(meta.group), mark: "dot", value: f(zOf(T[i])), label: meta.label }] }),
        table: { columns: ["Session", "ID", "Date", meta.label], rows: T.map((r, i) => [String(i + 1), r.ID, r.Date, f(zOf(r))]) },
      });
      return;
    }

    // Measured points, averaged where sessions share an angle and power (griddata does the same).
    const groups = new Map();
    for (const r of T) {
      const z = zOf(r);
      if (!st.isNum(r.Angle) || !st.isNum(r.Power) || !st.isNum(z)) continue;
      const k = r.Angle + "|" + r.Power, g = groups.get(k) || { x: r.Angle, y: r.Power, zs: [] };
      g.zs.push(z); groups.set(k, g);
    }
    const pts = [...groups.values()].map(g => ({ x: g.x, y: g.y, z: st.nanmean(g.zs), n: g.zs.length })).sort((a, b) => a.x - b.x || a.y - b.y);
    if (!pts.length) return void sec.append(el("p", { class: "note-warn" }, "No session in this view has an angle, a power and a value for this measure."));
    const xs = [...new Set(pts.map(p => p.x))], ys = [...new Set(pts.map(p => p.y))];
    const surfaceOk = xs.length >= 3 && ys.length >= 3;
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    let grid = null, xi = [], yi = [];
    if (surfaceOk) {
      xi = Array.from({ length: N }, (_, i) => minX + (maxX - minX) * i / (N - 1));
      yi = Array.from({ length: N }, (_, i) => minY + (maxY - minY) * i / (N - 1));
      grid = st.griddataLinear(pts.map(p => p.x), pts.map(p => p.y), pts.map(p => p.z), xi, yi).grid;
    }
    const zs = pts.map(p => p.z), zmin = Math.min(...zs), zmax = Math.max(...zs);
    const diverging = opt.metric === "DeltaAccuracy";
    const zAbs = Math.max(Math.abs(zmin), Math.abs(zmax)) || 1;
    const colorT = z => diverging ? 0.5 + z / (2 * zAbs) : (zmax === zmin ? 0.5 : (z - zmin) / (zmax - zmin));
    const stops = () => diverging ? (dark() ? DIV_D : DIV_L) : (dark() ? SEQ.slice().reverse() : SEQ);

    if (!surfaceOk) sec.append(el("p", { class: "note-warn" }, "A surface needs at least 3 different angles and 3 different powers (here: " + xs.length + " and " + ys.length + "). Showing the measured points only."));
    const hi = pts.reduce((a, b) => (b.z > a.z ? b : a)), lo = pts.reduce((a, b) => (b.z < a.z ? b : a));
    const summary = (surfaceOk ? "3D surface" : "3D scatter") + " of " + meta.label + " over angle " + minX + "° to " + maxX + "° and power " + minY + " to " + maxY + " mW. Highest " + f(hi.z) + " at " + hi.x + "°, " + hi.y + " mW; lowest " + f(lo.z) + " at " + lo.x + "°, " + lo.y + " mW. Arrow keys turn it; the data table below lists every point.";

    const canvas = el("canvas", { class: "rotatable", tabindex: "0", role: "img", "aria-label": summary });
    const tip = el("div", { class: "tip", "aria-hidden": "true" }); tip.hidden = true;
    const wrap = el("div", { class: "canvas-wrap" }, canvas, tip);
    const rampEl = el("span", { class: "ramp", "aria-hidden": "true" });
    const legendEl = el("div", { class: "scale-legend" }, el("span", {}, f(diverging ? -zAbs : zmin)), rampEl, el("span", {}, f(diverging ? zAbs : zmax)), diverging ? el("span", {}, "(gray = no difference)") : null);
    const fig = el("figure", { class: "chart" },
      el("figcaption", {}, el("span", { class: "chart-title" }, "Performance manifold: " + meta.label), el("span", { class: "chart-sub" }, (opt.animal === "All" ? "All animals" : "Animal " + opt.animal) + " · " + fmt.plural(pts.length, "measured point") + " from " + fmt.plural(T.length, "session"))),
      el("div", { class: "toolbar no-print", style: "margin:4px 0 8px" },
        el("button", { class: "btn btn-quiet", type: "button", onclick: () => { cam.az = -35; cam.el = 30; draw(); } }, "Reset view"),
        el("button", { class: "btn btn-quiet", type: "button", onclick: () => { cam.az = 0; cam.el = 90; draw(); } }, "Top view (flat map)"),
        legendEl),
      wrap,
      el("p", { class: "note no-print" }, "Drag to turn it. Keyboard: focus the picture, then arrow keys turn it, Home resets, T shows the top view."),
      el("details", { class: "twin" }, el("summary", {}, "Data table (" + fmt.plural(pts.length, "row") + ")"),
        el("div", { class: "table-scroll", tabindex: "0", role: "region", "aria-label": "Measured points" }, el("table", { class: "data-table" },
          el("thead", {}, el("tr", {}, ["Angle (°)", "Power (mW)", meta.label, "Sessions"].map(h => el("th", { scope: "col" }, h)))),
          el("tbody", {}, pts.map(p => el("tr", {}, el("th", { scope: "row" }, String(p.x)), el("td", {}, String(p.y)), el("td", {}, f(p.z)), el("td", {}, String(p.n)))))))));
    sec.append(fig);

    /* ---------- Drawing ---------- */
    const ZH = 0.9;                                    // box height relative to its half-width
    const nx = x => maxX === minX ? 0 : ((x - minX) / (maxX - minX)) * 2 - 1;
    const ny = y => maxY === minY ? 0 : ((y - minY) / (maxY - minY)) * 2 - 1;
    const zLo = diverging ? -zAbs : zmin, zHi = diverging ? zAbs : zmax;
    const nz = z => zHi === zLo ? 0 : ((z - zLo) / (zHi - zLo)) * 2 * ZH - ZH;
    let W = 0, H = 0, proj = null, projected = [];

    function setup() {
      const dpr = window.devicePixelRatio || 1;
      W = Math.max(300, wrap.clientWidth); H = Math.round(Math.min(520, Math.max(320, W * 0.55)));
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + "px";
      canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function draw() {
      const ctx = canvas.getContext("2d");
      const css = getComputedStyle(sec);
      const ink = css.getPropertyValue("--ink").trim() || "#191919", ink2 = css.getPropertyValue("--ink-2").trim() || "#666";
      const gridC = css.getPropertyValue("--grid").trim() || "#e7e7e7", surf = css.getPropertyValue("--surface").trim() || "#fff";
      const a = -cam.az * Math.PI / 180, e = cam.el * Math.PI / 180;
      const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
      const flat = (X, Y, Z) => { const xr = X * ca - Y * sa, yr = X * sa + Y * ca; return { u: xr, v: -(Z * ce + yr * se), d: yr * ce - Z * se }; };
      // fit the whole box (with room for labels) into the canvas, whatever the angle
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const X of [-1.25, 1.25]) for (const Y of [-1.25, 1.25]) for (const Z of [-ZH, ZH]) { const q = flat(X, Y, Z); u0 = Math.min(u0, q.u); u1 = Math.max(u1, q.u); v0 = Math.min(v0, q.v); v1 = Math.max(v1, q.v); }
      const s = Math.min((W - 90) / (u1 - u0), (H - 50) / (v1 - v0));
      const cx = W / 2 - s * (u0 + u1) / 2, cy = H / 2 - s * (v0 + v1) / 2 + 6;
      proj = (X, Y, Z) => { const q = flat(X, Y, Z); return { x: cx + s * q.u, y: cy + s * q.v, d: q.d }; };
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = surf; ctx.fillRect(0, 0, W, H);
      ctx.font = "11px " + getComputedStyle(document.body).fontFamily;
      ctx.lineWidth = 1;

      // floor grid and back walls
      const xt = S.charts.linearTicks(minX, maxX, 5).ticks.filter(v => v >= minX && v <= maxX);
      const yt = S.charts.linearTicks(minY, maxY, 5).ticks.filter(v => v >= minY && v <= maxY);
      const zt = S.charts.linearTicks(zLo, zHi, 4).ticks.filter(v => v >= zLo - 1e-9 && v <= zHi + 1e-9);
      const line = (p, q, color, w) => { ctx.strokeStyle = color; ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); };
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([X, Y]) => ({ X, Y, p: proj(X, Y, -ZH) }));
      const back = corners.reduce((m, c) => (c.p.d > m.p.d ? c : m));
      for (const v of xt) line(proj(nx(v), -1, -ZH), proj(nx(v), 1, -ZH), gridC);
      for (const v of yt) line(proj(-1, ny(v), -ZH), proj(1, ny(v), -ZH), gridC);
      if (cam.el < 85) for (const v of zt) {                       // back-wall lines at each z tick
        line(proj(back.X, back.Y, nz(v)), proj(-back.X, back.Y, nz(v)), gridC);
        line(proj(back.X, back.Y, nz(v)), proj(back.X, -back.Y, nz(v)), gridC);
      }
      for (let i = 0; i < 4; i++) line(corners[i].p, corners[(i + 1) % 4].p, ink2);
      if (cam.el < 85) {                                           // upright edges, except the one nearest the viewer
        const nearest = corners.reduce((m, c) => (c.p.d < m.p.d ? c : m));
        for (const c of corners) if (c !== nearest && c !== back) line(c.p, proj(c.X, c.Y, ZH), gridC);
        line(back.p, proj(back.X, back.Y, ZH), ink2);
      }

      // surface: quads painted back to front
      if (grid) {
        const L = [0.35, -0.45, 0.82];
        const quads = [];
        for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) {
          const z00 = grid[r][c], z10 = grid[r][c + 1], z11 = grid[r + 1][c + 1], z01 = grid[r + 1][c];
          if (![z00, z10, z11, z01].every(st.isNum)) continue;
          const P = [[c, r, z00], [c + 1, r, z10], [c + 1, r + 1, z11], [c, r + 1, z01]].map(([ci, ri, z]) => proj(nx(xi[ci]), ny(yi[ri]), nz(z)));
          const dx = [nx(xi[c + 1]) - nx(xi[c]), 0, nz(z10) - nz(z00)], dy = [0, ny(yi[r + 1]) - ny(yi[r]), nz(z01) - nz(z00)];
          const n = [dx[1] * dy[2] - dx[2] * dy[1], dx[2] * dy[0] - dx[0] * dy[2], dx[0] * dy[1] - dx[1] * dy[0]];
          const len = Math.hypot(...n) || 1, shade = cam.el >= 85 ? 1 : 0.74 + 0.26 * Math.abs((n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / len);
          quads.push({ P, d: (P[0].d + P[1].d + P[2].d + P[3].d) / 4, z: (z00 + z10 + z11 + z01) / 4, shade });
        }
        quads.sort((p, q) => q.d - p.d);
        const sts = stops();
        for (const q of quads) {
          const [R, G, B] = ramp(sts, colorT(q.z)).map(v => Math.round(v * q.shade));
          ctx.fillStyle = ctx.strokeStyle = `rgb(${R},${G},${B})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(q.P[0].x, q.P[0].y); for (let k = 1; k < 4; k++) ctx.lineTo(q.P[k].x, q.P[k].y); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }

      // measured points (with a stem to the floor when there is no surface)
      projected = pts.map(p => ({ p, at: proj(nx(p.x), ny(p.y), nz(p.z)) }));
      const sts = stops();
      for (const { p, at } of projected.slice().sort((u, v) => v.at.d - u.at.d)) {
        if (cam.el < 85) { ctx.globalAlpha = grid ? 0.45 : 1; line(at, proj(nx(p.x), ny(p.y), -ZH), ink2); ctx.globalAlpha = 1; }
        ctx.beginPath(); ctx.arc(at.x, at.y, 5, 0, Math.PI * 2);
        if (grid) ctx.fillStyle = ink; else { const [R, G, B] = ramp(sts, colorT(p.z)); ctx.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`; }
        ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = surf; ctx.stroke();
      }

      // tick labels on the edges nearest the viewer
      ctx.fillStyle = ink2;
      const front = (X1, Y1, X2, Y2) => proj(X1, Y1, -ZH).d + proj(X2, Y2, -ZH).d;
      const yEdge = front(-1, -1, 1, -1) < front(-1, 1, 1, 1) ? -1 : 1;    // the x axis runs along y = yEdge
      const xEdge = front(-1, -1, -1, 1) < front(1, -1, 1, 1) ? -1 : 1;
      // labels sit outside the box edge they belong to: pushed away from the box center along that edge's outward direction
      const center = proj(0, 0, -ZH);
      const label = (P, dir, text, out) => {
        const dx = dir.x - center.x, dy = dir.y - center.y, l = Math.hypot(dx, dy) || 1;
        ctx.textAlign = Math.abs(dx / l) < 0.35 ? "center" : dx > 0 ? "left" : "right";
        ctx.textBaseline = Math.abs(dy / l) < 0.35 ? "middle" : dy > 0 ? "top" : "bottom";
        ctx.fillText(text, P.x + (dx / l) * out, P.y + (dy / l) * out);
      };
      const xDir = proj(0, yEdge, -ZH), yDir = proj(xEdge, 0, -ZH);
      for (const v of xt) label(proj(nx(v), yEdge, -ZH), xDir, String(+v.toFixed(4)), 7);
      for (const v of yt) label(proj(xEdge, ny(v), -ZH), yDir, String(+v.toFixed(4)), 7);
      ctx.fillStyle = ink;
      label(proj(0, yEdge * 1.16, -ZH), xDir, "Angle (°)", 12);
      label(proj(xEdge * 1.16, 0, -ZH), yDir, "Power (mW)", 12);
      if (cam.el < 85) {
        ctx.fillStyle = ink2;
        const side = back.p.x < cx ? -1 : 1;
        ctx.textAlign = side < 0 ? "right" : "left"; ctx.textBaseline = "middle";
        for (const v of zt) { const P = proj(back.X, back.Y, nz(v)); ctx.fillText(meta.unit === "%" ? fmt.num(v, 0) : fmt.num(v, 2), P.x + side * 7, P.y); }
        const top = proj(back.X, back.Y, ZH);
        ctx.fillStyle = ink; ctx.textAlign = side < 0 ? "right" : "left"; ctx.textBaseline = "bottom";
        ctx.fillText(meta.short + " (" + meta.unit + ")", top.x + side * 7, top.y - 8);
      }
    }
    rampEl.style.background = "linear-gradient(90deg," + stops().map(c => c).join(",") + ")";

    // turn by dragging or with keys; hover shows the nearest measured point
    let drag = null, raf = 0;
    const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
    canvas.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); tip.hidden = true; });
    canvas.addEventListener("pointerup", () => { drag = null; });
    canvas.addEventListener("pointermove", e => {
      if (drag) {
        cam.az = ((cam.az - (e.clientX - drag.x) * 0.45) + 540) % 360 - 180;
        cam.el = Math.max(-5, Math.min(90, cam.el + (e.clientY - drag.y) * 0.35));
        drag = { x: e.clientX, y: e.clientY }; redraw(); return;
      }
      const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      let best = null, bd = 18;
      for (const q of projected) { const d = Math.hypot(q.at.x - mx, q.at.y - my); if (d < bd) { bd = d; best = q; } }
      if (!best) { tip.hidden = true; return; }
      tip.textContent = "";
      tip.append(el("div", { class: "tip-title" }, best.p.x + "°, " + best.p.y + " mW"), el("div", { class: "tip-row" }, el("span", { class: "key key-dot s-ink" }), el("b", {}, f(best.p.z)), el("span", {}, fmt.plural(best.p.n, "session"))));
      tip.hidden = false;
      tip.style.left = Math.min(W - 170, best.at.x + 12) + "px"; tip.style.top = Math.max(0, best.at.y - 50) + "px";
    });
    canvas.addEventListener("pointerleave", () => { tip.hidden = true; });
    canvas.addEventListener("keydown", e => {
      const k = e.key;
      if (k === "ArrowLeft") cam.az -= 5; else if (k === "ArrowRight") cam.az += 5;
      else if (k === "ArrowUp") cam.el = Math.min(90, cam.el + 5); else if (k === "ArrowDown") cam.el = Math.max(-5, cam.el - 5);
      else if (k === "Home") { cam.az = -35; cam.el = 30; } else if (k === "t" || k === "T") { cam.az = 0; cam.el = 90; }
      else return;
      e.preventDefault(); redraw();
    });
    setup(); draw();
    if (ro) ro.disconnect();
    if (typeof ResizeObserver !== "undefined") {
      let w = wrap.clientWidth;
      ro = new ResizeObserver(() => { if (wrap.clientWidth > 0 && Math.abs(wrap.clientWidth - w) > 4 && canvas.isConnected) { w = wrap.clientWidth; setup(); draw(); } });
      ro.observe(wrap);
    }
  }

  S.views = S.views || {};
  S.views.manifold = { mount: s => { sec = s; }, render, opt, cam };
})(window.SoLo = window.SoLo || {});
