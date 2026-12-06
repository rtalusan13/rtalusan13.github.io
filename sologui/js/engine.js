// =========================================================
// The analysis engine: the web version of Function_LaserAnalysis.m.
//   parseRaw(text)          raw LabVIEW text -> columns of numbers
//   parseFilename(name)     "12312025-121753-1034" -> { ID: "1034", Date: "2025-12-31" }
//   analyze(raw)            columns -> the 12 session metrics
//   sessionRow(...)         metrics + ID + Date -> one row of the results table
// Pure functions, no page access, so tests can run them in Node.
// The counting rules are copied line for line from the MATLAB engine;
// tests/engine-parity.js checks both give the same numbers.
// =========================================================
(function (S) {
  "use strict";
  const C = S.COLUMNS;

  /* ---------- Reading a raw file ----------
     LabVIEW writes one row per event, tab separated, no header and no file extension.
     Commas, semicolons or spaces also work, and so do decimal commas (1,234) in tab- or
     semicolon-separated files. A first line of words (a header) is skipped.
     Returns { nRows, nCols, cols } where cols[k] is a Float64Array of column k+1. */
  function parseRaw(text) {
    const lines = String(text).split(/\r\n|\n|\r/);
    const rows = [];
    let nCols = 0, skipped = 0;
    for (const line of lines) {
      const t = line.trim();
      if (!t) continue;
      const tabbed = t.includes("\t"), semi = !tabbed && t.includes(";");
      const parts = tabbed ? t.split("\t") : semi ? t.split(";") : t.includes(",") ? t.split(",") : t.split(/\s+/);
      // LabVIEW on a European-locale PC writes 1,234 for 1.234 (only possible when commas aren't the separator)
      const nums = parts.map(p => toNumber(tabbed || semi ? p.replace(/^(\s*-?\d+),(\d+\s*)$/, "$1.$2") : p));
      if (nums.every(Number.isNaN)) {               // a header or a note: words only
        if (rows.length === 0) { skipped++; continue; }
      }
      rows.push(nums);
      if (nums.length > nCols) nCols = nums.length;
    }
    if (rows.length < 2) throw new Error("The file has " + (rows.length ? "only one row" : "no rows") + " of numbers; a session needs at least 2.");
    if (nCols < S.MIN_COLUMNS) throw new Error("Found " + nCols + " column" + (nCols === 1 ? "" : "s") + "; a raw LabVIEW file needs at least " + S.MIN_COLUMNS + " (see the column table in the README).");
    const cols = [];
    for (let k = 0; k < nCols; k++) {
      const col = new Float64Array(rows.length);
      for (let i = 0; i < rows.length; i++) { const v = rows[i][k]; col[i] = v === undefined ? NaN : v; }
      cols.push(col);
    }
    return { nRows: rows.length, nCols, cols, headerLines: skipped };
  }
  function toNumber(s) {
    const t = s.trim();
    if (t === "") return NaN;
    const v = Number(t);
    return Number.isNaN(v) ? NaN : v;
  }
  const col = (raw, n) => raw.cols[n - 1] || new Float64Array(raw.nRows).fill(NaN);

  /* ---------- Animal ID and date from the file name ----------
     Standard name: MMDDYYYY-HHMMSS-AnimalID. Anything else falls back to the
     folder name (ID) and the file's modified date, like Batch_Processing.m. */
  function parseFilename(name, opts) {
    opts = opts || {};
    const parts = String(name).split("-");
    if (parts.length >= 3) {
      const raw = parts[0];
      const ID = parts[parts.length - 1];
      const Date = raw.length === 8 ? raw.slice(4, 8) + "-" + raw.slice(0, 2) + "-" + raw.slice(2, 4) : raw;
      return { ID, Date, standard: true };
    }
    return {
      ID: opts.folder || "unknown",
      Date: opts.lastModified ? isoDay(new Date(opts.lastModified)) : "",
      standard: false,
    };
  }
  function isoDay(d) {
    const p = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  /* ---------- The metrics (Function_LaserAnalysis.m) ---------- */
  function analyze(raw) {
    const n = raw.nRows;
    const timestamps = col(raw, C.timestamp);
    const triggerByLick = col(raw, C.triggerByLick);
    const soundOnset = col(raw, C.soundOnset);
    const trialNum = col(raw, C.trialNum);
    const soundAB = col(raw, C.soundType);
    const window = S.TIMING.soundDur + S.TIMING.reactionPeriod;   // 2.775 s

    // Trial starts: rows where soundonset == 1; column 9 on that row says laser or not.
    const laser = [], nonLaser = [];
    for (let i = 0; i < n; i++) {
      if (soundOnset[i] !== 1) continue;
      if (S.GROUPS.laser.includes(soundAB[i])) laser.push(i);
      else if (S.GROUPS.nonLaser.includes(soundAB[i])) nonLaser.push(i);
    }

    // A reward: the row right after the trial start is the same trial and the lick triggered water.
    // An omission: the trial number changed first, or that next row came after the window.
    function count(starts) {
      let reward = 0, omission = 0;
      for (const i of starts) {
        const next = i + 1;
        if (next >= n) continue;                                   // last row of the file
        if (trialNum[next] === trialNum[i] && triggerByLick[next] === 1) reward++;
        if (trialNum[next] !== trialNum[i] || (timestamps[next] - timestamps[i]) > window) omission++;
      }
      return { reward, omission };
    }
    const L = count(laser), NL = count(nonLaser);

    const dL = laser.length - L.omission, dNL = nonLaser.length - NL.omission;
    const accuracyLaser = dL > 0 ? (L.reward / dL) * 100 : NaN;
    const accuracyNonLaser = dNL > 0 ? (NL.reward / dNL) * 100 : NaN;

    // MATLAB divides by max(trials, 1), so a session with no trials of a kind shows 0 %, not NaN.
    const oLaser = (L.omission / Math.max(laser.length, 1)) * 100;
    const oNonLaser = (NL.omission / Math.max(nonLaser.length, 1)) * 100;

    // First-lick latency: rows where the lick triggered water, right after a trial start.
    // MATLAB's find() counts NaN as "not zero", so NaN rows are included here too.
    const laserSet = new Set(laser), nonLaserSet = new Set(nonLaser);
    let sumL = 0, nL = 0, sumNL = 0, nNL = 0;
    for (let r = 1; r < n; r++) {
      if (triggerByLick[r] === 0) continue;
      if (laserSet.has(r - 1)) { sumL += timestamps[r] - timestamps[r - 1]; nL++; }
      else if (nonLaserSet.has(r - 1)) { sumNL += timestamps[r] - timestamps[r - 1]; nNL++; }
    }

    return {
      AccuracyLaser: accuracyLaser,
      AccuracyNonLaser: accuracyNonLaser,
      OmissionsLaser: L.omission,
      OmissionsNonLaser: NL.omission,
      LaserReward: L.reward,
      NonLaserReward: NL.reward,
      LaserTrials: laser.length,
      NonLaserTrials: nonLaser.length,
      oLaserPercent: oLaser,
      oNonLaserPercent: oNonLaser,
      LatencyLaser: nL ? sumL / nL : NaN,
      LatencyNonLaser: nNL ? sumNL / nNL : NaN,
    };
  }

  /* ---------- Rows of the results table ---------- */
  // The Excel sheet's Visualize formula: =NOT(OR(AccL=0, AccNL=0)). Empty (NaN) counts as 0 there.
  function defaultVisualize(row) {
    const a = row.AccuracyLaser, b = row.AccuracyNonLaser;
    return !(a === 0 || b === 0 || !Number.isFinite(a) || !Number.isFinite(b));
  }
  function sessionRow(meta, metrics, extra) {
    const row = { ID: String(meta.ID), Date: String(meta.Date) };
    for (const f of S.METRIC_FIELDS) row[f] = metrics[f];
    row.Angle = NaN;
    row.Power = NaN;
    row.Visualize = defaultVisualize(row);
    row.File = meta.File || "";
    return Object.assign(row, extra || {});
  }
  // Same order as MATLAB's sortrows(T, {'ID','Date'}): plain character order, stable.
  function sortRows(rows) {
    return rows.slice().sort((a, b) => cmp(a.ID, b.ID) || cmp(a.Date, b.Date));
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  // Key that identifies one session across reloads (two sessions can share ID and date).
  const rowKey = r => r.File ? "f:" + r.File : "d:" + r.ID + "|" + r.Date + "|" + (r._n || 0);

  // The Angle/Power sheet writes IDs like "1029R"; the results use "1029".
  // Same rule as the Excel CleanID column: text before the first L or R, as a number when it is one.
  function cleanId(id) {
    let s = String(id).trim();
    const m = s.match(/^([^LR]+)[LR]/);
    if (m) s = m[1];
    return /^\d+(\.\d+)?$/.test(s) ? String(Number(s)) : s;
  }

  Object.assign(S, { parseRaw, parseFilename, analyze, sessionRow, sortRows, defaultVisualize, rowKey, cleanId, isoDay });
})(window.SoLo = window.SoLo || {});
