// =========================================================
// Data & export: load files (or the demo), see what is loaded, fill in
// Angle and Power, and save results (.xlsx, .csv, snapshot) or clear them.
// =========================================================
(function (S) {
  "use strict";
  const { el, fmt, state, ui } = S;
  const st = S.stats;
  let sec;

  function filePickers() {
    const files = el("input", { type: "file", multiple: true, class: "sr-only", tabindex: "-1", id: "dt-files", "aria-label": "Choose files to load", onchange: e => { S.importFiles(e.target.files); e.target.value = ""; } });
    const folder = el("input", { type: "file", multiple: true, webkitdirectory: true, class: "sr-only", tabindex: "-1", id: "dt-folder", "aria-label": "Choose a folder to load", onchange: e => { S.importFiles(e.target.files); e.target.value = ""; } });
    return { files, folder };
  }

  function render() {
    sec.textContent = "";
    sec.append(ui.head("data", "Data & export", "Load sessions, fill in laser angle and power, and save your results. Everything happens in this browser: files are never uploaded."));
    const p = filePickers();
    const zone = el("div", { class: "dropzone" },
      el("h2", {}, "Load data"),
      el("p", {}, "Drop files or a folder anywhere on this page, or choose them here. Each file is sorted by what's inside it."),
      el("div", { class: "actions", style: "justify-content:center" },
        el("button", { class: "btn", type: "button", onclick: () => p.files.click() }, "Choose files…"),
        el("button", { class: "btn btn-quiet", type: "button", onclick: () => p.folder.click() }, "Choose a folder…"),
        el("button", { class: "btn btn-quiet", type: "button", onclick: () => S.loadDemo() }, "Load demo data")),
      p.files, p.folder);
    ["dragenter", "dragover"].forEach(t => zone.addEventListener(t, () => zone.classList.add("over")));
    ["dragleave", "drop"].forEach(t => zone.addEventListener(t, () => zone.classList.remove("over")));

    const kinds = el("div", { class: "panel prose" }, el("h2", {}, "What you can load"),
      el("ul", {},
        el("li", {}, el("b", {}, "Raw LabVIEW files"), " (the files in labview_copy, no extension). Each one is analyzed like Batch_Processing.m. Name them MMDDYYYY-HHMMSS-AnimalID so the ID and date are read from the name."),
        el("li", {}, el("b", {}, "Batch_Analysis_Results.xlsx"), " or a results .csv. The table is loaded as it is, including the Angle, Power and Visualize columns (Visualize becomes Include)."),
        el("li", {}, el("b", {}, "An Angle & Power sheet"), ": a .csv or .xlsx with ID, Date, Angle and Power columns, like the AnglePowerMatching tab. IDs such as 1029R match session 1029."),
        el("li", {}, el("b", {}, "A SoLoGUI snapshot"), " (.json) saved from this page.")),
      el("p", { class: "note" }, "MATLAB .mat snapshots can't be opened in a browser. Load the .xlsx from the same folder instead; it holds the same table."));

    const src = state.source;
    const ids = [...new Set(state.rows.map(r => r.ID))];
    const dates = state.rows.map(r => r.Date).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const withAP = state.rows.filter(r => st.isNum(r.Angle) && st.isNum(r.Power)).length;
    const current = el("div", { class: "panel" }, el("h2", {}, "Loaded now"),
      state.rows.length ? el("dl", { class: "kv", style: "margin-top:8px" },
        el("dt", {}, "Source"), el("dd", {}, src ? src.label : "—", src && src.kind === "demo" ? el("span", { class: "badge badge-synthetic", style: "margin-left:6px" }, "Synthetic") : null),
        el("dt", {}, "Sessions"), el("dd", {}, fmt.int(state.rows.length) + " (" + fmt.int(state.rows.filter(r => r.Visualize).length) + " included)"),
        el("dt", {}, "Animals"), el("dd", {}, ids.length + (ids.length <= 12 ? ": " + ids.join(", ") : "")),
        el("dt", {}, "Dates"), el("dd", {}, dates.length ? fmt.date(dates[0]) + " to " + fmt.date(dates[dates.length - 1]) : "—"),
        el("dt", {}, "Angle & power"), el("dd", {}, withAP + " of " + state.rows.length + " sessions have both"),
        el("dt", {}, "Raw files in memory"), el("dd", {}, state.raws.size ? fmt.plural(state.raws.size, "file") + " (for Trial Replay, this visit only)" : "none"),
        el("dt", {}, "Updated"), el("dd", {}, src ? fmt.when(src.updated) + (src.restored ? " (restored from this browser)" : "") : "—"))
        : el("p", { class: "note" }, "Nothing yet. Load files above or try the demo."),
      state.failures.length ? el("details", { style: "margin-top:10px" }, el("summary", {}, fmt.plural(state.failures.length, "file") + " couldn't be used"), el("ul", { class: "file-list" }, state.failures.map(f => el("li", {}, f)))) : null);

    let armed = 0;
    const clearBtn = el("button", { class: "btn btn-danger", type: "button", disabled: !state.rows.length, onclick: () => {
      if (Date.now() - armed < 4000) { S.clearData(); S.notify({ kind: "ok", title: "Data cleared", text: "Nothing from these sessions is stored in this browser now." }); return; }
      armed = Date.now(); clearBtn.textContent = "Click again to clear";
      setTimeout(() => { if (clearBtn.isConnected) clearBtn.textContent = "Clear data"; }, 4000);
    } }, "Clear data");
    const n = state.listed.length;
    const exportPanel = el("div", { class: "panel" }, el("h2", {}, "Save & export"),
      el("p", { class: "note" }, "Exports hold the " + fmt.plural(n, "session") + " in the current filters, like the GUI's export. Clear the filters to export everything."),
      el("div", { class: "actions", style: "margin-top:10px" },
        el("button", { class: "btn", type: "button", disabled: !n, onclick: () => S.exportXlsx() }, "Excel (.xlsx)"),
        el("button", { class: "btn btn-quiet", type: "button", disabled: !n, onclick: () => S.exportCsv() }, "CSV"),
        el("button", { class: "btn btn-quiet", type: "button", disabled: !state.rows.length, onclick: () => S.exportSnapshot() }, "Snapshot (.json)"),
        el("a", { class: "btn btn-quiet", href: "#/report" }, "Report / PDF")),
      el("p", { class: "note", style: "margin-top:10px" }, "The Excel file has two sheets, All Sessions and Animal Summary, like SoLoGUI's exportExcel."),
      el("label", { style: "display:flex;gap:8px;align-items:center;margin-top:12px" },
        el("input", { type: "checkbox", checked: state.keep, onchange: e => { state.keep = e.target.checked; try { localStorage.setItem("sologui:v1:keep", state.keep ? "1" : "0"); if (!state.keep) localStorage.removeItem(S.STORAGE_KEY); else S.saveSnapshot(); } catch (err) { /* storage blocked */ } } }),
        "Keep a copy of the results table in this browser (not the raw files)"),
      el("div", { class: "actions", style: "margin-top:12px" }, clearBtn));

    const ap = el("div", { class: "panel prose" }, el("h2", {}, "Angle & power"),
      el("p", {}, "Raw files don't record the laser angle or power, so they're added afterwards. Two ways:"),
      el("ol", {},
        el("li", {}, "Type them into the Angle and Power columns on the ", el("a", { href: "#/sessions" }, "Sessions"), " page."),
        el("li", {}, "Or download the sheet below, fill it in with Excel, and load it back here.")),
      el("button", { class: "btn btn-quiet", type: "button", disabled: !state.rows.length, onclick: () => S.mappingTemplate() }, "Download the Angle & Power sheet (.csv)"));

    sec.append(zone, el("div", { class: "grid-2", style: "margin-top:14px" }, current, exportPanel), el("div", { class: "grid-2", style: "margin-top:14px" }, ap, kinds));
  }

  S.views = S.views || {};
  S.views.data = { mount: s => { sec = s; }, render };
})(window.SoLo = window.SoLo || {});
