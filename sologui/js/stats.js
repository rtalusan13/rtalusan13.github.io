// =========================================================
// Statistics, written to give the same answers as the MATLAB functions
// the GUI used (Statistics and Machine Learning Toolbox):
//   nanmean / nanstd / prctile / movmean      basic numbers
//   iqrOutliers                                the GUI's detectOutliers
//   pairedTTest                                ttest(x, y)
//   anova1 + tukeyKramer                       anova1 + multcompare
//   boxStats                                   what boxplot draws
//   griddataLinear                             griddata(..., 'linear')
// The distributions (t, F, studentized range) are computed here, no library.
// tests/stats-check.py compares every result with SciPy.
// =========================================================
(function (S) {
  "use strict";

  const isNum = v => typeof v === "number" && !Number.isNaN(v);
  const nums = arr => arr.filter(isNum);

  /* ---------- Basic numbers (NaN is skipped, like nanmean/nanstd) ---------- */
  function nanmean(arr) { const v = nums(arr); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; }
  function nanstd(arr) {                              // sample SD (n - 1); one value gives 0 like MATLAB
    const v = nums(arr); if (!v.length) return NaN; if (v.length === 1) return 0;
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    return Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / (v.length - 1));
  }
  const nanmin = arr => { const v = nums(arr); return v.length ? Math.min(...v) : NaN; };
  const nanmax = arr => { const v = nums(arr); return v.length ? Math.max(...v) : NaN; };
  const sem = arr => { const v = nums(arr); return v.length ? nanstd(v) / Math.sqrt(v.length) : NaN; };
  const sorted = arr => nums(arr).sort((a, b) => a - b);

  // MATLAB prctile (method "exact"): the i-th smallest of n values sits at 100*(i-0.5)/n,
  // straight lines in between, and the ends are flat.
  function prctile(arr, p) {
    const x = sorted(arr), n = x.length;
    if (!n) return NaN;
    const pos = (p / 100) * n + 0.5;                 // 1-based position
    if (pos <= 1) return x[0];
    if (pos >= n) return x[n - 1];
    const lo = Math.floor(pos), f = pos - lo;
    return x[lo - 1] + f * (x[lo] - x[lo - 1]);
  }
  const median = arr => prctile(arr, 50);

  // detectOutliers: values beyond 1.5 IQR from the quartiles. Needs at least 4 values.
  function iqrOutliers(arr, k) {
    k = k == null ? S.IQR_MULTIPLIER : k;
    const mask = arr.map(() => false), v = nums(arr);
    if (v.length < 4) return mask;
    const q1 = prctile(v, 25), q3 = prctile(v, 75), r = q3 - q1;
    const lo = q1 - k * r, hi = q3 + k * r;
    return arr.map(x => isNum(x) && (x < lo || x > hi));
  }

  // movmean(x, k, 'omitnan'): odd k is centered; even k leans back one (MATLAB's rule).
  // The window shrinks at the ends.
  function movmean(arr, k) {
    k = Math.max(1, Math.round(k));
    const back = k % 2 ? (k - 1) / 2 : k / 2, fwd = k % 2 ? (k - 1) / 2 : k / 2 - 1;
    return arr.map((_, i) => nanmean(arr.slice(Math.max(0, i - back), Math.min(arr.length, i + fwd + 1))));
  }

  // Least-squares slope of y against x (NaN y skipped), like the GUI's computeSlope.
  function slope(x, y) {
    const pts = x.map((xi, i) => [xi, y[i]]).filter(p => isNum(p[1]));
    if (pts.length < 2) return NaN;
    const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    let sxy = 0, sxx = 0;
    for (const [a, b] of pts) { sxy += (a - mx) * (b - my); sxx += (a - mx) * (a - mx); }
    return sxx ? sxy / sxx : NaN;
  }

  /* ---------- Special functions ---------- */
  const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(x) {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
    x -= 1;
    let a = LANCZOS[0];
    const t = x + 7.5;
    for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
  }
  // Regularized incomplete gamma P(a, x) and Q = 1 - P.
  function gammaP(a, x) {
    if (x <= 0) return 0;
    if (x < a + 1) {
      let ap = a, sum = 1 / a, del = sum;
      for (let n = 0; n < 500; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-16) break; }
      return sum * Math.exp(-x + a * Math.log(x) - lgamma(a));
    }
    return 1 - gammaQcf(a, x);
  }
  function gammaQ(a, x) { return x < a + 1 ? 1 - gammaP(a, x) : gammaQcf(a, x); }
  function gammaQcf(a, x) {
    const FPMIN = 1e-300;
    let b = x + 1 - a, c = 1 / FPMIN, d = 1 / b, h = d;
    for (let i = 1; i < 500; i++) {
      const an = -i * (i - a); b += 2;
      d = an * d + b; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = b + an / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < 1e-16) break;
    }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  // Standard normal CDF through erf(x / sqrt2) = P(1/2, x^2 / 2); the lower tail uses Q for accuracy.
  function normCdf(x) {
    if (Number.isNaN(x)) return NaN;
    const z = x * x / 2;
    return x >= 0 ? 0.5 + 0.5 * gammaP(0.5, z) : 0.5 * gammaQ(0.5, z);
  }
  // Regularized incomplete beta I_x(a, b) (continued fraction).
  function betainc(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function betacf(a, b, x) {
    const FPMIN = 1e-300, qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d; let h = d;
    for (let m = 1; m <= 1000; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < 1e-16) break;
    }
    return h;
  }
  // Student t: two-sided tail probability, CDF and inverse.
  const tTwoTail = (t, df) => betainc(df / (df + t * t), df / 2, 0.5);
  function tCdf(t, df) { const tail = 0.5 * tTwoTail(t, df); return t >= 0 ? 1 - tail : tail; }
  function tInv(p, df) {                              // bisection: slow but never wrong
    if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
    if (p < 0.5) return -tInv(1 - p, df);
    let lo = 0, hi = 1;
    while (tCdf(hi, df) < p) hi *= 2;
    for (let i = 0; i < 200 && hi - lo > 1e-14 * Math.max(1, hi); i++) { const mid = (lo + hi) / 2; if (tCdf(mid, df) < p) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  // F distribution upper tail P(F > f).
  const fSf = (f, d1, d2) => f <= 0 ? 1 : betainc(d2 / (d2 + d1 * f), d2 / 2, d1 / 2);

  /* Studentized range distribution (Tukey). Port of R's ptukey/qtukey
     (Copenhaver & Holland 1988), with nranges = 1. */
  const XLEG = [0.981560634246719250690549090149, 0.904117256370474856678465866119, 0.769902674194304687036893833213,
    0.587317954286617447296702418941, 0.367831498998180193752691536644, 0.125233408511468915472441369464];
  const ALEG = [0.047175336386511827194615961485, 0.106939325995318430960254718194, 0.160078328543346226334652529543,
    0.203167426723065921749064455810, 0.233492536538354808760849898925, 0.249147045813402785000562436043];
  function wprob(w, cc) {
    const nleg = 12, ihalf = 6, C1 = -30, C2 = -50, C3 = 60, bb = 8, wlar = 3, wincr1 = 2, wincr2 = 3, rr = 1;
    const qsqz = w * 0.5;
    if (qsqz >= bb) return 1;
    let prW = 2 * normCdf(qsqz) - 1;
    prW = prW >= Math.exp(C2 / cc) ? Math.pow(prW, cc) : 0;
    const wincr = w > wlar ? wincr1 : wincr2;
    let blb = qsqz;
    const binc = (bb - qsqz) / wincr;
    let bub = blb + binc, einsum = 0;
    const cc1 = cc - 1;
    for (let wi = 1; wi <= wincr; wi++) {
      let elsum = 0;
      const a = 0.5 * (bub + blb), b = 0.5 * (bub - blb);
      for (let jj = 1; jj <= nleg; jj++) {
        let j, xx;
        if (ihalf < jj) { j = nleg - jj + 1; xx = XLEG[j - 1]; } else { j = jj; xx = -XLEG[j - 1]; }
        const c = b * xx, ac = a + c, qexpo = ac * ac;
        if (qexpo > C3) break;
        const pplus = 2 * normCdf(ac), pminus = 2 * normCdf(ac - w);
        let rinsum = pplus * 0.5 - pminus * 0.5;
        if (rinsum >= Math.exp(C1 / cc1)) { rinsum = ALEG[j - 1] * Math.exp(-(0.5 * qexpo)) * Math.pow(rinsum, cc1); elsum += rinsum; }
      }
      elsum *= (2 * b * cc) / Math.sqrt(2 * Math.PI);
      einsum += elsum;
      blb = bub; bub += binc;
    }
    prW += einsum;
    if (prW <= Math.exp(C1 / rr)) return 0;
    prW = Math.pow(prW, rr);
    return prW >= 1 ? 1 : prW;
  }
  const XLEGQ = [0.989400934991649932596154173450, 0.944575023073232576077988415535, 0.865631202387831743880467897712,
    0.755404408355003033895101194847, 0.617876244402643748446671764049, 0.458016777657227386342419442984,
    0.281603550779258913230460501460, 0.950125098376374401853193354250e-1];
  const ALEGQ = [0.271524594117540948517805724560e-1, 0.622535239386478928628438369944e-1, 0.951585116824927848099251076022e-1,
    0.124628971255533872052476282192, 0.149595988816576732081501730547, 0.169156519395002538189312079030,
    0.182603415044923588866763667969, 0.189450610455068496285396723208];
  // P(Q <= q) for k means and df error degrees of freedom.
  function ptukey(q, k, df) {
    if (!(q > 0)) return 0;
    if (df < 2 || k < 2) return NaN;
    if (!Number.isFinite(q)) return 1;
    if (df > 25000) return wprob(q, k);
    const nlegq = 16, ihalfq = 8, eps1 = -30, eps2 = 1e-14;
    const f2 = df * 0.5;
    let f2lf = f2 * Math.log(df) - df * Math.LN2 - lgamma(f2);
    const f21 = f2 - 1, ff4 = df * 0.25;
    const ulen = df <= 100 ? 1 : df <= 800 ? 0.5 : df <= 5000 ? 0.25 : 0.125;
    f2lf += Math.log(ulen);
    let ans = 0, otsum = 0;
    for (let i = 1; i <= 50; i++) {
      otsum = 0;
      const twa1 = (2 * i - 1) * ulen;
      for (let jj = 1; jj <= nlegq; jj++) {
        let j, t1;
        if (ihalfq < jj) { j = jj - ihalfq - 1; t1 = f2lf + f21 * Math.log(twa1 + XLEGQ[j] * ulen) - (XLEGQ[j] * ulen + twa1) * ff4; }
        else { j = jj - 1; t1 = f2lf + f21 * Math.log(twa1 - XLEGQ[j] * ulen) + (XLEGQ[j] * ulen - twa1) * ff4; }
        if (t1 >= eps1) {
          const qsqz = ihalfq < jj ? q * Math.sqrt((XLEGQ[j] * ulen + twa1) * 0.5) : q * Math.sqrt((-(XLEGQ[j] * ulen) + twa1) * 0.5);
          otsum += wprob(qsqz, k) * ALEGQ[j] * Math.exp(t1);
        }
      }
      if (i * ulen >= 1 && otsum <= eps2) break;
      ans += otsum;
    }
    return ans > 1 ? 1 : ans;
  }
  function qtukey(p, k, df) {                          // secant search, started from Odeh & Evans
    const ps = 0.5 - 0.5 * p, yi = Math.sqrt(Math.log(1 / (ps * ps)));
    let t = yi + ((((yi * -0.453642210148e-4 - 0.204231210125) * yi - 0.342242088547) * yi - 1) * yi + 0.322232421088) /
      ((((yi * 0.38560700634e-2 + 0.103537752850) * yi + 0.531103462366) * yi + 0.588581570495) * yi + 0.993484626060e-1);
    if (df < 120) t += (t * t * t + t) / df / 4;
    let qq = 0.8832 - 0.2368 * t;
    if (df < 120) qq += -1.214 / df + 1.208 * t / df;
    let x0 = t * (qq * Math.log(k - 1) + 1.4142);
    let v0 = ptukey(x0, k, df) - p;
    let x1 = v0 > 0 ? Math.max(0, x0 - 1) : x0 + 1;
    let v1 = ptukey(x1, k, df) - p;
    for (let iter = 1; iter < 60; iter++) {
      let ans = x1 - (v1 * (x1 - x0)) / (v1 - v0);
      v0 = v1; x0 = x1;
      if (ans < 0) { ans = 0; v1 = -p; }
      v1 = ptukey(ans, k, df) - p;
      x1 = ans;
      if (Math.abs(x1 - x0) < 1e-9) return ans;
    }
    return x1;
  }

  /* ---------- Tests ---------- */
  function cohenLabel(d) { return d < 0.2 ? "negligible" : d < 0.5 ? "small" : d < 0.8 ? "medium" : "large"; }

  // ttest(x, y): paired, two-sided, alpha 0.05. Only pairs where both values exist are used.
  function pairedTTest(x, y, alpha) {
    alpha = alpha || 0.05;
    const pairs = x.map((xi, i) => [xi, y[i]]).filter(p => isNum(p[0]) && isNum(p[1]));
    const n = pairs.length;
    const X = pairs.map(p => p[0]), Y = pairs.map(p => p[1]), D = pairs.map(p => p[0] - p[1]);
    const out = { n, x: X, y: Y, diffs: D };
    if (n < 2) return Object.assign(out, { ok: false });
    const meanD = nanmean(D), sdD = nanstd(D), semD = sdD / Math.sqrt(n), df = n - 1;
    const t = meanD / semD;
    const p = sdD === 0 ? (meanD === 0 ? NaN : 0) : tTwoTail(t, df);
    const crit = tInv(1 - alpha / 2, df);
    let d = meanD / sdD;
    const dDefined = Number.isFinite(d);
    if (!dDefined) d = 0;
    return Object.assign(out, {
      ok: true, df, t, p, h: p < alpha, meanD, sdD, semD,
      ci: [meanD - crit * semD, meanD + crit * semD],
      meanX: nanmean(X), semX: sem(X), meanY: nanmean(Y), semY: sem(Y),
      d, dLabel: dDefined ? cohenLabel(Math.abs(d)) : "undefined",
    });
  }

  // anova1(values, groups): groups keep the order they first appear (as MATLAB does for text groups).
  function anova1(values, groups) {
    const map = new Map();
    values.forEach((v, i) => {
      const g = groups[i];
      if (!isNum(v) || g == null || g === "" || g === "NaN" || (typeof g === "number" && Number.isNaN(g))) return;
      const key = String(g);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(v);
    });
    const gs = [...map].map(([name, vals]) => ({ name, n: vals.length, mean: nanmean(vals), sd: nanstd(vals), sem: sem(vals), values: vals }));
    const N = gs.reduce((a, g) => a + g.n, 0), k = gs.length;
    const grand = gs.reduce((a, g) => a + g.mean * g.n, 0) / N;
    const ssb = gs.reduce((a, g) => a + g.n * (g.mean - grand) ** 2, 0);
    const ssw = gs.reduce((a, g) => a + g.values.reduce((s, v) => s + (v - g.mean) ** 2, 0), 0);
    const dfb = k - 1, dfw = N - k;
    const msb = ssb / dfb, msw = ssw / dfw, F = msb / msw;
    return { groups: gs, k, N, ssb, ssw, sst: ssb + ssw, dfb, dfw, msb, msw, F, p: dfw > 0 && dfb > 0 ? fSf(F, dfb, dfw) : NaN };
  }

  // multcompare(stats) with its default, Tukey-Kramer, alpha 0.05.
  // Rows: first group, second group, lower CI, difference, upper CI, p.
  function tukeyKramer(a, alpha) {
    alpha = alpha || 0.05;
    if (!(a.k >= 2 && a.dfw >= 2)) return [];
    const crit = qtukey(1 - alpha, a.k, a.dfw) / Math.SQRT2;
    const rows = [];
    for (let i = 0; i < a.k; i++) for (let j = i + 1; j < a.k; j++) {
      const gi = a.groups[i], gj = a.groups[j];
      const est = gi.mean - gj.mean, se = Math.sqrt(a.msw * (1 / gi.n + 1 / gj.n));
      rows.push({ i, j, a: gi.name, b: gj.name, est, lower: est - crit * se, upper: est + crit * se,
        p: 1 - ptukey(Math.SQRT2 * Math.abs(est) / se, a.k, a.dfw) });
    }
    return rows;
  }

  // What MATLAB's boxplot draws: quartiles from prctile, whiskers to the last value inside 1.5 IQR, "+" beyond.
  function boxStats(arr) {
    const v = sorted(arr);
    if (!v.length) return null;
    const q1 = prctile(v, 25), med = prctile(v, 50), q3 = prctile(v, 75), r = q3 - q1;
    const loFence = q1 - 1.5 * r, hiFence = q3 + 1.5 * r;
    const inside = v.filter(x => x >= loFence && x <= hiFence);
    return { n: v.length, q1, med, q3, lo: inside.length ? inside[0] : q1, hi: inside.length ? inside[inside.length - 1] : q3,
      outliers: v.filter(x => x < loFence || x > hiFence), min: v[0], max: v[v.length - 1] };
  }

  /* ---------- griddata(x, y, z, XI, YI, 'linear') ----------
     Delaunay triangles over the measured points, straight-plane interpolation inside each,
     NaN outside the points' outline. Repeated (x, y) points are averaged like MATLAB does.
     (The GUI asked for 'natural' first; on the measured points both agree.) */
  function griddataLinear(xs, ys, zs, xi, yi) {
    const merged = new Map();
    xs.forEach((x, i) => {
      if (!isNum(x) || !isNum(ys[i]) || !isNum(zs[i])) return;
      const key = x + "," + ys[i];
      const m = merged.get(key) || { x, y: ys[i], sum: 0, n: 0 };
      m.sum += zs[i]; m.n++; merged.set(key, m);
    });
    const pts = [...merged.values()].map(m => ({ x: m.x, y: m.y, z: m.sum / m.n }));
    const grid = yi.map(() => xi.map(() => NaN));
    if (pts.length < 3) return { grid, points: pts, triangles: [] };
    const minX = Math.min(...pts.map(p => p.x)), maxX = Math.max(...pts.map(p => p.x));
    const minY = Math.min(...pts.map(p => p.y)), maxY = Math.max(...pts.map(p => p.y));
    const sx = maxX - minX || 1, sy = maxY - minY || 1;
    const P = pts.map(p => ({ x: (p.x - minX) / sx, y: (p.y - minY) / sy }));
    const tris = delaunay(P);
    yi.forEach((y, r) => xi.forEach((x, c) => {
      const qx = (x - minX) / sx, qy = (y - minY) / sy;
      for (const [a, b, d] of tris) {
        const A = P[a], B = P[b], D = P[d];
        const det = (B.y - D.y) * (A.x - D.x) + (D.x - B.x) * (A.y - D.y);
        if (Math.abs(det) < 1e-14) continue;
        const l1 = ((B.y - D.y) * (qx - D.x) + (D.x - B.x) * (qy - D.y)) / det;
        const l2 = ((D.y - A.y) * (qx - D.x) + (A.x - D.x) * (qy - D.y)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) { grid[r][c] = l1 * pts[a].z + l2 * pts[b].z + l3 * pts[d].z; break; }
      }
    }));
    return { grid, points: pts, triangles: tris };
  }
  // Bowyer-Watson Delaunay triangulation of points in the unit square.
  function delaunay(P) {
    const n = P.length;
    const pts = P.concat([{ x: -50, y: -50 }, { x: 100, y: -50 }, { x: -50, y: 100 }]);
    let tris = [mkTri(n, n + 1, n + 2)];
    function mkTri(a, b, c) {
      const A = pts[a], B = pts[b], C = pts[c];
      const d = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
      const ux = ((A.x ** 2 + A.y ** 2) * (B.y - C.y) + (B.x ** 2 + B.y ** 2) * (C.y - A.y) + (C.x ** 2 + C.y ** 2) * (A.y - B.y)) / d;
      const uy = ((A.x ** 2 + A.y ** 2) * (C.x - B.x) + (B.x ** 2 + B.y ** 2) * (A.x - C.x) + (C.x ** 2 + C.y ** 2) * (B.x - A.x)) / d;
      return { v: [a, b, c], cx: ux, cy: uy, r2: (A.x - ux) ** 2 + (A.y - uy) ** 2 };
    }
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const bad = [], keep = [];
      for (const t of tris) ((p.x - t.cx) ** 2 + (p.y - t.cy) ** 2 < t.r2 - 1e-12 ? bad : keep).push(t);
      const edges = new Map();
      for (const t of bad) for (const [a, b] of [[t.v[0], t.v[1]], [t.v[1], t.v[2]], [t.v[2], t.v[0]]]) {
        const key = a < b ? a + "," + b : b + "," + a;
        edges.set(key, edges.has(key) ? null : [a, b]);
      }
      tris = keep;
      for (const e of edges.values()) if (e) tris.push(mkTri(e[0], e[1], i));
    }
    return tris.filter(t => t.v.every(v => v < n)).map(t => t.v);
  }

  S.stats = { isNum, nanmean, nanstd, nanmin, nanmax, sem, median, prctile, iqrOutliers, movmean, slope,
    lgamma, normCdf, betainc, tCdf, tInv, fSf, ptukey, qtukey, pairedTTest, anova1, tukeyKramer, cohenLabel,
    boxStats, griddataLinear, delaunay };
})(window.SoLo = window.SoLo || {});
