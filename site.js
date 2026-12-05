/* ==========================================================================
   Movimento do site. Sem bibliotecas.
   - Hero: um monólito cinza que se parte em blocos azuis conectados
   - Projetos: trilho horizontal guiado pela rolagem (desktop)
   - Experiência: ano gigante fixo e linha que preenche
   - Contadores, revelações, luz sob o cursor, antes/depois
   Tudo pausa fora da tela e respeita "reduzir movimento".
   ========================================================================== */
(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // Entrada coreografada do hero
  const markLoaded = () => requestAnimationFrame(() => root.classList.add("is-loaded"));
  if (document.fonts && document.fonts.ready) {
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 900))]).then(markLoaded);
  } else {
    markLoaded();
  }

  /* ------------------------------------------------------------------------
     Hero: monólito → arquitetura
     ------------------------------------------------------------------------ */
  const canvas = $("#heroCanvas");
  const hero = canvas ? canvas.closest(".hero, .page-hero") : null;
  let heroVisible = true;

  if (canvas && hero) {
    const ctx = canvas.getContext("2d");
    const GRAY = [46, 55, 76];
    const BLUE = [61, 139, 255];
    const SOFT = [156, 194, 255];
    let W = 0;
    let H = 0;
    let dpr = 1;
    let blocks = [];
    let nodes = [];
    let edges = [];
    let buses = [];
    let packets = [];
    let start = performance.now();
    let mouse = { x: -9999, y: -9999 };
    let lastSpawn = 0;
    let raf = 0;

    // Gerador pseudoaleatório estável (o desenho é o mesmo a cada visita)
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

    const build = () => {
      seed = 7;
      const rect = hero.getBoundingClientRect();
      W = rect.width;
      H = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const compact = hero.classList.contains("page-hero");
      const wide = W >= 860;
      let x0, x1, y0, y1, s;
      if (wide) {
        x0 = W * (compact ? 0.56 : 0.53);
        x1 = W * 0.97;
        y0 = H * (compact ? 0.2 : 0.17);
        y1 = H * (compact ? 0.86 : 0.84);
        s = compact ? 13 : 16;
      } else {
        // Celular: faixa no topo, acima do texto
        x0 = W * 0.05;
        x1 = W * 0.95;
        y0 = 84;
        y1 = y0 + (compact ? 150 : 190);
        s = 11;
      }
      const g = Math.round(s * 0.28);
      const step = s + g;
      const cols = Math.max(12, Math.floor((x1 - x0) / step));
      const rows = Math.max(8, Math.floor((y1 - y0) / step));
      const cy = (rows - 1) / 2;

      blocks = [];
      nodes = [];
      edges = [];
      buses = [];
      packets = [];

      const MONO = 0.3;
      const SHATTER = 0.6;

      // Bordas irregulares do monólito, por coluna
      const topEdge = [];
      const botEdge = [];
      for (let c = 0; c < cols; c++) {
        topEdge[c] = Math.round(rows * 0.12 + rand() * 2);
        botEdge[c] = Math.round(rows * 0.88 - rand() * 2);
      }

      for (let c = 0; c < cols; c++) {
        const t = c / (cols - 1);
        for (let r = 0; r < rows; r++) {
          const hx = x0 + c * step;
          const hy = y0 + r * step;
          if (t < MONO) {
            if (r < topEdge[c] || r > botEdge[c]) continue;
            const shade = 0.7 + rand() * 0.45 + (1 - r / rows) * 0.15;
            blocks.push({
              hx, hy, size: s, rot: 0, t, k: 0,
              base: [GRAY[0] * shade, GRAY[1] * shade, GRAY[2] * shade],
              alpha: 0.9, phase: rand() * 6.28, amp: 0.4,
              sx: (rand() - 0.5) * 60, sy: (rand() - 0.5) * 60,
              e: 0
            });
          } else if (t < SHATTER) {
            const k = (t - MONO) / (SHATTER - MONO);
            if (r < topEdge[c] - k * 3 || r > botEdge[c] + k * 3) continue;
            if (rand() > 1 - 0.78 * k) continue;
            const size = s * (1 - 0.42 * k * rand());
            blocks.push({
              hx: hx + k * k * step * 2.2,
              hy: hy + (r - cy) * k * step * 0.32,
              size, rot: (rand() - 0.5) * 1.4 * k, t, k,
              base: mix(GRAY, BLUE, Math.pow(k, 1.3)),
              alpha: 0.55 + 0.45 * (1 - k * 0.3), phase: rand() * 6.28, amp: 1 + k * 4,
              sx: (rand() - 0.5) * 120, sy: (rand() - 0.5) * 120,
              e: 0
            });
          }
        }
      }

      // Arquitetura: nós em grade larga, ligados por linhas retas
      const coarse = 3;
      const grid = {};
      const firstCol = Math.ceil((cols * SHATTER) / coarse) * coarse + coarse;
      for (let c = firstCol; c < cols; c += coarse) {
        for (let r = 1; r < rows - 1; r += coarse) {
          if (rand() < 0.22) continue;
          const node = {
            x: x0 + c * step + s / 2,
            y: y0 + r * step + s / 2,
            size: s * 1.15,
            phase: rand() * 6.28,
            e: 0,
            sx: (rand() - 0.5) * 80,
            sy: (rand() - 0.5) * 80,
            t: c / (cols - 1)
          };
          grid[c + ":" + r] = node;
          nodes.push(node);
        }
      }
      nodes.forEach((n) => {
        const c = Math.round((n.x - s / 2 - x0) / step);
        const r = Math.round((n.y - s / 2 - y0) / step);
        for (let d = 1; d <= 2; d++) {
          const right = grid[c + d * coarse + ":" + r];
          if (right) {
            if (rand() < 0.8) edges.push([n, right]);
            break;
          }
        }
        const down = grid[c + ":" + (r + coarse)];
        if (down && rand() < 0.7) edges.push([n, down]);
      });

      // Barramentos: do monólito para a nova arquitetura
      const monoRight = x0 + Math.floor(cols * MONO) * step;
      const targetsByRow = {};
      nodes.forEach((n) => {
        const key = Math.round(n.y);
        if (!targetsByRow[key] || n.x < targetsByRow[key].x) targetsByRow[key] = n;
      });
      const firsts = Object.values(targetsByRow).sort((a, b) => a.y - b.y);
      [0.25, 0.5, 0.75].forEach((f) => {
        const target = firsts[Math.min(firsts.length - 1, Math.floor(f * firsts.length))];
        if (target) buses.push({ x0: monoRight, y: target.y, x1: target.x - target.size / 2 - 2, target });
      });
    };

    const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

    const spawnPacket = (now) => {
      if (packets.length > 7) return;
      if (rand() < 0.4 && buses.length) {
        const b = buses[Math.floor(rand() * buses.length)];
        packets.push({ ax: b.x0, ay: b.y, bx: b.x1, by: b.y, born: now, dur: 1700, then: b.target });
      } else if (edges.length) {
        const [a, b] = edges[Math.floor(rand() * edges.length)];
        packets.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, born: now, dur: 900 + rand() * 500, then: b });
      }
    };

    const draw = (now) => {
      const time = (now - start) / 1000;
      ctx.clearRect(0, 0, W, H);

      // Barramentos tracejados
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      buses.forEach((b) => {
        ctx.strokeStyle = "rgba(156,194,255,0.18)";
        ctx.beginPath();
        ctx.moveTo(b.x0, b.y);
        ctx.lineTo(b.x1, b.y);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Ligações da arquitetura
      const linkIn = ease((time - 0.9) / 1.2);
      edges.forEach(([a, b]) => {
        const hot = Math.max(a.e, b.e);
        ctx.strokeStyle = `rgba(61,139,255,${(0.22 + hot * 0.5) * linkIn})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + (b.x - a.x) * linkIn, a.y + (b.y - a.y) * linkIn);
        ctx.stroke();
      });

      // Blocos do monólito e estilhaços
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const intro = reduce ? 1 : ease((time - b.t * 0.7) / 1.1);
        let x = b.hx + b.sx * (1 - intro);
        let y = b.hy + b.sy * (1 - intro);
        if (!reduce) {
          y += Math.sin(time * 1.1 + b.phase) * b.amp;
          x += Math.cos(time * 0.7 + b.phase) * b.amp * 0.4;
        }
        // Cursor: empurra e "moderniza" os blocos que toca
        const dx = x + b.size / 2 - mouse.x;
        const dy = y + b.size / 2 - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 19600) {
          const d = Math.sqrt(d2) || 1;
          const f = Math.pow(1 - d / 140, 2);
          x += (dx / d) * f * 16;
          y += (dy / d) * f * 16;
          b.e = Math.min(1, b.e + f * 0.25);
        }
        b.e *= 0.985;
        const col = mix(b.base, BLUE, b.e);
        ctx.globalAlpha = b.alpha * intro;
        ctx.fillStyle = rgba(col, 1);
        if (b.rot) {
          ctx.save();
          ctx.translate(x + b.size / 2, y + b.size / 2);
          ctx.rotate(b.rot * (0.6 + 0.4 * Math.sin(time * 0.5 + b.phase)));
          ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size);
          ctx.restore();
        } else {
          ctx.fillRect(x, y, b.size, b.size);
        }
        if (b.e > 0.05) {
          ctx.globalAlpha = b.e * 0.35 * intro;
          ctx.fillStyle = rgba(SOFT, 1);
          ctx.fillRect(x - 3, y - 3, b.size + 6, b.size + 6);
        }
      }
      ctx.globalAlpha = 1;

      // Nós da arquitetura
      nodes.forEach((n) => {
        const intro = reduce ? 1 : ease((time - 0.5 - n.t * 0.5) / 1.1);
        let x = n.x + n.sx * (1 - intro);
        let y = n.y + n.sy * (1 - intro);
        const dx = x - mouse.x;
        const dy = y - mouse.y;
        if (dx * dx + dy * dy < 22500) n.e = Math.min(1, n.e + 0.08);
        n.e *= 0.97;
        const pulse = reduce ? 0 : (Math.sin(time * 1.6 + n.phase) + 1) / 2;
        const h = n.size / 2;
        ctx.globalAlpha = intro;
        ctx.fillStyle = `rgba(61,139,255,${0.1 + pulse * 0.08 + n.e * 0.3})`;
        ctx.fillRect(x - h - 5, y - h - 5, n.size + 10, n.size + 10);
        ctx.fillStyle = "#0c1324";
        ctx.fillRect(x - h, y - h, n.size, n.size);
        ctx.lineWidth = 2;
        ctx.strokeStyle = rgba(mix(BLUE, SOFT, n.e), 1);
        ctx.strokeRect(x - h + 1, y - h + 1, n.size - 2, n.size - 2);
        ctx.fillStyle = rgba(SOFT, 0.5 + n.e * 0.5);
        ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
      });
      ctx.globalAlpha = 1;

      // Pacotes de dados percorrendo a arquitetura
      if (!reduce) {
        if (time > 2 && now - lastSpawn > 380) {
          spawnPacket(now);
          lastSpawn = now;
        }
        packets = packets.filter((p) => {
          const k = (now - p.born) / p.dur;
          if (k >= 1) {
            if (p.then) p.then.e = Math.min(1, p.then.e + 0.6);
            return false;
          }
          const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          const x = p.ax + (p.bx - p.ax) * e;
          const y = p.ay + (p.by - p.ay) * e;
          const tx = p.ax + (p.bx - p.ax) * Math.max(0, e - 0.12);
          const ty = p.ay + (p.by - p.ay) * Math.max(0, e - 0.12);
          const grad = ctx.createLinearGradient(tx, ty, x, y);
          grad.addColorStop(0, "rgba(156,194,255,0)");
          grad.addColorStop(1, "rgba(220,234,255,0.95)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.fillStyle = "#eaf2ff";
          ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
          return true;
        });
      }
    };

    const loop = (now) => {
      raf = 0;
      draw(now);
      if (!reduce && heroVisible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };

    build();
    if (reduce) start = performance.now() - 10000;
    kick();

    let resizeTimer = 0;
    let lastW = window.innerWidth;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        // Ignora o redimensionamento causado pela barra do navegador no celular
        if (window.innerWidth === lastW && Math.abs(hero.getBoundingClientRect().height - H) < 120) return;
        lastW = window.innerWidth;
        build();
        kick();
      }, 150);
    });

    if (finePointer && !reduce) {
      hero.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
      });
      hero.addEventListener("pointerleave", () => {
        mouse.x = -9999;
        mouse.y = -9999;
      });
    }

    new IntersectionObserver((entries) => {
      heroVisible = entries[0].isIntersecting;
      if (heroVisible) kick();
    }).observe(hero);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) kick();
    });
  }

  /* ------------------------------------------------------------------------
     Revelações, contadores e diagramas ao entrar na tela
     ------------------------------------------------------------------------ */
  const revealIO = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        revealIO.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -12% 0px" }
  );
  $$("[data-reveal]").forEach((el) => revealIO.observe(el));

  const countIO = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        countIO.unobserve(entry.target);
        const el = entry.target;
        const target = Number(el.dataset.count);
        if (reduce || !target) return;
        const t0 = performance.now();
        const tick = (now) => {
          const k = clamp((now - t0) / 1400, 0, 1);
          el.textContent = String(Math.round(target * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(tick);
        };
        el.textContent = "0";
        requestAnimationFrame(tick);
      });
    },
    { threshold: 0.6 }
  );
  $$("[data-count]").forEach((el) => countIO.observe(el));

  const flowIO = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle("live", e.isIntersecting && !reduce)),
    { threshold: 0.3 }
  );
  $$(".flow").forEach((el) => flowIO.observe(el));

  /* ------------------------------------------------------------------------
     Luz sob o cursor
     ------------------------------------------------------------------------ */
  if (finePointer) {
    $$(".spot").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", `${e.clientX - r.left}px`);
        el.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Projetos: trilho horizontal guiado pela rolagem
     ------------------------------------------------------------------------ */
  const work = $(".work");
  const rail = work ? $(".work-rail", work) : null;
  const scroller = work ? $(".projects", work) : null;
  const countEl = work ? $(".work-count", work) : null;
  const meter = work ? $(".work-meter-bar", work) : null;
  const cards = scroller ? $$(".project", scroller) : [];
  let workDist = 0;

  const setMeter = (p) => {
    if (!cards.length) return;
    const idx = clamp(Math.round(p * (cards.length - 1)), 0, cards.length - 1) + 1;
    if (countEl) countEl.textContent = `${idx} / ${cards.length}`;
    if (meter) meter.style.setProperty("--p", String(Math.max(1 / cards.length, p)));
  };

  const setupWork = () => {
    if (!work || !rail) return;
    rail.style.transform = "";
    work.style.height = "";
    let pinOk = !reduce && window.innerWidth > 860 && window.innerHeight >= 640;
    work.classList.toggle("is-pinned", pinOk);
    // Só fixa se o trilho couber na altura da tela
    if (pinOk && rail.offsetHeight > window.innerHeight - 100) pinOk = false;
    work.classList.toggle("is-pinned", pinOk);
    if (!pinOk) {
      workDist = 0;
      return;
    }
    workDist = Math.max(0, rail.scrollWidth - window.innerWidth);
    work.style.height = `${window.innerHeight + workDist}px`;
  };

  if (scroller) {
    scroller.addEventListener(
      "scroll",
      () => {
        if (workDist) return;
        const max = scroller.scrollWidth - scroller.clientWidth;
        setMeter(max > 0 ? scroller.scrollLeft / max : 0);
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------------
     Experiência: ano gigante e linha que preenche
     ------------------------------------------------------------------------ */
  const yearBox = $(".year-big");
  const roles = $$(".role[data-year]");
  const timeline = $(".timeline");
  const tlFill = $(".timeline-fill");
  if (yearBox && roles.length) {
    const spans = roles.map((role) => {
      const span = document.createElement("span");
      span.textContent = role.dataset.year;
      yearBox.appendChild(span);
      return span;
    });
    let current = -1;
    const activate = (i) => {
      if (i === current) return;
      spans.forEach((s, j) => {
        s.classList.toggle("on", j === i);
        s.classList.toggle("off", j < i);
      });
      roles.forEach((r, j) => r.classList.toggle("on", j === i));
      current = i;
    };
    activate(0);
    const roleIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) activate(roles.indexOf(e.target));
        });
      },
      { rootMargin: "-40% 0px -50% 0px" }
    );
    roles.forEach((r) => roleIO.observe(r));
  }

  /* ------------------------------------------------------------------------
     Antes / depois
     ------------------------------------------------------------------------ */
  const compare = $("#compare");
  if (compare) {
    const toggle = $(".toggle", compare);
    const thumb = $(".toggle-thumb", compare);
    const note = $(".compare-note", compare);
    const btns = $$(".toggle button", compare);
    const place = () => {
      const active = btns.find((b) => b.getAttribute("aria-pressed") === "true");
      if (!active || !thumb) return;
      thumb.style.width = `${active.offsetWidth}px`;
      thumb.style.transform = `translateX(${active.offsetLeft - 4}px)`;
    };
    toggle.hidden = false;
    if (note) note.hidden = false;
    compare.dataset.view = "modern";
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (compare.dataset.view === btn.dataset.view) return;
        btns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        place();
        compare.classList.add("swap");
        setTimeout(() => {
          compare.dataset.view = btn.dataset.view;
          compare.classList.remove("swap");
        }, reduce ? 0 : 200);
      });
    });
    requestAnimationFrame(place);
    window.addEventListener("resize", place);
    // A troca de idioma muda a largura dos botões
    $$(".lang-btn").forEach((b) => b.addEventListener("click", () => requestAnimationFrame(place)));
    if (document.fonts) document.fonts.ready.then(place);
  }

  /* ------------------------------------------------------------------------
     Cabeçalho, progresso e seção ativa
     ------------------------------------------------------------------------ */
  const header = $(".site-header");
  const progress = $(".scroll-progress");
  const navMap = new Map();
  $$(".main-nav a[href^='#']").forEach((a) => {
    const target = document.getElementById(a.getAttribute("href").slice(1));
    if (target) navMap.set(target, a);
  });
  if (navMap.size) {
    const navIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          const link = navMap.get(e.target);
          if (link) link.classList.toggle("is-active", e.isIntersecting);
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    navMap.forEach((_, section) => navIO.observe(section));
  }

  let ticking = false;
  const onScroll = () => {
    ticking = false;
    const y = window.scrollY;
    if (header) header.classList.toggle("scrolled", y > 24);
    if (progress) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    }
    if (canvas && hero && heroVisible && !reduce) {
      canvas.style.transform = `translate3d(0, ${y * 0.35}px, 0)`;
      canvas.style.opacity = String(clamp(1 - y / (hero.offsetHeight * 0.9), 0, 1));
    }
    if (workDist) {
      const p = clamp((y - work.offsetTop) / workDist, 0, 1);
      rail.style.transform = `translate3d(${-p * workDist}px, 0, 0)`;
      setMeter(p);
    }
    if (timeline && tlFill) {
      const r = timeline.getBoundingClientRect();
      const p = clamp((window.innerHeight * 0.55 - r.top) / r.height, 0, 1);
      tlFill.style.transform = `scaleY(${p})`;
    }
  };
  const requestTick = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(onScroll);
    }
  };

  setupWork();
  onScroll();
  window.addEventListener("scroll", requestTick, { passive: true });
  let workTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(workTimer);
    workTimer = setTimeout(() => {
      setupWork();
      onScroll();
    }, 150);
  });
  window.addEventListener("load", () => {
    setupWork();
    onScroll();
  });
  // A troca de idioma muda a largura dos cartões
  $$(".lang-btn").forEach((b) =>
    b.addEventListener("click", () =>
      requestAnimationFrame(() => {
        setupWork();
        onScroll();
      })
    )
  );
})();
