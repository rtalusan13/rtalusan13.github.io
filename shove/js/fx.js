// =========================================================
// EFFECTS: slam-in banners, flying chips, confetti, toasts.
// Everything here is decoration: with "reduce motion" on, banners only fade
// and chips/confetti are skipped.
// =========================================================
(function (S) {
  "use strict";
  const { el, reduceMotion } = S.util;
  // Open dialogs sit in the browser's top layer, above everything else, so
  // effects go inside the topmost open dialog when there is one.
  const topDialog = () => { const d = document.querySelectorAll("dialog[open]"); return d.length ? d[d.length - 1] : null; };
  const layer = () => topDialog() || document.getElementById("fx");

  // Big slanted announcement: banner("ALL IN!", { color: "orange", sub: "Sam" })
  function banner(text, { color = "yellow", sub = "", ms = 1500 } = {}) {
    const box = layer();
    if (!box) return;
    box.querySelectorAll(".banner").forEach(b => b.remove());
    const b = el("div", { class: "banner banner-" + color + (reduceMotion() ? " calm" : "") },
      el("span", { class: "banner-text" }, text),
      sub ? el("span", { class: "banner-sub" }, sub) : null);
    box.append(b);
    setTimeout(() => b.remove(), ms);
  }

  // Chips flying from one element (or rect) to another.
  function fly(from, to, { color = "#ffe14d", count = 4, delay = 0 } = {}) {
    if (reduceMotion() || !from || !to) return;
    const a = from.getBoundingClientRect ? from.getBoundingClientRect() : from;
    const b = to.getBoundingClientRect ? to.getBoundingClientRect() : to;
    if (!a.width && !a.height) return;
    const box = layer();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    for (let i = 0; i < count; i++) {
      const c = el("span", { class: "flychip", html: S.avatars.chip(color, 22) });
      box.append(c);
      const jx = (Math.random() - 0.5) * 18, jy = (Math.random() - 0.5) * 18;
      const lift = -40 - Math.random() * 50;
      const anim = c.animate([
        { transform: `translate(${ax - 11}px, ${ay - 11}px) scale(.6)`, opacity: 0 },
        { transform: `translate(${(ax + bx) / 2 - 11 + jx}px, ${(ay + by) / 2 - 11 + lift}px) scale(1.15) rotate(180deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${bx - 11 + jx}px, ${by - 11 + jy}px) scale(.9) rotate(360deg)`, opacity: 1 },
      ], { duration: 520 + i * 40, delay: delay + i * 55, easing: "cubic-bezier(.3,.7,.3,1)", fill: "both" });
      anim.onfinish = () => c.remove();
    }
  }

  function confetti(count = 90) {
    if (reduceMotion()) return;
    const box = layer();
    const colors = ["#ff3d8b", "#2be3ff", "#ffe14d", "#a4ff4f", "#ff8a3d", "#a27bff"];
    for (let i = 0; i < count; i++) {
      const p = el("span", {
        class: "confetti" + (i % 3 === 0 ? " round" : ""),
        style: {
          left: Math.random() * 100 + "vw",
          "--c": colors[i % colors.length],
          "--d": 1.6 + Math.random() * 1.6 + "s",
          "--x": (Math.random() - 0.5) * 220 + "px",
          "--r": (Math.random() * 900 - 450) + "deg",
          animationDelay: Math.random() * 0.5 + "s",
        },
      });
      box.append(p);
      setTimeout(() => p.remove(), 4000);
    }
  }

  let toastTimer;
  function toast(text, kind = "") {
    let t = document.getElementById("toast");
    if (!t) t = el("div", { id: "toast", role: "status" });
    const host = topDialog() || document.body;
    if (t.parentNode !== host) host.append(t);
    t.className = "toast show " + kind;
    t.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = "toast " + kind; }, 2600);
  }

  S.fx = { banner, fly, confetti, toast };
})(window.Shove = window.Shove || {});
