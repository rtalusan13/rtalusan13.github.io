// =========================================================
// The frame around every QuizDeck page (Decks, Guide, About):
//   - nav bar: logo, Decks / Guide / About, your name on the right
//   - footer
//   - notices: small messages in the corner that fade away (notify, toast)
//   - copy buttons: data-copy-prompt (the chatbot prompt from FORMAT.md)
//     and data-copy-from="#id" (the text of another element)
//   - fade-in as you scroll: add data-reveal to an element
// Each page says which one it is with <body data-page="decks|guide|about">.
// Loaded right after settings.js on every page.
// =========================================================
(function (S) {
  "use strict";
  const { BRAND } = S;
  const page = document.body.dataset.page || "decks";

  // el("button", { class: "btn", onclick: fn }, "Text", childNode, ...)
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k === "html") n.innerHTML = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : String(kid));
    return n;
  }

  /* ---------- Logo: two cards with a check mark ---------- */
  const LOGO = '<svg class="logo-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">' +
    '<defs><linearGradient id="qd-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ab4ff"/><stop offset="1" stop-color="#b59cff"/></linearGradient></defs>' +
    '<rect x="2.5" y="6" width="20" height="15" rx="3.5" fill="#2b3245" transform="rotate(-9 12.5 13.5)"/>' +
    '<rect x="8.5" y="10.5" width="21" height="16" rx="3.5" fill="url(#qd-grad)"/>' +
    '<path d="M14 18.6l2.7 2.7 5.6-5.8" fill="none" stroke="#0b1020" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------- Nav bar and footer ---------- */
  const home = page === "decks" ? "#/" : "./";       // on the Decks page, stay on the page (no reload)
  const PAGES = [[home, "Decks", "decks"], ["guide.html", "Guide", "guide"], ["about.html", "About", "about"]];
  const initials = BRAND.author.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  function byline() {
    const mark = BRAND.authorMark
      ? el("img", { class: "byline-mark", src: BRAND.authorMark, alt: "", width: 28, height: 28,
          onerror: e => e.target.replaceWith(el("span", { class: "byline-mark initials" }, initials)) })
      : el("span", { class: "byline-mark initials" }, initials);
    return el("a", { class: "byline", href: BRAND.authorUrl, title: BRAND.author + "'s portfolio" },
      mark, el("span", { class: "byline-text" }, el("small", {}, "made by"), el("span", {}, BRAND.author)));
  }
  const topbar = el("header", { class: "topbar" }, el("div", { class: "topbar-in" },
    el("a", { class: "brand", href: home, "aria-label": BRAND.app + " home", html: LOGO + "<span>" + BRAND.app + "</span>" }),
    el("nav", { class: "pagenav", "aria-label": BRAND.app }, PAGES.map(([href, label, id]) =>
      el("a", { href, class: id === page ? "on" : null, "aria-current": id === page ? "page" : null }, label))),
    byline()));
  const footer = el("footer", { class: "site-foot" }, el("div", { class: "wrap foot-in" },
    el("p", {}, el("b", {}, BRAND.app), " · made by ", el("a", { href: BRAND.authorUrl }, BRAND.author), " · " + new Date().getFullYear()),
    el("p", { class: "foot-links" },
      el("a", { href: "guide.html" }, "Guide"),
      el("a", { href: "about.html" }, "About"),
      el("a", { href: "about.html#cite" }, "Cite"),
      el("a", { href: BRAND.repo, target: "_blank", rel: "noopener" }, "Source on GitHub"))));
  const skip = el("a", { class: "skip", href: "#" + ((document.querySelector("main") || {}).id || ""), onclick: e => {   // focus the page content without changing the address
    e.preventDefault();
    const main = document.querySelector("main");
    if (main) { main.setAttribute("tabindex", "-1"); main.focus(); }
  } }, "Skip to content");
  document.body.prepend(skip, topbar);
  document.body.append(footer);

  /* ---------- Notices: small, light, fade away on their own ----------
     notify({ kind: "ok"|"warn"|"error"|"info", title, text, details: [...], snippet, timeout }) */
  let stack = null;
  function notify(o) {
    if (!stack) { stack = el("div", { class: "notices", role: "status", "aria-live": "polite" }); document.body.append(stack); }
    const kind = o.kind || "info";
    const details = (o.details || []).filter(Boolean);
    const ms = o.timeout || (kind === "error" ? 12000 : kind === "warn" ? 8000 : 4500);
    let timer = 0, open = false;
    const label = details.length ? (details.length === 1 ? "1 note" : details.length + " notes") : "Details";
    const more = details.length || o.snippet
      ? el("div", { class: "notice-more", hidden: true },
          details.length ? el("ul", {}, details.map(d => el("li", {}, d))) : null,
          o.snippet ? el("pre", {}, o.snippet) : null)
      : null;
    const toggle = more ? el("button", { class: "notice-toggle", "aria-expanded": "false", onclick: () => {
      open = more.hidden;
      more.hidden = !open;
      toggle.textContent = open ? "Hide" : label;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) clearTimeout(timer); else arm();
    } }, label) : null;
    const n = el("div", { class: "notice " + kind },
      el("span", { class: "notice-dot", "aria-hidden": "true" }),
      el("div", { class: "notice-body" },
        el("p", { class: "notice-title" }, o.title),
        o.text ? el("p", { class: "notice-text" }, o.text) : null,
        toggle, more),
      el("button", { class: "notice-x", "aria-label": "Dismiss", onclick: () => close() }, "×"));
    function close() { clearTimeout(timer); n.classList.remove("in"); n.classList.add("out"); setTimeout(() => n.remove(), 260); }
    n._close = close;
    function arm() { clearTimeout(timer); timer = setTimeout(close, ms); }
    n.addEventListener("mouseenter", () => clearTimeout(timer));
    n.addEventListener("mouseleave", () => { if (!open) arm(); });
    stack.append(n);
    while (stack.children.length > 4) stack.firstElementChild.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => n.classList.add("in")));
    arm();
    return n;
  }
  const toast = msg => notify({ kind: "info", title: msg, timeout: 3600 });
  // Close notices of the given kinds (e.g. ["ok", "info"] when a study screen opens; errors stay).
  function clearNotices(kinds) {
    if (!stack) return;
    [...stack.children].forEach(n => { if (!kinds || kinds.some(k => n.classList.contains(k))) n._close ? n._close() : n.remove(); });
  }

  /* ---------- Copying ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((ok, bad) => {                // older browsers / plain http
      const t = el("textarea", { readonly: true, style: "position:fixed;opacity:0" });
      t.value = text;
      document.body.append(t);
      t.select();
      let done = false;
      try { done = document.execCommand("copy"); } catch (_) { /* not allowed */ }
      t.remove();
      done ? ok() : bad(new Error("copy blocked"));
    });
  }
  // The chatbot prompt lives in FORMAT.md. It's fetched when a page opens, so a
  // click can copy it straight away (Safari only allows copying right after a click).
  let promptText = null;
  function fetchPrompt() {
    if (promptText) return Promise.resolve(promptText);
    return fetch("FORMAT.md", { cache: "no-store" }).then(r => (r.ok ? r.text() : Promise.reject(new Error("HTTP " + r.status)))).then(md => {
      const block = /<!-- prompt:start -->\s*````?[a-z]*\n([\s\S]*?)\n````?\s*<!-- prompt:end -->/.exec(md);
      promptText = (block ? block[1] : md).trim() + "\n\n";
      return promptText;
    });
  }
  function copyPrompt() {
    const fail = () => notify({ kind: "warn", title: "Couldn't copy the prompt", text: "Open the file format (FORMAT.md) and copy the prompt at the bottom." });
    const done = () => notify({ kind: "ok", title: "Prompt copied", text: "Paste it into a chatbot, then paste your notes underneath." });
    (promptText ? copyText(promptText) : fetchPrompt().then(copyText)).then(done, fail);
  }
  document.addEventListener("click", e => {
    const p = e.target.closest && e.target.closest("[data-copy-prompt]");
    if (p) { e.preventDefault(); copyPrompt(); return; }
    const c = e.target.closest && e.target.closest("[data-copy-from]");
    if (c) {
      const src = document.querySelector(c.getAttribute("data-copy-from"));
      if (!src) return;
      copyText(src.textContent.trim()).then(() => {
        const was = c.textContent;
        c.textContent = "Copied";
        c.classList.add("copied");
        setTimeout(() => { c.textContent = was; c.classList.remove("copied"); }, 1600);
      }, () => toast("Couldn't copy; select the text and copy it yourself"));
    }
  });
  fetchPrompt().catch(() => {});

  /* ---------- Fade in as you scroll (data-reveal) ---------- */
  function reveal(root) {
    const items = [...(root || document).querySelectorAll("[data-reveal]:not(.in)")];
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      items.forEach(x => x.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(x => io.observe(x));
  }
  reveal();

  Object.assign(S, { el, notify, toast, clearNotices, copyText, fetchPrompt, copyPrompt, reveal, LOGO });
})(window.Study);
