// =========================================================
// Trial Replay (Tab 6): play back one raw session's events over time.
// Licks, water, rewards and trial starts each get a lane; the playhead moves
// through the file at the GUI's pace (about 500 steps, 0.05 s each at 1×).
// The counts table under the picture says the same thing in words.
// Raw files are kept in memory for this visit only.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  let sec;
  const opt = { name: null, speed: 1 };
  const P = { raw: null, idx: 0, playing: false, raf: 0, last: 0, acc: 0, draw: null, sync: null, ro: null };

  function stop() { P.playing = false; cancelAnimationFrame(P.raf); P.raf = 0; if (P.sync) P.sync(); }

  function openFile(file) {
    S.readText(file).then(text => {
      try {
        const raw = S.parseRaw(text);
        state.raws.set(file.name, raw);
        opt.name = file.name;
        render();
        S.status("Replay loaded: " + file.name + " | " + fmt.plural(raw.nRows, "row"));
      } catch (e) { S.notify({ kind: "error", title: "Couldn't read " + file.name, text: e.message }); }
    });
  }

  function render() {
    stop();
    sec.textContent = "";
    if (S.replayRequest && state.raws.has(S.replayRequest)) { opt.name = S.replayRequest; S.replayRequest = null; }
    const names = [...state.raws.keys()];
    if (!state.raws.has(opt.name)) opt.name = names[0] || null;
    const picker = el("input", { type: "file", class: "sr-only", id: "rp-file", tabindex: "-1", "aria-label": "Open a raw LabVIEW file", onchange: e => { if (e.target.files[0]) openFile(e.target.files[0]); } });
    const openBtn = el("button", { class: "btn btn-quiet", type: "button", onclick: () => picker.click() }, "Open a raw file…");
    sec.append(ui.head("replay", "Trial Replay", "Watch one session's events unfold: licks, water, rewards and trial starts.",
      names.length ? ui.select("rp-name", "Session file", names, opt.name, v => { opt.name = v; render(); }) : null, openBtn), picker);
    if (!opt.name) {
      sec.append(el("div", { class: "panel empty" }, el("h2", {}, "No raw session to replay"),
        el("p", {}, "Open one raw LabVIEW file (no extension, tab-separated) to replay it. Files loaded on the Data page this visit are listed here too. Results spreadsheets don't contain the raw events."),
        el("div", { class: "actions" }, el("button", { class: "btn", type: "button", onclick: () => picker.click() }, "Open a raw file…"), el("button", { class: "btn btn-quiet", type: "button", onclick: () => { S.loadDemo(); } }, "Use the demo sessions"))));
      return;
    }

    const raw = P.raw = state.raws.get(opt.name);
    const n = raw.nRows, ts = raw.cols[S.COLUMNS.timestamp - 1];
    const step = Math.max(1, Math.round(n / S.REPLAY.frames));
    // Time range from the finite timestamps (a damaged row must not blank the picture).
    let t0 = Infinity, t1 = -Infinity;
    for (let r = 0; r < n; r++) if (Number.isFinite(ts[r])) { if (ts[r] < t0) t0 = ts[r]; if (ts[r] > t1) t1 = ts[r]; }
    if (!Number.isFinite(t0)) { t0 = 0; t1 = 1; }
    if (t1 <= t0) t1 = t0 + 1;
    const lanes = S.CHANNELS.map((c, i) => {
      const col = raw.cols[c.col - 1] || new Float64Array(n);
      const rows = []; for (let r = 0; r < n; r++) if (col[r] === 1) rows.push(r);
      return { label: c.label, rows, cls: "--cat" + (i + 1) };
    });
    const countUpTo = (rows, r) => { let lo = 0, hi = rows.length; while (lo < hi) { const m = (lo + hi) >> 1; if (rows[m] <= r) lo = m + 1; else hi = m; } return lo; };
    P.idx = Math.min(P.idx, n - 1);
    if (P.name !== opt.name) { P.idx = 0; P.name = opt.name; }

    const playBtn = el("button", { class: "btn", type: "button", "aria-pressed": "false" });
    const stopBtn = el("button", { class: "btn btn-quiet", type: "button" }, "Back to start");
    const speed = ui.select("rp-speed", "Speed", S.REPLAY.speeds.map(s => [s, s + "×"]), opt.speed, v => { opt.speed = +v; });
    const scrub = el("input", { type: "range", id: "rp-scrub", min: 0, max: n - 1, step: 1, value: P.idx, "aria-label": "Position in the session (row)", style: "width:100%" });
    const info = el("p", { class: "note", "aria-live": "off" });
    const canvas = el("canvas", { role: "img" });
    const wrap = el("div", { class: "canvas-wrap" }, canvas);
    const counts = el("tbody");
    const m = S.analyze(raw);
    sec.append(el("div", { class: "panel" },
      el("div", { class: "toolbar", style: "margin-bottom:10px" }, playBtn, stopBtn, speed,
        el("div", { class: "field", style: "flex:1;min-width:220px" }, el("label", { for: "rp-scrub" }, "Position"), scrub)),
      wrap, info),
      el("div", { class: "grid-2", style: "margin-top:14px" },
        el("div", { class: "panel" }, el("h2", {}, "Events so far"), el("table", { class: "data-table", style: "margin-top:8px" },
          el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Channel"), el("th", { scope: "col" }, "Up to playhead"), el("th", { scope: "col" }, "Whole session"))), counts)),
        el("div", { class: "panel" }, el("h2", {}, "This session (whole file)"),
          el("dl", { class: "kv", style: "margin-top:8px" },
            el("dt", {}, "File"), el("dd", {}, opt.name),
            el("dt", {}, "Rows, duration"), el("dd", {}, fmt.int(n) + " rows, " + fmt.num(t1 - t0, 1) + " s"),
            el("dt", {}, "Trials"), el("dd", {}, fmt.int(m.LaserTrials) + " laser, " + fmt.int(m.NonLaserTrials) + " non-laser"),
            el("dt", {}, "Accuracy"), el("dd", {}, fmt.pct(m.AccuracyLaser) + " laser, " + fmt.pct(m.AccuracyNonLaser) + " non-laser"),
            el("dt", {}, "Omissions"), el("dd", {}, fmt.pct(m.oLaserPercent) + " laser, " + fmt.pct(m.oNonLaserPercent) + " non-laser"),
            el("dt", {}, "Latency"), el("dd", {}, fmt.sec(m.LatencyLaser) + " laser, " + fmt.sec(m.LatencyNonLaser) + " non-laser")))));

    let W = 0, H = 0;
    const setup = () => {
      const dpr = window.devicePixelRatio || 1;
      W = Math.max(300, wrap.clientWidth); H = 300;
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + "px";
      canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    P.draw = () => {
      const ctx = canvas.getContext("2d"), css = getComputedStyle(sec);
      const v = name => css.getPropertyValue(name).trim();
      const ml = Math.min(120, W * 0.26), mr = 16, mt = 12, mb = 44, PW = W - ml - mr, lane = (H - mt - mb) / lanes.length;
      const x = t => ml + ((t - t0) / (t1 - t0)) * PW;
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = v("--surface"); ctx.fillRect(0, 0, W, H);
      ctx.font = "12px " + getComputedStyle(document.body).fontFamily;
      lanes.forEach((L, i) => {
        const y = mt + i * lane;
        ctx.strokeStyle = v("--grid"); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(ml, Math.round(y + lane) + 0.5); ctx.lineTo(ml + PW, Math.round(y + lane) + 0.5); ctx.stroke();
        ctx.fillStyle = v("--ink-2"); ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(L.label, ml - 10, y + lane / 2);
        ctx.fillStyle = v(L.cls);
        const k = countUpTo(L.rows, P.idx), h = lane * 0.56;
        for (let j = 0; j < k; j++) { const r = L.rows[j]; if (Number.isFinite(ts[r])) ctx.fillRect(Math.round(x(ts[r])) - 1, y + (lane - h) / 2, 2, h); }
      });
      ctx.strokeStyle = v("--axis"); ctx.beginPath(); ctx.moveTo(ml, H - mb + 0.5); ctx.lineTo(ml + PW, H - mb + 0.5); ctx.stroke();
      ctx.fillStyle = v("--ink-2"); ctx.textAlign = "center"; ctx.textBaseline = "top";
      for (const t of S.charts.linearTicks(t0, t1, Math.max(2, Math.floor(PW / 80))).ticks) if (t >= t0 && t <= t1) ctx.fillText(fmt.num(t, t1 - t0 < 20 ? 1 : 0), x(t), H - mb + 7);
      ctx.fillText("Time (s)", ml + PW / 2, H - 16);
      const px = Math.round(x(Number.isFinite(ts[P.idx]) ? ts[P.idx] : t0)) + 0.5;
      ctx.strokeStyle = v("--ink"); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px, mt); ctx.lineTo(px, H - mb); ctx.stroke();
      ctx.fillStyle = v("--ink"); ctx.beginPath(); ctx.moveTo(px - 5, mt - 2); ctx.lineTo(px + 5, mt - 2); ctx.lineTo(px, mt + 5); ctx.fill();
    };
    P.sync = () => {
      scrub.value = P.idx;
      playBtn.textContent = P.playing ? "Pause" : P.idx >= n - 1 ? "Play again" : "Play";
      playBtn.setAttribute("aria-pressed", String(P.playing));
      const t = (Number.isFinite(ts[P.idx]) ? ts[P.idx] : t0) - t0;
      info.textContent = "Row " + fmt.int(P.idx + 1) + " of " + fmt.int(n) + " · " + fmt.num(t, 1) + " s into the session";
      counts.textContent = "";
      lanes.forEach(L => counts.append(el("tr", {}, el("th", { scope: "row" }, el("span", { class: "key key-rect", style: "--c: var(" + L.cls + ");margin-right:7px", "aria-hidden": "true" }), L.label), el("td", {}, fmt.int(countUpTo(L.rows, P.idx))), el("td", {}, fmt.int(L.rows.length)))));
      canvas.setAttribute("aria-label", "Event timeline for " + opt.name + ", playhead at " + fmt.num(t, 1) + " seconds (row " + (P.idx + 1) + " of " + n + "). Event counts are in the table below.");
      P.draw();
    };
    const frame = now => {
      if (!P.playing) return;
      const interval = S.REPLAY.frameSeconds / opt.speed * 1000;
      P.acc += now - P.last; P.last = now;
      const steps = Math.floor(P.acc / interval);
      if (steps > 0) {
        P.acc -= steps * interval;
        P.idx = Math.min(n - 1, P.idx + steps * step);
        if (P.idx >= n - 1) { P.playing = false; P.sync(); return; }
        P.sync();
      }
      P.raf = requestAnimationFrame(frame);
    };
    playBtn.addEventListener("click", () => {
      if (P.playing) return stop();
      if (P.idx >= n - 1) P.idx = 0;
      P.playing = true; P.last = performance.now(); P.acc = 0; P.sync(); P.raf = requestAnimationFrame(frame);
    });
    stopBtn.addEventListener("click", () => { stop(); P.idx = 0; P.sync(); });
    scrub.addEventListener("input", () => { P.idx = +scrub.value; P.sync(); });
    setup(); P.sync();
    if (P.ro) P.ro.disconnect();
    if (typeof ResizeObserver !== "undefined") {
      let w = wrap.clientWidth;
      P.ro = new ResizeObserver(() => { if (wrap.clientWidth > 0 && Math.abs(wrap.clientWidth - w) > 4 && canvas.isConnected) { w = wrap.clientWidth; setup(); P.draw(); } });
      P.ro.observe(wrap);
    }
  }

  S.views = S.views || {};
  S.views.replay = { mount: s => { sec = s; }, render, leave: stop, opt, P };
})(window.SoLo = window.SoLo || {});
