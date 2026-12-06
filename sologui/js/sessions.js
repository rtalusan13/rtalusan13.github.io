// =========================================================
// Sessions (Tab 2, "Raw Inspection"): every session in the filters as a
// sortable table. Angle, Power and Include can be edited right here, which
// replaces the Excel XLOOKUP + UpdateSnapshotFromExcel.m round trip.
// Pick a session to see laser vs non-laser bars for it.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  const st = S.stats;
  let sec, sort = null, selectedKey = null, hold = false;

  const COLS = [
    { key: "ID", label: "Animal", left: true },
    { key: "Date", label: "Date", left: true },
    { key: "AccuracyLaser", label: "Acc (L)", f: v => fmt.pct(v) },
    { key: "AccuracyNonLaser", label: "Acc (NL)", f: v => fmt.pct(v) },
    { key: "LatencyLaser", label: "Lat (L)", f: v => fmt.sec(v) },
    { key: "LatencyNonLaser", label: "Lat (NL)", f: v => fmt.sec(v) },
    { key: "oLaserPercent", label: "Om (L)", f: v => fmt.pct(v) },
    { key: "oNonLaserPercent", label: "Om (NL)", f: v => fmt.pct(v) },
    { key: "LaserTrials", label: "Trials L / NL", f: (v, r) => fmt.int(r.LaserTrials) + " / " + fmt.int(r.NonLaserTrials) },
    { key: "Angle", label: "Angle (°)", edit: true },
    { key: "Power", label: "Power (mW)", edit: true },
    { key: "Visualize", label: "Include", check: true },
    { key: "_flag", label: "Flag" },
  ];
  const label = r => r.ID + ", " + fmt.date(r.Date);

  function sortedRows() {
    const rows = state.listed.slice();
    if (!sort) return rows;
    const { key, dir } = sort;
    const val = r => key === "_flag" ? (state.outlier.has(r) ? 1 : 0) : key === "Visualize" ? (r.Visualize ? 1 : 0) : r[key];
    return rows.sort((a, b) => {
      const x = val(a), y = val(b);
      const xm = x == null || (typeof x === "number" && Number.isNaN(x)), ym = y == null || (typeof y === "number" && Number.isNaN(y));
      if (xm || ym) return xm === ym ? 0 : xm ? 1 : -1;                  // missing values last
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
  }

  function header() {
    return el("thead", {}, el("tr", {}, COLS.map(c => {
      const on = sort ? sort.key === c.key : c.key === "ID";
      const dir = sort ? sort.dir : 1;
      return el("th", { scope: "col", class: c.left ? "left" : null, "aria-sort": on ? (dir > 0 ? "ascending" : "descending") : null },
        el("button", { type: "button", onclick: () => { sort = sort && sort.key === c.key ? { key: c.key, dir: -sort.dir } : { key: c.key, dir: 1 }; render(); focusHeader(c.key); } },
          c.label, el("span", { class: "arrow", "aria-hidden": "true" }, on ? (dir > 0 ? "▲" : "▼") : "↕")));
    })));
  }
  function focusHeader(key) { const i = COLS.findIndex(c => c.key === key); const b = sec.querySelectorAll("thead th button")[i]; if (b) b.focus(); }

  function cell(c, r) {
    if (c.key === "ID") return el("th", { scope: "row", class: "left" }, el("button", { type: "button", class: "rowbtn", "data-k": r._key, "data-f": "row", "aria-label": "Show details for " + label(r), onclick: () => select(r) }, r.ID));
    if (c.key === "Date") return el("td", { class: "left" }, r.Date);
    if (c.edit) return el("td", {}, el("input", { type: "number", step: "any", inputmode: "decimal", value: st.isNum(r[c.key]) ? String(r[c.key]) : "", placeholder: "—",
      "aria-label": c.label + " for " + label(r), "data-k": r._key, "data-f": c.key,
      onchange: e => { const t = e.target.value.trim(); r[c.key] = t === "" ? NaN : Number(t); edited(e.target); } }));
    if (c.check) return el("td", { class: "center" }, el("input", { type: "checkbox", checked: !!r.Visualize, "aria-label": "Include " + label(r) + " in charts and statistics", "data-k": r._key, "data-f": "Visualize",
      onchange: e => { r.Visualize = e.target.checked; edited(e.target); } }));
    if (c.key === "_flag") return el("td", { class: "left" }, state.outlier.has(r) ? el("span", { class: "badge badge-flag" }, "Outlier") : null, !r.Visualize ? el("span", { class: "badge" }, "Excluded") : null);
    return el("td", {}, c.f(r[c.key], r));
  }

  // Re-filter and save after an edit. The table is updated in place, not rebuilt,
  // so keyboard focus stays where it is (Tab after typing moves on normally).
  function edited(control) {
    hold = true;
    try { S.rowsEdited(); } finally { hold = false; }
    if (control && !control.isConnected) { const t = sec.querySelector(".sessions-scroll"); if (t) t.focus(); }   // the row left the filters
    const kept = state.keep && state.source && state.source.kind !== "demo";
    S.status(kept ? "Saved your change in this browser." : state.source && state.source.kind === "demo" ? "Changed (demo data isn't saved)." : "Changed (saving in this browser is off).");
  }

  function select(r) {
    selectedKey = r._key;
    sec.querySelectorAll("tbody tr").forEach(tr => tr.classList.toggle("selected", tr.dataset.k === r._key));
    detail(r);
    const live = sec.querySelector("#sessions-live");
    if (live) live.textContent = "Showing details for " + label(r) + ", below the table.";
  }

  function detail(r) {
    const box = sec.querySelector("#session-detail");
    if (!box) return;
    box.textContent = "";
    if (!r) { box.append(el("p", { class: "note" }, "Pick an animal ID in the table to see that session's laser and non-laser results here.")); return; }
    const a = el("div"), b = el("div");
    const bars = (host, title, key1, key2, f, domain) => S.charts.xy(host, {
      title, subtitle: label(r), height: 220,
      summary: title + " for " + label(r) + ": laser " + f(r[key1]) + ", non-laser " + f(r[key2]) + ".",
      x: { type: "band", categories: ["Laser", "Non-laser"] }, y: { domain, zero: true, label: title.includes("ccuracy") ? "Accuracy (%)" : "Latency (s)" },
      legend: [],
      layers: [{ kind: "bars", cls: "s-neutral", points: [{ x: 0, y: r[key1], cls: "s-laser" }, { x: 1, y: r[key2], cls: "s-nonlaser" }] }],
      tipXs: [0, 1], tip: i => ({ title: i ? "Non-laser" : "Laser", rows: [{ cls: i ? "s-nonlaser" : "s-laser", mark: "rect", value: f(r[i ? key2 : key1]), label: title }] }),
      table: { columns: ["Trial type", title], rows: [["Laser", f(r[key1])], ["Non-laser", f(r[key2])]] },
    });
    const raw = r.File && state.raws.get(r.File);
    box.append(el("h2", {}, "Session details: " + label(r)),
      el("div", { class: "grid-3", style: "margin-top:10px" }, a, b,
        el("div", { class: "panel" },
          el("dl", { class: "kv" },
            el("dt", {}, "File"), el("dd", {}, r.File || "—"),
            el("dt", {}, "Trials"), el("dd", {}, fmt.int(r.LaserTrials) + " laser, " + fmt.int(r.NonLaserTrials) + " non-laser"),
            el("dt", {}, "Rewards"), el("dd", {}, fmt.int(r.LaserReward) + " laser, " + fmt.int(r.NonLaserReward) + " non-laser"),
            el("dt", {}, "Omissions"), el("dd", {}, fmt.int(r.OmissionsLaser) + " (" + fmt.pct(r.oLaserPercent) + ") laser, " + fmt.int(r.OmissionsNonLaser) + " (" + fmt.pct(r.oNonLaserPercent) + ") non-laser"),
            el("dt", {}, "Angle, power"), el("dd", {}, (st.isNum(r.Angle) ? r.Angle + "°" : "—") + ", " + (st.isNum(r.Power) ? r.Power + " mW" : "—")),
            el("dt", {}, "Included"), el("dd", {}, r.Visualize ? "Yes" : "No")),
          raw ? el("p", { style: "margin-top:12px" }, el("a", { class: "btn btn-quiet", href: "#/replay", onclick: () => { S.replayRequest = r.File; } }, "Replay this session")) :
            el("p", { class: "note", style: "margin-top:12px" }, "Trial Replay needs the raw file; load it on the Data page to replay this session."))));
    bars(a, "Accuracy by trial type", "AccuracyLaser", "AccuracyNonLaser", v => fmt.pct(v), [0, 105]);
    bars(b, "Latency by trial type", "LatencyLaser", "LatencyNonLaser", v => fmt.sec(v));
  }

  // After an edit: refresh row flags, counts and the details panel without rebuilding the table.
  function patch() {
    const rows = state.listed, byKey = new Map(rows.map(r => [r._key, r]));
    const trs = [...sec.querySelectorAll("tbody tr")];
    if (trs.length !== rows.length || trs.some(tr => !byKey.has(tr.dataset.k))) return false;   // the filters dropped or added a row
    for (const tr of trs) {
      const r = byKey.get(tr.dataset.k);
      tr.classList.toggle("is-outlier", state.outlier.has(r));
      tr.classList.toggle("is-excluded", !r.Visualize);
      const flag = tr.lastElementChild;
      flag.replaceWith(cell(COLS[COLS.length - 1], r));
    }
    const note = sec.querySelector("#sessions-note");
    if (note) note.textContent = noteText(rows);
    const sel = byKey.get(selectedKey);
    if (sel) detail(sel);
    return true;
  }
  const noteText = rows => fmt.plural(rows.length, "session") + " · " + fmt.plural(rows.filter(r => state.outlier.has(r)).length, "outlier") + " flagged · " +
    fmt.plural(rows.filter(r => !r.Visualize).length, "session") + " excluded. Sort by any column; Include is the Excel sheet's Visualize column.";

  function render() {
    if (hold && sec.querySelector("tbody") && patch()) return;
    sec.textContent = "";
    sec.append(ui.head("sessions", "Sessions", "Every session in the filters, one row each. Edit Angle and Power here, or switch a session off with Include. Changes save in this browser.",
      el("a", { class: "btn btn-quiet", href: "#/data" }, "Fill Angle & Power from a sheet"),
      el("button", { class: "btn btn-quiet", type: "button", onclick: () => S.exportCsv(), disabled: !state.listed.length }, "Download CSV")));
    if (!state.rows.length) return void sec.append(ui.empty("your sessions"));
    if (!state.listed.length) return void sec.append(ui.none());
    const rows = sortedRows();
    const tbody = el("tbody", {}, rows.map(r => el("tr", { "data-k": r._key, class: [state.outlier.has(r) ? "is-outlier" : "", !r.Visualize ? "is-excluded" : "", r._key === selectedKey ? "selected" : ""].join(" ").trim() || null },
      COLS.map(c => cell(c, r)))));
    sec.append(
      el("p", { class: "note", id: "sessions-note" }, noteText(rows)),
      el("div", { class: "panel table-panel", style: "margin-top:8px" },
        el("div", { class: "sessions-scroll", tabindex: "0", role: "region", "aria-label": "Sessions table" },
          el("table", { class: "sessions" }, el("caption", { class: "sr-only" }, "Sessions in the current filters"), header(), tbody))),
      el("p", { class: "sr-only", id: "sessions-live", "aria-live": "polite" }),
      el("div", { id: "session-detail", class: "stack", style: "margin-top:16px" }));
    const sel = rows.find(r => r._key === selectedKey);
    detail(sel || null);
  }

  S.views = S.views || {};
  S.views.sessions = { mount: s => { sec = s; }, render };
})(window.SoLo = window.SoLo || {});
