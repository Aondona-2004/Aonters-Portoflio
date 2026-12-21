
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const menuButton = $("#menu-toggle");
  const nav = $("#primary-nav");
  const closeMenu = () => {
    nav?.classList.remove("open");
    menuButton?.setAttribute("aria-expanded", "false");
    menuButton?.setAttribute("aria-label", "Open navigation");
  };
  menuButton?.addEventListener("click", () => {
    const isOpen = nav?.classList.toggle("open") ?? false;
    menuButton.setAttribute("aria-expanded", String(isOpen));
    menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
  });
  nav?.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
  document.addEventListener("click", event => {
    if (nav?.classList.contains("open") && !nav.contains(event.target) && !menuButton?.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeMenu(); });

  const themeButton = $("#theme-toggle");
  const root = document.documentElement;
  const savedTheme = (() => { try { return localStorage.getItem("aonters-theme"); } catch { return null; } })();
  if (savedTheme === "dark" || savedTheme === "light") root.dataset.theme = savedTheme;
  const updateThemeButton = () => {
    const dark = root.dataset.theme === "dark";
    themeButton?.setAttribute("aria-pressed", String(dark));
    const label = $("#theme-label");
    if (label) label.textContent = dark ? "Light mode" : "Dark mode";
  };
  updateThemeButton();
  themeButton?.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("aonters-theme", root.dataset.theme); } catch {}
    updateThemeButton();
  });

  // Hide unavailable optional brand/portfolio images instead of displaying broken-image icons.
  document.querySelectorAll("img").forEach(img => {
    img.addEventListener("error", () => {
      if (img.classList.contains("brand-logo")) img.hidden = true;
      else {
        img.hidden = true;
        img.closest(".catalog-card")?.classList.add("asset-unavailable");
      }
    }, { once: true });
  });

  const year = $("#current-year");
  if (year) year.textContent = new Date().getFullYear();

  // Submit enquiries to the server; SMTP credentials remain on the server and never enter browser code.
  const form = $("#contact-form");
  form?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    const feedback = $("#form-feedback");
    const originalLabel = button?.textContent || "Send enquiry";
    const payload = Object.fromEntries(new FormData(form).entries());
    delete payload.consent;
    if (button) { button.disabled = true; button.textContent = "Sending…"; }
    if (feedback) feedback.textContent = "Sending your enquiry securely. Please wait.";
    try {
      const response = await fetch(form.dataset.endpoint || "https://aonters-portoflio.onrender.com/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "We could not send your enquiry. Please try again.");
      form.reset();
      if (feedback) feedback.textContent = result.message || "Thank you. Your enquiry has been delivered to AONTERS. We will respond through the email address you provided.";
    } catch (error) {
      if (feedback) feedback.textContent = error.message || "The message could not be sent. Please email aontersglobal@techpriest.com.ng directly.";
    } finally {
      if (button) { button.disabled = false; button.textContent = originalLabel; }
    }
  });
})();
