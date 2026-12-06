// =========================================================
// Demo data: made-up sessions so visitors can try the app without lab files.
// Builds raw LabVIEW-style rows (same 13 columns, same trial structure as
// SoLoGUI_TestSuite.m's synthetic sessions), then the normal engine analyzes them.
// Nothing here is a real measurement; the app labels it "synthetic" everywhere.
// Seeded, so the demo looks the same on every visit.
// =========================================================
(function (S) {
  "use strict";

  // Small seeded random number generator (mulberry32) and a normal draw.
  function rng(seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.normal = () => { let u = 0; while (u === 0) u = next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next()); };
    next.shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    return next;
  }

  /* One session of raw rows.
     p = { nLaser, nNonLaser, reward: {laser, nonLaser}, omission: {laser, nonLaser},
           latency: {laser, nonLaser} (seconds), itiLicks } */
  function simulateSession(p, rand) {
    const NC = 13, rows = [];
    const row = () => new Array(NC).fill(0);
    const types = [];
    for (let i = 0; i < p.nLaser; i++) types.push(rand() < 0.5 ? 3 : 4);
    for (let i = 0; i < p.nNonLaser; i++) types.push(rand() < 0.5 ? 1 : 2);
    rand.shuffle(types);

    let t = 1 + rand(), trial = 0;
    for (const type of types) {
      const laser = type >= 3, key = laser ? "laser" : "nonLaser";
      const left = type === 1 || type === 3;                  // assumed: 1 and 3 play on the left
      trial++;
      t += 2.0 + rand() * 0.5;
      const onset = t;
      const r0 = row(); r0[0] = t; r0[6] = 1; r0[7] = trial; r0[8] = type; rows.push(r0);

      const u = rand();
      if (u < p.omission[key]) {
        // No lick in time: the next row is the inter-trial flag, after the 2.775 s window.
        t = onset + 3.0 + rand() * 0.6;
        const r = row(); r[0] = t; r[7] = trial; r[8] = type; r[9] = 1; rows.push(r);
      } else {
        const lat = Math.min(Math.max(p.latency[key] * Math.exp(0.3 * rand.normal()), 0.08), 2.6);
        t = onset + lat;
        const r = row(); r[0] = t; r[7] = trial; r[8] = type;
        if (rand() < p.reward[key]) {                         // correct side: lick, water, reward
          r[left ? 1 : 2] = 1; r[left ? 3 : 4] = 1; r[5] = 1;
        } else {                                               // wrong side: lick and a mistake flag
          r[left ? 2 : 1] = 1; r[left ? 12 : 11] = 1;
        }
        rows.push(r);
      }
      // A few licks between trials. They come after the response row, so the counts don't change.
      for (let k = 0; k < p.itiLicks; k++) {
        if (rand() < 0.35) {
          t += 0.2 + rand() * 0.6;
          const r = row(); r[0] = t; r[7] = trial; r[9] = 1; r[rand() < 0.5 ? 1 : 2] = 1; rows.push(r);
        }
      }
    }
    const cols = [];
    for (let k = 0; k < NC; k++) cols.push(Float64Array.from(rows, r => r[k]));
    return { nRows: rows.length, nCols: NC, cols, headerLines: 0 };
  }

  // Rows -> the tab-separated text LabVIEW writes (for the example files).
  function toText(raw) {
    const out = [];
    for (let i = 0; i < raw.nRows; i++) {
      const line = [];
      for (let k = 0; k < raw.nCols; k++) {
        const v = raw.cols[k][i];
        line.push(k === 0 ? v.toFixed(6) : String(v));
      }
      out.push(line.join("\t"));
    }
    return out.join("\n") + "\n";
  }

  const ANIMALS = ["SIM1", "SIM2", "SIM3", "SIM4"];
  const ANGLES = [30, 60, 90];
  const POWERS = [3, 5, 10];

  /* The demo set: 4 animals x 12 sessions. Accuracy improves with practice;
     the laser lowers accuracy more at higher power and wider angles. */
  function makeDemo(seed) {
    const rand = rng(seed || 20260105);
    const sessions = [];
    ANIMALS.forEach((ID, a) => {
      const skill = 0.08 * (rand() - 0.5);
      let day = new Date(2026, 0, 5 + a);
      const combos = [];
      ANGLES.forEach(angle => POWERS.forEach(power => combos.push([angle, power])));
      rand.shuffle(combos);
      for (let s = 0; s < 12; s++) {
        const [Angle, Power] = combos[s % combos.length];
        const learn = 1 - Math.exp(-s / 4);
        const base = Math.min(0.62 + 0.26 * learn + skill, 0.97);
        const hit = (Power / 10) * (Angle / 90) * 0.32;
        const p = {
          nLaser: 120, nNonLaser: 120, itiLicks: 2,
          reward: { laser: Math.max(base - hit, 0.35), nonLaser: base },
          omission: { laser: 0.03 + 0.004 * Power + 0.04 * (1 - learn), nonLaser: 0.02 + 0.04 * (1 - learn) },
          latency: { laser: 0.34 - 0.08 * learn + 0.012 * Power, nonLaser: 0.33 - 0.08 * learn },
        };
        const raw = simulateSession(p, rand);
        const pad = n => String(n).padStart(2, "0");
        const hh = 9 + Math.floor(rand() * 7), mm = Math.floor(rand() * 60), ss = Math.floor(rand() * 60);
        const name = pad(day.getMonth() + 1) + pad(day.getDate()) + day.getFullYear() + "-" + pad(hh) + pad(mm) + pad(ss) + "-" + ID;
        sessions.push({ name, raw, Angle, Power });
        day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + (rand() < 0.75 ? 1 : 3));
        if (day.getDay() === 6) day.setDate(day.getDate() + 2);
        if (day.getDay() === 0) day.setDate(day.getDate() + 1);
      }
    });
    return sessions;
  }

  Object.assign(S, { makeDemo, simulateSession, rawToText: toText, seededRandom: rng });
})(window.SoLo = window.SoLo || {});
