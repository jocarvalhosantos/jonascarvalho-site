/* ==========================================================================
   Movimento: paralaxe do hero, linha que acompanha a rolagem e diagramas.
   Sem bibliotecas; tudo pausa fora da tela e respeita "reduzir movimento".
   ========================================================================== */
document.addEventListener("DOMContentLoaded", () => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hero = document.querySelector(".hero");
  const layers = Array.from(document.querySelectorAll("[data-depth]"));
  const grid = document.querySelector(".bg-grid");
  const journey = document.querySelector(".journey");
  const fill = document.querySelector(".spine-fill");

  // Uma estação na linha para cada seção da jornada
  const sections = journey ? Array.from(journey.children).filter((el) => el.tagName === "SECTION") : [];
  sections.forEach((section) => {
    const dot = document.createElement("i");
    dot.className = "station";
    dot.setAttribute("aria-hidden", "true");
    section.prepend(dot);
  });
  const stations = journey ? Array.from(journey.querySelectorAll(".station")) : [];

  let mx = 0;
  let my = 0;
  let queued = false;

  const update = () => {
    queued = false;
    const y = window.scrollY;

    if (!reduce) {
      if (hero && y < hero.offsetHeight + 300) {
        layers.forEach((el) => {
          const depth = parseFloat(el.dataset.depth) || 0;
          const mouse = parseFloat(el.dataset.mouse) || 0;
          el.style.transform = `translate3d(${(mx * mouse).toFixed(1)}px, ${(y * depth + my * mouse).toFixed(1)}px, 0)`;
        });
      }
      if (grid) grid.style.transform = `translate3d(0, ${-((y * 0.12) % 48).toFixed(1)}px, 0)`;
    }

    if (journey && fill) {
      const rect = journey.getBoundingClientRect();
      const mid = window.innerHeight * 0.55;
      const progress = Math.min(1, Math.max(0, (mid - rect.top) / rect.height));
      fill.style.transform = `scaleY(${progress.toFixed(4)})`;
      stations.forEach((dot) => {
        dot.classList.toggle("passed", dot.getBoundingClientRect().top < mid);
      });
    }
  };

  const request = () => {
    if (!queued) {
      queued = true;
      window.requestAnimationFrame(update);
    }
  };

  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);

  if (!reduce && window.matchMedia("(pointer: fine)").matches) {
    window.addEventListener(
      "pointermove",
      (e) => {
        if (hero && window.scrollY > hero.offsetHeight) return;
        mx = (e.clientX / window.innerWidth - 0.5) * 2;
        my = (e.clientY / window.innerHeight - 0.5) * 2;
        request();
      },
      { passive: true }
    );
  }

  // Pausa as animações do mapa quando o hero sai da tela
  const heroSvgs = hero ? Array.from(hero.querySelectorAll("svg")) : [];
  if (reduce) {
    heroSvgs.forEach((svg) => svg.pauseAnimations && svg.pauseAnimations());
  } else if ("IntersectionObserver" in window && hero) {
    new IntersectionObserver(([entry]) => {
      heroSvgs.forEach((svg) => {
        if (!svg.pauseAnimations) return;
        if (entry.isIntersecting) svg.unpauseAnimations();
        else svg.pauseAnimations();
      });
    }).observe(hero);
  }

  // Diagramas dos projetos só se movem enquanto estão visíveis
  if ("IntersectionObserver" in window) {
    const flowObserver = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.target.classList.toggle("live", entry.isIntersecting)),
      { rootMargin: "80px 0px" }
    );
    document.querySelectorAll(".flow").forEach((el) => flowObserver.observe(el));
  } else {
    document.querySelectorAll(".flow").forEach((el) => el.classList.add("live"));
  }

  update();
});
