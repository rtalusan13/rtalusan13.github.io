// =========================================================
// Starts the app: page routing (#/dashboard, #/sessions, ...), the filter bar,
// the status bar, drag-and-drop anywhere, and restoring last visit's results.
// Loaded last. Add ?demo to the address to open with the demo data loaded.
// =========================================================
(function (S) {
  "use strict";
  const { state, fmt } = S;
  const ROUTES = { dashboard: "Dashboard", sessions: "Sessions", trends: "Trends", manifold: "3D Manifold", stats: "Statistics", replay: "Trial Replay", data: "Data & export", report: "Report", about: "About" };
  const NO_FILTERS = new Set(["replay", "data", "about"]);
  let current = null;
  const dirty = new Set(Object.keys(ROUTES));

  /* ---------- Routing ---------- */
  function routeName() { const m = /^#\/([a-z]+)/.exec(location.hash); return m && ROUTES[m[1]] ? m[1] : "dashboard"; }
  function show(focus) {
    const r = routeName();
    if (current && current !== r && S.views[current] && S.views[current].leave) S.views[current].leave();
    const changed = current !== r;
    current = r;
    document.querySelectorAll(".view").forEach(v => { v.hidden = v.dataset.view !== r; });
    document.querySelectorAll(".nav a").forEach(a => { if (a.dataset.route === r) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.getElementById("filters").hidden = NO_FILTERS.has(r);
    document.title = ROUTES[r] + " · SoLoGUI";
    if (changed || dirty.has(r)) render(r);
    if (focus && changed) { const h = document.getElementById("h-" + r); if (h) h.focus({ preventScroll: false }); window.scrollTo(0, 0); }
  }
  function render(r) {
    const v = S.views[r], sec = document.getElementById("view-" + r);
    if (!v || !sec) return;
    if (!v.mounted) { v.mount(sec); v.mounted = true; }
    try { v.render(); } catch (e) { console.error(e); sec.textContent = "Something went wrong drawing this view: " + e.message; }
    dirty.delete(r);
  }
  function refresh() { Object.keys(ROUTES).forEach(r => dirty.add(r)); if (current) render(current); }

  /* ---------- Filter bar ---------- */
  const $ = id => document.getElementById(id);
  function fillFilters() {
    const o = S.options(), f = state.filters;
    const fill = (sel, values, value, fmtv) => {
      sel.textContent = "";
      sel.append(S.el("option", { value: "All" }, "All"));
      for (const v of values) sel.append(S.el("option", { value: String(v) }, fmtv ? fmtv(v) : String(v)));
      sel.value = values.map(String).includes(String(value)) ? String(value) : "All";
    };
    fill($("f-animal"), o.ids, f.animal);
    fill($("f-angle"), o.angles, f.angle, v => v + "°");
    fill($("f-power"), o.powers, f.power, v => v + " mW");
    $("f-from").value = f.from; $("f-to").value = f.to;
    $("f-outliers").checked = f.outliers; $("f-included").checked = f.includedOnly;
    const dis = !state.rows.length;
    $("filters").querySelectorAll("select, input, button:not(#f-toggle)").forEach(n => { n.disabled = dis; });
  }
  function summary() {
    const s = $("f-summary");
    if (!state.rows.length) { s.textContent = ""; return; }
    const hidden = state.listed.length - state.view.length;
    s.textContent = "Showing " + fmt.int(state.view.length) + " of " + fmt.plural(state.rows.length, "session") +
      (hidden ? " · " + fmt.int(hidden) + " excluded hidden" : "") +
      (state.filters.outliers ? " · " + fmt.plural(state.outlier.size, "outlier") : "");
  }
  function wireFilters() {
    const f = state.filters;
    const set = (k, v) => { f[k] = v; S.applyFilters(); S.status("Filter applied: " + fmt.plural(state.view.length, "record") + " visible."); };
    $("f-animal").addEventListener("change", e => set("animal", e.target.value));
    $("f-angle").addEventListener("change", e => set("angle", e.target.value));
    $("f-power").addEventListener("change", e => set("power", e.target.value));
    $("f-from").addEventListener("change", e => set("from", e.target.value));
    $("f-to").addEventListener("change", e => set("to", e.target.value));
    $("f-outliers").addEventListener("change", e => set("outliers", e.target.checked));
    $("f-included").addEventListener("change", e => set("includedOnly", e.target.checked));
    $("f-toggle").addEventListener("click", e => {
      const open = $("filters").classList.toggle("open");
      e.currentTarget.setAttribute("aria-expanded", String(open));
    });
    $("f-clear").addEventListener("click", () => {
      Object.assign(f, { animal: "All", angle: "All", power: "All", from: "", to: "", outliers: true, includedOnly: true });
      fillFilters(); S.applyFilters();
      S.status("Filters cleared. Showing all " + fmt.plural(state.view.length, "record") + ".");
    });
  }
  function sourceLine() {
    const s = state.source, el = $("status-source");
    el.textContent = s ? s.label + " · " + fmt.plural(state.rows.length, "session") + " · updated " + fmt.when(s.updated) : "";
  }

  /* ---------- Drag and drop anywhere ---------- */
  function wireDrop() {
    const overlay = $("drop-overlay");
    let depth = 0;
    const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
    window.addEventListener("dragenter", e => { if (!hasFiles(e)) return; depth++; overlay.hidden = false; });
    window.addEventListener("dragleave", e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) overlay.hidden = true; });
    window.addEventListener("dragover", e => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener("drop", async e => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth = 0; overlay.hidden = true;
      const files = await S.filesFromDrop(e.dataTransfer);
      S.importFiles(files);
    });
  }

  /* ---------- Start ---------- */
  S.on("filtered", () => { summary(); refresh(); });
  S.on("data", () => {
    fillFilters(); summary(); sourceLine();
    // Opened with ?demo, then loaded real data: take ?demo out so a reload brings back that data, not the demo.
    if (state.source && state.source.kind !== "demo" && /[?&]demo\b/.test(location.search)) {
      try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* file:// in some browsers */ }
    }
  });

  function start() {
    try { state.keep = localStorage.getItem("sologui:v1:keep") !== "0"; } catch (e) { state.keep = true; }
    wireFilters(); wireDrop();
    $("skip").addEventListener("click", e => { e.preventDefault(); const h = document.querySelector(".view:not([hidden]) h1"); (h || $("main")).focus(); });
    window.addEventListener("hashchange", () => show(true));
    if (window.matchMedia) {
      const mq = matchMedia("(prefers-color-scheme: dark)");
      (mq.addEventListener ? mq.addEventListener.bind(mq, "change") : mq.addListener.bind(mq))(() => refresh());   // canvases read colors when drawn
    }

    const wantDemo = /[?&]demo\b/.test(location.search);
    if (wantDemo) S.loadDemo();
    else if (S.restoreSnapshot()) {
      S.emit("data");
      S.status("Loaded: " + state.source.label + " | " + fmt.when(state.source.updated) + " | " + fmt.plural(state.rows.length, "record"));
      S.notify({ kind: "info", title: "Welcome back", text: "Your last results table (" + fmt.plural(state.rows.length, "session") + ") was restored from this browser. Raw files aren't kept, so load them again to replay." });
    } else {
      S.emit("data");
      S.status("No data loaded. Load files on the Data page or try the demo.");
    }
    show(false);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window.SoLo = window.SoLo || {});
