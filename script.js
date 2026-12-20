document.addEventListener("DOMContentLoaded", () => {
  const menuToggle = document.getElementById("menu-toggle");
  const navLinks = document.getElementById("nav-links");

  // Responsive navigation: independent of the other page features.
  if (menuToggle && navLinks) {
    const closeMenu = () => {
      navLinks.classList.remove("active");
      menuToggle.classList.remove("active");
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation menu");
    };

    menuToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("active");
      menuToggle.classList.toggle("active", isOpen);
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
    });

    navLinks.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
    document.addEventListener("click", event => {
      if (!menuToggle.contains(event.target) && !navLinks.contains(event.target)) closeMenu();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 768) closeMenu();
    });
  }

  // Original project-card filtering retained for pages that use these controls.
  const filterButtons = document.querySelectorAll(".filter-btn:not(.catalog-filter-btn)");
  const projectCards = document.querySelectorAll(".project-card");
  filterButtons.forEach(button => {
    button.addEventListener("click", () => {
      filterButtons.forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      const filter = button.dataset.filter;
      projectCards.forEach(card => {
        card.hidden = !(filter === "all" || card.classList.contains(filter));
      });
    });
  });

  // Creative-work catalogue filtering.
  const catalogButtons = document.querySelectorAll(".catalog-filter-btn");
  const catalogCards = document.querySelectorAll(".catalog-card");
  catalogButtons.forEach(button => {
    button.addEventListener("click", () => {
      catalogButtons.forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      const filter = button.dataset.filter;
      catalogCards.forEach(card => {
        card.classList.toggle("is-hidden", !(filter === "all" || card.dataset.category === filter));
      });
    });
  });

  // Accessible design lightbox.
  const lightbox = document.getElementById("design-lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxTag = document.getElementById("lightbox-tag");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxDesc = document.getElementById("lightbox-desc");
  const lightboxClose = document.getElementById("lightbox-close");
  let previouslyFocused = null;

  if (lightbox && lightboxImg && lightboxClose) {
    const closeLightbox = () => {
      lightbox.hidden = true;
      lightboxImg.removeAttribute("src");
      document.body.style.overflow = "";
      if (previouslyFocused) previouslyFocused.focus();
    };

    catalogCards.forEach(card => {
      card.setAttribute("tabindex", "0");
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Preview ${card.querySelector("h3")?.textContent || "design"}`);

      const openLightbox = () => {
        const img = card.querySelector("img");
        if (!img) return;
        previouslyFocused = card;
        lightboxImg.src = img.src;
        lightboxImg.alt = img.alt;
        lightboxTag.textContent = card.querySelector(".catalog-tag")?.textContent || "";
        lightboxTitle.textContent = card.querySelector("h3")?.textContent || "";
        lightboxDesc.textContent = card.querySelector("p")?.textContent || "";
        lightbox.hidden = false;
        document.body.style.overflow = "hidden";
        lightboxClose.focus();
      };

      card.addEventListener("click", openLightbox);
      card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openLightbox();
        }
      });
    });

    lightboxClose.addEventListener("click", closeLightbox);
    lightbox.addEventListener("click", event => {
      if (event.target === lightbox) closeLightbox();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !lightbox.hidden) closeLightbox();
    });
  }

  const year = document.getElementById("current-year");
  if (year) year.textContent = new Date().getFullYear();
});
