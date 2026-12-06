const S = require("./load")("settings", "stats");
const st = S.stats;
const rnd = S => { let a = S; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };
const r = rnd(42), norm = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const out = { prctile: [], ttest: [], anova: [], ptukey: [], qtukey: [], tinv: [], normcdf: [], movmean: [] };
for (let k = 0; k < 30; k++) {
  const n = 3 + Math.floor(r() * 40); const x = Array.from({ length: n }, () => 50 + 15 * norm());
  if (k % 4 === 0) x[2] = NaN;
  out.prctile.push({ x: x.map(v => Number.isNaN(v) ? null : v), p: [0, 3, 25, 50, 75, 97.5, 100].map(p => [p, st.prctile(x, p)]) });
}
for (let k = 0; k < 25; k++) {
  const n = 3 + Math.floor(r() * 60);
  const x = Array.from({ length: n }, () => 60 + 12 * norm()), y = x.map(v => v - 2 + 6 * norm());
  const t = st.pairedTTest(x, y); out.ttest.push({ x, y, t: t.t, p: t.p, df: t.df, ci: t.ci });
}
for (let k = 0; k < 12; k++) {
  const g = 2 + Math.floor(r() * 9); const vals = [], grp = [];
  for (let i = 0; i < g; i++) { const n = 2 + Math.floor(r() * 25); for (let j = 0; j < n; j++) { vals.push(55 + 4 * i * r() + 10 * norm()); grp.push("G" + i); } }
  // shuffle so first-appearance order differs from sorted order
  const idx = vals.map((_, i) => i).sort(() => r() - 0.5);
  const V = idx.map(i => vals[i]), G = idx.map(i => grp[i]);
  const a = st.anova1(V, G); const tk = st.tukeyKramer(a);
  out.anova.push({ v: V, g: G, order: a.groups.map(x => x.name), F: a.F, p: a.p, dfb: a.dfb, dfw: a.dfw, ssb: a.ssb, ssw: a.ssw, tukey: tk.map(x => [x.a, x.b, x.lower, x.est, x.upper, x.p]) });
}
for (const [q, k, df] of [[0.5, 2, 2], [1, 3, 5], [2.5, 4, 10], [3.5, 5, 20], [4.2, 12, 230], [3.0, 2, 1000], [6, 8, 30], [0.1, 6, 50], [5.5, 3, 4]]) out.ptukey.push([q, k, df, st.ptukey(q, k, df)]);
for (const [p, k, df] of [[0.95, 2, 5], [0.95, 3, 10], [0.95, 12, 234], [0.99, 5, 20], [0.95, 4, 1000], [0.95, 9, 3]]) out.qtukey.push([p, k, df, st.qtukey(p, k, df)]);
for (const [p, df] of [[0.975, 1], [0.975, 2], [0.975, 9], [0.975, 245], [0.995, 30], [0.6, 4]]) out.tinv.push([p, df, st.tInv(p, df)]);
for (const x of [-8, -5, -2.5, -1, -0.1, 0, 0.3, 1.7, 3, 6]) out.normcdf.push([x, st.normCdf(x)]);
const mv = [3, NaN, 5, 8, 2, 9, NaN, NaN, 4, 7, 1];
for (const k of [1, 2, 3, 4, 5, 10]) out.movmean.push([k, mv.map(v => Number.isNaN(v) ? null : v), st.movmean(mv, k).map(v => Number.isNaN(v) ? null : v)]);
require("fs").writeFileSync(process.argv[2] || "stats.json", JSON.stringify(out));
