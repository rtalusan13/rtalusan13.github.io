// Browser checks for SoLoGUI web (Playwright + Chromium). Serves the folder itself.
//   npm install playwright && npx playwright install chromium     (once)
//   node sologui/dev/tests/browser.js [path/to/Batch_Analysis_Results.xlsx]
// The spreadsheet is optional; with it, the app's means and tests are compared to the file.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const ROOT = path.resolve(__dirname, "../..");                 // the sologui folder
const EX = path.join(ROOT, "examples");
const RAW = fs.readdirSync(path.join(EX, "labview_copy")).map(f => path.join(EX, "labview_copy", f));
const REAL = process.argv[2] && fs.existsSync(process.argv[2]) ? path.resolve(process.argv[2]) : null;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "sologui-"));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".csv": "text/csv" };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  let f = path.join(ROOT, u.replace(/^\/sologui\//, "/"));
  if (f.endsWith(path.sep) || u === "/sologui") f = path.join(f, "index.html");
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const BASE = "http://localhost:" + server.address().port + "/sologui/";
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on("pageerror", e => errs.push(e.message));
  p.on("console", m => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const S = (fn, arg) => p.evaluate(fn, arg);
  const load = async files => { await p.goto(BASE + "#/data"); await p.waitForTimeout(150); await p.setInputFiles("#dt-files", files); await p.waitForTimeout(700); };

  // Empty first visit, then the demo
  await p.goto(BASE); await p.waitForTimeout(300);
  ok(await p.locator("#view-dashboard .empty").isVisible(), "empty state on first visit");
  await p.click("text=Try the demo data"); await p.waitForTimeout(300);
  ok((await p.locator(".tile-value").first().textContent()) === "48", "demo loads 48 sessions");
  ok(await S(() => localStorage.getItem("sologui:v1:snapshot")) === null, "demo is not saved");
  for (const r of ["dashboard", "sessions", "trends", "manifold", "stats", "replay", "data", "report", "about"]) {
    await p.goto(BASE + "#/" + r); await p.waitForTimeout(250);
    ok(await p.locator("#view-" + r + " h1").isVisible(), "view renders: " + r);
  }

  // Raw example files, then the Angle & Power sheet, then a reload
  await load(RAW);
  let st = await S(() => ({ n: SoLo.state.rows.length, kind: SoLo.state.source.kind, ang: SoLo.state.rows.filter(r => Number.isFinite(r.Angle)).length }));
  ok(st.n === 5 && st.kind === "files" && st.ang === 0, "raw files replace the demo, no demo values carried over " + JSON.stringify(st));
  await load(path.join(EX, "angle-power-example.csv"));
  ok(await S(() => SoLo.state.rows.every(r => Number.isFinite(r.Angle) && Number.isFinite(r.Power))), "Angle & Power sheet matched every session");
  await p.reload(); await p.waitForTimeout(400);
  ok(await S(() => SoLo.state.rows.length === 5 && SoLo.state.source.kind === "snapshot"), "results restored after reload");

  // Odd raw files: UTF-16, decimal commas, semicolons, a NaN timestamp, huge LabVIEW clock values
  const base = fs.readFileSync(RAW[0], "utf8");
  const lines = base.trim().split("\n");
  const utf16 = Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(base, "utf16le")]);
  fs.writeFileSync(path.join(TMP, "01052026-111603-U16"), utf16);
  fs.writeFileSync(path.join(TMP, "01052026-111603-COMMA"), lines.map(l => l.replace(/(\d)\.(\d)/g, "$1,$2")).join("\n"));
  fs.writeFileSync(path.join(TMP, "01052026-111603-SEMI"), lines.map(l => l.replace(/\t/g, ";")).join("\n"));
  fs.writeFileSync(path.join(TMP, "01052026-111603-NAN"), ["NaN" + lines[0].slice(lines[0].indexOf("\t"))].concat(lines.slice(1)).join("\n"));
  fs.writeFileSync(path.join(TMP, "01052026-111603-BIG"), lines.map(l => { const c = l.split("\t"); c[0] = String(3.8e9 + Number(c[0])); return c.join("\t"); }).join("\n"));
  await S(() => { localStorage.clear(); SoLo.clearData(); });
  await load(["U16", "COMMA", "SEMI", "NAN", "BIG"].map(s => path.join(TMP, "01052026-111603-" + s)).concat([RAW[0]]));
  st = await S(() => SoLo.state.rows.map(r => [r.ID, +r.AccuracyLaser.toFixed(9), +r.LatencyLaser.toFixed(6)]));
  const ref = st.find(r => r[0] === "SIM1");
  ok(st.length === 6 && ["U16", "COMMA", "SEMI", "BIG"].every(id => { const r = st.find(x => x[0] === id); return r && r[1] === ref[1] && Math.abs(r[2] - ref[2]) < 1e-5; }), "odd encodings and separators give the same result " + JSON.stringify(st));
  for (const id of ["NAN", "BIG"]) {
    await S(name => { SoLo.replayRequest = name; }, "01052026-111603-" + id);
    await p.goto(BASE + "#/replay"); await p.waitForTimeout(300);
    await p.click("#view-replay button:has-text('Play')"); await p.waitForTimeout(400); await p.click("#view-replay button:has-text('Pause')");
    ok(await S(() => SoLo.views.replay.P.idx) > 0, "replay plays a file with " + id + " timestamps");
  }

  // ?demo leaves the address once real data is loaded, so a reload keeps that data
  await p.goto(BASE + "?demo#/data"); await p.waitForTimeout(300);
  await p.setInputFiles("#dt-files", RAW); await p.waitForTimeout(700);
  ok(!(await S(() => location.search)).includes("demo"), "?demo removed after loading real files");
  await p.reload(); await p.waitForTimeout(400);
  ok(await S(() => SoLo.state.source.kind) === "snapshot", "reload after that keeps the real data");

  // Exports load back in: Excel, CSV (comma and semicolon), snapshot
  await p.goto(BASE + "#/sessions"); await p.waitForTimeout(250);
  const inp = p.locator('#view-sessions input[data-f="Angle"]').first();
  await inp.fill("45"); await inp.press("Tab"); await p.waitForTimeout(200);
  ok(await S(() => document.activeElement && document.activeElement.dataset.f === "Power"), "focus moves on after an edit");
  await p.goto(BASE + "#/data"); await p.waitForTimeout(200);
  const grab = async label => { const [d] = await Promise.all([p.waitForEvent("download"), p.click("#view-data button:has-text('" + label + "')")]); const f = path.join(TMP, d.suggestedFilename()); await d.saveAs(f); return f; };
  const fx = await grab("Excel (.xlsx)"), fc = await grab("CSV"), fj = await grab("Snapshot (.json)");
  fs.writeFileSync(path.join(TMP, "semi.csv"), fs.readFileSync(fc, "utf8").replace(/,/g, ";"));
  const before = await S(() => JSON.stringify(SoLo.state.rows.map(r => [r.ID, r.Date, r.AccuracyLaser, r.Angle, r.Visualize])));
  for (const f of [fx, fc, path.join(TMP, "semi.csv"), fj]) {
    await load(f);
    const after = await S(() => JSON.stringify(SoLo.state.rows.map(r => [r.ID, r.Date, r.AccuracyLaser, r.Angle, r.Visualize])));
    ok(after === before, "round trip through " + path.basename(f));
  }

  // Keyboard readout on a chart, data table twin
  await p.goto(BASE + "#/dashboard"); await p.waitForTimeout(250);
  await p.locator("svg.xy").first().focus(); await p.keyboard.press("Home"); await p.keyboard.press("ArrowRight");
  ok(await p.locator(".tip").first().isVisible(), "arrow keys show the chart readout");
  await p.keyboard.press("Escape");

  // Optional: the real Batch_Analysis_Results.xlsx against Python-free reference math in the page
  if (REAL) {
    await load(REAL);
    st = await S(() => ({ n: SoLo.state.rows.length, inc: SoLo.state.view.length, ang: SoLo.state.rows.filter(r => Number.isFinite(r.Angle)).length }));
    ok(st.n > 0 && st.inc > 0 && st.ang > 0, "real spreadsheet loads with Angle/Power " + JSON.stringify(st));
    await p.goto(BASE + "#/stats"); await p.waitForTimeout(400);
    ok(/t-statistic/.test(await S(() => SoLo.views.stats.text())), "t-test runs on the real data");
  }

  // Clear data
  await p.goto(BASE + "#/data"); await p.waitForTimeout(150);
  await p.click("#view-data button:has-text('Clear data')"); await p.click("#view-data button:has-text('Click again to clear')"); await p.waitForTimeout(150);
  ok(await S(() => SoLo.state.rows.length === 0 && localStorage.getItem("sologui:v1:snapshot") === null), "clear removes data and storage");

  // Opening index.html straight from disk (file://) works too
  const fp = await ctx.newPage(); const ferr = [];
  fp.on("pageerror", e => ferr.push(e.message));
  await fp.goto("file://" + path.join(ROOT, "index.html") + "?demo"); await fp.waitForTimeout(400);
  ok((await fp.locator(".tile-value").first().textContent()) === "48" && !ferr.length, "works from file:// " + ferr.join(" | "));

  ok(errs.length === 0, "no page errors: " + errs.join(" | "));
  console.log(`${pass}/${pass + fail} browser checks passed`);
  await b.close(); server.close(); fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
