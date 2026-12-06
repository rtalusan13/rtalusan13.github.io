// =========================================================
// Charts, drawn as SVG with no library. One function, S.charts.xy(el, spec),
// draws every 2-D chart in the app from a list of layers:
//   band (shaded range), line, dots, bars, box (box plots), errorbar, hline.
// Every chart comes with:
//   - a legend for two or more series, and end labels when lines don't collide
//   - a hover/keyboard readout (focus the chart, then use the arrow keys)
//   - a "Data table" twin with every number, for screen readers and copying
// Colors come from CSS classes (s-laser, s-nonlaser, s-cat1 ...), so the
// light and dark themes and printing are handled in app.css.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt } = S;
  const NS = "http://www.w3.org/2000/svg";
  const isNum = S.stats.isNum;

  function svg(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) n.setAttribute(k, v);
    if (parent) parent.append(n);
    return n;
  }
  const txt = (parent, x, y, s, attrs) => { const t = svg("text", Object.assign({ x, y }, attrs), parent); t.textContent = s; return t; };
  const textWidth = (s, size) => String(s).length * (size || 12) * 0.58;

  /* ---------- Scales and ticks ---------- */
  function niceStep(span, count) {
    const raw = span / Math.max(1, count), p = Math.pow(10, Math.floor(Math.log10(raw))), e = raw / p;
    return (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * p;
  }
  function linearTicks(lo, hi, count) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { ticks: [], step: 1 };
    if (hi < lo) [lo, hi] = [hi, lo];
    const step = niceStep(hi - lo || Math.abs(hi) || 1, count), out = [];
    const start = Math.ceil(lo / step - 1e-9);
    for (let i = 0; i <= 200; i++) {                     // at most ~count ticks; the cap only guards odd input
      const v = (start + i) * step;
      if (v > hi + step * 1e-9) break;
      out.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
    }
    return { ticks: out, step };
  }
  function scale(d0, d1, r0, r1) { const k = (r1 - r0) / ((d1 - d0) || 1); const f = v => r0 + (v - d0) * k; f.invert = p => d0 + (p - r0) / k; return f; }
  const DAY = 864e5;
  function timeTicks(lo, hi, max) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi < lo) return { ticks: [], label: () => "" };
    const span = (hi - lo) / DAY;
    for (const days of [1, 2, 7, 14]) if (span / days <= max) {
      let t = Math.ceil(lo / DAY) * DAY;
      if (days >= 7) for (let k = 0; k < 7 && new Date(t).getUTCDay() !== 1; k++) t += DAY;
      const out = []; for (; t <= hi; t += days * DAY) out.push(t);
      return { ticks: out, label: v => { const d = new Date(v); return S.MONTHS[d.getUTCMonth()] + " " + d.getUTCDate(); } };
    }
    for (const months of [1, 2, 3, 6, 12, 24]) if (span / (30.44 * months) <= max) {
      const d = new Date(lo); let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
      while (m % months) m++;
      const out = [];
      for (let k = 0; k < 400; k++) { const t = Date.UTC(y + Math.floor(m / 12), m % 12, 1); if (t > hi) break; out.push(t); m += months; }
      return { ticks: out, label: (v, i) => { const x = new Date(v); return S.MONTHS[x.getUTCMonth()] + (x.getUTCMonth() === 0 || i === 0 ? " " + x.getUTCFullYear() : ""); } };
    }
    return { ticks: [lo, hi], label: v => S.isoDay(new Date(v)) };
  }

  /* ---------- Shared bits ---------- */
  function legend(items) {
    if (!items || items.length < 2) return null;
    return el("ul", { class: "legend", "aria-label": "Legend" }, items.map(it =>
      el("li", {}, el("span", { class: "key key-" + (it.mark || "line") + " " + (it.cls || ""), "aria-hidden": "true" },
        it.marker ? el("i", { class: "km km-" + it.marker }) : null), it.name)));
  }
  function tableTwin(t, caption) {
    if (!t || !t.rows || !t.rows.length) return null;
    const table = el("table", { class: "data-table" },
      el("caption", { class: "sr-only" }, caption),
      el("thead", {}, el("tr", {}, t.columns.map(c => el("th", { scope: "col" }, c)))),
      el("tbody", {}, t.rows.map(r => el("tr", {}, r.map((v, i) => i === 0 ? el("th", { scope: "row" }, v) : el("td", {}, v))))));
    return el("details", { class: "twin" }, el("summary", {}, "Data table (" + fmt.plural(t.rows.length, "row") + ")"), el("div", { class: "table-scroll", tabindex: "0", role: "region", "aria-label": caption + " (data table)" }, table));
  }
  // Rounded data-end bar, square at the baseline.
  function barPath(x, yBase, yEnd, w, r) {
    const h = Math.abs(yEnd - yBase); r = Math.min(r, h, w / 2);
    const l = x - w / 2, R = x + w / 2;
    if (yEnd <= yBase) return `M${l},${yBase}V${yEnd + r}Q${l},${yEnd} ${l + r},${yEnd}H${R - r}Q${R},${yEnd} ${R},${yEnd + r}V${yBase}Z`;
    return `M${l},${yBase}V${yEnd - r}Q${l},${yEnd} ${l + r},${yEnd}H${R - r}Q${R},${yEnd} ${R},${yEnd - r}V${yBase}Z`;
  }
  function marker(g, kind, x, y, r, cls) {
    if (kind === "square") return svg("rect", { x: x - r * 0.9, y: y - r * 0.9, width: r * 1.8, height: r * 1.8, rx: 1, class: "mk " + cls }, g);
    if (kind === "diamond") return svg("path", { d: `M${x},${y - r * 1.2}L${x + r * 1.2},${y}L${x},${y + r * 1.2}L${x - r * 1.2},${y}Z`, class: "mk " + cls }, g);
    if (kind === "plus") return svg("path", { d: `M${x - r},${y}H${x + r}M${x},${y - r}V${y + r}`, class: "plus " + cls }, g);
    return svg("circle", { cx: x, cy: y, r, class: "mk " + cls }, g);
  }

  /* ---------- The chart ----------
     spec = { title, subtitle, summary, height, x: { type: "linear"|"time"|"band", label, domain, categories, format },
              y: { label, domain, format, zero }, layers: [...], legend: [...], endLabels, tip(i), tipXs, table } */
  function xy(host, spec) {
    host.__spec = spec;
    host.classList.add("chart-host");
    draw(host);
    if (!host.__ro && typeof ResizeObserver !== "undefined") {
      let w = host.clientWidth;
      host.__ro = new ResizeObserver(() => {
        if (!host.isConnected) { host.__ro.disconnect(); return; }
        if (host.clientWidth > 0 && Math.abs(host.clientWidth - w) > 4) { w = host.clientWidth; draw(host); }   // 0 = view hidden
      });
      host.__ro.observe(host);
    }
  }

  function draw(host) {
    const spec = host.__spec;
    if (!spec) return;
    const idBase = "c" + Math.random().toString(36).slice(2, 8);
    const W = Math.max(280, host.clientWidth || 640), H = spec.height || 260;
    const layers = spec.layers || [];
    const X = spec.x || {}, Y = spec.y || {};

    // y domain from the data unless given
    let ylo = Infinity, yhi = -Infinity;
    const seeY = v => { if (isNum(v)) { ylo = Math.min(ylo, v); yhi = Math.max(yhi, v); } };
    for (const L of layers) {
      if (L.kind === "hline") seeY(L.y);
      for (const p of L.points || []) { seeY(p.y); seeY(p.lo); seeY(p.hi); }
      for (const it of L.items || []) if (it.stats) { seeY(it.stats.min); seeY(it.stats.max); }
      for (const p of L.jitter || []) seeY(p.y);
    }
    if (!isFinite(ylo)) { ylo = 0; yhi = 1; }
    if (Y.zero) { ylo = Math.min(ylo, 0); yhi = Math.max(yhi, 0); }
    let [y0, y1] = Y.domain || [ylo, yhi];
    if (!Y.domain) { const pad = (y1 - y0) * 0.06 || Math.abs(y1) * 0.1 || 1; const st = niceStep(y1 - y0 + 2 * pad, 5); y0 = Math.floor((y0 - (Y.zero && y0 >= 0 ? 0 : pad)) / st) * st; y1 = Math.ceil((y1 + pad) / st) * st; if (Y.zero && ylo >= 0) y0 = Math.max(0, y0); }
    const yt = linearTicks(y0, y1, H < 200 ? 4 : 5);
    const yfmt = Y.format || (v => v.toLocaleString("en-US", { maximumFractionDigits: yt.step < 0.01 ? 3 : yt.step < 0.1 ? 2 : yt.step < 1 ? 1 : 0 }));

    // x domain
    const cats = X.categories || [];
    let x0, x1;
    if (X.type !== "band") {
      let lo = Infinity, hi = -Infinity;
      for (const L of layers) for (const p of L.points || []) if (isNum(p.x)) { lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); }
      if (!isFinite(lo)) { lo = 0; hi = 1; }
      [x0, x1] = X.domain || (X.type === "time" ? [lo - DAY / 2, hi + DAY / 2] : [lo, hi]);
      if (x0 === x1) { x0 -= X.type === "time" ? DAY : 1; x1 += X.type === "time" ? DAY : 1; }
    }

    // margins
    const ends = spec.endLabels ? layers.filter(L => L.kind === "line" && L.name && L.points && L.points.some(p => isNum(p.y))) : [];
    const ml = 14 + Math.max(...yt.ticks.map(v => textWidth(yfmt(v), 11))) + (Y.label ? 18 : 0);
    let rot = false;
    if (X.type === "band") {
      const avail = (W - ml - 20) / Math.max(1, cats.length);
      rot = cats.some(c => textWidth(c, 11) > avail - 6);
    }
    const mb = 30 + (X.label ? 16 : 0) + (rot ? Math.min(60, Math.max(...cats.map(c => textWidth(c, 11)))) * 0.6 : 0);
    const mr = ends.length && ends.length <= 4 ? 12 + Math.max(...ends.map(L => textWidth(L.name, 11))) : 16;
    const mt = 10;
    const PW = W - ml - mr, PH = H - mt - mb;

    const sy = scale(y0, y1, mt + PH, mt);
    let sx, bandStep = 0;
    if (X.type === "band") { bandStep = PW / Math.max(1, cats.length); sx = i => ml + bandStep * (i + 0.5); }
    else sx = scale(x0, x1, ml + 6, ml + PW - 6);

    // ----- DOM -----
    host.textContent = "";
    const fig = el("figure", { class: "chart", "aria-labelledby": idBase + "-t" });
    const cap = el("figcaption", {}, el("span", { class: "chart-title", id: idBase + "-t" }, spec.title || ""), spec.subtitle ? el("span", { class: "chart-sub" }, spec.subtitle) : null);
    fig.append(cap);
    const leg = legend(spec.legend || layers.filter(L => L.name && L.kind !== "hline").map(L => ({ name: L.name, cls: L.cls, mark: L.kind === "bars" || L.kind === "box" || L.kind === "band" ? "rect" : L.kind === "dots" ? "dot" : "line", marker: L.marker })));
    if (leg) fig.append(leg);
    const plot = el("div", { class: "plot" });
    const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": spec.summary || spec.title || "Chart", class: "xy" });
    plot.append(root);
    fig.append(plot);

    // grid and y axis
    const grid = svg("g", { class: "grid" }, root);
    for (const v of yt.ticks) {
      const y = Math.round(sy(v)) + 0.5;
      svg("line", { x1: ml, x2: ml + PW, y1: y, y2: y, class: v === 0 && y0 < 0 ? "zero" : "gl" }, grid);
      txt(grid, ml - 8, y + 4, yfmt(v), { class: "tick", "text-anchor": "end" });
    }
    if (Y.label) txt(root, 12, mt + PH / 2, Y.label, { class: "axis-title", transform: `rotate(-90 12 ${mt + PH / 2})`, "text-anchor": "middle" });
    svg("line", { x1: ml, x2: ml + PW, y1: mt + PH + 0.5, y2: mt + PH + 0.5, class: "baseline" }, root);

    // x axis
    const xa = svg("g", { class: "xaxis" }, root);
    if (X.type === "band") {
      cats.forEach((c, i) => {
        const x = sx(i), y = mt + PH + 16;
        txt(xa, x, y, c, rot ? { class: "tick", "text-anchor": "end", transform: `rotate(-35 ${x} ${y - 4})` } : { class: "tick", "text-anchor": "middle" });
      });
    } else if (X.type === "time") {
      const tt = timeTicks(x0, x1, Math.max(2, Math.floor(PW / 70)));
      tt.ticks.forEach((v, i) => { const x = sx(v); if (x < ml - 1 || x > ml + PW + 1) return; svg("line", { x1: x, x2: x, y1: mt + PH, y2: mt + PH + 4, class: "baseline" }, xa); txt(xa, x, mt + PH + 17, tt.label(v, i), { class: "tick", "text-anchor": "middle" }); });
    } else {
      const xt = linearTicks(x0, x1, Math.max(2, Math.floor(PW / 70)));
      const xf = X.format || (v => v.toLocaleString("en-US"));
      xt.ticks.filter(v => !X.integer || Number.isInteger(v)).forEach(v => { const x = sx(v); svg("line", { x1: x, x2: x, y1: mt + PH, y2: mt + PH + 4, class: "baseline" }, xa); txt(xa, x, mt + PH + 17, xf(v), { class: "tick", "text-anchor": "middle" }); });
    }
    if (X.label) txt(root, ml + PW / 2, H - 6, X.label, { class: "axis-title", "text-anchor": "middle" });

    // layers
    const clip = idBase + "-clip";
    svg("rect", { x: ml, y: mt - 4, width: PW, height: PH + 8 }, svg("clipPath", { id: clip }, svg("defs", {}, root)));
    const data = svg("g", { "clip-path": `url(#${clip})` }, root);
    const over = svg("g", {}, root);
    const top = svg("g", {}, root);                    // labels stay above every mark
    const segments = pts => {                          // break lines at missing values
      const out = []; let cur = [];
      for (const p of pts) { if (isNum(p.x) && isNum(p.y)) cur.push(p); else if (cur.length) { out.push(cur); cur = []; } }
      if (cur.length) out.push(cur); return out;
    };
    const xOf = p => X.type === "band" ? sx(p.x) : sx(p.x);
    for (const L of layers) {
      const cls = L.cls || "s-neutral";
      if (L.kind === "band") {
        const pts = (L.points || []).filter(p => isNum(p.lo) && isNum(p.hi));
        if (pts.length > 1) svg("path", { class: "area " + cls, d: "M" + pts.map(p => xOf(p) + "," + sy(p.hi)).join("L") + "L" + pts.slice().reverse().map(p => xOf(p) + "," + sy(p.lo)).join("L") + "Z" }, data);
      } else if (L.kind === "line") {
        for (const seg of segments(L.points || [])) {
          if (seg.length > 1) svg("path", { class: "ln " + cls + (L.dashed ? " dashed" : ""), d: "M" + seg.map(p => xOf(p).toFixed(1) + "," + sy(p.y).toFixed(1)).join("L") }, data);
          if (L.marker && (seg.length < 120 || L.forceMarkers)) for (const p of seg) marker(over, L.marker, xOf(p), sy(p.y), 4, cls + (p.flag ? " flagged" : ""));
          else if (seg.length === 1) marker(over, L.marker || "circle", xOf(seg[0]), sy(seg[0].y), 4, cls);
        }
      } else if (L.kind === "dots") {
        for (const p of L.points || []) if (isNum(p.x) && isNum(p.y)) marker(over, L.marker || "circle", xOf(p) + (p.dx || 0), sy(p.y), p.r || 4, cls + (L.faint ? " faint" : "") + (p.flag ? " flagged" : ""));
      } else if (L.kind === "bars") {
        const w = Math.max(2, Math.min(24, (X.type === "band" ? bandStep : PW / Math.max(1, (L.points || []).length)) * 0.6));
        for (const p of L.points || []) if (isNum(p.y)) svg("path", { class: "bar " + (p.cls || cls), d: barPath(xOf(p), sy(Math.max(y0, Math.min(0, y1))), sy(p.y), w, 4) }, data);
      } else if (L.kind === "box") {
        const bw = Math.max(10, Math.min(40, bandStep * 0.45));
        for (const it of L.items || []) {
          const b = it.stats; if (!b) continue;
          const x = sx(it.x), c = it.cls || cls, g = svg("g", { class: "box " + c }, data);
          svg("line", { x1: x, x2: x, y1: sy(b.hi), y2: sy(b.q3), class: "whisker" }, g);
          svg("line", { x1: x, x2: x, y1: sy(b.q1), y2: sy(b.lo), class: "whisker" }, g);
          svg("line", { x1: x - bw / 4, x2: x + bw / 4, y1: sy(b.hi), y2: sy(b.hi), class: "whisker" }, g);
          svg("line", { x1: x - bw / 4, x2: x + bw / 4, y1: sy(b.lo), y2: sy(b.lo), class: "whisker" }, g);
          svg("rect", { x: x - bw / 2, y: sy(b.q3), width: bw, height: Math.max(1, sy(b.q1) - sy(b.q3)), rx: 3, class: "boxrect" }, g);
          svg("line", { x1: x - bw / 2, x2: x + bw / 2, y1: sy(b.med), y2: sy(b.med), class: "median" }, g);
          for (const o of b.outliers) marker(over, "plus", x, sy(o), 4, "outlier");
        }
        for (const p of L.jitter || []) if (isNum(p.y)) marker(over, "circle", sx(p.x) + p.dx * Math.min(bw * 0.8, 30), sy(p.y), 3, (p.cls || cls) + " faint");
      } else if (L.kind === "errorbar") {
        for (const p of L.points || []) {
          if (!isNum(p.y)) continue;
          const x = xOf(p);
          if (isNum(p.lo) && isNum(p.hi)) {
            svg("line", { x1: x, x2: x, y1: sy(p.lo), y2: sy(p.hi), class: "eb " + cls }, data);
            svg("line", { x1: x - 5, x2: x + 5, y1: sy(p.lo), y2: sy(p.lo), class: "eb " + cls }, data);
            svg("line", { x1: x - 5, x2: x + 5, y1: sy(p.hi), y2: sy(p.hi), class: "eb " + cls }, data);
          }
          marker(over, L.marker || "circle", x, sy(p.y), 4.5, cls);
        }
      } else if (L.kind === "hline" && isNum(L.y) && L.y >= y0 && L.y <= y1) {
        const y = sy(L.y);
        svg("line", { x1: ml, x2: ml + PW, y1: y, y2: y, class: "ref ref-" + (L.style || "ref") }, data);
        if (L.label) txt(top, L.anchor === "start" ? ml + 4 : ml + PW - 4, y - 5, L.label, { class: "ref-label", "text-anchor": L.anchor === "start" ? "start" : "end" });
      }
    }

    // end labels for lines (skipped when two would overlap)
    if (ends.length && ends.length <= 4) {
      const lab = ends.map(L => { const last = L.points.filter(p => isNum(p.x) && isNum(p.y)).pop(); return { L, x: xOf(last), y: sy(last.y) }; });
      const clash = lab.some((a, i) => lab.some((b, j) => j > i && Math.abs(a.y - b.y) < 13));
      if (!clash) for (const a of lab) txt(top, ml + PW + 6, a.y + 4, a.L.name, { class: "end-label" });
    }

    // hover / keyboard readout
    const tipXs = spec.tipXs || [];
    if (spec.tip && tipXs.length) {
      root.setAttribute("tabindex", "0");
      root.setAttribute("aria-describedby", idBase + "-hint");
      fig.append(el("p", { class: "sr-only", id: idBase + "-hint" }, "Use the left and right arrow keys to read values, or open the data table below."));
      const tip = el("div", { class: "tip", "aria-hidden": "true" });
      tip.hidden = true;
      plot.append(tip);
      const cross = svg("line", { y1: mt, y2: mt + PH, class: "crosshair", visibility: "hidden" }, root);
      const bandHl = svg("rect", { y: mt, height: PH, class: "band-hl", visibility: "hidden" }, root);
      root.insertBefore(bandHl, root.firstChild.nextSibling);
      const px = tipXs.map(v => X.type === "band" ? sx(v) : sx(v));
      let cur = -1;
      const show = i => {
        if (i < 0 || i >= tipXs.length) return;
        cur = i;
        const info = spec.tip(i);
        if (!info) return hide();
        tip.textContent = "";
        if (info.title) tip.append(el("div", { class: "tip-title" }, info.title));
        for (const r of info.rows || []) tip.append(el("div", { class: "tip-row" }, el("span", { class: "key key-" + (r.mark || "line") + " " + (r.cls || "") }), el("b", {}, r.value), el("span", {}, r.label)));
        tip.hidden = false;
        if (X.type === "band") { bandHl.setAttribute("x", px[i] - bandStep / 2); bandHl.setAttribute("width", bandStep); bandHl.setAttribute("visibility", "visible"); }
        else { cross.setAttribute("x1", px[i]); cross.setAttribute("x2", px[i]); cross.setAttribute("visibility", "visible"); }
        const scaleF = (plot.clientWidth || W) / W;
        const left = px[i] * scaleF, tw = tip.offsetWidth || 160;
        tip.style.left = Math.max(4, Math.min((plot.clientWidth || W) - tw - 4, left + 12 + tw > (plot.clientWidth || W) ? left - tw - 12 : left + 12)) + "px";
        tip.style.top = (mt + 4) + "px";
      };
      const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); bandHl.setAttribute("visibility", "hidden"); };
      const nearest = clientX => {
        const r = root.getBoundingClientRect(), x = (clientX - r.left) * (W / r.width);
        let best = 0, bd = Infinity; px.forEach((p, i) => { const d = Math.abs(p - x); if (d < bd) { bd = d; best = i; } });
        return best;
      };
      root.addEventListener("pointermove", e => { const r = root.getBoundingClientRect(), y = (e.clientY - r.top) * (H / r.height); if (y < mt - 4 || y > mt + PH + 4) return hide(); show(nearest(e.clientX)); });
      root.addEventListener("pointerleave", hide);
      root.addEventListener("focus", () => show(cur >= 0 ? cur : tipXs.length - 1));
      root.addEventListener("blur", hide);
      root.addEventListener("keydown", e => {
        const k = e.key;
        if (k === "ArrowRight" || k === "ArrowUp") show(Math.min(tipXs.length - 1, cur + 1));
        else if (k === "ArrowLeft" || k === "ArrowDown") show(Math.max(0, cur - 1));
        else if (k === "Home") show(0);
        else if (k === "End") show(tipXs.length - 1);
        else if (k === "Escape") hide();
        else return;
        e.preventDefault();
      });
    }

    const twin = tableTwin(spec.table, spec.title || "Chart data");
    if (twin) fig.append(twin);
    host.append(fig);
  }

  // An empty-state box in place of a chart.
  function empty(host, title, message) {
    host.__spec = null;
    host.textContent = "";
    host.append(el("figure", { class: "chart chart-empty" }, el("figcaption", {}, el("span", { class: "chart-title" }, title)), el("p", { class: "empty-msg" }, message)));
  }

  S.charts = { xy, empty, linearTicks, timeTicks, niceStep };
})(window.SoLo = window.SoLo || {});
