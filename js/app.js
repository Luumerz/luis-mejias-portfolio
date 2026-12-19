/* Carga los datos del portfolio desde Odin (Supabase → get_public_site) y pinta la página.
   Orden de respaldo si no hay conexión: última copia buena guardada → js/fallback-data.js */
(function () {
  'use strict';

  const CFG = window.PORTFOLIO_CONFIG || {};
  const CACHE_KEY = 'portfolio-cache:' + (CFG.slug || 'local');
  const $ = (s, r = document) => r.querySelector(s);

  /* ---------- Utilidades ---------- */
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Solo enlaces seguros (evita javascript: y similares)
  const safeUrl = (u) => {
    const s = String(u || '').trim();
    return /^(https?:|mailto:|tel:)/i.test(s) ? s : '';
  };
  const hexToRgb = (hex) => {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return Number.isNaN(n) || h.length !== 6 ? null : `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  };
  const initials = (name) =>
    String(name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');

  const DEFAULTS = {
    colors: { bg: '#060607', surface: '#111113', text: '#e3e3e6', primary: '#b3b3b8', glow: '#636368', accent: '#8b8b90' },
    sections: { about: true, stats: true, skills: true, projects: true, experience: true, contact: true },
    effects: { boot: true, particles: true, cursor: true, notifications: true },
  };

  /* ---------- Vista previa desde Odin ----------
     Odin abre la web con ?preview=<llave temporal>: quien tiene acceso la ve aunque no esté publicada.
     La llave se guarda solo en esta pestaña y se quita de la barra de direcciones. */
  const PREVIEW = (() => {
    try {
      const u = new URL(location.href);
      const k = u.searchParams.get('preview');
      if (k) {
        sessionStorage.setItem('odin-preview', k);
        u.searchParams.delete('preview');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      }
      return sessionStorage.getItem('odin-preview') || null;
    } catch (_) {
      return null;
    }
  })();
  function showPreviewBadge() {
    if (document.getElementById('odin-preview-badge')) return;
    const b = document.createElement('div');
    b.id = 'odin-preview-badge';
    b.setAttribute('role', 'status');
    b.textContent = 'Vista previa desde Odin · esta web aún no está publicada';
    b.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:9999;padding:8px 14px;border-radius:999px;background:rgba(10,10,11,.92);color:#ececed;border:1px solid rgba(255,255,255,.18);font:600 12px/1.3 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none;max-width:calc(100vw - 32px)';
    document.body.appendChild(b);
  }

  /* ---------- Datos ---------- */
  async function fetchRemote() {
    if (!CFG.supabaseUrl || !CFG.supabaseKey || !CFG.slug) throw new Error('Sin configuración de Supabase');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/get_public_site`, {
        method: 'POST',
        headers: { apikey: CFG.supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_slug: CFG.slug, p_preview: PREVIEW }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json(); // null = sitio no publicado o módulo desactivado
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadSite() {
    try {
      const site = await fetchRemote();
      if (site === null) return { site: null, source: 'cerrado' };
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(site));
      } catch (_) {}
      return { site, source: 'odin' };
    } catch (err) {
      console.warn('[portfolio] No se pudo leer de Odin, se usan datos de respaldo:', err.message);
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        if (cached) return { site: cached, source: 'cache' };
      } catch (_) {}
      return { site: window.PORTFOLIO_FALLBACK || null, source: 'respaldo' };
    }
  }

  /** Normaliza lo que llega de Odin: colecciones → objeto cómodo con valores por defecto. */
  function normalize(site) {
    const d = (site && site.data) || {};
    const settings = (d.settings && d.settings[0]) || {};
    return {
      profile: (d.profile && d.profile[0]) || {},
      settings: {
        colors: { ...DEFAULTS.colors, ...settings.colors },
        sections: { ...DEFAULTS.sections, ...settings.sections },
        effects: { ...DEFAULTS.effects, ...settings.effects },
      },
      stats: d.stats || [],
      skills: d.skills || [],
      projects: d.projects || [],
      experience: d.experience || [],
      socials: d.socials || [],
    };
  }

  /* ---------- Tema ---------- */
  function applyTheme(colors) {
    const root = document.documentElement.style;
    for (const [k, v] of Object.entries(colors)) {
      root.setProperty('--' + k, v);
      const rgb = hexToRgb(v);
      if (rgb) root.setProperty(`--${k}-rgb`, rgb);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', colors.bg);
  }

  /* ---------- Plantillas ---------- */
  const sys = (title, body, extra = '', ico = '!') =>
    `<div class="sys ${extra}"><div class="sys__scan"></div>${title ? `<div class="sys__head"><span class="ico">${ico}</span>${esc(title)}</div>` : ''}${body}</div>`;

  const sectionTitle = (kicker, title) => `<h2 class="section__title reveal"><span><small>${esc(kicker)}</small>${esc(title)}</span></h2>`;

  function heroHTML(p) {
    const parts = String(p.name || 'Jugador').trim().split(/\s+/);
    const first = parts.shift();
    const rest = parts.join(' ');
    const avatar = safeUrl(p.avatar) ? `<img src="${esc(p.avatar)}" alt="${esc(p.name)}" />` : esc(initials(p.name));
    const rows = [
      ['Nombre', esc(p.name)],
      ['Clase', esc(p.role)],
      ['Título', esc(p.title)],
      ['Nivel', `<span class="lvl">${esc(p.level ?? 1)}</span>`],
      ['Rango', `<span class="rank-badge">${esc(p.rank || 'E')}</span>`],
    ].filter(([, v]) => v && v !== '');
    return `
      <section class="section hero" id="inicio">
        <div>
          <div class="hero__kicker reveal">Jugador detectado</div>
          <h1 class="hero__name reveal" style="--d:.1s"><span>${esc(first)}</span>${rest ? `<span class="glow-text">${esc(rest)}</span>` : ''}</h1>
          <div class="hero__role reveal" style="--d:.2s">${esc(p.role)}</div>
          <p class="hero__typed reveal" style="--d:.3s" id="typed"></p>
          <div class="hero__actions reveal" style="--d:.4s">
            <a class="btn" href="#misiones">Ver misiones ›</a>
            <a class="btn btn--ghost" href="#contacto">Contactar</a>
          </div>
          ${p.available ? `<div class="hero__available reveal" style="--d:.5s"><i></i>Disponible para nuevos proyectos</div>` : ''}
        </div>
        <div class="status reveal from-right" style="--d:.25s">
          ${sys(
            'Estado',
            `<div class="status__avatar"><div class="gate-glow"></div><div class="gate"></div><div class="status__portrait">${avatar}</div></div>
             <dl class="status__rows">${rows.map(([k, v]) => `<div class="status__row"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`,
          )}
        </div>
        <div class="scroll-hint" aria-hidden="true">SCROLL<i></i></div>
      </section>`;
  }

  function statsHTML(stats) {
    if (!stats.length) return '';
    return `
      <section class="section stats" id="estadisticas" aria-label="Estadísticas">
        ${stats
          .map(
            (s, i) =>
              `<div class="reveal zoom" style="--d:${i * 0.1}s">${sys('', `<div class="stat"><div class="stat__value" data-count="${Number(s.value) || 0}" data-suffix="${esc(s.suffix)}">0</div><div class="stat__label">${esc(s.label)}</div></div>`)}</div>`,
          )
          .join('')}
      </section>`;
  }

  function aboutHTML(p) {
    const info = [
      ['Ubicación', esc(p.location)],
      ['Email', p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''],
      ['Estado', p.available ? 'Aceptando misiones' : 'En una misión'],
      ['Currículum', safeUrl(p.cv) ? `<a href="${esc(p.cv)}" target="_blank" rel="noopener">Descargar CV ›</a>` : ''],
    ].filter(([, v]) => v);
    return `
      <section class="section" id="sobre-mi" data-notify="Sobre mí">
        ${sectionTitle('// Información del jugador', 'Sobre mí')}
        <div class="about">
          <div class="reveal from-left">${sys('Perfil', `<p class="about__bio">${esc(p.bio)}</p>`)}</div>
          <div class="reveal from-right" style="--d:.15s">${sys('Datos', `<dl class="info">${info.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`, '', 'i')}</div>
        </div>
      </section>`;
  }

  function skillsHTML(skills) {
    if (!skills.length) return '';
    const groups = {};
    skills.forEach((s) => (groups[s.group || 'General'] = groups[s.group || 'General'] || []).push(s));
    return `
      <section class="section" id="habilidades" data-notify="Habilidades">
        ${sectionTitle('// Atributos', 'Habilidades')}
        <div class="skills">
          ${Object.entries(groups)
            .map(
              ([g, list], i) => `
            <div class="skill-group reveal" style="--d:${i * 0.12}s">${sys(
              g,
              list
                .map((s) => {
                  const lv = Math.max(0, Math.min(100, Number(s.level) || 0));
                  return `<div class="skill"><div class="skill__top"><span>${esc(s.name)}</span><span class="skill__val">${lv}</span></div><div class="skill__bar"><span style="--w:${lv}%"></span></div></div>`;
                })
                .join(''),
              '',
              '+',
            )}</div>`,
            )
            .join('')}
        </div>
      </section>`;
  }

  function projectsHTML(projects) {
    if (!projects.length) return '';
    const sorted = [...projects].sort((a, b) => (b.featured === true) - (a.featured === true) || (b.year || 0) - (a.year || 0));
    const types = [...new Set(sorted.map((p) => p.type || 'Otros'))];
    return `
      <section class="section" id="misiones" data-notify="Misiones">
        ${sectionTitle('// Registro de misiones', 'Misiones completadas')}
        ${types.length > 1 ? `<div class="filters reveal" role="tablist"><button class="chip active" data-filter="*">Todas</button>${types.map((t) => `<button class="chip" data-filter="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
        <div class="quests">
          ${sorted
            .map((p, i) => {
              const tags = String(p.tags || '')
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean);
              const url = safeUrl(p.url);
              return `
            <article class="quest sys reveal" style="--d:${(i % 3) * 0.1}s" data-type="${esc(p.type || 'Otros')}">
              <div class="sys__scan"></div><div class="spot"></div>
              <div class="quest__top"><span class="rank-badge">${esc(p.rank || 'B')}</span><span class="quest__type">${esc(p.type || 'Otros')}</span>${p.featured ? '<span class="quest__featured">★ Destacada</span>' : ''}<span class="quest__year">${esc(p.year || '')}</span></div>
              <h3>${esc(p.title)}</h3>
              ${p.client ? `<div class="quest__client">Cliente: ${esc(p.client)}</div>` : ''}
              ${p.description ? `<p>${esc(p.description)}</p>` : ''}
              <div class="quest__status">✓ MISIÓN COMPLETADA</div>
              ${tags.length ? `<div class="tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
              ${url ? `<a class="quest__link" href="${esc(url)}" target="_blank" rel="noopener">Ver proyecto ›</a>` : ''}
            </article>`;
            })
            .join('')}
        </div>
      </section>`;
  }

  function experienceHTML(list) {
    if (!list.length) return '';
    return `
      <section class="section" id="experiencia" data-notify="Experiencia">
        ${sectionTitle('// Historial', 'Experiencia')}
        <div class="timeline">
          <div class="timeline__line"><span></span></div>
          ${list
            .map(
              (x, i) => `
            <div class="log reveal from-left" style="--d:${i * 0.08}s">${sys(
              '',
              `<div class="log__when">${esc(x.start)} — ${esc(x.end)}</div><h3>${esc(x.role)}</h3><div class="log__company">${esc(x.company)}</div>${x.description ? `<p>${esc(x.description)}</p>` : ''}`,
            )}</div>`,
            )
            .join('')}
        </div>
      </section>`;
  }

  function contactHTML(p, socials) {
    const links = socials.map((s) => ({ ...s, url: safeUrl(s.url) })).filter((s) => s.url);
    return `
      <section class="section" id="contacto" data-notify="Contacto">
        ${sectionTitle('// Nueva misión disponible', 'Contacto')}
        <div class="contact reveal zoom">
          ${sys(
            'Aviso',
            `<p class="contact__q">¿Tienes un proyecto en mente?</p>
             <p class="contact__sub">Se ha generado una nueva misión. ¿Aceptas?</p>
             <div class="contact__actions">
               ${p.email ? `<a class="btn" href="mailto:${esc(p.email)}">Aceptar</a>` : ''}
               <a class="btn btn--ghost" href="#inicio">Rechazar</a>
             </div>
             ${links.length ? `<div class="socials">${links.map((s) => `<a class="social" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join('')}</div>` : ''}`,
          )}
        </div>
      </section>`;
  }

  /* ---------- Render ---------- */
  function render(m) {
    const p = m.profile;
    const on = m.settings.sections;
    document.title = `${p.name || 'Portfolio'} · Portfolio`;
    $('#brand-name').textContent = p.name || 'Portfolio';
    $('#nav-level').textContent = 'EXP 0%';

    const html = [heroHTML(p)];
    if (on.stats) html.push(statsHTML(m.stats));
    if (on.about && p.bio) html.push(aboutHTML(p));
    if (on.skills) html.push(skillsHTML(m.skills));
    if (on.projects) html.push(projectsHTML(m.projects));
    if (on.experience) html.push(experienceHTML(m.experience));
    if (on.contact) html.push(contactHTML(p, m.socials));
    $('#app').innerHTML = html.join('');

    // menú
    const nav = [...document.querySelectorAll('main section[id]')]
      .filter((s) => s.id !== 'estadisticas')
      .map((s) => `<li><a href="#${s.id}">${esc(s.dataset.notify || 'Inicio')}</a></li>`);
    $('#nav-links').innerHTML = nav.join('');
    $('#footer').textContent = `© ${new Date().getFullYear()} ${p.name || ''} · [ Sistema activo ]`;
  }

  function wire(m) {
    const fx = m.settings.effects;
    const app = $('#app');
    const toasts = $('#toasts');

    FX.reveal(app, fx.notifications ? (s) => FX.toast(toasts, '[ SISTEMA ]', `Has descubierto: ${s.dataset.notify}`) : null);
    FX.tilt(document.querySelectorAll('.quest'));
    FX.scrollUI({
      bar: $('#exp-bar'),
      label: $('#nav-level'),
      nav: $('#nav'),
      links: [...document.querySelectorAll('#nav-links a')],
      onEnd: () => FX.levelUp($('#levelup')),
    });
    if (fx.particles) FX.particles($('#mana'), getVar('--primary-rgb'), getVar('--accent-rgb'));
    if (fx.cursor) FX.cursor($('.cursor-glow'));

    // filtros de misiones
    app.querySelectorAll('.chip').forEach((chip) =>
      chip.addEventListener('click', () => {
        app.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
        const f = chip.dataset.filter;
        app.querySelectorAll('.quest').forEach((q) => q.classList.toggle('hidden', f !== '*' && q.dataset.type !== f));
      }),
    );

    // menú móvil
    const navEl = $('#nav');
    const toggle = $('#nav-toggle');
    toggle.addEventListener('click', () => {
      const open = navEl.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    $('#nav-links').addEventListener('click', (e) => {
      if (e.target.closest('a')) navEl.classList.remove('open');
    });
  }

  const getVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  function renderClosed() {
    $('#nav').style.display = 'none';
    $('#app').innerHTML = `<div class="closed">${sys('Sistema', '<p>Este portal está cerrado por ahora.</p>')}</div>`;
  }

  /* ---------- Arranque ---------- */
  async function start() {
    const t0 = performance.now();
    const { site, source } = await loadSite();
    document.documentElement.dataset.source = source; // útil para depurar: odin | cache | respaldo | cerrado

    if (!site) {
      renderClosed();
      await FX.boot($('#boot'), false, 0);
      return;
    }
    if (site.preview) showPreviewBadge();
    const model = normalize(site);
    applyTheme(model.settings.colors);
    render(model);
    const elapsed = performance.now() - t0;
    // La animación completa solo en la primera visita de la sesión
    let seen = false;
    try {
      seen = sessionStorage.getItem('booted') === '1';
      sessionStorage.setItem('booted', '1');
    } catch (_) {}
    await FX.boot($('#boot'), model.settings.effects.boot && !seen, Math.max(0, 2500 - elapsed));
    wire(model);
    FX.typewriter($('#typed'), model.profile.tagline || '');
    if (model.settings.effects.notifications) {
      setTimeout(() => FX.toast($('#toasts'), '[ SISTEMA ]', source === 'odin' ? 'Datos sincronizados con el sistema.' : 'Modo sin conexión: mostrando la última copia.'), 600);
    }
  }

  start();
})();
