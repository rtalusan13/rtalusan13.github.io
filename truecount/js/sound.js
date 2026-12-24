// =========================================================
// SOUND: small synthesized effects, no audio files.
// play("deal" | "flip" | "chip" | "tap" | "win" | "lose" | "bj" | "nope" | "shuffle" | "good")
// Muting is remembered. Sounds only start after the first tap (browser rule).
// =========================================================
(function (T) {
  "use strict";
  const KEY = "truecount:v1:muted";
  let ctx = null;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === "1"; } catch (_) { /* storage blocked */ }

  function ac() {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ctx = new A();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(c, { f = 440, to = 0, type = "sine", dur = 0.1, vol = 0.06, at = 0 }) {
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(c, { dur = 0.05, vol = 0.1, freq = 3000, q = 1, at = 0, sweep = 0 }) {
    const t = c.currentTime + at;
    const len = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf;
    f.type = "bandpass"; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start(t);
  }

  const FX = {
    tap: c => tone(c, { f: 1320, type: "sine", dur: 0.035, vol: 0.03 }),
    deal: c => { noise(c, { dur: 0.07, vol: 0.1, freq: 2400, sweep: 7000, q: 0.9 }); tone(c, { f: 1900, to: 2600, type: "sine", dur: 0.05, vol: 0.012 }); },
    flip: c => noise(c, { dur: 0.04, vol: 0.12, freq: 4200, q: 2 }),
    chip: c => { noise(c, { dur: 0.03, vol: 0.18, freq: 4000, q: 3 }); noise(c, { dur: 0.03, vol: 0.12, freq: 5400, q: 3, at: 0.05 }); },
    shuffle: c => { for (let i = 0; i < 14; i++) noise(c, { dur: 0.025, vol: 0.08, freq: 3200 + i * 90, q: 1.5, at: i * 0.028 }); },
    win: c => [660, 880, 1320].forEach((f, i) => tone(c, { f, type: "triangle", dur: 0.16, vol: 0.045, at: i * 0.07 })),
    bj: c => [523, 784, 1046, 1568].forEach((f, i) => tone(c, { f, type: "triangle", dur: 0.22, vol: 0.05, at: i * 0.07 })),
    lose: c => tone(c, { f: 260, to: 140, type: "sawtooth", dur: 0.22, vol: 0.025 }),
    good: c => { tone(c, { f: 990, type: "sine", dur: 0.08, vol: 0.04 }); tone(c, { f: 1480, type: "sine", dur: 0.12, vol: 0.04, at: 0.07 }); },
    nope: c => tone(c, { f: 200, to: 150, type: "square", dur: 0.14, vol: 0.03 }),
  };

  function play(name) {
    if (muted || !FX[name]) return;
    try { const c = ac(); if (c) FX[name](c); } catch (_) { /* audio unavailable */ }
  }
  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (_) { /* ignore */ }
  }

  T.sound = { play, setMuted, isMuted: () => muted };
})(window.TC = window.TC || {});
