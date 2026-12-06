// =========================================================
// About: what SoLoGUI is, who made it, how the web version maps to the
// MATLAB files, and where it behaves differently on purpose.
// =========================================================
(function (S) {
  "use strict";
  const { el, ui, BRAND } = S;
  let sec;

  function render() {
    sec.textContent = "";
    const year = new Date().getFullYear();
    sec.append(ui.head("about", "About SoLoGUI", null),
      el("div", { class: "grid-2" },
        el("div", { class: "panel prose" },
          el("h2", {}, "What it does"),
          el("p", {}, "In the experiment a mouse hears a sound and licks a spout for water. Some trials also turn on a laser. LabVIEW records every event of a session in a raw file. SoLoGUI turns those files into three numbers per session, separately for laser and non-laser trials:"),
          el("ul", {},
            el("li", {}, el("b", {}, "Accuracy:"), " the share of answered trials that were rewarded."),
            el("li", {}, el("b", {}, "Omissions:"), " trials with no lick within 2.775 s of the sound (1.025 s of sound plus 1.75 s to respond)."),
            el("li", {}, el("b", {}, "Latency:"), " the average time from the sound to the rewarded lick.")),
          el("p", {}, "The views then compare laser and non-laser trials across sessions, animals, laser angles and powers."),
          el("h2", {}, "Made by"),
          el("p", {}, el("a", { href: BRAND.authorUrl }, BRAND.author), " built SoLoGUI in MATLAB as a data pipeline and GUI for a sound-localization study, then ported it to the web so it runs anywhere without a MATLAB license."),
          el("p", { class: "actions" },
            el("a", { class: "btn", href: BRAND.repo, target: "_blank", rel: "noopener" }, "SoLoGUI on GitHub (MATLAB)"),
            el("a", { class: "btn btn-quiet", href: BRAND.authorUrl }, "Raphael's portfolio")),
          el("h2", { id: "cite" }, "Cite"),
          el("p", { class: "mono-out" }, BRAND.author + " (" + year + "). SoLoGUI: Sound Localization Data Pipeline & GUI\n(web version). " + BRAND.repo)),
        el("div", { class: "panel prose" },
          el("h2", {}, "Your files stay on your computer"),
          el("p", {}, "Files are read and analyzed inside this browser tab. Nothing is uploaded, and this page has no server or tracking. The results table (not the raw files) is kept in this browser so it's there next time; turn that off or clear it on the ", el("a", { href: "#/data" }, "Data"), " page."),
          el("h2", {}, "MATLAB file → web file"),
          el("table", { class: "data-table" },
            el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "MATLAB"), el("th", { scope: "col" }, "Here"))),
            el("tbody", {}, [
              ["Function_LaserAnalysis.m", "js/engine.js"], ["Batch_Processing.m, RunSoundLoc.m", "js/import.js"],
              ["UpdateSnapshotFromExcel.m", "Sessions page, Angle & Power sheet"], ["SoundLocalizationGUI.m", "the views in js/"],
              ["Statistics Toolbox (ttest, anova1, multcompare, prctile)", "js/stats.js"], ["Batch_Analysis_Results_Snapshot.mat", "browser storage or a .json snapshot"],
            ].map(([a, b]) => el("tr", {}, el("th", { scope: "row" }, a), el("td", { style: "text-align:left;white-space:normal" }, b))))),
          el("h2", {}, "Where it differs from the MATLAB GUI"),
          el("ul", {},
            el("li", {}, "“Hide excluded sessions” applies to every view. In MATLAB, sessions with Visualize = false were hidden on the Dashboard only, so the statistics still counted them."),
            el("li", {}, "The 3D surface uses linear interpolation (MATLAB tried natural-neighbor first). Both pass through the measured points; between them the shape can differ slightly."),
            el("li", {}, "Trial Replay labels each lane with its own channel. In the MATLAB version the labels were shifted by one row."),
            el("li", {}, "The outlier report draws one chart per measure, so accuracy (%) and latency (s) aren't squeezed onto one axis."),
            el("li", {}, "Everything else, including the counting rules and every test, is checked against the MATLAB logic and SciPy in the test files listed in README.md.")))));
  }

  S.views = S.views || {};
  S.views.about = { mount: s => { sec = s; }, render };
})(window.SoLo = window.SoLo || {});
