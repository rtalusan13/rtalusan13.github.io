// =========================================================
// CONTACT PAGE MESSAGE BOX  (markup in contact.html, styles in css/style.css section 13)
//
// GitHub Pages can't send email, so messages go through Formspree, which
// emails them to you with the visitor's address as the reply-to.
// Settings: SITE.contactForm in js/layout.js. With no endpoint set, the box
// stays hidden and the page lists your email instead.
//
// Safeguards against bots, repeat senders, and accidental messages:
//   - name, a valid return email, and a real message (minLength..maxLength) are required
//   - hCaptcha must be solved (checked again by Formspree on its server)
//   - a hidden "_gotcha" field that only bots fill in; those sends are dropped
//   - sends faster than a person could type are refused
//   - per browser: one message every cooldownMinutes, at most dailyLimit a day,
//     and the same message can't be sent twice
//   - the button locks while sending, so a double-click can't send two
// Formspree adds its own spam filtering, a domain lock (set it to your site),
// and a monthly cap; see README.md for the one-time setup.
//
// Also here: the (i) tooltip next to Send, and "Preview", which shows the
// message as an email in my inbox before it's sent.
// =========================================================
(function () {
  const root = document.querySelector("[data-contact-form]");
  const SITE = window.SITE || {};
  const cfg = SITE.contactForm || {};
  if (!root || !cfg.endpoint) return;                // not set up yet: page shows the email instead

  const MIN = cfg.minLength || 40;
  const MAX = cfg.maxLength || 2500;
  const COOLDOWN = (cfg.cooldownMinutes || 10) * 60 * 1000;
  const DAILY = cfg.dailyLimit || 3;
  const MIN_FILL_MS = 4000;                          // nobody writes a real message in under 4 s
  const STORE = "contact-sends";                     // localStorage key (this browser's send history)
  const EMAIL_OK = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;
  const NAMES = ["name", "email", "message"];

  const $ = sel => root.querySelector(sel);
  const form = $(".cf-form");
  const fields = { name: form.elements.name, email: form.elements.email, message: form.elements.message };
  const trap = form.elements._gotcha;
  const count = $(".cf-count");
  const status = $(".cf-status");
  const send = $(".cf-send");
  const sendLabel = $(".cf-send-label");
  const previewBtn = $(".cf-preview-btn");
  const captchaBox = $(".cf-captcha");
  const done = $(".cf-done");
  const shownAt = Date.now();
  let captchaId = null, captchaToken = "", touched = {}, sending = false;

  root.hidden = false;
  fields.message.maxLength = MAX;                    // the browser stops typing/pasting past the limit
  fields.message.minLength = MIN;

  // Icons (shared set in js/layout.js) and the address in the header
  if (window.Icons) {
    root.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = window.Icons.svg(el.dataset.icon, +el.dataset.size || 16); });
  }
  const copyBtn = $(".cf-address .contact-copy");
  if (SITE.email) copyBtn.setAttribute("data-copy", SITE.email);
  else $(".cf-address").hidden = true;

  /* ---------- Checking the fields ---------- */
  const problems = {
    name: v => (v.trim().length < 2 ? "Please enter your name." : ""),
    email: v => (!v.trim() ? "Please enter your email so I can reply."
      : !EMAIL_OK.test(v.trim()) ? "That email doesn't look right. Check for typos." : ""),
    message: v => {
      const n = v.trim().length;
      if (!n) return "Please write a message.";
      if (n < MIN) return "A little more detail, please (at least " + MIN + " characters).";
      if (n > MAX) return "Please keep it under " + MAX + " characters.";
      return "";
    },
  };
  function check(name, show) {
    const input = fields[name];
    const msg = problems[name](input.value);
    const out = root.querySelector("#" + input.id + "-error");
    if (show) {
      out.textContent = msg;
      input.setAttribute("aria-invalid", msg ? "true" : "false");
      if (msg) input.setAttribute("aria-describedby", out.id); else input.removeAttribute("aria-describedby");
    }
    return !msg;
  }
  // Check everything; on a problem, focus the first bad field and explain. Returns true when all good.
  function checkAll(whatFor) {
    const ok = NAMES.map(n => { touched[n] = true; return check(n, true); });
    if (!ok.includes(false)) return true;
    fields[NAMES[ok.indexOf(false)]].focus();
    const many = ok.filter(x => !x).length > 1;
    setStatus(whatFor === "preview"
      ? "Fill in the highlighted field" + (many ? "s" : "") + " to see a preview."
      : "Please fix the highlighted field" + (many ? "s" : "") + ".", "error");
    return false;
  }
  function updateCount() {
    const n = fields.message.value.length;
    count.textContent = n.toLocaleString() + " / " + MAX.toLocaleString();
    count.classList.toggle("near", n > MAX * 0.9);
  }
  NAMES.forEach(name => {
    const input = fields[name];
    input.addEventListener("blur", () => { touched[name] = true; check(name, true); });
    input.addEventListener("input", () => { if (touched[name]) check(name, true); setStatus(""); });
  });
  fields.message.addEventListener("input", updateCount);
  updateCount();

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = "cf-status" + (kind ? " " + kind : "");
  }

  /* ---------- (i) tooltip: hover or keyboard focus shows it, a tap toggles it ---------- */
  const info = $(".cf-info");
  const tip = $(".cf-tip");
  function placeTip() {                              // nudge sideways if it would run off screen
    tip.style.setProperty("--shift", "0px");
    const r = tip.getBoundingClientRect(), pad = 12;
    const shift = r.left < pad ? pad - r.left : r.right > innerWidth - pad ? innerWidth - pad - r.right : 0;
    tip.style.setProperty("--shift", Math.round(shift) + "px");
  }
  const setTip = open => { info.classList.toggle("open", open); if (open) placeTip(); };
  info.addEventListener("mouseenter", placeTip);
  info.addEventListener("focusin", placeTip);
  info.querySelector(".cf-info-btn").addEventListener("click", () => setTip(!info.classList.contains("open")));
  info.addEventListener("mouseleave", () => setTip(false));
  document.addEventListener("click", e => { if (!info.contains(e.target)) setTip(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") setTip(false); });

  /* ---------- Per-browser limits (a convenience, not a lock: Formspree is the real gate) ---------- */
  function history() {
    try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch (_) { return []; }
  }
  function remember(hash) {
    const list = history().filter(h => Date.now() - h.t < 24 * 3600 * 1000);
    list.push({ t: Date.now(), h: hash });
    try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (_) { /* storage off */ }
  }
  function limitReason(hash) {
    const recent = history().filter(h => Date.now() - h.t < 24 * 3600 * 1000);
    if (recent.some(h => h.h === hash)) return "You've already sent this message. I'll get back to you soon.";
    const last = recent[recent.length - 1];
    if (last && Date.now() - last.t < COOLDOWN) {
      const mins = Math.ceil((COOLDOWN - (Date.now() - last.t)) / 60000);
      return "Thanks, your last message went through. You can send another in " + mins + " minute" + (mins === 1 ? "" : "s") + ".";
    }
    if (recent.length >= DAILY) return "You've reached today's limit of " + DAILY + " messages. Please try again tomorrow.";
    return "";
  }
  function hashOf(s) {                               // small fingerprint to spot an identical resend
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h);
  }

  /* ---------- hCaptcha (loaded only once someone starts filling in the form) ---------- */
  let captchaLoading = false;
  function loadCaptcha() {
    if (!cfg.hcaptchaSiteKey || captchaLoading) return;
    captchaLoading = true;
    window.__cfCaptchaReady = () => {
      captchaId = window.hcaptcha.render(captchaBox, {
        sitekey: cfg.hcaptchaSiteKey,
        callback: token => { captchaToken = token; setStatus(""); },
        "expired-callback": () => { captchaToken = ""; },
        "error-callback": () => { captchaToken = ""; },
      });
    };
    const s = document.createElement("script");
    s.src = "https://js.hcaptcha.com/1/api.js?render=explicit&onload=__cfCaptchaReady";
    s.async = true;
    s.onerror = () => setStatus("The spam check couldn't load. Check your connection or ad blocker, then reload.", "error");
    document.head.append(s);
  }
  form.addEventListener("focusin", loadCaptcha, { once: true });
  function resetCaptcha() {
    captchaToken = "";
    if (captchaId !== null && window.hcaptcha) window.hcaptcha.reset(captchaId);
  }
  const needsCaptcha = () => !!cfg.hcaptchaSiteKey && !captchaToken;

  /* ---------- Preview: the message as it will look in my inbox ---------- */
  const dialog = $(".cf-pv");
  const canPreview = !!dialog && typeof dialog.showModal === "function";
  if (!canPreview) previewBtn.hidden = true;         // very old browsers: no <dialog>, no preview
  const initials = name => {
    const w = name.trim().split(/\s+/).filter(Boolean);
    return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
  };
  function openPreview() {
    if (!checkAll("preview")) return;
    setStatus("");
    const name = fields.name.value.trim();
    const put = (sel, text) => { dialog.querySelector(sel).textContent = text; };
    put(".cf-mail-subject", "Portfolio message from " + name);
    put(".cf-mail-avatar", initials(name));
    put(".cf-mail-name", name);
    put(".cf-mail-email", fields.email.value.trim());
    put(".cf-mail-to", SITE.name || "me");
    put(".cf-mail-time", new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    put(".cf-mail-body", fields.message.value.trim());
    put(".cf-pv-send-label", needsCaptcha() ? "Continue to send" : "Send message");
    document.documentElement.classList.add("cf-pv-open");
    dialog.showModal();
    dialog.querySelector(".cf-pv-pane").scrollTop = 0;
    dialog.querySelector(".cf-pv-send").focus();
  }
  function closePreview(focusEl) {
    if (!dialog.open) return;
    dialog.close();
    if (focusEl) focusEl.focus({ preventScroll: focusEl === previewBtn });
  }
  if (canPreview) {
    previewBtn.addEventListener("click", openPreview);
    dialog.addEventListener("close", () => document.documentElement.classList.remove("cf-pv-open"));
    dialog.addEventListener("click", e => { if (e.target === dialog) closePreview(previewBtn); });   // tap outside
    dialog.querySelector(".cf-pv-x").addEventListener("click", () => closePreview(previewBtn));
    dialog.querySelector(".cf-pv-edit").addEventListener("click", () => closePreview(fields.message));
    dialog.querySelector(".cf-pv-send").addEventListener("click", () => {
      closePreview();
      if (needsCaptcha()) {                          // one step left: the "I am human" check under the message
        loadCaptcha();
        setStatus("Last step: complete the \"I am human\" check, then press Send.", "note");
        captchaBox.scrollIntoView({ behavior: "smooth", block: "center" });
        send.focus({ preventScroll: true });
        return;
      }
      if (form.requestSubmit) form.requestSubmit(send); else send.click();
    });
  }

  /* ---------- Sending ---------- */
  function setSending(on) {
    sending = on;
    send.disabled = on;
    previewBtn.disabled = on;
    sendLabel.textContent = on ? "Sending…" : "Send message";
  }
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (sending) return;

    // Bots: the hidden field is filled. Act as if it worked and send nothing.
    if (trap.value) { showDone(fields.email.value); return; }

    if (!checkAll("send")) return;
    if (Date.now() - shownAt < MIN_FILL_MS) {
      setStatus("That was fast! Please look over your message, then send again.", "error");
      return;
    }
    if (needsCaptcha()) {
      loadCaptcha();
      setStatus("Please complete the \"I am human\" check.", "error");
      return;
    }
    const email = fields.email.value.trim();
    const message = fields.message.value.trim();
    const hash = hashOf(email.toLowerCase() + "\n" + message);
    const limited = limitReason(hash);
    if (limited) { setStatus(limited, "error"); return; }

    const data = new FormData();
    data.append("name", fields.name.value.trim());
    data.append("email", email);                     // Formspree uses this as the reply-to
    data.append("message", message);
    data.append("_subject", "Portfolio message from " + fields.name.value.trim());
    if (captchaToken) data.append("h-captcha-response", captchaToken);

    setSending(true);
    setStatus("");
    try {
      const res = await fetch(cfg.endpoint, { method: "POST", body: data, headers: { Accept: "application/json" } });
      if (res.ok) {
        remember(hash);
        showDone(email);
        return;
      }
      let reason = "";
      try { const j = await res.json(); reason = (j.errors || []).map(x => x.message).join(" "); } catch (_) { /* not JSON */ }
      if (res.status === 429) reason = "Too many messages right now. Please try again in a little while.";
      throw new Error(reason || "The message didn't go through (error " + res.status + ").");
    } catch (err) {
      setStatus((err && err.message && !/fetch|network/i.test(err.message) ? err.message : "Couldn't reach the mail service. Check your connection and try again.") +
        " You can also email " + (SITE.email || "me") + ".", "error");
      resetCaptcha();
    } finally {
      setSending(false);
    }
  });

  function showDone(email) {
    if (canPreview && dialog.open) dialog.close();
    form.hidden = true;
    done.hidden = false;
    done.querySelector(".cf-done-text").textContent =
      "Thanks for reaching out. I'll reply to " + email.trim() + " as soon as I can.";
    done.focus();
  }
})();
