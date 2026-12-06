// =========================================================
// Automatic backups. Chrome/Edge: link a file once and every change is saved
// into it. Safari/Firefox: optionally download a backup after each session.
// =========================================================
(function (S) {
  "use strict";
  const { now, el, ago, toast, download, store, idb, load, save, exportText, exportDeck } = S;

  /* =========================================================
     Automatic backups
       Chrome/Edge: link a file once; every change is saved into it.
       Other browsers: optionally download a backup after each session.
     ========================================================= */
  const canLink = typeof window.showSaveFilePicker === "function";
  const backupTimers = {};
  const handles = new Map();                         // linked files, kept in memory during a visit (and in IndexedDB between visits)
  function forgetHandle(id) { handles.delete(id); }
  function getHandle(id) {
    if (handles.has(id)) return Promise.resolve(handles.get(id));
    return idb.get("handles", id).then(h => { if (h) handles.set(id, h); return h || null; });
  }
  async function writeBackup(id, handle) {
    const rec = load(id);
    if (!rec) return;
    const w = await handle.createWritable();
    await w.write(exportText(rec));
    await w.close();
    store.set("backup:" + id, { name: handle.name, at: now() });
  }
  function scheduleBackup(id) {
    if (!canLink) return;
    clearTimeout(backupTimers[id]);
    backupTimers[id] = setTimeout(async () => {
      try {
        const handle = await getHandle(id);
        if (!handle || (await handle.queryPermission({ mode: "readwrite" })) !== "granted") return;   // "Resume" in the deck list asks again
        await writeBackup(id, handle);
      } catch (_) { /* file moved or deleted: the deck list shows it */ }
    }, 1500);
  }
  async function linkBackup(id) {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: id + ".json", types: [{ description: "Study deck", accept: { "application/json": [".json"] } }] });
      handles.set(id, handle);
      await idb.put("handles", id, handle).catch(() => {});   // remembered for later visits where the browser allows it
      await writeBackup(id, handle);
      toast("Auto-saving to " + handle.name);
    } catch (e) {
      if (e.name !== "AbortError") toast("Couldn't link the file (" + e.message + ")");
    }
    if (!location.hash || location.hash === "#/") S.viewLibrary();
  }
  function sessionEnded(rec) {                       // the end of any study session
    if (!canLink && rec.prefs.autoDownload) exportDeck(rec.deck.id, true);
  }
  function backupControl(rec) {
    const id = rec.deck.id;
    if (!canLink) {
      const cb = el("input", { type: "checkbox", onchange: e => {
        const fresh = load(id);
        fresh.prefs.autoDownload = e.target.checked;
        save(fresh);
        toast(e.target.checked ? "A backup file will download when you finish each session" : "Automatic backup downloads off");
      } });
      cb.checked = !!rec.prefs.autoDownload;
      return el("label", { class: "backup" }, cb, " Download a backup after each session");
    }
    const box = el("span", { class: "backup" }, "Auto-save: …");
    getHandle(id).then(async handle => {
      if (!handle) {
        box.replaceChildren("Auto-save off · ", el("button", { class: "linkish", onclick: () => linkBackup(id) }, "Save progress to a file automatically"));
        return;
      }
      const perm = await handle.queryPermission({ mode: "readwrite" });
      const info = store.get("backup:" + id);
      box.replaceChildren(...[
        "Auto-saving to ", el("b", {}, handle.name), info && info.at ? " (" + ago(info.at) + ")" : "", " · ",
        perm === "granted" ? null : el("button", { class: "linkish", onclick: async () => {
          if ((await handle.requestPermission({ mode: "readwrite" })) === "granted") { await writeBackup(id, handle).catch(() => toast("Couldn't write to " + handle.name)); S.viewLibrary(); }
        } }, "Resume"),
        perm === "granted" ? null : " · ",
        el("button", { class: "linkish", onclick: async () => { handles.delete(id); await idb.del("handles", id).catch(() => {}); store.del("backup:" + id); S.viewLibrary(); } }, "Stop"),
      ].filter(x => x != null));
    }).catch(() => box.replaceChildren("Auto-save isn't available here"));
    return box;
  }

  Object.assign(S, { canLink, backupTimers, handles, forgetHandle, getHandle, writeBackup, scheduleBackup, linkBackup, sessionEnded, backupControl });
})(window.Study);
