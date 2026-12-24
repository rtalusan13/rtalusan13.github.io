// =========================================================
// SOUND: tiny synthesized effects (no audio files to download).
// play("chip" | "check" | "fold" | "raise" | "allin" | "win" | "deal" | "tap" | "nope")
// Muting is remembered. Sounds only start after the first tap (browser rule).
// =========================================================
(function (S) {
  "use strict";
  const KEY = "shove:v1:muted";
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

  function tone(c, { f = 440, to = 0, type = "triangle", dur = 0.1, vol = 0.08, at = 0 }) {
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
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
    tap: c => tone(c, { f: 720, type: "triangle", dur: 0.05, vol: 0.04 }),
    chip: c => { noise(c, { dur: 0.035, vol: 0.22, freq: 3800, q: 3 }); noise(c, { dur: 0.03, vol: 0.16, freq: 5200, q: 3, at: 0.055 }); },
    check: c => { tone(c, { f: 170, type: "sine", dur: 0.08, vol: 0.25 }); tone(c, { f: 170, type: "sine", dur: 0.08, vol: 0.25, at: 0.12 }); },
    fold: c => noise(c, { dur: 0.22, vol: 0.12, freq: 1800, sweep: 300, q: 0.8 }),
    raise: c => { tone(c, { f: 330, to: 660, type: "square", dur: 0.14, vol: 0.035 }); noise(c, { dur: 0.035, vol: 0.18, freq: 4200, q: 3, at: 0.1 }); },
    allin: c => {
      tone(c, { f: 110, to: 55, type: "sawtooth", dur: 0.45, vol: 0.06 });
      [392, 494, 587].forEach((f, i) => tone(c, { f, type: "square", dur: 0.35, vol: 0.025, at: 0.02 * i }));
      noise(c, { dur: 0.3, vol: 0.15, freq: 900, sweep: 4000, q: 0.6 });
    },
    win: c => [523, 659, 784, 1046].forEach((f, i) => tone(c, { f, type: "triangle", dur: 0.22, vol: 0.06, at: i * 0.09 })),
    deal: c => { noise(c, { dur: 0.08, vol: 0.12, freq: 2500, sweep: 6000, q: 1 }); noise(c, { dur: 0.08, vol: 0.1, freq: 2500, sweep: 6000, q: 1, at: 0.09 }); },
    nope: c => tone(c, { f: 220, to: 160, type: "square", dur: 0.16, vol: 0.04 }),
  };

  function play(name) {
    if (muted || !FX[name]) return;
    try { const c = ac(); if (c) FX[name](c); } catch (_) { /* audio unavailable */ }
  }
  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (_) { /* ignore */ }
  }

  S.sound = { play, setMuted, isMuted: () => muted };
})(window.Shove = window.Shove || {});
