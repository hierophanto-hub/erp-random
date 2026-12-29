/* ERP Cuba Pro — Shell, navegación, tema, periodo y ciclo de vida (Fase rediseño) */
(function () {
  'use strict';

  const TABS = [
    { id: 'inicio', label: 'Inicio', icon: 'house', sub: null },
    { id: 'ventas', label: 'Ventas', icon: 'shopping-bag', sub: 'sales' },
    { id: 'inventario', label: 'Inventario', icon: 'package', sub: 'inventory' },
    { id: 'finanzas', label: 'Finanzas', icon: 'wallet', sub: 'expenses' },
    { id: 'fiscal', label: 'Fiscal', icon: 'landmark', sub: 'dj' },
  ];

  const SUBS = {
    ventas: [
      { id: 'sales', label: 'Ventas' },
      { id: 'crm', label: 'Clientes' },
      { id: 'profitability', label: 'Rentabilidad' },
    ],
    inventario: [
      { id: 'inventory', label: 'Productos' },
      { id: 'purchases', label: 'Compras' },
      { id: 'costsheet', label: 'Análisis' },
    ],
    finanzas: [
      { id: 'expenses', label: 'Gastos' },
      { id: 'payroll', label: 'Nómina' },
      { id: 'cashflow', label: 'Caja' },
      { id: 'income', label: 'Resultados' },
    ],
    fiscal: [
      { id: 'dj', label: 'Declaración Jurada' },
      { id: 'config', label: 'Config. Fiscal' },
      { id: 'glossary', label: 'Glosario' },
    ],
  };

  const UI_KEY = 'erp_ui_v1';
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  const App = window.App = {
    token: 0,
    pendingLayerPops: 0,
    navigate, refresh, render, runAction,
  };

  /* ---------- Persistencia de UI ---------- */
  function subsValid(tab) {
    const valid = SUBS[tab] || [];
    const cur = state.ui.subs[tab];
    if (valid.some((s) => s.id === cur)) return cur;
    const def = TABS.find((t) => t.id === tab);
    return def && def.sub ? def.sub : null;
  }

  function loadUI() {
    const saved = store.get(UI_KEY, {}) || {};
    state.ui.tab = TABS.some((t) => t.id === saved.tab) ? saved.tab : 'inicio';
    state.ui.subs = {};
    ['ventas', 'inventario', 'finanzas', 'fiscal'].forEach((tab) => {
      const v = saved.subs && saved.subs[tab];
      if (v) state.ui.subs[tab] = v;
      state.ui.subs[tab] = subsValid(tab);
    });
    state.ui.theme = ['light', 'dark', 'auto'].indexOf(saved.theme) >= 0 ? saved.theme : 'light';
  }

  function saveUI() {
    store.set(UI_KEY, { tab: state.ui.tab, subs: state.ui.subs, theme: state.ui.theme });
  }

  function currentSub() {
    const tab = state.ui.tab;
    if (tab === 'inicio') return 'dashboard';
    return subsValid(tab) || 'dashboard';
  }

  /* ---------- Insets nativos (shell Android edge-to-edge) ---------- */
  function applyNativeInsets(insets) {
    if (!insets) return;
    const root = document.documentElement;
    const px = (v) => {
      const n = Number(v);
      return (isFinite(n) && n > 0 ? n : 0).toFixed(2) + 'px';
    };
    root.style.setProperty('--inset-top', px(insets.top));
    root.style.setProperty('--inset-bottom', px(insets.bottom));
    root.style.setProperty('--inset-left', px(insets.left));
    root.style.setProperty('--inset-right', px(insets.right));
    root.style.setProperty('--inset-ime', px(insets.ime));
    if (document.body) document.body.classList.toggle('ime-open', (Number(insets.ime) || 0) > 8);
  }
  window.__erpNativeInsets = applyNativeInsets;
  function syncNativeInsets() {
    const AB = window.ERPAndroid;
    if (!AB || typeof AB.getInsets !== 'function') return;
    try { applyNativeInsets(JSON.parse(AB.getInsets())); } catch (e) { /* bridge no disponible */ }
  }

  /* ---------- Tema ---------- */
  function resolvedTheme() {
    if (state.ui.theme === 'auto') return mq && mq.matches ? 'dark' : 'light';
    return state.ui.theme;
  }
  function themeName() {
    return state.ui.theme === 'auto' ? 'Automático (sistema)' : state.ui.theme === 'dark' ? 'Oscuro' : 'Claro';
  }
  function applyTheme() {
    const resolved = resolvedTheme();
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0B1210' : '#F4F7F6');
    const AB = window.ERPAndroid;
    if (AB && typeof AB.setTheme === 'function') {
      try { AB.setTheme(resolved === 'dark' ? 'dark' : 'light'); } catch (e) { /* bridge no disponible */ }
    }
    const btn = document.getElementById('theme-btn');
    if (btn) {
      btn.innerHTML = ic(state.ui.theme === 'auto' ? 'sun-moon' : resolved === 'dark' ? 'moon' : 'sun');
      btn.setAttribute('aria-label', `Tema: ${themeName()}. Tocar para cambiar`);
      btn.setAttribute('title', `Tema: ${themeName()}`);
      UI.icons();
    }
    try {
      if (window.Chart) {
        Chart.defaults.color = cssTextColor();
      }
    } catch (e) { /* sin Chart */ }
    const SB = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.StatusBar;
    if (SB && SB.setStyle) { try { SB.setStyle({ style: resolved === 'dark' ? 'DARK' : 'LIGHT' }); } catch (e) {} }
  }
  function cssTextColor() {
    try { return getComputedStyle(document.documentElement).getPropertyValue('--text-2').trim() || '#64736C'; } catch (e) { return '#64736C'; }
  }
  function toggleTheme() {
    const order = ['light', 'dark', 'auto'];
    state.ui.theme = order[(order.indexOf(state.ui.theme) + 1) % order.length];
    saveUI();
    applyTheme();
    UI.toast(`Tema: ${themeName()}`, 'info');
    keepScrollRender();
  }

  /* ---------- Render ---------- */
  function renderTabs() {
    const nav = document.getElementById('tabbar');
    const active = state.ui.tab;
    nav.innerHTML = TABS.map((t) => `
      <button type="button" class="tab${t.id === active ? ' active' : ''}" data-action="go-tab" data-tab="${t.id}" aria-current="${t.id === active ? 'page' : 'false'}" aria-label="${t.label}">
        <span class="tab-ic">${ic(t.icon)}</span><span>${t.label}</span>
      </button>`).join('');
  }

  function renderSubtabs() {
    const el = document.getElementById('subtabs');
    const tab = state.ui.tab;
    const subs = SUBS[tab] || [];
    if (!subs.length) { el.innerHTML = ''; return; }
    const cur = currentSub();
    el.innerHTML = subs.map((s) => `
      <button type="button" class="seg-pill${s.id === cur ? ' active' : ''}" data-action="go-sub" data-sub="${s.id}" aria-pressed="${s.id === cur}">${esc(s.label)}</button>`).join('');
  }

  function renderMeta(screen) {
    const el = document.getElementById('appbar-meta');
    let html = '';
    if (screen && screen.period) {
      html += `<button type="button" class="period-pill" data-action="open-period" aria-label="Cambiar periodo de análisis">${ic('calendar-days')}<span>${esc(state.period.label)}</span>${ic('chevron-down', 'chev')}</button>`;
    }
    el.innerHTML = html;
  }

  function closeFabMenu() {
    document.body.classList.remove('fab-open');
    const fab = document.getElementById('fab');
    if (fab) fab.setAttribute('aria-expanded', 'false');
  }
  function toggleFabMenu() {
    const open = !document.body.classList.contains('fab-open');
    document.body.classList.toggle('fab-open', open);
    const fab = document.getElementById('fab');
    if (fab) fab.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function renderFab(screen, deferReveal) {
    const fab = document.getElementById('fab');
    const label = document.getElementById('fab-label');
    closeFabMenu();
    if (!fab) return;
    const isHomeSpeedDial = state.ui.tab === 'inicio';
    document.body.classList.toggle('has-fab', !!(screen && screen.fab) || isHomeSpeedDial);
    if (isHomeSpeedDial) {
      fab.classList.remove('hidden');
      fab.classList.add('fab-circle');
      fab.dataset.fab = '__speeddial__';
      label.textContent = 'Nuevo';
      fab.setAttribute('aria-label', 'Acciones rápidas');
      const icEl = fab.querySelector('.fab-ic');
      if (icEl) icEl.innerHTML = ic('plus');
    } else if (screen && screen.fab) {
      fab.classList.remove('hidden', 'fab-circle');
      fab.dataset.fab = screen.fab.action;
      label.textContent = screen.fab.label;
      fab.setAttribute('aria-label', screen.fab.label);
      const icEl = fab.querySelector('.fab-ic');
      if (icEl) icEl.innerHTML = ic(screen.fab.icon || 'plus');
    } else {
      fab.classList.add('hidden');
      fab.classList.remove('fab-circle');
      fab.dataset.fab = '';
    }
    if (deferReveal) {
      fab.classList.add('switching');
    } else {
      fab.classList.remove('switching');
    }
  }

  async function render() {
    const token = ++App.token;
    UI.destroyCharts();
    const tab = state.ui.tab;
    const sub = currentSub();
    const screen = Screens[sub] || Screens.dashboard;
    const titleEl = document.getElementById('page-title');
    if (titleEl) titleEl.textContent = screen.title || 'ERP Cuba Menta';
    const tabEl = document.getElementById('appbar-tab');
    if (tabEl) {
      const tabDef = TABS.find((t) => t.id === tab);
      tabEl.textContent = tab === 'inicio' ? 'ERP Cuba Menta' : (tabDef ? tabDef.label : 'ERP Cuba Menta');
    }
    renderTabs();
    renderSubtabs();
    renderMeta(screen);
    renderFab(screen, true);
    const view = document.getElementById('view');
    view.innerHTML = UI.skeleton();
    UI.icons();
    if (!screen || typeof screen.render !== 'function') {
      view.innerHTML = `<div class="screen">${UI.alert('Módulo no disponible.', 'rose', 'alert-triangle')}</div>`;
      return;
    }
    try {
      await screen.render(view, token);
      if (token === App.token) {
        UI.icons();
        const fabEl = document.getElementById('fab');
        if (fabEl) requestAnimationFrame(() => fabEl.classList.remove('switching'));
      }
    } catch (err) {
      if (token !== App.token) return;
      console.error(err);
      view.innerHTML = `<div class="screen">
        ${UI.alert(`<b>No se pudo cargar el módulo.</b><br>${esc(err && err.message ? err.message : 'Error inesperado')}`, 'rose', 'alert-triangle')}
        <button type="button" class="btn btn-soft" data-action="refresh">${ic('refresh-cw')} Reintentar</button>
      </div>`;
      UI.icons();
    }
  }

  async function refresh(showToast) {
    if (showToast) UI.toast('Datos actualizados');
    try { state.config = await api('/api/config'); } catch (e) { /* seguimos con la caché */ }
    await render();
  }

  async function keepScrollRender() {
    const y = window.scrollY || 0;
    await render();
    window.scrollTo(0, y);
  }
  App.keepScrollRender = keepScrollRender;

  /* ---------- Navegación ---------- */
  function navigate(tab, sub, opts) {
    opts = opts || {};
    if (!TABS.some((t) => t.id === tab)) tab = 'inicio';
    const validSubs = SUBS[tab] || [];
    let nextSub = null;
    if (tab === 'inicio') nextSub = 'dashboard';
    else if (sub && validSubs.some((s) => s.id === sub)) nextSub = sub;
    else nextSub = subsValid(tab);

    const same = state.ui.tab === tab && (tab === 'inicio' || currentSub() === nextSub);
    state.ui.tab = tab;
    if (tab !== 'inicio') state.ui.subs[tab] = nextSub;
    saveUI();

    if (!opts.fromHistory) {
      if (same) { render(); return; }
      try { history.pushState({ tab, sub: nextSub }, ''); } catch (e) { /* sin history */ }
      window.scrollTo(0, 0);
    }
    closeFabMenu();
    resetScrollChrome();
    render();
  }

  /* ---------- Cabecera colapsable y dock auto-ocultable ---------- */
  const CHROME = { lastY: 0, collapsed: false, dockHidden: false, raf: 0, acc: 0 };

  function setHeaderCollapsed(on) {
    on = !!on;
    if (CHROME.collapsed === on) return;
    CHROME.collapsed = on;
    document.body.classList.toggle('hdr-collapsed', on);
  }
  function setDockHidden(on) {
    on = !!on;
    if (CHROME.dockHidden === on) return;
    CHROME.dockHidden = on;
    document.body.classList.toggle('dock-hidden', on);
  }
  function resetScrollChrome() {
    CHROME.acc = 0;
    setHeaderCollapsed(false);
    setDockHidden(false);
    CHROME.lastY = 0;
  }
  function handleScroll() {
    if (CHROME.raf) return;
    const step = () => {
      CHROME.raf = 0;
      const doc = document.documentElement;
      const y = Math.max(0, window.scrollY || doc.scrollTop || 0);
      const dy = y - CHROME.lastY;
      const maxY = Math.max(0, doc.scrollHeight - window.innerHeight);
      const nearBottom = maxY > 0 && y >= maxY - 28;

      if (y <= 8) {
        CHROME.acc = 0;
        setHeaderCollapsed(false);
        setDockHidden(false);
      } else if (dy !== 0) {
        // Acumulador con histéresis: evita parpadeos y da tiempo a la transición líquida
        if ((dy > 0) !== (CHROME.acc > 0)) CHROME.acc = 0;
        CHROME.acc += dy;
        if (CHROME.acc > 220) CHROME.acc = 220;
        if (CHROME.acc < -220) CHROME.acc = -220;

        if (CHROME.acc > 10) {
          if (y > 18) setHeaderCollapsed(true);
          if (y > 96 && !UI.hasLayers() && !document.body.classList.contains('ime-open')) setDockHidden(true);
        } else if (CHROME.acc < -8) {
          setDockHidden(false);
          if (CHROME.collapsed && (y < 72 || CHROME.acc < -24)) setHeaderCollapsed(false);
        }
      }
      if (nearBottom) {
        setDockHidden(false);
        CHROME.acc = Math.max(CHROME.acc, 0);
      }
      CHROME.lastY = y;
    };
    if (typeof requestAnimationFrame === 'function') CHROME.raf = requestAnimationFrame(step);
    else step();
  }
  App.resetScrollChrome = resetScrollChrome;

  App.onLayerOpen = function () {
    setDockHidden(false);
    try { history.pushState({ tab: state.ui.tab, sub: currentSub(), layer: true }, ''); } catch (e) { /* sin history */ }
  };
  App.onLayerClose = function () {
    App.pendingLayerPops++;
    try { history.back(); } catch (e) { App.pendingLayerPops = Math.max(0, App.pendingLayerPops - 1); }
  };

  function onPopState(ev) {
    if (App.pendingLayerPops > 0) { App.pendingLayerPops--; return; }
    if (UI.hasLayers()) { UI.closeFromHistory(); return; }
    const st = ev.state;
    if (st && st.tab) { navigate(st.tab, st.sub, { fromHistory: true }); return; }
    if (state.ui.tab !== 'inicio') navigate('inicio', null, { fromHistory: true });
  }

  /* ---------- Periodo ---------- */
  function openPeriodSheet() {
    const cur = state.period;
    const rows = PERIOD_PRESETS.map((p) => {
      const r = computePeriod(p.key);
      const active = cur.preset === p.key;
      return `<button type="button" class="opt-row${active ? ' active' : ''}" data-action="apply-preset" data-preset="${p.key}">
        <span class="row-ic${active ? '' : ' neutral'}">${ic(p.icon)}</span>
        <span class="grow"><span class="row-title">${esc(p.label)}</span><span class="row-meta num">${r.start} → ${r.end}</span></span>
        ${active ? ic('check-circle-2', 'opt-check') : ic('chevron-right', 'chev-right')}
      </button>`;
    }).join('');
    const body = `<div class="sheet-stack-body">
      <div>${rows}</div>
      <div class="card tight" style="box-shadow:none;background:var(--surface-2)">
        <div class="card-title" style="font-size:14px">Rango personalizado</div>
        <div class="form-grid period-range" style="margin-top:10px">
          <div class="field"><label for="period-start">Desde</label><input class="input" id="period-start" type="date" value="${esc(cur.start)}" /></div>
          <div class="field"><label for="period-end">Hasta</label><input class="input" id="period-end" type="date" value="${esc(cur.end)}" /></div>
        </div>
        <button type="button" class="btn btn-primary" style="margin-top:12px" data-action="apply-custom">${ic('calendar-check')} Aplicar rango</button>
      </div>
      <div class="form-note">El periodo aplica a Inicio, Ventas, Compras, Gastos, Nómina, Caja, Resultados, Análisis y Rentabilidad. Se recuerda en este dispositivo.</div>
    </div>`;
    UI.sheet({ title: 'Periodo de análisis', sub: 'Elige el rango de fechas para los cálculos', body });
  }

  function applyPeriodChange() {
    UI.closeLayer();
    UI.toast(`Periodo: ${state.period.label}`, 'info');
    window.scrollTo(0, 0);
    render();
  }

  function applyPreset(preset) {
    if (!preset) return;
    setPeriod(preset);
    applyPeriodChange();
  }

  function applyCustom() {
    const sEl = document.getElementById('period-start');
    const eEl = document.getElementById('period-end');
    const s = sEl ? sEl.value : '';
    const e = eEl ? eEl.value : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e)) { UI.toast('Selecciona ambas fechas.', 'error'); return; }
    if (s > e) { UI.toast('La fecha inicial no puede ser posterior a la final.', 'error'); return; }
    setPeriod('CUSTOM', s, e);
    applyPeriodChange();
  }

  /* ---------- Acciones ---------- */
  function runAction(name) {
    if (!name) return;
    const fn = Actions[name];
    if (!fn) { UI.toast('Acción no disponible', 'warning'); return; }
    Promise.resolve().then(() => fn()).catch((err) => UI.toast((err && err.message) || String(err), 'error'));
  }
  App.runAction = runAction;

  const HANDLERS = {
    theme: toggleTheme,
    refresh: () => refresh(true),
    'open-period': openPeriodSheet,
    'apply-preset': (t) => applyPreset(t.dataset.preset),
    'apply-custom': applyCustom,
    'go-tab': (t) => navigate(t.dataset.tab),
    'go-sub': (t) => navigate(state.ui.tab, t.dataset.sub),
    go: (t) => navigate(t.dataset.tab, t.dataset.sub || null),
    fab: (t) => {
      const a = t.dataset.fab || '';
      if (a === '__speeddial__') { toggleFabMenu(); return; }
      runAction(a);
    },
    'fab-close': () => closeFabMenu(),
    'fab-pick': (t) => { closeFabMenu(); runAction(t.dataset.quick || ''); },
    quick: (t) => runAction(t.dataset.quick || ''),
  };

  /* ---------- Búsqueda local en listados ---------- */
  function applySearch(input) {
    const q = String(input.value || '').trim().toLowerCase();
    const scope = input.closest('.screen') || document.getElementById('view');
    const items = Array.from(scope.querySelectorAll('[data-search-item]'));
    let shown = 0;
    items.forEach((el) => {
      const hay = (el.dataset.search || el.textContent || '').toLowerCase();
      const ok = !q || hay.indexOf(q) >= 0;
      el.hidden = !ok;
      if (ok) shown++;
    });
    const cnt = scope.querySelector('[data-search-count]');
    if (cnt) cnt.textContent = q ? `${shown} / ${items.length}` : String(items.length);
    const emp = scope.querySelector('[data-search-empty]');
    if (emp) emp.hidden = !(q && shown === 0);
  }

  /* ---------- Eventos globales ---------- */
  function bindGlobalEvents() {
    document.addEventListener('click', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'close-sheet') return; // lo gestiona UI directamente
      const fn = HANDLERS[action] || Actions[action];
      if (!fn) return;
      e.preventDefault();
      try {
        const r = fn(target, e);
        if (r && typeof r.catch === 'function') r.catch((err) => UI.toast((err && err.message) || String(err), 'error'));
      } catch (err) {
        UI.toast((err && err.message) || String(err), 'error');
      }
    });

    document.addEventListener('input', (e) => {
      const input = e.target && e.target.closest ? e.target.closest('[data-search-input]') : null;
      if (input) applySearch(input);
    });

    document.addEventListener('submit', (e) => {
      const form = e.target && e.target.closest ? e.target.closest('form[data-form]') : null;
      if (!form) return;
      e.preventDefault();
      const fn = Actions['submit:' + form.dataset.form];
      if (!fn) return;
      try {
        const r = fn(form);
        if (r && typeof r.catch === 'function') r.catch((err) => UI.toast((err && err.message) || String(err), 'error'));
      } catch (err) {
        UI.toast((err && err.message) || String(err), 'error');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && UI.hasLayers()) UI.closeLayer({ force: true });
    });

    // Con edge-to-edge el campo enfocado fuera de una hoja debe quedar visible sobre el teclado
    document.addEventListener('focusin', (e) => {
      const t = e.target;
      if (!t || !t.matches) return;
      if (!t.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), select, textarea')) return;
      if (t.closest('.layer')) return;
      setTimeout(() => { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {} }, 320);
    });

    window.addEventListener('popstate', onPopState);
    window.addEventListener('scroll', handleScroll, { passive: true });
  }

  /* ---------- Arranque ---------- */
  async function init() {
    loadUI();
    loadPeriod();
    syncNativeInsets();
    applyTheme();
    history.replaceState({ tab: state.ui.tab, sub: currentSub() }, '');
    bindGlobalEvents();
    if (mq) {
      const onChange = () => {
        if (state.ui.theme === 'auto') { applyTheme(); keepScrollRender(); }
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
    try { state.config = await api('/api/config'); } catch (e) { console.warn('Config no disponible', e); }
    await render();

    // Desvanecimiento suave y breve del splash (0.65s + fade 0.32s)
    const splash = document.getElementById('splash');
    if (splash) {
      setTimeout(() => {
        splash.classList.add('hide');
        setTimeout(() => { if (splash.parentNode) splash.parentNode.removeChild(splash); }, 360);
      }, 650);
    }

    // Alerta si la base local estaba dañada (no se sobrescribió)
    if (window.ERP_DB_CORRUPTED) {
      setTimeout(() => {
        UI.toast('Se detectaron datos dañados en localStorage. Se conservó copia de seguridad; revisa Config. Fiscal.', 'error');
      }, 1050);
    } else if (window.ERP_NEEDS_ONBOARDING && window.ERP_BACKUP) {
      setTimeout(async () => {
        const useDemo = await UI.confirm({
          title: 'Bienvenido a ERP Cuba Menta',
          message: '¿Cómo prefieres empezar? Puedes explorar la app con datos demo saludables (2026) o empezar completamente vacío para registrar tu negocio.',
          confirmText: 'Ver datos demo',
          cancelText: 'Empezar vacío',
          tone: 'primary',
          icon: 'sparkles',
        });
        if (useDemo) window.ERP_BACKUP.initDemo();
        else window.ERP_BACKUP.initEmpty();
      }, 1050);
    }

    // Botón físico atrás (solo si el plugin nativo @capacitor/app está instalado)
    const CapApp = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.App;
    if (CapApp && CapApp.addListener) {
      try {
        CapApp.addListener('backButton', () => {
          if (document.body.classList.contains('fab-open')) { closeFabMenu(); return; }
          if (UI.hasLayers()) { history.back(); return; }
          if (state.ui.tab !== 'inicio') { history.back(); return; }
          if (CapApp.exitApp) CapApp.exitApp();
        });
      } catch (e) { /* plugin no disponible */ }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
