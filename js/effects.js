/* Efectos visuales: partículas, cursor, revelado al hacer scroll, contadores,
   inclinación 3D, barra de EXP, máquina de escribir y avisos del sistema. */
(function () {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  /* ---------- Partículas de maná (canvas) ---------- */
  function particles(canvas, rgbPrimary, rgbAccent) {
    if (!canvas || reduced) return;
    const ctx = canvas.getContext('2d');
    let w = 0;
    let h = 0;
    let dpr = 1;
    let parts = [];
    const mouse = { x: -9999, y: -9999 };

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.width = Math.floor(window.innerWidth * dpr);
      h = canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      const count = Math.min(140, Math.floor((window.innerWidth * window.innerHeight) / 11000));
      parts = Array.from({ length: count }, () => spawn(true));
    }
    function spawn(anywhere) {
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : h + 10 * dpr,
        r: (Math.random() * 1.8 + 0.4) * dpr,
        vy: -(Math.random() * 0.45 + 0.12) * dpr,
        vx: (Math.random() - 0.5) * 0.15 * dpr,
        a: Math.random() * 0.6 + 0.2,
        tw: Math.random() * Math.PI * 2,
        purple: Math.random() < 0.18,
      };
    }
    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.tw += 0.03;
        p.x += p.vx + Math.sin(p.tw) * 0.15 * dpr;
        p.y += p.vy;
        // se apartan suavemente del ratón
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        const rad = 120 * dpr;
        if (d2 < rad * rad) {
          const f = (1 - Math.sqrt(d2) / rad) * 1.6;
          p.x += (dx / (Math.sqrt(d2) + 0.01)) * f;
          p.y += (dy / (Math.sqrt(d2) + 0.01)) * f;
        }
        if (p.y < -10 || p.x < -10 || p.x > w + 10) parts[i] = spawn(false);
        const alpha = p.a * (0.6 + Math.sin(p.tw) * 0.4);
        const rgb = p.purple ? rgbAccent : rgbPrimary;
        ctx.beginPath();
        ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
        ctx.shadowBlur = 12 * dpr;
        ctx.shadowColor = `rgba(${rgb}, 1)`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(frame);
    }
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', (e) => {
      mouse.x = e.clientX * dpr;
      mouse.y = e.clientY * dpr;
    });
    resize();
    requestAnimationFrame(frame);
  }

  /* ---------- Halo del cursor ---------- */
  function cursor(el) {
    if (!el || !finePointer || reduced) return;
    let x = 0;
    let y = 0;
    let tx = 0;
    let ty = 0;
    window.addEventListener('pointermove', (e) => {
      tx = e.clientX;
      ty = e.clientY;
      el.classList.add('on');
    });
    document.addEventListener('pointerleave', () => el.classList.remove('on'));
    (function loop() {
      x += (tx - x) * 0.15;
      y += (ty - y) * 0.15;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      requestAnimationFrame(loop);
    })();
  }

  /* ---------- Revelado al entrar en pantalla ---------- */
  function reveal(root, onSection) {
    const els = root.querySelectorAll('.reveal, .log, [data-count]');
    if (reduced || !('IntersectionObserver' in window)) {
      els.forEach((el) => {
        el.classList.add('in');
        if (el.dataset.count) el.textContent = el.dataset.count + (el.dataset.suffix || '');
      });
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          if (e.target.dataset.count) countUp(e.target);
          io.unobserve(e.target);
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );
    els.forEach((el) => io.observe(el));

    // Aviso del sistema la primera vez que se ve cada sección
    if (onSection) {
      const seen = new Set();
      const so = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting && !seen.has(e.target.id)) {
              seen.add(e.target.id);
              onSection(e.target);
            }
          });
        },
        { threshold: 0.35 },
      );
      root.querySelectorAll('section[data-notify]').forEach((s) => so.observe(s));
    }
  }

  function countUp(el) {
    const target = Number(el.dataset.count) || 0;
    const suffix = el.dataset.suffix || '';
    const dur = 1600;
    const t0 = performance.now();
    (function step(t) {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 4);
      el.textContent = Math.round(target * eased) + suffix;
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- Tarjetas con inclinación 3D y foco de luz ---------- */
  function tilt(cards) {
    if (!finePointer || reduced) return;
    cards.forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', px * 100 + '%');
        card.style.setProperty('--my', py * 100 + '%');
        card.style.transform = `rotateX(${(0.5 - py) * 9}deg) rotateY(${(px - 0.5) * 11}deg) translateY(-4px)`;
      });
      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }

  /* ---------- Barra de EXP (progreso de scroll) + sección activa ---------- */
  function scrollUI({ bar, label, nav, links, onEnd }) {
    let ended = false;
    function update() {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const k = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (bar) bar.style.transform = `scaleX(${k})`;
      if (label) label.textContent = `EXP ${Math.round(k * 100)}%`;
      if (k > 0.985 && !ended) {
        ended = true;
        onEnd && onEnd();
      }
      // enlace activo
      let current = '';
      document.querySelectorAll('main section[id]').forEach((s) => {
        if (s.getBoundingClientRect().top < window.innerHeight * 0.4) current = s.id;
      });
      links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + current));
      // línea de tiempo que se llena
      document.querySelectorAll('.timeline').forEach((tl) => {
        const r = tl.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (window.innerHeight * 0.7 - r.top) / r.height));
        const fill = tl.querySelector('.timeline__line span');
        if (fill) fill.style.transform = `scaleY(${p})`;
      });
      if (nav) nav.style.background = window.scrollY > 30 ? '' : 'rgba(var(--surface-rgb), 0.25)';
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ---------- Máquina de escribir ---------- */
  function typewriter(el, text, speed = 26) {
    if (!el) return;
    if (reduced) {
      el.textContent = text;
      return;
    }
    el.textContent = '';
    const span = document.createElement('span');
    const caret = document.createElement('i');
    caret.className = 'caret';
    el.append(span, caret);
    let i = 0;
    (function next() {
      span.textContent = text.slice(0, i++);
      if (i <= text.length) setTimeout(next, speed + Math.random() * 30);
    })();
  }

  /* ---------- Avisos del sistema ---------- */
  function toast(container, title, msg) {
    if (!container) return;
    const t = document.createElement('div');
    t.className = 'toast sys';
    t.innerHTML = '<div class="sys__scan"></div><b></b><span></span>';
    t.querySelector('b').textContent = title;
    t.querySelector('span').textContent = msg;
    container.appendChild(t);
    // En móvil solo se ve el último aviso (no se amontonan encima del contenido); en escritorio, dos
    const max = window.matchMedia('(max-width: 600px)').matches ? 1 : 2;
    const all = [...container.children];
    all.slice(0, Math.max(all.length - max, 0)).forEach((old) => old.remove());
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3800);
  }

  function levelUp(el) {
    if (!el || reduced) return;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  /* ---------- Pantalla de arranque ---------- */
  function boot(el, enabled, minMs) {
    return new Promise((resolve) => {
      const finish = () => {
        el && el.classList.add('done');
        document.body.classList.remove('is-booting');
        resolve();
      };
      if (!enabled || reduced || !el) return finish();
      setTimeout(finish, minMs);
    });
  }

  window.FX = { particles, cursor, reveal, tilt, scrollUI, typewriter, toast, levelUp, boot, reduced };
})();
