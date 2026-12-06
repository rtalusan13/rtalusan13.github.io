// =========================================================
// Report (the GUI's "Export Graphic Report" PDF): six panels on one page for
// the sessions in the filters. "Print or save as PDF" uses the browser's
// print dialog; the print styles in app.css hide everything but this page.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  const st = S.stats;
  let sec;

  function render() {
    sec.textContent = "";
    sec.append(ui.head("report", "Report", "A one-page summary of the sessions in the filters, laid out like the MATLAB PDF export.",
      el("button", { class: "btn no-print", type: "button", onclick: () => window.print(), disabled: !state.view.length }, "Print or save as PDF")));
    if (!state.rows.length) return void sec.append(ui.empty("a report"));
    const T = state.view;
    if (!T.length) return void sec.append(ui.none());

    const f = state.filters, scope = [f.animal !== "All" ? "animal " + f.animal : "all animals", f.angle !== "All" ? f.angle + "°" : null, f.power !== "All" ? f.power + " mW" : null, f.from || f.to ? (f.from || "start") + " to " + (f.to || "end") : null].filter(Boolean).join(", ");
    const ids = [...new Set(T.map(r => r.ID))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const hosts = Array.from({ length: 5 }, () => el("div"));
    const L = T.map(r => r.AccuracyLaser), NL = T.map(r => r.AccuracyNonLaser);
    const xs = T.map((_, i) => i + 1);
    const mse = a => fmt.num(st.nanmean(a), 2) + " ± " + fmt.num(st.nanstd(a) / Math.sqrt(a.filter(st.isNum).length), 2);
    const col = k => T.map(r => r[k]);
    sec.append(el("div", { class: "report-sheet" },
      el("p", { class: "note" }, "Sound Localization Report · " + fmt.date(S.isoDay(new Date())) + " · " + scope + " · " + fmt.plural(T.length, "session") + (state.source && state.source.kind === "demo" ? " · synthetic demo data" : "")),
      el("div", { class: "grid-3", style: "margin-top:10px" }, hosts.slice(0, 3)),
      el("div", { class: "grid-3", style: "margin-top:10px" }, hosts[3], hosts[4],
        el("div", { class: "panel report-summary" }, el("h2", {}, "Summary statistics"),
          el("dl", { class: "kv", style: "margin-top:8px" },
            el("dt", {}, "Sessions"), el("dd", {}, fmt.int(T.length)),
            el("dt", {}, "Animals"), el("dd", {}, fmt.int(ids.length)),
            el("dt", {}, "Accuracy, laser"), el("dd", {}, mse(L) + " %"),
            el("dt", {}, "Accuracy, non-laser"), el("dd", {}, mse(NL) + " %"),
            el("dt", {}, "Latency, laser"), el("dd", {}, fmt.num(st.nanmean(col("LatencyLaser")), 3) + " ± " + fmt.num(st.sem(col("LatencyLaser")), 3) + " s"),
            el("dt", {}, "Omissions, laser"), el("dd", {}, mse(col("oLaserPercent")) + " %")),
          el("p", { class: "note", style: "margin-top:8px" }, "Mean ± SEM across sessions.")))));

    const line = (host, title, kl, kn, ylabel, fm, domain, chance) => S.charts.xy(host, {
      title, height: 220, summary: title + " by session.", endLabels: true,
      x: { type: "linear", label: "Session", integer: true, domain: [0.5, T.length + 0.5] }, y: { label: ylabel, domain, zero: true },
      layers: [chance ? { kind: "hline", y: 50, label: "Chance", style: "ref" } : null,
        { kind: "line", name: "Laser", cls: "s-laser", marker: "circle", points: T.map((r, i) => ({ x: i + 1, y: r[kl] })) },
        kn ? { kind: "line", name: "Non-laser", cls: "s-nonlaser", marker: "square", points: T.map((r, i) => ({ x: i + 1, y: r[kn] })) } : null].filter(Boolean),
      tipXs: xs, tip: i => ({ title: "Session " + (i + 1) + " · " + T[i].ID + " · " + fmt.date(T[i].Date), rows: [{ cls: "s-laser", value: fm(T[i][kl]), label: "Laser" }].concat(kn ? [{ cls: "s-nonlaser", value: fm(T[i][kn]), label: "Non-laser" }] : []) }),
      table: { columns: ["Session", "ID", "Date", "Laser"].concat(kn ? ["Non-laser"] : []), rows: T.map((r, i) => [String(i + 1), r.ID, r.Date, fm(r[kl])].concat(kn ? [fm(r[kn])] : [])) },
    });
    line(hosts[0], "Paired accuracy", "AccuracyLaser", "AccuracyNonLaser", "Accuracy (%)", v => fmt.pct(v), [0, 105], true);
    line(hosts[1], "First-lick latency", "LatencyLaser", "LatencyNonLaser", "Latency (s)", v => fmt.sec(v));
    line(hosts[2], "Omission rate (laser)", "oLaserPercent", null, "Omissions (%)", v => fmt.pct(v));

    const pairs = T.filter(r => st.isNum(r.AccuracyLaser) && st.isNum(r.AccuracyNonLaser));
    const boxes = [st.boxStats(pairs.map(r => r.AccuracyLaser)), st.boxStats(pairs.map(r => r.AccuracyNonLaser))];
    S.charts.xy(hosts[3], {
      title: "Distribution comparison", height: 220, summary: "Box plots of laser and non-laser accuracy.",
      x: { type: "band", categories: ["Laser", "Non-laser"] }, y: { label: "Accuracy (%)", domain: [0, 110] }, legend: [],
      layers: [{ kind: "box", items: boxes.map((b, i) => b ? { x: i, stats: b, cls: i ? "s-nonlaser" : "s-laser" } : null).filter(Boolean) }],
      tipXs: [0, 1], tip: i => boxes[i] ? { title: (i ? "Non-laser" : "Laser") + " · n = " + boxes[i].n, rows: [{ mark: "rect", cls: "s-ink", value: fmt.pct(boxes[i].med), label: "Median" }] } : null,
      table: { columns: ["Group", "n", "Median", "Q1", "Q3"], rows: boxes.map((b, i) => [i ? "Non-laser" : "Laser", b ? String(b.n) : "0", b ? fmt.pct(b.med) : "—", b ? fmt.pct(b.q1) : "—", b ? fmt.pct(b.q3) : "—"]) },
    });

    // Learning curves: one line per animal (3-session moving average) up to 8 animals;
    // past 8, each animal is a thin gray line and the across-animal mean is drawn on top.
    const curves = ids.map(id => { const sub = T.filter(r => r.ID === id).slice().sort((a, b) => (a.Date < b.Date ? -1 : a.Date > b.Date ? 1 : 0)); return { id, ys: st.movmean(sub.map(r => r.AccuracyLaser), 3) }; });
    const maxLen = Math.max(...curves.map(c => c.ys.length));
    const many = ids.length > 8;
    const layers = curves.map((c, i) => ({ kind: "line", name: many ? null : c.id, cls: many ? "s-neutral" : "s-cat" + (i + 1), points: c.ys.map((y, j) => ({ x: j + 1, y })) }));
    const meanCurve = Array.from({ length: maxLen }, (_, j) => st.nanmean(curves.map(c => c.ys[j]).filter(v => v !== undefined)));
    if (many) layers.push({ kind: "line", name: "Mean across animals", cls: "s-laser", points: meanCurve.map((y, j) => ({ x: j + 1, y })) });
    S.charts.xy(hosts[4], {
      title: "Learning curves by animal", subtitle: "Laser accuracy, 3-session moving average" + (many ? "; gray lines are single animals" : ""), height: 220,
      summary: "Laser accuracy over each animal's sessions for " + fmt.plural(ids.length, "animal") + ".",
      x: { type: "linear", label: "Session (per animal)", integer: true, domain: [0.5, maxLen + 0.5] }, y: { label: "Laser accuracy (%)", domain: [0, 105] },
      legend: many ? [{ name: "Each animal", cls: "s-neutral" }, { name: "Mean across animals", cls: "s-laser" }] : null,
      layers,
      tipXs: Array.from({ length: maxLen }, (_, j) => j + 1),
      tip: j => ({ title: "Session " + (j + 1) + " of each animal", rows: (many ? [{ cls: "s-laser", value: fmt.pct(meanCurve[j]), label: "Mean" }] : curves.map((c, i) => ({ cls: "s-cat" + (i + 1), value: fmt.pct(c.ys[j]), label: c.id })).filter(r => r.value !== "—")) }),
      table: { columns: ["Session"].concat(ids), rows: Array.from({ length: maxLen }, (_, j) => [String(j + 1)].concat(curves.map(c => fmt.pct(c.ys[j])))) },
    });
  }

  S.views = S.views || {};
  S.views.report = { mount: s => { sec = s; }, render };
})(window.SoLo = window.SoLo || {});
