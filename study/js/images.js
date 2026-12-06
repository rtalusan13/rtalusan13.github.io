// =========================================================
// Card images: ![description](path or https:// link) inside card text.
// Image files imported with a deck are stored in IndexedDB as "<deck id>|<path>".
// =========================================================
(function (S) {
  "use strict";
  const { IMAGE_MAX_MB, el, plural, idb, load, save } = S;

  /* =========================================================
     Images: ![description](path or https:// link) inside card text.
     Paths point at image files imported with the deck (kept in IndexedDB).
     ========================================================= */
  const IMG_RE = /!\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?\s*\)/g;
  const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
  const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", bmp: "image/bmp" };
  const isLink = src => /^(https?:\/\/|data:image\/)/i.test(src);
  const isRelImage = src => IMAGE_EXT.test(src) && !/(^|\/)\.\.(\/|$)/.test(src) && !/^[a-z][a-z0-9+.-]*:/i.test(src);
  const normPath = p => String(p).trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/^\/+/, "").toLowerCase();
  function imageRefs(deck) {                         // relative image paths the deck uses
    const refs = new Set();
    deck.cards.forEach(c => [c.front, c.back, c.hint || ""].forEach(t => {
      for (const m of t.matchAll(IMG_RE)) if (!isLink(m[2]) && isRelImage(m[2])) refs.add(normPath(m[2]));
    }));
    return refs;
  }
  const urlCache = new Map();
  function forgetURL(key) { if (urlCache.has(key)) { URL.revokeObjectURL(urlCache.get(key)); urlCache.delete(key); } }
  function resolveImages(node, deck) {
    return Promise.all([...node.querySelectorAll("img[data-src]")].map(img => {
      const src = img.getAttribute("data-src");
      img.removeAttribute("data-src");
      const settled = () => new Promise(ok => {
        if (img.complete && img.naturalWidth) return ok();
        img.addEventListener("load", ok, { once: true });
        img.addEventListener("error", ok, { once: true });
      });
      const missing = why => { if (img.isConnected || img.parentNode) img.replaceWith(el("span", { class: "img-missing" }, why + ": " + src)); };
      const show = url => { img.addEventListener("error", () => missing("Image didn't load"), { once: true }); img.src = url; return settled(); };
      if (isLink(src)) return show(src);
      const key = deck.id + "|" + normPath(src);
      if (urlCache.has(key)) return show(urlCache.get(key));
      return idb.get("images", key).catch(() => null).then(blob => {
        if (blob) { const url = URL.createObjectURL(blob); urlCache.set(key, url); return show(url); }
        if (deck.base) return show(new URL(src, deck.base).href);
        missing("Image not imported yet");
      });
    }));
  }
  const relPathOf = f => normPath(f.relPath || f.webkitRelativePath || f.name);
  // Store image files for the decks that mention them (matched by path, then by file name).
  async function storeImages(files, ids) {
    const decks = ids.map(load).filter(r => r && !r.example).map(r => ({ deck: r.deck, refs: [...imageRefs(r.deck)] }));   // examples load their images from the site
    let stored = 0;
    const unmatched = [], tooBig = [], failed = [];
    for (const f of files) {
      if (f.size > IMAGE_MAX_MB * 1048576) { tooBig.push(f.name); continue; }
      const rel = relPathOf(f), base = rel.split("/").pop();
      const hits = [];
      decks.forEach(({ deck, refs }) => refs.forEach(ref => {
        if (ref === rel || rel.endsWith("/" + ref) || ref.endsWith("/" + rel) || ref.split("/").pop() === base) hits.push(deck.id + "|" + ref);
      }));
      if (!hits.length) { unmatched.push(f.name); continue; }
      try {
        const ext = (base.split(".").pop() || "").toLowerCase();
        const blob = new Blob([await f.arrayBuffer()], { type: MIME[ext] || f.type || "application/octet-stream" });
        for (const key of hits) { await idb.put("images", key, blob); forgetURL(key); }
        stored++;
      } catch (e) { failed.push(f.name); }
    }
    const warnings = [];
    if (unmatched.length) warnings.push("Not used by any deck: " + unmatched.slice(0, 8).join(", ") + (unmatched.length > 8 ? " and " + (unmatched.length - 8) + " more" : "") + ".");
    if (tooBig.length) warnings.push("Over " + IMAGE_MAX_MB + " MB, skipped: " + tooBig.join(", ") + ".");
    if (failed.length) warnings.push("Couldn't save (storage full or blocked?): " + failed.join(", ") + ".");
    return { ok: stored > 0, name: plural(files.length, "image file"), message: stored ? "Stored " + plural(stored, "image") + "." : "No images stored.", warnings };
  }
  async function missingImages(deck) {
    const refs = [...imageRefs(deck)];
    if (!refs.length || deck.base) return [];
    const have = new Set(await idb.keys("images", deck.id + "|").catch(() => []));
    return refs.filter(r => !have.has(deck.id + "|" + r));
  }

  Object.assign(S, { IMG_RE, IMAGE_EXT, MIME, isLink, isRelImage, normPath, imageRefs, urlCache, forgetURL, resolveImages, relPathOf, storeImages, missingImages });
})(window.Study);
