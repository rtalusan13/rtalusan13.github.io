// =========================================================
// Trends (Tab 3, "Trend Analysis"): one metric over session dates, a moving
// average with a ±SEM band, and the change from each session to the next.
// Same math as renderTrend in SoundLocalizationGUI.m (movmean 'omitnan',
// SEM = SD / sqrt(n valid), slope over session order).
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  const st = S.stats;
  let sec;
  const opt = { animal: "All", metric: "AccuracyLaser", smooth: 3 };

  function render() {
    sec.textContent = "";
    const ids = S.options().ids;
    if (opt.animal !== "All" && !ids.includes(opt.animal)) opt.animal = "All";
    const smoothOut = el("output", { for: "tr-smooth", id: "tr-smooth-out" }, String(opt.smooth));
    sec.append(ui.head("trends", "Trends", "How one measure changes across sessions, smoothed with a moving average.",
      ui.select("tr-animal", "Animal", ["All"].concat(ids), opt.animal, v => { opt.animal = v; render(); }),
      ui.select("tr-metric", "Metric", S.TREND_METRICS.map(k => [k, S.METRICS[k].label]), opt.metric, v => { opt.metric = v; render(); }),
      el("div", { class: "field" }, el("label", { for: "tr-smooth" }, "Smoothing (sessions)"),
        el("div", { class: "range-row" }, el("input", { type: "range", id: "tr-smooth", min: 1, max: 10, step: 1, value: opt.smooth,
          oninput: e => { smoothOut.textContent = e.target.value; },
          onchange: e => { opt.smooth = +e.target.value; render(); document.getElementById("tr-smooth").focus(); } }), smoothOut))));
    if (!state.rows.length) return void sec.append(ui.empty("trends"));

    let T = state.view;
    if (opt.animal !== "All") T = T.filter(r => r.ID === opt.animal);
    if (T.length < 2) return void sec.append(el("div", { class: "panel empty" }, el("h2", {}, "Not enough sessions"), el("p", {}, "Trends need at least two sessions in the filters" + (opt.animal !== "All" ? " for animal " + opt.animal : "") + ".")));

    T = T.slice().sort((a, b) => (a.Date < b.Date ? -1 : a.Date > b.Date ? 1 : 0));   // sortrows(T, 'Date')
    const meta = S.METRICS[opt.metric], cls = ui.seriesCls(meta.group), f = v => fmt.metric(opt.metric, v);
    const vals = T.map(r => r[opt.metric]);
    const xs = T.map(r => S.isoToMs(r.Date));
    const useDates = xs.every(Number.isFinite);
    const X = useDates ? xs : T.map((_, i) => i + 1);
    const smooth = st.movmean(vals, opt.smooth);
    const nValid = vals.filter(st.isNum).length;
    const se = st.nanstd(vals) / Math.sqrt(nValid);
    const animalTxt = opt.animal === "All" ? "all animals" : "animal " + opt.animal;

    const main = el("div"), delta = el("div");
    sec.append(main, el("div", { style: "margin-top:14px" }, delta));
    const when = i => (useDates ? fmt.date(T[i].Date) : "Session " + (i + 1));
    S.charts.xy(main, {
      title: "Learning curve: " + meta.label, subtitle: animalTxt + " · moving average of " + fmt.plural(opt.smooth, "session") + ", shaded ±1 SEM", height: 300,
      summary: meta.label + " over " + fmt.plural(T.length, "session") + " for " + animalTxt + ", from " + f(vals.find(st.isNum)) + " to " + f([...vals].reverse().find(st.isNum)) + ".",
      x: { type: useDates ? "time" : "linear", label: useDates ? "Session date" : "Session", integer: !useDates },
      y: { label: meta.label + " (" + meta.unit + ")", zero: meta.unit === "%" },
      layers: [
        { kind: "band", name: "±1 SEM", cls, points: X.map((x, i) => ({ x, lo: smooth[i] - se, hi: smooth[i] + se })) },
        { kind: "dots", name: "Sessions", cls, marker: meta.group === "nonlaser" ? "square" : "circle", faint: true, points: X.map((x, i) => ({ x, y: vals[i] })) },
        { kind: "line", name: "Moving average (n = " + opt.smooth + ")", cls, points: X.map((x, i) => ({ x, y: smooth[i] })) },
      ],
      legend: [{ name: "Sessions", cls, mark: "dot" }, { name: "Moving average (n = " + opt.smooth + ")", cls, mark: "line" }, { name: "±1 SEM", cls, mark: "rect" }],
      tipXs: X, tip: i => ({ title: when(i) + " · " + T[i].ID, rows: [{ cls, mark: "dot", value: f(vals[i]), label: "Session" }, { cls, value: f(smooth[i]), label: "Moving average" }] }),
      table: { columns: ["Date", "ID", meta.label, "Moving average"], rows: T.map((r, i) => [r.Date, r.ID, f(vals[i]), f(smooth[i])]) },
    });

    const d = vals.slice(1).map((v, i) => v - vals[i]);
    S.charts.xy(delta, {
      title: "Session-to-session change", subtitle: "Each bar is a session minus the one before it; above the line is an increase", height: 210,
      summary: "Change in " + meta.label + " between consecutive sessions; " + d.filter(v => v > 0).length + " increases and " + d.filter(v => v < 0).length + " decreases.",
      x: { type: useDates ? "time" : "linear", label: useDates ? "Session date" : "Session", integer: !useDates, domain: useDates ? [X[0] - 864e5 / 2, X[X.length - 1] + 864e5 / 2] : [0.5, X.length + 0.5] },
      y: { label: "Δ " + meta.unit, zero: true },
      legend: [],
      layers: [{ kind: "hline", y: 0, style: "mean" }, { kind: "bars", cls, points: d.map((v, i) => ({ x: X[i + 1], y: v })) }],
      tipXs: X.slice(1), tip: i => ({ title: when(i + 1) + " vs " + when(i), rows: [{ cls, mark: "rect", value: (d[i] > 0 ? "+" : "") + fmt.num(d[i], meta.digits), label: "Change (" + meta.unit + ")" }] }),
      table: { columns: ["Date", "Change"], rows: d.map((v, i) => [T[i + 1].Date, fmt.num(v, meta.digits)]) },
    });

    const sl = st.slope(T.map((_, i) => i + 1), vals);
    sec.append(el("div", { class: "panel", style: "margin-top:14px" },
      el("dl", { class: "kv" },
        el("dt", {}, "Valid sessions"), el("dd", {}, fmt.int(nValid)),
        el("dt", {}, "Mean ± SD"), el("dd", {}, f(st.nanmean(vals)) + " ± " + fmt.num(st.nanstd(vals), meta.digits)),
        el("dt", {}, "Range"), el("dd", {}, f(st.nanmin(vals)) + " to " + f(st.nanmax(vals))),
        el("dt", {}, "Linear trend"), el("dd", {}, (sl > 0 ? "+" : "") + fmt.num(sl, 4) + " " + meta.unit + " per session"))));
  }

  S.views = S.views || {};
  S.views.trends = { mount: s => { sec = s; }, render, opt };
})(window.SoLo = window.SoLo || {});
