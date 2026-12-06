// =========================================================
// Getting data in and out (Batch_Processing.m, UpdateSnapshotFromExcel.m
// and the GUI's Load / Re-Sync / Export buttons, in one place).
//   importFiles(files)   sorts each file by what is inside it:
//                          raw LabVIEW session  -> analyzed and added
//                          results .xlsx / .csv -> replaces the table (Angle, Power, Visualize kept)
//                          Angle/Power sheet    -> fills Angle and Power by animal and date
//                          snapshot .json       -> restores a saved table
//   loadDemo()           the synthetic sessions from demo.js
//   exportXlsx / exportCsv / exportSnapshot / mappingTemplate
// Everything runs in this browser tab; no file is uploaded anywhere.
// =========================================================
(function (S) {
  "use strict";
  const { state, notify, status, fmt } = S;
  const st = S.stats;

  const SKIP_EXT = new Set(["m", "mat", "pdf", "md", "png", "jpg", "jpeg", "gif", "svg", "zip", "fig", "mlapp", "docx", "pptx", "html", "js", "css", "py"]);
  const ext = name => { const m = /\.([^./\\]+)$/.exec(name); return m ? m[1].toLowerCase() : ""; };
  const tick = () => new Promise(r => setTimeout(r, 0));

  /* ---------- Cell helpers ---------- */
  function toNum(v) {
    if (typeof v === "number") return v;
    if (v == null || v === "" || typeof v === "boolean") return NaN;
    const n = Number(String(v).trim());
    return Number.isNaN(n) ? NaN : n;              // "NaN", "#N/A", "Not Found" -> NaN
  }
  function toBool(v, fallback) {
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return Number.isNaN(v) ? fallback : v !== 0;
    const s = String(v == null ? "" : v).trim().toLowerCase();
    if (s === "true" || s === "1") return true;
    if (s === "false" || s === "0") return false;
    return fallback;
  }
  function normDate(v) {
    if (typeof v === "number" && v > 20000 && v < 80000) return S.sheet.serialToIso(v);
    const s = String(v == null ? "" : v).trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
    if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
    if (m) return m[3] + "-" + m[1].padStart(2, "0") + "-" + m[2].padStart(2, "0");
    m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
    if (m) return m[1] + "-" + m[2] + "-" + m[3];
    return s;
  }
  const idText = v => (typeof v === "number" ? String(v) : String(v == null ? "" : v).trim());
  const headerOf = row => (row || []).map(v => String(v == null ? "" : v).trim());
  const findHeader = (rows, test) => { for (let i = 0; i < Math.min(rows.length, 6); i++) if (test(headerOf(rows[i]))) return i; return -1; };
  const isResults = h => h.includes("ID") && h.includes("AccuracyLaser");
  const isMapping = h => h.includes("ID") && h.includes("Angle") && h.includes("Power") && !h.includes("AccuracyLaser");

  /* ---------- Results table (Batch_Analysis_Results.xlsx, our CSV export) ---------- */
  function parseResults(rows) {
    const hi = findHeader(rows, isResults);
    const h = headerOf(rows[hi]);
    const col = name => h.indexOf(name);
    const out = [];
    for (const r of rows.slice(hi + 1)) {
      const id = idText(r[col("ID")]);
      if (!id) continue;
      const row = { ID: id, Date: normDate(r[col("Date")]) };
      for (const f of S.METRIC_FIELDS) row[f] = col(f) >= 0 ? toNum(r[col(f)]) : NaN;
      row.Angle = col("Angle") >= 0 ? toNum(r[col("Angle")]) : NaN;
      row.Power = col("Power") >= 0 ? toNum(r[col("Power")]) : NaN;
      row.Visualize = col("Visualize") >= 0 ? toBool(r[col("Visualize")], S.defaultVisualize(row)) : S.defaultVisualize(row);
      row.File = col("File") >= 0 ? String(r[col("File")] || "") : "";
      out.push(row);
    }
    return out;
  }

  /* ---------- Angle/Power sheet (the AnglePowerMatching tab, or any ID, Date, Angle, Power table) ---------- */
  function parseMapping(rows) {
    const hi = findHeader(rows, isMapping);
    const h = headerOf(rows[hi]);
    const c = { id: h.indexOf("ID"), date: h.indexOf("Date"), angle: h.indexOf("Angle"), power: h.indexOf("Power") };
    const map = new Map();
    for (const r of rows.slice(hi + 1)) {
      const id = idText(r[c.id]);
      if (!id) continue;
      map.set(S.cleanId(id) + "|" + normDate(r[c.date]), { Angle: toNum(r[c.angle]), Power: toNum(r[c.power]) });
    }
    return map;
  }
  function applyMapping(rows, map) {
    let matched = 0;
    const used = new Set();
    for (const r of rows) {
      const k = S.cleanId(r.ID) + "|" + r.Date, m = map.get(k);
      if (m) { r.Angle = m.Angle; r.Power = m.Power; matched++; used.add(k); }
    }
    return { matched, unused: map.size - used.size };
  }

  /* ---------- Reading files ---------- */
  // Text in UTF-8, or UTF-16 when the file starts with a byte-order mark (some Windows tools write that).
  async function readText(f) {
    const buf = new Uint8Array(await (f.arrayBuffer ? f.arrayBuffer() : new Response(f).arrayBuffer()));
    if (buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder("utf-16le").decode(buf.subarray(2));
    if (buf[0] === 0xFE && buf[1] === 0xFF) return new TextDecoder("utf-16be").decode(buf.subarray(2));
    return new TextDecoder("utf-8").decode(buf);
  }
  const readBuf = f => (f.arrayBuffer ? f.arrayBuffer() : new Response(f).arrayBuffer());

  // files: File objects (a folder pick gives webkitRelativePath) or { file, path } from a dropped folder.
  async function importFiles(list) {
    const items = [...list].map(x => (x instanceof Blob ? { file: x, path: x.webkitRelativePath || x.name } : x))
      .filter(x => !/(^|\/)\./.test(x.path) && !/(^|\/)__MACOSX\//.test(x.path));
    if (!items.length) return;
    const raws = [], results = [], mappings = [], snapshots = [], failures = [], skipped = [];
    let done = 0, last = performance.now();
    for (const it of items) {
      const f = it.file, name = f.name, e = ext(name);
      done++;
      if (performance.now() - last > 40) { status("Reading " + done + " of " + items.length + " files…"); await tick(); last = performance.now(); }
      try {
        if (e === "mat") { failures.push(name + ": MATLAB .mat snapshots can't be read in a browser. Load Batch_Analysis_Results.xlsx instead; it has the same table."); continue; }
        if (e === "xls") { failures.push(name + ": the old .xls format isn't supported. Save it as .xlsx and load it again."); continue; }
        if (SKIP_EXT.has(e)) { skipped.push(name); continue; }
        if (e === "xlsx" || e === "xlsm") {
          const sheets = await S.sheet.readXlsx(await readBuf(f));
          const res = sheets.find(s => s.name === "ProcessedResults" && findHeader(s.rows, isResults) >= 0) || sheets.find(s => findHeader(s.rows, isResults) >= 0);
          const map = sheets.find(s => findHeader(s.rows, isMapping) >= 0);
          if (res) results.push({ name, rows: parseResults(res.rows), mapping: map ? parseMapping(map.rows) : null, sheet: res.name });
          else if (map) mappings.push({ name, map: parseMapping(map.rows) });
          else failures.push(name + ": no sheet with an ID and AccuracyLaser header, or ID, Date, Angle and Power.");
          continue;
        }
        if (e === "json") {
          snapshots.push({ name, rows: S.rowsFromSnapshot(JSON.parse(await readText(f))) });
          continue;
        }
        const text = await readText(f);
        if (e === "csv" || e === "tsv" || e === "txt") {
          const firstLine = text.slice(0, 2000).split(/\r?\n/, 1)[0];
          if (/AccuracyLaser/.test(firstLine) || (/\bAngle\b/.test(firstLine) && /\bPower\b/.test(firstLine) && /\bID\b/.test(firstLine))) {
            const rows = S.sheet.parseCsv(text);
            if (findHeader(rows, isResults) >= 0) results.push({ name, rows: parseResults(rows), mapping: null });
            else mappings.push({ name, map: parseMapping(rows) });
            continue;
          }
        }
        // Anything else is treated as a raw LabVIEW session (they have no extension).
        const raw = S.parseRaw(text);
        const folder = it.path && it.path.includes("/") ? it.path.split("/").slice(-2, -1)[0] : "";
        const meta = S.parseFilename(name, { folder, lastModified: f.lastModified });
        const metrics = S.analyze(raw);
        raws.push({ name, raw, row: S.sessionRow({ ID: meta.ID, Date: meta.Date, File: name }, metrics), standard: meta.standard });
      } catch (err) {
        failures.push(name + ": " + (err && err.message ? err.message : String(err)));
      }
    }
    apply({ raws, results, mappings, snapshots, failures, skipped, total: items.length });
  }

  function apply(r) {
    const notes = [];
    let rows = null, source = null;
    const keepEdits = (rowsIn) => {                       // carry Angle/Power/Include edits over to re-analyzed sessions
      if (!state.source || state.source.kind === "demo") return;
      const old = new Map(state.rows.map(x => [x.File ? "f:" + x.File : "d:" + x.ID + "|" + x.Date, x]));
      for (const x of rowsIn) {
        const o = old.get("f:" + x.File) || old.get("d:" + x.ID + "|" + x.Date);
        if (o) { x.Angle = o.Angle; x.Power = o.Power; if (o.Visualize !== S.defaultVisualize(o)) x.Visualize = o.Visualize; }
      }
    };

    if (r.snapshots.length) {
      const s = r.snapshots[r.snapshots.length - 1];
      rows = s.rows; source = { kind: "snapshot", label: s.name };
    }
    if (r.results.length) {
      const res = r.results[r.results.length - 1];
      rows = res.rows;
      source = { kind: "results", label: res.name + (res.sheet ? " (" + res.sheet + ")" : "") };
      if (res.mapping && rows.every(x => !st.isNum(x.Angle) && !st.isNum(x.Power))) {
        const m = applyMapping(rows, res.mapping);
        notes.push("Angle and Power came from the AnglePowerMatching sheet: " + m.matched + " of " + rows.length + " sessions matched.");
      }
    }
    if (r.raws.length) {
      const fresh = r.raws.map(x => x.row);
      const nonStd = r.raws.filter(x => !x.standard).length;
      if (nonStd) notes.push(fmt.plural(nonStd, "file") + " didn't follow the MMDDYYYY-HHMMSS-ID name, so the ID is the folder name and the date is the file's modified date.");
      let base = rows || (state.source && state.source.kind !== "demo" ? state.rows.slice() : []);
      keepEdits(fresh);
      const names = new Set(fresh.map(x => x.File)), days = new Set(fresh.map(x => x.ID + "|" + x.Date));
      const replaced = base.filter(x => (x.File && names.has(x.File)) || (!x.File && days.has(x.ID + "|" + x.Date))).length;
      base = base.filter(x => !((x.File && names.has(x.File)) || (!x.File && days.has(x.ID + "|" + x.Date))));
      rows = base.concat(fresh);
      if (replaced) notes.push(fmt.plural(replaced, "session") + " already loaded were re-analyzed and replaced.");
      source = source || { kind: "files", label: fmt.plural(r.raws.length, "raw file") + (base.length ? " + earlier data" : "") };
    }
    if (rows) {
      const raws = new Map(r.raws.map(x => [x.name, x.raw]));
      const keepRaws = state.source && state.source.kind !== "demo" && !r.results.length && !r.snapshots.length;
      state.failures = r.failures;
      S.setRows(rows, source, { keepRaws, raws });
    }
    if (r.mappings.length) {
      if (!state.rows.length) r.failures.push("An Angle/Power sheet needs sessions to attach to. Load raw files or results first, then the sheet.");
      else {
        let matched = 0, unused = 0;
        for (const m of r.mappings) { const x = applyMapping(state.rows, m.map); matched = Math.max(matched, x.matched); unused += x.unused; }
        notes.push("Angle and Power set for " + matched + " of " + state.rows.length + " sessions" + (unused ? "; " + fmt.plural(unused, "sheet row") + " matched no session." : "."));
        S.rowsEdited();
      }
    }
    if (rows || r.mappings.length) {
      const what = r.raws.length ? fmt.plural(r.raws.length, "raw session") + " analyzed" : r.results.length ? fmt.plural(rows.length, "session") + " loaded from " + r.results[r.results.length - 1].name : r.snapshots.length ? "Snapshot restored" : "Angle and Power updated";
      notify({ kind: r.failures.length ? "warn" : "ok", title: what, text: notes.join(" ") || null,
        details: r.failures.concat(r.skipped.length ? ["Skipped (not data): " + r.skipped.slice(0, 12).join(", ") + (r.skipped.length > 12 ? "…" : "")] : []) });
    } else {
      notify({ kind: "error", title: "Nothing could be loaded", text: r.failures.length ? null : "None of those files looked like SoLoGUI data.", details: r.failures, timeout: 16000 });
    }
    status(state.rows.length ? "Loaded: " + (state.source ? state.source.label : "") + " | " + fmt.plural(state.rows.length, "record") : "No data loaded");
    S.emit("imported", r);
  }

  /* ---------- Demo ---------- */
  function loadDemo() {
    const sessions = S.makeDemo();
    const raws = new Map();
    const rows = sessions.map(s => {
      const meta = S.parseFilename(s.name);
      raws.set(s.name, s.raw);
      return S.sessionRow({ ID: meta.ID, Date: meta.Date, File: s.name }, S.analyze(s.raw), { Angle: s.Angle, Power: s.Power });
    });
    state.failures = [];
    let saved = false;
    try { saved = !!localStorage.getItem(S.STORAGE_KEY); } catch (e) { /* storage blocked */ }
    S.setRows(rows, { kind: "demo", label: "Synthetic demo data (not real measurements)" }, { raws });
    status("Loaded: synthetic demo | " + fmt.plural(rows.length, "record") + " | 4 animals");
    notify({ kind: "ok", title: "Demo data loaded", text: "48 made-up sessions from 4 simulated animals, analyzed by the same engine as real files. It isn't saved." +
      (saved ? " Your own results are still saved in this browser: load the page without ?demo to get them back." : "") });
  }

  /* ---------- Export ---------- */
  const today = () => S.isoDay(new Date());
  const tableRows = rows => [S.FIELDS].concat(rows.map(r => S.FIELDS.map(f => (f === "Visualize" ? !!r[f] : r[f]))));
  function animalSummary(rows) {                         // exportExcel's "Animal Summary" sheet
    const ids = [...new Set(rows.map(r => r.ID))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const out = [["ID", "N", "MeanAccL", "SEM_AccL", "MeanAccNL", "SEM_AccNL", "MeanLatL", "MeanOmissL"]];
    for (const id of ids) {
      const sub = rows.filter(r => r.ID === id), n = sub.length, col = f => sub.map(r => r[f]);
      out.push([id, n, st.nanmean(col("AccuracyLaser")), st.nanstd(col("AccuracyLaser")) / Math.sqrt(n),
        st.nanmean(col("AccuracyNonLaser")), st.nanstd(col("AccuracyNonLaser")) / Math.sqrt(n),
        st.nanmean(col("LatencyLaser")), st.nanmean(col("oLaserPercent"))]);
    }
    return out;
  }
  function exportXlsx(rows) {
    rows = rows || state.listed;
    const bytes = S.sheet.writeXlsx([{ name: "All Sessions", rows: tableRows(rows) }, { name: "Animal Summary", rows: animalSummary(rows) }]);
    S.download("SoLoGUI_Results_" + today() + ".xlsx", new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    status("Exported " + fmt.plural(rows.length, "session") + " to Excel.");
  }
  function exportCsv(rows) {
    rows = rows || state.listed;
    S.download("SoLoGUI_Results_" + today() + ".csv", S.sheet.toCsv(tableRows(rows)), "text/csv");
    status("Exported " + fmt.plural(rows.length, "session") + " to CSV.");
  }
  function exportSnapshot() {
    S.download("SoLoGUI_Snapshot_" + today() + ".json", JSON.stringify(S.snapshotObject()), "application/json");
    status("Saved a snapshot of " + fmt.plural(state.rows.length, "session") + ".");
  }
  function mappingTemplate() {
    const rows = [["ID", "Date", "Angle", "Power"]].concat(state.rows.map(r => [r.ID, r.Date, r.Angle, r.Power]));
    S.download("SoLoGUI_AnglePower.csv", S.sheet.toCsv(rows), "text/csv");
  }

  /* ---------- Dropped folders ---------- */
  async function filesFromDrop(dt) {
    const out = [];
    const entries = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    if (!entries.length) return [...dt.files];
    async function walk(entry, path) {
      if (entry.isFile) { const file = await new Promise((res, rej) => entry.file(res, rej)); out.push({ file, path: path + file.name }); return; }
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const e of batch) await walk(e, path + entry.name + "/");
      }
    }
    for (const e of entries) await walk(e, "");
    return out;
  }

  Object.assign(S, { importFiles, loadDemo, readText, exportXlsx, exportCsv, exportSnapshot, mappingTemplate, filesFromDrop, animalSummary,
    _import: { parseResults, parseMapping, applyMapping, normDate, toNum, toBool } });
})(window.SoLo = window.SoLo || {});
