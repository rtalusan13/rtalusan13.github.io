// =========================================================
// Dashboard (Tab 1 in the MATLAB GUI): averages in tiles, then accuracy,
// latency and omissions for every session in the filtered view.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  const st = S.stats;
  let sec;

  function demoNote() {
    return state.source && state.source.kind === "demo"
      ? el("p", { class: "note-warn" }, el("span", { class: "badge badge-synthetic" }, "Synthetic"), el("span", {}, "These sessions are simulated so you can try the app. Load your own files on the ", el("a", { href: "#/data" }, "Data page"), "."))
      : null;
  }

  function pairTile(label, a, b, f) {
    return el("div", { class: "tile" },
      el("div", { class: "tile-label" }, label),
      el("div", { class: "tile-pair" },
        el("div", {}, el("span", { class: "key key-line s-laser", "aria-hidden": "true" }, el("i", { class: "km km-circle" })), el("b", {}, f(a)), "Laser"),
        el("div", {}, el("span", { class: "key key-line s-nonlaser", "aria-hidden": "true" }, el("i", { class: "km km-square" })), el("b", {}, f(b)), "Non-laser")));
  }

  // One line chart per metric pair, x = session number in the filtered table.
  function sessionChart(host, T, o) {
    const pts = f => T.map((r, i) => ({ x: i + 1, y: r[f], flag: o.flag && f === o.flag && state.outlier.has(r) }));
    const mL = st.nanmean(T.map(r => r[o.laser])), mN = st.nanmean(T.map(r => r[o.nonLaser]));
    S.charts.xy(host, {
      title: o.title, subtitle: o.subtitle, height: 250,
      summary: o.title + " for " + fmt.plural(T.length, "session") + ". Laser average " + o.f(mL) + ", non-laser average " + o.f(mN) + ".",
      x: { type: "linear", label: "Session number", integer: true, domain: [0.5, T.length + 0.5] },
      y: { label: o.ylabel, domain: o.domain, zero: true },
      endLabels: true,
      layers: [
        o.chance ? { kind: "hline", y: 50, label: "Chance", style: "ref" } : null,
        { kind: "line", name: "Laser", cls: "s-laser", marker: "circle", points: pts(o.laser) },
        { kind: "line", name: "Non-laser", cls: "s-nonlaser", marker: "square", points: pts(o.nonLaser) },
      ].filter(Boolean),
      tipXs: T.map((_, i) => i + 1),
      tip: i => {
        const r = T[i];
        return { title: "Session " + (i + 1) + " · " + r.ID + " · " + fmt.date(r.Date) + (state.outlier.has(r) && o.flag ? " · outlier" : ""),
          rows: [{ cls: "s-laser", value: o.f(r[o.laser]), label: "Laser" }, { cls: "s-nonlaser", value: o.f(r[o.nonLaser]), label: "Non-laser" }] };
      },
      table: { columns: ["Session", "ID", "Date", "Laser", "Non-laser"], rows: T.map((r, i) => [String(i + 1), r.ID, r.Date, o.f(r[o.laser]), o.f(r[o.nonLaser])]) },
    });
  }

  function render() {
    sec.textContent = "";
    sec.append(ui.head("dashboard", "Dashboard", "Averages and session-by-session results for the sessions in the filters above. Sessions are numbered in table order: by animal, then date."));
    if (!state.rows.length) return void sec.append(ui.empty("the dashboard"));
    const note = demoNote();
    if (note) sec.append(note);
    const T = state.view;
    if (!T.length) return void sec.append(ui.none());

    const ids = [...new Set(T.map(r => r.ID))];
    const m = f => st.nanmean(T.map(r => r[f]));
    sec.append(el("div", { class: "tiles", style: note ? "margin-top:14px" : null },
      el("div", { class: "tile" }, el("div", { class: "tile-label" }, "Sessions"), el("div", { class: "tile-value" }, fmt.int(T.length))),
      el("div", { class: "tile" }, el("div", { class: "tile-label" }, ids.length === 1 ? "Animal" : "Animals"), el("div", { class: "tile-value" }, ids.length === 1 ? ids[0] : "All (" + ids.length + ")")),
      pairTile("Average accuracy", m("AccuracyLaser"), m("AccuracyNonLaser"), v => fmt.pct(v)),
      pairTile("Average first-lick latency", m("LatencyLaser"), m("LatencyNonLaser"), v => fmt.sec(v)),
      pairTile("Average omissions", m("oLaserPercent"), m("oNonLaserPercent"), v => fmt.pct(v))));

    const a = el("div"), b = el("div"), c = el("div"), d = el("div", { class: "panel" });
    sec.append(el("div", { class: "grid-2" }, a, b), el("div", { class: "grid-2" }, c, d));
    sessionChart(a, T, { title: "Behavioral accuracy", subtitle: "Rewarded share of trials the animal answered" + (state.filters.outliers ? "; ringed points are IQR outliers (laser)" : ""), laser: "AccuracyLaser", nonLaser: "AccuracyNonLaser", ylabel: "Accuracy (%)", domain: [0, 105], chance: true, f: v => fmt.pct(v), flag: "AccuracyLaser" });
    sessionChart(b, T, { title: "First-lick latency", subtitle: "Seconds from trial start to the rewarded lick", laser: "LatencyLaser", nonLaser: "LatencyNonLaser", ylabel: "Latency (s)", f: v => fmt.sec(v) });
    sessionChart(c, T, { title: "Omission rate", subtitle: "Share of trials with no lick within 2.775 s", laser: "oLaserPercent", nonLaser: "oNonLaserPercent", ylabel: "Omissions (%)", f: v => fmt.pct(v) });

    // Flagged and excluded sessions, so nothing is hidden silently.
    const flagged = T.filter(r => state.outlier.has(r));
    const excluded = state.listed.filter(r => !r.Visualize);
    d.append(el("h2", {}, "Sessions to check"));
    const list = el("ul", { class: "file-list" });
    flagged.forEach(r => list.append(el("li", {}, el("span", { class: "badge badge-flag" }, "Outlier"), " ", r.ID + " · " + fmt.date(r.Date) + " · laser accuracy " + fmt.pct(r.AccuracyLaser))));
    if (state.filters.includedOnly) excluded.forEach(r => list.append(el("li", {}, el("span", { class: "badge" }, "Excluded"), " ", r.ID + " · " + fmt.date(r.Date))));
    if (list.children.length) d.append(el("p", { class: "note" }, "Outliers use the IQR rule on laser accuracy (1.5 × IQR). Excluded sessions have an accuracy of 0 or none, or were switched off on the Sessions page."), list, el("p", {}, el("a", { href: "#/sessions" }, "Open these in Sessions →")));
    else d.append(el("p", { class: "note" }, state.filters.outliers ? "No outliers or excluded sessions in this view." : "Outlier flags are off (see the filter bar)."));
  }

  S.views = S.views || {};
  S.views.dashboard = { mount: s => { sec = s; }, render };
})(window.SoLo = window.SoLo || {});
