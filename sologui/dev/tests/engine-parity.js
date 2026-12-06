// Engine parity: JS engine vs the Python transliteration of Function_LaserAnalysis.m,
// plus the golden/boundary expectations from SoundLoc_TestSuite.m.
const fs = require("fs"), path = require("path");
const S = require("./load")("settings", "engine", "demo");
const DIR = process.argv[2] || "parity";
const exp = JSON.parse(fs.readFileSync(path.join(DIR, "expected.json"), "utf8"));
let fails = 0, checks = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; console.log("FAIL", msg); } };
const close = (a, b, tol) => (a === null || Number.isNaN(a)) ? (b === null || Number.isNaN(b)) : Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
for (const [name, c] of Object.entries(exp)) {
  const r = S.analyze(S.parseRaw(fs.readFileSync(path.join(DIR, name), "utf8")));
  for (const [k, v] of Object.entries(c.expected)) ok(close(r[k], v, 1e-12), `${name}.${k}: js=${r[k]} py=${v}`);
}
const R = n => S.analyze(S.parseRaw(fs.readFileSync(path.join(DIR, n), "utf8")));
// Golden tests (SoundLoc_TestSuite.m)
let r = R("G01"); ok(r.AccuracyLaser === 100 && r.AccuracyNonLaser === 100 && r.OmissionsLaser === 0 && r.LaserTrials === 40 && r.oLaserPercent === 0, "G01");
r = R("G02"); ok(Math.abs(r.AccuracyLaser - 50) < 1e-9 && r.LaserReward === 40, "G02");
{ const nL = 120, nO = Math.round(nL * .1), d = nL - nO, nR = Math.floor(.25 * d);
  r = R("G03"); ok(Math.abs(r.AccuracyLaser - nR / d * 100) < 1e-9 && r.OmissionsLaser === nO && Math.abs(r.oLaserPercent - nO / nL * 100) < 1e-9, "G03 acc=" + r.AccuracyLaser + " want " + nR / d * 100); }
r = R("G04"); ok(Math.abs(r.LatencyLaser - 0.3) < 1e-6, "G04 latency " + r.LatencyLaser);
r = R("G05"); ok(Math.abs(r.LaserReward / (r.LaserTrials - r.OmissionsLaser) * 100 - r.AccuracyLaser) < 1e-9, "G05");
for (const st of [3, 4]) { r = R("G06_" + st); ok(r.LaserTrials === 30 && r.AccuracyLaser === 100 && r.AccuracyNonLaser === 0, "G06 " + st); }
r = R("B01"); ok(Number.isNaN(r.AccuracyLaser) && Number.isNaN(r.LatencyLaser) && r.LaserTrials === 0 && r.NonLaserTrials === 60, "B01");
r = R("B02"); ok(Number.isNaN(r.AccuracyNonLaser) && r.NonLaserTrials === 0, "B02");
r = R("B03"); ok((Number.isNaN(r.AccuracyLaser) || r.AccuracyLaser === 0) && Math.abs(r.oLaserPercent - 100) < 1e-9, "B03");
r = R("B04"); ok(r.LaserTrials === 0 && r.NonLaserTrials === 0 && Number.isNaN(r.AccuracyLaser) && Number.isNaN(r.LatencyLaser), "B04");
r = R("B05"); ok(r.LaserTrials === 1 && r.AccuracyLaser === 100 && r.OmissionsLaser === 0, "B05");
r = R("B06_intended"); console.log("note: B06 with laser onset rows: omissions", r.OmissionsLaser, "of 10, rewards", r.LaserReward, "(exact-boundary licks depend on float rounding; parity with MATLAB logic checked above)");
const lit = R("B06_literal"); console.log("note: B06 as written in MATLAB marks onset rows as sound type 1 (non-laser): OmissionsLaser =", lit.OmissionsLaser, "OmissionsNonLaser =", lit.OmissionsNonLaser);
r = R("B09"); ok(Number.isFinite(r.LatencyLaser) === false && r.LatencyLaser !== Infinity, "B09 no Inf");
{ const t0 = Date.now(); r = R("B10"); const dt = Date.now() - t0; ok(r.LaserTrials === 2000 && dt < 2000, "B10 " + dt + "ms"); console.log("B10 4000 trials parsed+analyzed in", dt, "ms"); }
// B08: one row only must throw
let threw = false; try { S.parseRaw("0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\n"); } catch (e) { threw = true; } ok(threw, "B08 throws");
// Header line, CRLF, commas
const csv = "Time,LL,RL,LW,RW,TBL,On,Trial,Type\r\n1,0,0,0,0,0,1,1,3\r\n1.4,0,0,0,0,1,0,1,3\r\n";
r = S.analyze(S.parseRaw(csv)); ok(r.LaserReward === 1 && Math.abs(r.LatencyLaser - 0.4) < 1e-12, "header+CRLF+commas");
threw = false; try { S.parseRaw("1 2 3\n4 5 6\n"); } catch (e) { threw = /at least 9/.test(e.message); } ok(threw, "too few columns message");
// Filenames
let f = S.parseFilename("12312025-121753-1034"); ok(f.ID === "1034" && f.Date === "2025-12-31", "filename std");
f = S.parseFilename("recording", { folder: "1029", lastModified: new Date(2026, 0, 7, 12).getTime() }); ok(f.ID === "1029" && f.Date === "2026-01-07", "filename fallback");
f = S.parseFilename("0107-0932-948L"); ok(f.ID === "948L" && f.Date === "0107", "short date kept like MATLAB");
ok(S.cleanId("1029R") === "1029" && S.cleanId("948L") === "948" && S.cleanId("9450L") === "9450" && S.cleanId(" 0994 ") === "994" && S.cleanId("SIM1") === "SIM1", "cleanId");
// Sorting like sortrows on strings
const sorted = S.sortRows([{ ID: "950", Date: "2025-08-01" }, { ID: "1029", Date: "2025-12-01" }, { ID: "1029", Date: "2025-11-01" }]);
ok(sorted.map(x => x.ID + x.Date).join() === "10292025-11-01,10292025-12-01,9502025-08-01", "sortrows order");
// Demo: deterministic, sensible
const demo = S.makeDemo(); const d2 = S.makeDemo();
ok(demo.length === 48 && demo[0].name === d2[0].name && demo[47].raw.nRows === d2[47].raw.nRows, "demo deterministic");
const rows = demo.map(s => S.analyze(s.raw));
const meanAcc = rows.reduce((a, b) => a + b.AccuracyNonLaser, 0) / rows.length;
ok(meanAcc > 60 && meanAcc < 95, "demo accuracy plausible " + meanAcc.toFixed(1));
ok(rows.every(x => x.LaserTrials === 120 && x.NonLaserTrials === 120), "demo trial counts");
// Demo raw text round-trips through the parser identically
const txt = S.rawToText(demo[3].raw); const back = S.analyze(S.parseRaw(txt)); const orig = rows[3];
ok(S.METRIC_FIELDS.every(k => close(back[k], orig[k], 1e-5)), "demo text round-trip");
console.log(`${checks - fails}/${checks} checks passed`); process.exit(fails ? 1 : 0);
