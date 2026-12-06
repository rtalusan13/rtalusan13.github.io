// =========================================================
// Statistics (Tab 5). The same four tests as the GUI:
//   Paired t-test, laser vs non-laser accuracy        (ttest)
//   One-way ANOVA of laser accuracy by animal / power (anova1 + multcompare, Tukey-Kramer)
//   IQR outlier report for all six measures           (detectOutliers)
// Results show as a table, and "Copy results" gives the GUI's plain-text block.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  const st = S.stats;
  let sec, lastText = "";
  const opt = { test: "ttest" };
  const TESTS = [["ttest", "Paired t-test: laser vs non-laser accuracy"], ["anova-id", "One-way ANOVA by animal"], ["anova-power", "One-way ANOVA by power"], ["iqr", "IQR outlier report"]];
  const RULE = "═".repeat(47), THIN = "─".repeat(47);

  // Same jitter on every render, so points don't jump around.
  function jitter(n, seed) { const r = S.seededRandom(seed || 7); return Array.from({ length: n }, () => Math.max(-0.45, Math.min(0.45, r.normal() * 0.18))); }

  function resultsTable(rows) {
    return el("table", { class: "results-table" }, el("tbody", {}, rows.map(([k, v, cls]) => el("tr", {}, el("th", { scope: "row" }, k), el("td", { class: cls || null }, v)))));
  }
  function boxTip(cats, boxes, f) {
    return i => { const b = boxes[i]; return b ? { title: cats[i] + " · n = " + b.n, rows: [{ mark: "rect", cls: "s-ink", value: f(b.med), label: "Median" }, { mark: "rect", cls: "s-ink", value: f(b.q1) + " to " + f(b.q3), label: "Middle half" }, { mark: "rect", cls: "s-ink", value: f(b.lo) + " to " + f(b.hi), label: "Whiskers" }] } : null; };
  }
  const boxRows = (cats, boxes, means, f) => cats.map((c, i) => { const b = boxes[i]; return b ? [c, String(b.n), f(means[i]), f(b.med), f(b.q1), f(b.q3), f(b.min), f(b.max)] : [c, "0", "—", "—", "—", "—", "—", "—"]; });
  const BOX_COLS = ["Group", "n", "Mean", "Median", "Q1", "Q3", "Min", "Max"];

  /* ---------- Paired t-test ---------- */
  function tTest(out, T) {
    const pairs = T.filter(r => st.isNum(r.AccuracyLaser) && st.isNum(r.AccuracyNonLaser));
    if (pairs.length < 3) { out.append(el("p", { class: "note-warn" }, "Not enough sessions with both laser and non-laser accuracy (need at least 3, have " + pairs.length + ").")); lastText = ""; return; }
    const r = st.pairedTTest(pairs.map(x => x.AccuracyLaser), pairs.map(x => x.AccuracyNonLaser));
    const pc = v => fmt.pct(v, 2);
    const a = el("div"), b = el("div");
    out.append(el("div", { class: "grid-2" }, a, b));
    const cats = ["Laser", "Non-laser"], boxes = [st.boxStats(r.x), st.boxStats(r.y)];
    const jx = jitter(r.n, 11), jy = jitter(r.n, 23);
    S.charts.xy(a, {
      title: "Distribution (" + fmt.pEq(r.p) + ")", subtitle: "Accuracy per session; boxes show the middle half and median", height: 280,
      summary: "Box plots of accuracy for " + r.n + " paired sessions. Laser median " + pc(boxes[0].med) + ", non-laser median " + pc(boxes[1].med) + ".",
      x: { type: "band", categories: cats }, y: { label: "Accuracy (%)", domain: [0, 110] }, legend: [],
      layers: [{ kind: "box", items: [{ x: 0, stats: boxes[0], cls: "s-laser" }, { x: 1, stats: boxes[1], cls: "s-nonlaser" }],
        jitter: r.x.map((y, i) => ({ x: 0, y, dx: jx[i], cls: "s-laser" })).concat(r.y.map((y, i) => ({ x: 1, y, dx: jy[i], cls: "s-nonlaser" }))) }],
      tipXs: [0, 1], tip: boxTip(cats, boxes, pc),
      table: { columns: BOX_COLS, rows: boxRows(cats, boxes, [r.meanX, r.meanY], pc) },
    });
    const xs = r.diffs.map((_, i) => i + 1);
    S.charts.xy(b, {
      title: "Paired difference (laser minus non-laser)", subtitle: "One point per session; the solid line is the mean, dotted lines ±1.96 SEM", height: 280,
      summary: "Laser minus non-laser accuracy for " + r.n + " sessions; mean difference " + fmt.num(r.meanD, 2) + " points.",
      x: { type: "linear", label: "Session (paired, in table order)", integer: true, domain: [0.5, r.n + 0.5] }, y: { label: "Laser − non-laser (%)" }, legend: [],
      layers: [
        { kind: "hline", y: 0, style: "ref" },
        { kind: "hline", y: r.meanD + 1.96 * r.semD, style: "ci", label: "±1.96 SEM", anchor: "start" },
        { kind: "hline", y: r.meanD - 1.96 * r.semD, style: "ci" },
        { kind: "hline", y: r.meanD, style: "mean", label: "Mean Δ = " + fmt.num(r.meanD, 2) },
        { kind: "dots", cls: "s-laser", points: r.diffs.map((y, i) => ({ x: i + 1, y })) },
      ],
      tipXs: xs, tip: i => ({ title: "Session " + (i + 1) + " · " + pairs[i].ID + " · " + fmt.date(pairs[i].Date), rows: [{ cls: "s-laser", mark: "dot", value: (r.diffs[i] > 0 ? "+" : "") + fmt.num(r.diffs[i], 2), label: "points" }] }),
      table: { columns: ["Session", "ID", "Date", "Laser", "Non-laser", "Difference"], rows: pairs.map((p, i) => [String(i + 1), p.ID, p.Date, pc(r.x[i]), pc(r.y[i]), fmt.num(r.diffs[i], 2)]) },
    });
    const sig = r.h ? "significant" : "not significant";
    out.append(el("div", { class: "grid-2", style: "margin-top:14px" },
      el("div", { class: "panel" }, el("h2", {}, "Paired t-test: AccuracyLaser vs AccuracyNonLaser"),
        resultsTable([
          ["n (valid pairs)", String(r.n)],
          ["Mean laser (± SEM)", fmt.num(r.meanX, 3) + " ± " + fmt.num(r.semX, 3) + " %"],
          ["Mean non-laser (± SEM)", fmt.num(r.meanY, 3) + " ± " + fmt.num(r.semY, 3) + " %"],
          ["Mean difference (L − NL)", fmt.num(r.meanD, 3) + " %"],
          ["SEM of difference", fmt.num(r.semD, 3) + " %"],
          ["95% CI of difference", "[" + fmt.num(r.ci[0], 3) + ", " + fmt.num(r.ci[1], 3) + "]"],
          ["t (df)", fmt.num(r.t, 4) + " (" + r.df + ")"],
          ["p-value", fmt.p(r.p) + ", " + sig, r.h ? "sig" : null],
          ["Cohen's d", fmt.num(r.d, 3) + " (" + r.dLabel + ")"],
        ])),
      el("div", { class: "panel prose" }, el("h2", {}, "How it's computed"),
        el("p", {}, "Each session gives a pair: its laser and non-laser accuracy. D is laser minus non-laser."),
        el("ul", {}, el("li", {}, "SEM = SD / √n"), el("li", {}, "t = mean(D) / (SD(D) / √n), two-sided, α = 0.05"), el("li", {}, "Cohen's d = mean(D) / SD(D)")),
        el("p", { class: "note" }, "Sessions are treated as independent pairs, as in the MATLAB GUI. With several sessions per animal they aren't fully independent, so read p-values as a guide.")),
    ));
    lastText = [RULE, "  Paired t-Test: AccuracyLaser vs AccuracyNonLaser", RULE,
      "  n (valid pairs)     = " + r.n,
      "  Mean Laser          = " + r.meanX.toFixed(3) + " ± " + r.semX.toFixed(3) + " %  (mean ± SEM)",
      "  Mean Non-Laser      = " + r.meanY.toFixed(3) + " ± " + r.semY.toFixed(3) + " %  (mean ± SEM)",
      "  Mean Difference (L-NL) = " + r.meanD.toFixed(3) + " %",
      "  SEM of Difference   = " + r.semD.toFixed(3) + " %",
      "  95% CI of Diff     = [" + r.ci[0].toFixed(3) + ", " + r.ci[1].toFixed(3) + "]",
      "  t-statistic         = " + r.t.toFixed(4),
      "  degrees of freedom  = " + r.df,
      "  p-value             = " + r.p.toFixed(6) + "  (" + (r.h ? "SIGNIFICANT" : "not significant") + ")",
      "  Cohen's d           = " + r.d.toFixed(3) + "  (" + r.dLabel + ")", RULE].join("\n");
  }

  /* ---------- One-way ANOVA + Tukey-Kramer ---------- */
  function anova(out, T, by) {
    const field = by === "power" ? "Power" : "ID";
    let rows = T.filter(r => st.isNum(r.AccuracyLaser) && (field === "ID" ? r.ID : st.isNum(r.Power)));
    if (field === "Power") rows = rows.slice().sort((a, b) => a.Power - b.Power);
    const groups = rows.map(r => String(r[field]));
    const names = [...new Set(groups)];
    if (names.length < 2) {
      out.append(el("p", { class: "note-warn" }, field === "Power" ? "ANOVA by power needs sessions at 2 or more power levels. Fill in Power on the Sessions page or load an Angle/Power sheet." : "ANOVA by animal needs 2 or more animals in the filters."));
      lastText = ""; return;
    }
    const a = st.anova1(rows.map(r => r.AccuracyLaser), groups);
    const tk = st.tukeyKramer(a);
    const cats = a.groups.map(g => field === "Power" ? g.name + " mW" : g.name);
    const pc = v => fmt.pct(v, 2);
    const c1 = el("div"), c2 = el("div");
    out.append(el("div", { class: "grid-2" }, c1, c2));
    const boxes = a.groups.map(g => st.boxStats(g.values));
    S.charts.xy(c1, {
      title: "Laser accuracy by " + (field === "ID" ? "animal" : "power") + " (" + fmt.pEq(a.p) + ")", subtitle: "One-way ANOVA; boxes show the middle half and median", height: 290,
      summary: "Box plots of laser accuracy for " + a.k + " groups; ANOVA " + fmt.pEq(a.p) + ".",
      x: { type: "band", categories: cats }, y: { label: "Laser accuracy (%)", domain: [0, 110] }, legend: [],
      layers: [{ kind: "box", items: boxes.map((b, i) => ({ x: i, stats: b, cls: "s-laser" })) }],
      tipXs: cats.map((_, i) => i), tip: boxTip(cats, boxes, pc),
      table: { columns: BOX_COLS, rows: boxRows(cats, boxes, a.groups.map(g => g.mean), pc) },
    });
    S.charts.xy(c2, {
      title: "Group means ± SEM", subtitle: "Laser accuracy", height: 290,
      summary: "Group means of laser accuracy with standard errors for " + a.k + " groups.",
      x: { type: "band", categories: cats }, y: { label: "Mean ± SEM (%)" }, legend: [],
      layers: [{ kind: "errorbar", cls: "s-laser", points: a.groups.map((g, i) => ({ x: i, y: g.mean, lo: g.mean - g.sem, hi: g.mean + g.sem })) }],
      tipXs: cats.map((_, i) => i), tip: i => ({ title: cats[i] + " · n = " + a.groups[i].n, rows: [{ cls: "s-laser", mark: "dot", value: pc(a.groups[i].mean), label: "± " + fmt.num(a.groups[i].sem, 2) + " SEM" }] }),
      table: { columns: ["Group", "n", "Mean", "SEM"], rows: a.groups.map((g, i) => [cats[i], String(g.n), pc(g.mean), fmt.num(g.sem, 2)]) },
    });
    const sig = a.p < 0.05;
    out.append(el("div", { class: "grid-2", style: "margin-top:14px" },
      el("div", { class: "panel" }, el("h2", {}, "One-way ANOVA: AccuracyLaser by " + field),
        resultsTable([
          ["p-value", fmt.p(a.p) + ", " + (sig ? "significant" : "not significant"), sig ? "sig" : null],
          ["F", fmt.num(a.F, 4)],
          ["df (group, error)", a.dfb + ", " + a.dfw],
          ["SS (group, error)", fmt.num(a.ssb, 4) + ", " + fmt.num(a.ssw, 4)],
          ["Groups, sessions", a.k + ", " + a.N],
        ])),
      el("div", { class: "panel" }, el("h2", {}, "Post-hoc Tukey-Kramer (all pairs)"),
        tk.length ? el("div", { class: "table-scroll", style: "max-height:300px", tabindex: "0", role: "region", "aria-label": "Tukey-Kramer comparisons" }, el("table", { class: "data-table" },
          el("thead", {}, el("tr", {}, ["Pair", "Difference", "95% CI", "p", ""].map(h => el("th", { scope: "col" }, h)))),
          el("tbody", {}, tk.map(t => el("tr", {}, el("th", { scope: "row" }, cats[t.i] + " vs " + cats[t.j]), el("td", {}, fmt.num(t.est, 2)), el("td", {}, "[" + fmt.num(t.lower, 2) + ", " + fmt.num(t.upper, 2) + "]"), el("td", {}, fmt.p(t.p)), el("td", { class: t.p < 0.05 ? "sig" : null }, t.p < 0.05 ? "*" : "ns"))))))
          : el("p", { class: "note" }, "Not enough sessions per group for pairwise comparisons."))));
    lastText = [RULE, "  One-Way ANOVA: AccuracyLaser by " + field, RULE,
      "  p-value   = " + a.p.toFixed(6) + " (" + (sig ? "SIGNIFICANT" : "not significant") + ")",
      "  F-stat    = " + a.F.toFixed(4),
      "  df_group  = " + a.dfb + "   df_error = " + a.dfw,
      "  SS_group  = " + a.ssb.toFixed(4) + "  SS_error = " + a.ssw.toFixed(4), THIN,
      "  Post-hoc Tukey HSD (all pairs):"].concat(tk.map(t => "    " + a.groups[t.i].name + " vs " + a.groups[t.j].name + " : p=" + t.p.toFixed(4) + "  [" + t.lower.toFixed(2) + ", " + t.upper.toFixed(2) + "] " + (t.p < 0.05 ? "*" : "ns")), [RULE]).join("\n");
  }

  /* ---------- IQR outliers ---------- */
  function iqr(out, T) {
    const list = [];
    for (const key of S.TREND_METRICS) {
      const mask = st.iqrOutliers(T.map(r => r[key]));
      T.forEach((r, i) => { if (mask[i]) list.push({ r, key, v: r[key] }); });
    }
    const pairs = [["Accuracy", "AccuracyLaser", "AccuracyNonLaser", "%"], ["Latency", "LatencyLaser", "LatencyNonLaser", "s"], ["Omissions", "oLaserPercent", "oNonLaserPercent", "%"]];
    const hosts = pairs.map(() => el("div"));
    out.append(el("div", { class: "grid-3" }, hosts));
    pairs.forEach(([name, kl, kn, unit], i) => {
      const f = v => fmt.metric(kl, v);
      const cats = ["Laser", "Non-laser"], boxes = [st.boxStats(T.map(r => r[kl])), st.boxStats(T.map(r => r[kn]))];
      const nOut = list.filter(o => o.key === kl || o.key === kn).length;
      S.charts.xy(hosts[i], {
        title: name, subtitle: fmt.plural(nOut, "outlier") + " (+ marks)", height: 240,
        summary: name + " box plots for laser and non-laser; " + fmt.plural(nOut, "outlier") + " beyond 1.5 IQR.",
        x: { type: "band", categories: cats }, y: { label: name + " (" + unit + ")", zero: unit === "%" }, legend: [],
        layers: [{ kind: "box", items: boxes.map((b, j) => b ? { x: j, stats: b, cls: j ? "s-nonlaser" : "s-laser" } : null).filter(Boolean) }],
        tipXs: [0, 1], tip: boxTip(cats, boxes, f),
        table: { columns: BOX_COLS, rows: boxRows(cats, boxes, [st.nanmean(T.map(r => r[kl])), st.nanmean(T.map(r => r[kn]))], f) },
      });
    });
    out.append(el("div", { class: "panel", style: "margin-top:14px" },
      el("h2", {}, fmt.plural(list.length, "outlier observation") + " flagged"),
      el("p", { class: "note" }, "A value is flagged when it is more than 1.5 × IQR below the first quartile or above the third, within the sessions in the filters (at least 4 values needed per measure)."),
      list.length ? el("div", { class: "table-scroll", tabindex: "0", role: "region", "aria-label": "Outlier observations" }, el("table", { class: "data-table" },
        el("thead", {}, el("tr", {}, ["ID", "Date", "Measure", "Value", "Method"].map(h => el("th", { scope: "col" }, h)))),
        el("tbody", {}, list.map(o => el("tr", {}, el("th", { scope: "row" }, o.r.ID), el("td", {}, o.r.Date), el("td", {}, S.METRICS[o.key].label), el("td", {}, fmt.metric(o.key, o.v)), el("td", {}, "IQR × " + S.IQR_MULTIPLIER))))))
        : el("p", {}, "No outliers at the IQR × 1.5 threshold.")));
    lastText = ["ID\tDate\tColumn\tValue\tMethod"].concat(list.map(o => [o.r.ID, o.r.Date, o.key, (+o.v.toFixed(3)), "IQR×" + S.IQR_MULTIPLIER.toFixed(1)].join("\t"))).join("\n");
  }

  function render() {
    sec.textContent = "";
    const copyBtn = el("button", { class: "btn btn-quiet", type: "button", onclick: copy }, "Copy results as text");
    sec.append(ui.head("stats", "Statistics", "Tests on the sessions in the filters. Change the filters to test a subset, such as one animal or one angle.",
      ui.select("st-test", "Test", TESTS, opt.test, v => { opt.test = v; render(); }), copyBtn));
    if (!state.rows.length) return void sec.append(ui.empty("statistics"));
    const T = state.view;
    if (!T.length) return void sec.append(ui.none());
    const out = el("div", { class: "stack" });
    sec.append(out);
    lastText = "";
    if (opt.test === "ttest") tTest(out, T);
    else if (opt.test === "anova-id") anova(out, T, "id");
    else if (opt.test === "anova-power") anova(out, T, "power");
    else iqr(out, T);
    copyBtn.disabled = !lastText;
  }
  async function copy() {
    try { await navigator.clipboard.writeText(lastText); S.notify({ kind: "ok", title: "Results copied", text: "Paste them into your notes or lab notebook." }); }
    catch (e) { S.notify({ kind: "warn", title: "Couldn't copy", text: "Your browser blocked the clipboard. The same numbers are in the table on this page." }); }
  }

  S.views = S.views || {};
  S.views.stats = { mount: s => { sec = s; }, render, opt, text: () => lastText };
})(window.SoLo = window.SoLo || {});
