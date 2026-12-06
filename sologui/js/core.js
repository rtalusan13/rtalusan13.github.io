// =========================================================
// Shared pieces every view uses:
//   el(...)                  build page elements
//   fmt                      number and date formatting ("—" for missing)
//   state                    the loaded sessions, the filters, the filtered view
//   on / emit                tell views that data or filters changed
//   setRows / applyFilters   load a results table, then filter it (applyFilter in the GUI)
//   status / notify          the status bar and small corner messages
//   saveSnapshot / restore   keep the results table in this browser (never raw files)
// =========================================================
(function (S) {
  "use strict";
  const st = S.stats;

  /* ---------- Elements ----------
     el("button", { class: "btn", onclick: fn }, "Text", childNode, ...) */
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
      else if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "html") n.innerHTML = v;
      else if (k === "value") n.value = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : String(kid));
    return n;
  }

  /* ---------- Formatting ---------- */
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DASH = "—";
  const fmt = {
    num(v, d) { return st.isNum(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d == null ? 2 : d, maximumFractionDigits: d == null ? 2 : d }).replace(/^-/, "−") : DASH; },
    pct(v, d) { return st.isNum(v) ? fmt.num(v, d == null ? 1 : d) + "%" : DASH; },
    sec(v, d) { return st.isNum(v) ? fmt.num(v, d == null ? 3 : d) + " s" : DASH; },
    int(v) { return st.isNum(v) ? Math.round(v).toLocaleString("en-US") : DASH; },
    p(v) { return !st.isNum(v) ? DASH : v < 0.0001 ? "< 0.0001" : v.toFixed(4); },
    pEq(v) { return !st.isNum(v) ? "p = " + DASH : v < 0.0001 ? "p < 0.0001" : "p = " + v.toFixed(4); },
    metric(key, v) { const m = S.METRICS[key]; if (!m) return fmt.num(v); return m.unit === "%" ? fmt.pct(v, m.digits) : fmt.sec(v, m.digits); },
    date(iso) {                                     // "2026-01-05" -> "Jan 5, 2026"
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
      return m ? MONTHS[+m[2] - 1] + " " + +m[3] + ", " + m[1] : (iso || DASH);
    },
    shortDate(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? MONTHS[+m[2] - 1] + " " + +m[3] : (iso || DASH); },
    when(ms) { const d = new Date(ms); return isNaN(d) ? DASH : fmt.date(S.isoDay(d)) + ", " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); },
    plural(n, word, many) { return n.toLocaleString("en-US") + " " + (n === 1 ? word : many || word + "s"); },
  };
  const isoToMs = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };

  /* ---------- Events ---------- */
  const handlers = {};
  const on = (name, fn) => { (handlers[name] = handlers[name] || []).push(fn); };
  const emit = (name, data) => (handlers[name] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } });

  /* ---------- State ---------- */
  const state = {
    rows: [],                 // every session (the snapshot table T)
    source: null,             // { kind: "demo"|"files"|"results"|"snapshot", label, updated }
    raws: new Map(),          // raw files read this visit, for Trial Replay (name -> parsed columns)
    failures: [],             // files that could not be analyzed, with the reason
    filters: { animal: "All", angle: "All", power: "All", from: "", to: "", outliers: true, includedOnly: true },
    view: [],                 // rows after the filters (what every chart uses)
    listed: [],               // rows after the filters, excluded ones kept (the Sessions table)
    outlier: new Set(),       // rows flagged by the IQR rule in the current view
    keep: true,               // keep a copy of the results in this browser
  };

  function options() {
    const ids = [...new Set(state.rows.map(r => r.ID))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const uniq = f => [...new Set(state.rows.map(r => r[f]).filter(st.isNum))].sort((a, b) => a - b);
    return { ids, angles: uniq("Angle"), powers: uniq("Power") };
  }

  // applyFilter from the GUI, plus one switch: hide sessions marked "exclude" (Visualize = false).
  function applyFilters() {
    const f = state.filters, o = options();
    if (f.animal !== "All" && !o.ids.includes(f.animal)) f.animal = "All";
    if (f.angle !== "All" && !o.angles.includes(+f.angle)) f.angle = "All";
    if (f.power !== "All" && !o.powers.includes(+f.power)) f.power = "All";
    const iso = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
    const listed = state.rows.filter(r =>
      (f.animal === "All" || r.ID === f.animal) &&
      (f.angle === "All" || r.Angle === +f.angle) &&
      (f.power === "All" || r.Power === +f.power) &&
      (!f.from || (iso(r.Date) && r.Date >= f.from)) &&
      (!f.to || (iso(r.Date) && r.Date <= f.to)));
    state.listed = listed;
    state.view = f.includedOnly ? listed.filter(r => r.Visualize) : listed;
    const mask = f.outliers ? st.iqrOutliers(state.view.map(r => r.AccuracyLaser)) : [];
    state.outlier = new Set(state.view.filter((_, i) => mask[i]));
    emit("filtered");
  }

  function setRows(rows, source, opts) {
    opts = opts || {};
    state.rows = S.sortRows(rows);
    const seen = {};
    state.rows.forEach(r => { const k = r.ID + "|" + r.Date; r._n = seen[k] = (seen[k] || 0) + 1; r._key = S.rowKey(r); });
    state.source = Object.assign({ updated: Date.now() }, source);
    if (!opts.keepRaws) state.raws = new Map();
    if (opts.raws) for (const [k, v] of opts.raws) state.raws.set(k, v);
    applyFilters();
    saveSnapshot();
    emit("data");
  }
  function clearData() {
    state.rows = []; state.source = null; state.raws = new Map(); state.failures = [];
    try { localStorage.removeItem(S.STORAGE_KEY); } catch (e) { /* storage blocked */ }
    applyFilters(); emit("data");
  }
  // Called after an edit in the Sessions table (Angle, Power, Include).
  function rowsEdited() { applyFilters(); saveSnapshot(); emit("data"); }

  /* ---------- Snapshot in this browser (the .mat file's job) ---------- */
  function snapshotObject() {
    return {
      format: "sologui-snapshot", version: 1, app: "SoLoGUI web",
      lastUpdated: new Date(state.source ? state.source.updated : Date.now()).toISOString(),
      source: state.source ? { kind: state.source.kind, label: state.source.label } : null,
      fields: S.FIELDS,
      rows: state.rows.map(r => S.FIELDS.map(f => (typeof r[f] === "number" && !Number.isFinite(r[f]) ? null : r[f]))),
    };
  }
  function rowsFromSnapshot(obj) {
    if (!obj || obj.format !== "sologui-snapshot" || !Array.isArray(obj.rows) || !Array.isArray(obj.fields)) throw new Error("This is not a SoLoGUI snapshot file.");
    return obj.rows.map(a => {
      const r = {};
      obj.fields.forEach((f, i) => { r[f] = a[i]; });
      for (const f of S.METRIC_FIELDS.concat(["Angle", "Power"])) r[f] = r[f] == null || r[f] === "" ? NaN : Number(r[f]);
      r.ID = String(r.ID); r.Date = String(r.Date); r.File = r.File || ""; r.Visualize = r.Visualize !== false;
      return r;
    });
  }
  function saveSnapshot() {
    try {
      if (!state.keep || !state.source || state.source.kind === "demo" || !state.rows.length) return;
      localStorage.setItem(S.STORAGE_KEY, JSON.stringify(snapshotObject()));
    } catch (e) { /* full or blocked: the app still works for this visit */ }
  }
  function restoreSnapshot() {
    try {
      const raw = localStorage.getItem(S.STORAGE_KEY);
      if (!raw) return false;
      const obj = JSON.parse(raw);
      const rows = rowsFromSnapshot(obj);
      state.rows = S.sortRows(rows);
      const seen = {};
      state.rows.forEach(r => { const k = r.ID + "|" + r.Date; r._n = seen[k] = (seen[k] || 0) + 1; r._key = S.rowKey(r); });
      state.source = { kind: "snapshot", label: (obj.source && obj.source.label) || "Saved results", updated: Date.parse(obj.lastUpdated) || Date.now(), restored: true };
      applyFilters();
      return true;
    } catch (e) { return false; }
  }

  /* ---------- Status bar and notices ---------- */
  function status(msg) { const s = document.getElementById("status-text"); if (s) s.textContent = msg; }
  let stack = null;
  function notify(o) {
    if (typeof document === "undefined") return;
    if (!stack) { stack = el("div", { class: "notices", role: "status", "aria-live": "polite" }); document.body.append(stack); }
    const kind = o.kind || "info";
    const box = el("div", { class: "notice notice-" + kind },
      el("div", { class: "notice-body" },
        o.title ? el("strong", {}, o.title) : null,
        o.text ? el("p", {}, o.text) : null,
        o.details && o.details.length ? el("details", {}, el("summary", {}, fmt.plural(o.details.length, "detail")), el("ul", {}, o.details.map(d => el("li", {}, d)))) : null),
      el("button", { class: "notice-x", type: "button", "aria-label": "Dismiss", onclick: () => box.remove() }, "×"));
    stack.append(box);
    const ms = o.timeout || (kind === "error" ? 14000 : kind === "warn" ? 9000 : 5000);
    let t = setTimeout(() => box.remove(), ms);
    box.addEventListener("mouseenter", () => clearTimeout(t));
    box.addEventListener("focusin", () => clearTimeout(t));
    box.addEventListener("mouseleave", () => { t = setTimeout(() => box.remove(), 3000); });
  }

  // Save a Blob as a download.
  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: type || "application/octet-stream" });
    const a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- Small UI pieces the views share ---------- */
  const ui = {
    // Heading block at the top of a view. The h1 gets focus when the view opens.
    head(id, title, text, ...tools) {
      return el("div", { class: "view-head" },
        el("div", {}, el("h1", { id: "h-" + id, tabindex: "-1" }, title), text ? el("p", {}, text) : null),
        tools.length ? el("div", { class: "toolbar" }, tools) : null);
    },
    // Shown when nothing is loaded yet.
    empty(what) {
      return el("div", { class: "panel empty" },
        el("h2", {}, "No sessions loaded"),
        el("p", {}, "Load raw LabVIEW files or a Batch_Analysis_Results spreadsheet to see " + what + ", or try the synthetic demo data first. Files stay on your computer."),
        el("div", { class: "actions" },
          el("button", { class: "btn", type: "button", onclick: () => S.loadDemo() }, "Try the demo data"),
          el("a", { class: "btn btn-quiet", href: "#/data" }, "Load your files")));
    },
    // Shown when filters leave nothing.
    none() {
      return el("div", { class: "panel empty" }, el("h2", {}, "No sessions match the filters"),
        el("p", {}, "Change or clear the filters above to see sessions again."),
        el("div", { class: "actions" }, el("button", { class: "btn btn-quiet", type: "button", onclick: () => document.getElementById("f-clear").click() }, "Clear filters")));
    },
    // <label> + <select>; options: [[value, label], ...] or plain values.
    select(id, label, options, value, onchange) {
      const s = el("select", { id, onchange: e => { onchange(e.target.value); const n = document.getElementById(id); if (n && n !== document.activeElement) n.focus(); } },
        options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return el("option", { value: v, selected: String(v) === String(value) }, t); }));
      return el("div", { class: "field" }, el("label", { for: id }, label), s);
    },
    seriesCls: group => (group === "laser" ? "s-laser" : group === "nonlaser" ? "s-nonlaser" : "s-neutral"),
  };

  Object.assign(S, { el, fmt, isoToMs, on, emit, state, options, applyFilters, setRows, clearData, rowsEdited,
    snapshotObject, rowsFromSnapshot, saveSnapshot, restoreSnapshot, status, notify, download, MONTHS, ui });
})(window.SoLo = window.SoLo || {});
