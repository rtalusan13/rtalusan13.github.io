// =========================================================
// Card text: escape everything, then add **bold**, *italic*, `code`, bullets,
// line breaks, images, and $math$ (KaTeX, loaded only for decks with "math": true).
// =========================================================
(function (S) {
  "use strict";
  const { KATEX, el, esc, toast, load, IMG_RE, isLink, isRelImage, resolveImages } = S;

  /* =========================================================
     Card text: plain text + **bold**, *italic*, `code`, "- " bullets,
     line breaks, images, and $math$ when the deck has "math": true.
     Everything is HTML-escaped first, so deck files can't inject markup.
     ========================================================= */
  function richHTML(text, math) {
    const kept = [];
    const keep = html => "\u0000" + (kept.push(html) - 1) + "\u0000";
    let s = String(text).replace(/\u0000/g, "");
    s = s.replace(IMG_RE, (all, alt, src) => keep(isLink(src) || isRelImage(src)
      ? '<img class="card-img" alt="' + esc(alt) + '" data-src="' + esc(src) + '" draggable="false">'
      : esc(all)));
    if (math) s = s.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$[^$\n]+?\$/g, m => keep(esc(m)));
    s = s.replace(/`([^`\n]+)`/g, (m, c) => keep("<code>" + esc(c) + "</code>"));
    s = esc(s)
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g, "$1<em>$2</em>");
    let html = "", list = false;
    s.split("\n").forEach((line, k, all) => {
      const bullet = /^\s*[-•]\s+(.*)$/.exec(line);
      if (bullet) { html += (list ? "" : "<ul>") + "<li>" + bullet[1] + "</li>"; list = true; return; }
      if (list) { html += "</ul>"; list = false; }
      html += line + (k < all.length - 1 && !/^\s*[-•]\s+/.test(all[k + 1]) ? "<br>" : "");
    });
    if (list) html += "</ul>";
    return html.replace(/\u0000(\d+)\u0000/g, (m, i) => kept[i]);
  }

  let katexLoading = null;
  function loadKatex() {
    if (window.renderMathInElement) return Promise.resolve();
    if (katexLoading) return katexLoading;
    const script = ([src, sri]) => new Promise((ok, bad) => {
      document.head.append(el("script", { src, integrity: sri, crossorigin: "anonymous", onload: ok, onerror: bad }));
    });
    if (!document.querySelector("link[data-katex]")) document.head.append(el("link", { rel: "stylesheet", href: KATEX.css[0], integrity: KATEX.css[1], crossorigin: "anonymous", "data-katex": "" }));
    katexLoading = script(KATEX.js).then(() => script(KATEX.auto)).catch(err => {
      katexLoading = null;
      toast("Math couldn't load (offline?), so formulas show as plain text.");
      throw err;
    });
    return katexLoading;
  }
  // Fill an element with card text; the promise settles once math and images are drawn.
  function setRich(node, text, deck) {
    const math = !!(deck.settings && deck.settings.math);
    node.innerHTML = richHTML(text, math);
    const jobs = [resolveImages(node, deck)];
    if (math && /[$\\]/.test(text)) {
      jobs.push(loadKatex().then(() => {
        if (!node.isConnected) return;
        window.renderMathInElement(node, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "\\[", right: "\\]", display: true },
            { left: "$", right: "$", display: false },
            { left: "\\(", right: "\\)", display: false },
          ],
          throwOnError: false,
          strict: "ignore",
          trust: false,
        });
      }).catch(() => {}));
    }
    return Promise.all(jobs).catch(() => {});
  }
  const lengthClass = t => (/!\[[^\]\n]*\]\(/.test(t) ? "len-m has-img" : t.length < 60 ? "len-s" : t.length < 220 ? "len-m" : "len-l");

  Object.assign(S, { richHTML, loadKatex, setRich, lengthClass });
})(window.Study);
