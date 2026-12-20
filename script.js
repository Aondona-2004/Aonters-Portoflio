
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

  // The contact form is intentionally client-side only until AONTERS configures a verified backend.
  const form = $("#contact-form");
  form?.addEventListener("submit", event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const recipient = form.dataset.email;
    const subject = encodeURIComponent(`AONTERS website enquiry — ${data.get("interest")}`);
    const body = encodeURIComponent(
      `Name: ${data.get("name")}\nEmail: ${data.get("email")}\nEnquiry: ${data.get("interest")}\n\nMessage:\n${data.get("message")}`
    );
    const feedback = $("#form-feedback");
    if (feedback) feedback.textContent = "Opening your email application. Review the message and send it there to complete your enquiry.";
    window.location.href = `mailto:${recipient}?subject=${subject}&body=${body}`;
  });
})();
