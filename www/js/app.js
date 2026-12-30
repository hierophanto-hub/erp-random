/* ERP Cuba Menta — Shell, navegación, tema, periodo y ciclo de vida */
(function () {
  'use strict';

  const TABS = [
    { id: 'inicio', label: 'Inicio', icon: 'house', sub: null },
    { id: 'movimientos', label: 'Movimientos', icon: 'arrow-left-right', sub: 'movimientos' },
    { id: 'productos', label: 'Productos', icon: 'package', sub: 'inventory' },
    { id: 'dinero', label: 'Dinero', icon: 'wallet', sub: 'cashflow' },
    { id: 'impuestos', label: 'Impuestos', icon: 'landmark', sub: 'dj' },
  ];

  const SUBS = {
    movimientos: [
      { id: 'movimientos', label: 'Todo' },
      { id: 'sales', label: 'Ventas' },
      { id: 'purchases', label: 'Compras' },
      { id: 'expenses', label: 'Gastos' },
    ],
    productos: [
      { id: 'inventory', label: 'Existencias' },
      { id: 'costsheet', label: 'Análisis y precios' },
      { id: 'profitability', label: 'Rentabilidad' },
    ],
    dinero: [
      { id: 'cashflow', label: 'Caja' },
      { id: 'income', label: 'Resultados' },
    ],
    impuestos: [
      { id: 'dj', label: 'Declaración Jurada' },
    ],
  };

  const DRAWER_ROUTES = {
    clientes: { label: 'Clientes', sub: 'crm' },
    nomina: { label: 'Nómina', sub: 'payroll' },
    negocio: { label: 'Mi negocio y régimen', sub: 'config' },
    ayuda: { label: 'Ayuda y glosario', sub: 'glossary' },
  };

  const LEGACY_MAP = {
    ventas: { _default: ['movimientos', 'sales'], sales: ['movimientos', 'sales'], crm: ['clientes', 'crm'], profitability: ['productos', 'profitability'] },
    inventario: { _default: ['productos', 'inventory'], inventory: ['productos', 'inventory'], purchases: ['movimientos', 'purchases'], costsheet: ['productos', 'costsheet'] },
    finanzas: { _default: ['dinero', 'cashflow'], expenses: ['movimientos', 'expenses'], payroll: ['nomina', 'payroll'], cashflow: ['dinero', 'cashflow'], income: ['dinero', 'income'] },
    fiscal: { _default: ['impuestos', 'dj'], dj: ['impuestos', 'dj'], config: ['negocio', 'config'], glossary: ['ayuda', 'glossary'] },
  };

  const UI_KEY = 'erp_ui_v1';
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const reduceMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const pageStartedAt = (window.performance && performance.now) ? performance.now() : Date.now();

  const App = window.App = {
    token: 0,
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
    state.ui.subs = {};
    const newTabs = ['movimientos', 'productos', 'dinero', 'impuestos'];
    newTabs.forEach((tab) => {
      const v = saved.subs && saved.subs[tab];
      if (v && (SUBS[tab] || []).some((s) => s.id === v)) state.ui.subs[tab] = v;
    });
    // Migración desde la navegación anterior (Ventas/Inventario/Finanzas/Fiscal)
    if (saved.subs && typeof saved.subs === 'object') {
      Object.keys(LEGACY_MAP).forEach((oldTab) => {
        const oldSub = saved.subs[oldTab];
        if (!oldSub) return;
        const m = LEGACY_MAP[oldTab][oldSub] || LEGACY_MAP[oldTab]._default;
        if (SUBS[m[0]]) state.ui.subs[m[0]] = m[1];
      });
    }
    newTabs.forEach((tab) => { state.ui.subs[tab] = subsValid(tab); });

    let savedTab = saved.tab;
    if (LEGACY_MAP[savedTab]) {
      const oldSub = (saved.subs && saved.subs[savedTab]) || null;
      const m = LEGACY_MAP[savedTab][oldSub] || LEGACY_MAP[savedTab]._default;
      savedTab = m[0];
      if (SUBS[m[0]]) state.ui.subs[m[0]] = m[1];
    }
    state.ui.tab = (TABS.some((t) => t.id === savedTab) || DRAWER_ROUTES[savedTab]) ? savedTab : 'inicio';
    state.ui.theme = ['light', 'dark', 'auto'].indexOf(saved.theme) >= 0 ? saved.theme : 'light';
  }

  let uiSaveWarned = false;
  function saveUI() {
    try {
      store.set(UI_KEY, { tab: state.ui.tab, subs: state.ui.subs, theme: state.ui.theme });
    } catch (e) {
      if (!uiSaveWarned && window.UI && UI.toast) { uiSaveWarned = true; UI.toast(e.message || 'No se pudo guardar la preferencia de interfaz.', 'warning'); }
    }
  }

  function currentSub() {
    const tab = state.ui.tab;
    if (tab === 'inicio') return 'dashboard';
    if (DRAWER_ROUTES[tab]) return DRAWER_ROUTES[tab].sub;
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

  function openDrawer() {
    closeFabMenu();
    document.body.classList.add('drawer-open');
    const dr = document.getElementById('side-drawer');
    const bd = document.getElementById('drawer-backdrop');
    if (dr) dr.setAttribute('aria-hidden', 'false');
    if (bd) bd.setAttribute('aria-hidden', 'false');
    UI.icons();
  }
  function closeDrawer() {
    document.body.classList.remove('drawer-open');
    const dr = document.getElementById('side-drawer');
    const bd = document.getElementById('drawer-backdrop');
    if (dr) dr.setAttribute('aria-hidden', 'true');
    if (bd) bd.setAttribute('aria-hidden', 'true');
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
    const isHomeSpeedDial = state.ui.tab === 'inicio' || (state.ui.tab === 'movimientos' && currentSub() === 'movimientos');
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
      fab.setAttribute('aria-label', screen.fab.label || 'Nuevo');
      const icEl = fab.querySelector('.fab-ic');
      if (icEl) icEl.innerHTML = ic(screen.fab.icon || 'plus');
    } else {
      fab.classList.add('hidden');
      fab.classList.remove('fab-circle');
      fab.dataset.fab = '';
    }
    if (deferReveal) fab.classList.add('switching');
    else fab.classList.remove('switching');
  }

  async function render() {
    const token = ++App.token;
    UI.destroyCharts();
    if (UI.resetLists) UI.resetLists();
    const tab = state.ui.tab;
    const sub = currentSub();
    const screen = Screens[sub] || Screens.dashboard;
    const titleEl = document.getElementById('page-title');
    if (titleEl) titleEl.textContent = screen.title || 'ERP Cuba Menta';
    const tabEl = document.getElementById('appbar-tab');
    if (tabEl) {
      const tabDef = TABS.find((t) => t.id === tab);
      tabEl.textContent = tab === 'inicio' ? 'ERP Cuba Menta' : (DRAWER_ROUTES[tab] ? DRAWER_ROUTES[tab].label : (tabDef ? tabDef.label : 'ERP Cuba Menta'));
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
      const fabEl = document.getElementById('fab');
      if (fabEl) requestAnimationFrame(() => fabEl.classList.remove('switching'));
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
      const fabEl = document.getElementById('fab');
      if (fabEl) requestAnimationFrame(() => fabEl.classList.remove('switching'));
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
    if (LEGACY_MAP[tab]) {
      const m = LEGACY_MAP[tab][sub] || LEGACY_MAP[tab]._default;
      tab = m[0];
      sub = m[1];
    }
    if (!TABS.some((t) => t.id === tab) && !DRAWER_ROUTES[tab]) tab = 'inicio';
    const validSubs = SUBS[tab] || [];
    let nextSub = null;
    if (tab === 'inicio') nextSub = 'dashboard';
    else if (DRAWER_ROUTES[tab]) nextSub = DRAWER_ROUTES[tab].sub;
    else if (sub && validSubs.some((s) => s.id === sub)) nextSub = sub;
    else nextSub = subsValid(tab);

    const same = state.ui.tab === tab && (tab === 'inicio' || currentSub() === nextSub);
    state.ui.tab = tab;
    if (tab !== 'inicio' && !DRAWER_ROUTES[tab]) state.ui.subs[tab] = nextSub;
    closeDrawer();
    saveUI();

    if (!opts.fromHistory) {
      if (same) { render(); return; }
      pushStateSafe({ tab, sub: nextSub });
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

  /* Historial: una sola entrada "guardia" representa toda la pila de capas.
     Cerrar una capa con interfaz consume esa entrada con history.back(); si en ese
     instante se abre otra capa o se navega, la operación se encola y se aplica al
     recibir popstate. Así no quedan contadores desincronizados ni navegación atascada. */
  const HIST = { layerBackPending: false, deferred: [], timer: 0 };

  function pushStateSafe(st) {
    if (HIST.layerBackPending) { HIST.deferred.push(['push', st]); return; }
    try { history.pushState(st, ''); } catch (_) { /* sin history */ }
  }

  function flushDeferredHistory() {
    if (HIST.layerBackPending || !HIST.deferred.length) return;
    const ops = HIST.deferred.splice(0);
    ops.forEach(([op, st]) => {
      try {
        if (op === 'replace') history.replaceState(st, '');
        else history.pushState(st, '');
      } catch (_) { /* sin history */ }
    });
  }

  function layerGuardState() {
    return { tab: state.ui.tab, sub: currentSub(), layer: true };
  }

  App.onLayerOpen = function () {
    setDockHidden(false);
    if (UI.layerCount() === 1) pushStateSafe(layerGuardState());
  };
  App.onLayerClose = function () {
    if (UI.hasLayers()) return; // aún queda la entrada guardia que representa la pila
    if (HIST.layerBackPending) return;
    HIST.layerBackPending = true;
    clearTimeout(HIST.timer);
    HIST.timer = setTimeout(() => {
      if (!HIST.layerBackPending) return;
      HIST.layerBackPending = false;
      flushDeferredHistory();
    }, 450);
    try { history.back(); } catch (e) {
      HIST.layerBackPending = false;
      clearTimeout(HIST.timer);
      flushDeferredHistory();
    }
  };

  function onPopState(ev) {
    if (HIST.layerBackPending) {
      HIST.layerBackPending = false;
      clearTimeout(HIST.timer);
      flushDeferredHistory();
      return;
    }
    if (document.body.classList.contains('drawer-open')) {
      closeDrawer();
      pushStateSafe({ tab: state.ui.tab, sub: currentSub() });
      return;
    }
    if (UI.hasLayers()) {
      const top = UI.topLayer();
      if (top && top.opts && top.opts.dismissible === false) {
        pushStateSafe(layerGuardState());
        return;
      }
      UI.closeFromHistory();
      if (UI.hasLayers()) pushStateSafe(layerGuardState());
      return;
    }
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
    const fn = Actions[name] || (typeof HANDLERS !== 'undefined' ? HANDLERS[name] : null);
    if (!fn) { UI.toast('Acción no disponible', 'warning'); return; }
    Promise.resolve().then(() => fn()).catch((err) => UI.toast((err && err.message) || String(err), 'error'));
  }
  App.runAction = runAction;

  async function backupNow() {
    if (!window.ERP_BACKUP || !window.ERP_BACKUP.exportJson) { UI.toast('Respaldo no disponible.', 'error'); return; }
    try {
      const res = await window.ERP_BACKUP.exportJson();
      if (res && res.status === 'shared') { UI.toast('Respaldo listo para guardar o compartir.'); UI.closeLayer(); }
      else if (res && res.status === 'downloaded') { UI.toast('Respaldo exportado.'); UI.closeLayer(); }
      else if (res && res.status === 'cancelled') { UI.toast('Exportación cancelada.', 'info'); }
    } catch (e) {
      UI.toast((e && e.message) || 'No se pudo exportar el respaldo.', 'error');
    }
  }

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
    'drawer-open': openDrawer,
    'drawer-close': closeDrawer,
    'drawer-go': (t) => { closeDrawer(); navigate(t.dataset.tab, t.dataset.sub || null); },
    'drawer-backup': () => {
      closeDrawer();
      navigate('negocio', 'config');
      setTimeout(() => {
        const el = document.querySelector('#backup-card, [data-backup-section]');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 260);
    },
    'fab-close': () => closeFabMenu(),
    'fab-pick': (t) => { closeFabMenu(); runAction(t.dataset.quick || ''); },
    quick: (t) => runAction(t.dataset.quick || ''),
    'list-more': (t) => UI.loadMore(t.dataset.list),
    'quick-menu': async () => {
      const picked = await UI.actionMenu({
        title: 'Nuevo registro',
        items: [
          { label: 'Compra', value: 'new-purchase', icon: 'truck', tone: 'blue' },
          { label: 'Gasto', value: 'new-expense', icon: 'receipt', tone: 'amber' },
          { label: 'Venta', value: 'new-sale', icon: 'shopping-bag', tone: '' },
        ],
      });
      if (picked) runAction(picked);
    },
    'backup-now': () => backupNow(),
    'backup-snooze': (t) => {
      if (window.ERP_BACKUP && window.ERP_BACKUP.snoozeReminder) window.ERP_BACKUP.snoozeReminder(Number(t.dataset.days) || 3);
      UI.closeLayer();
      UI.toast('Recordatorio de respaldo pospuesto.', 'info');
    },
  };

  /* ---------- Búsqueda local en listados ---------- */
  function applySearch(input) {
    const q = String(input.value || '').trim().toLowerCase();
    const scope = input.closest('.screen') || input.closest('.layer') || document.getElementById('view');
    const paged = Array.from(scope.querySelectorAll('[data-paged-list]'));
    if (paged.length) {
      paged.forEach((listEl) => UI.filterList(listEl.dataset.pagedList, q));
      return;
    }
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
        if (r && typeof r.then === 'function') {
          r.then(() => { if (UI.clearDraft) UI.clearDraft(form); })
            .catch((err) => UI.toast((err && err.message) || String(err), 'error'));
        } else if (UI.clearDraft) {
          UI.clearDraft(form);
        }
      } catch (err) {
        UI.toast((err && err.message) || String(err), 'error');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (document.body.classList.contains('drawer-open')) { closeDrawer(); return; }
      if (UI.hasLayers()) UI.closeLayer();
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

  /* ---------- Splash, primera apertura, base dañada y recordatorio de respaldo ---------- */
  function hideSplash() {
    const sp = document.getElementById('splash');
    if (!sp || sp.classList.contains('hide')) return;
    sp.classList.add('hide');
    setTimeout(() => { try { sp.remove(); } catch (_) {} }, 360);
  }
  function finishSplash() {
    // Mantiene el splash el tiempo justo para que la animación de entrada se complete
    // y el primer render ya esté listo: sin destellos ni saltos al entrar a la app.
    const elapsed = ((window.performance && performance.now) ? performance.now() : Date.now()) - pageStartedAt;
    const wait = Math.max(0, 1050 - elapsed);
    setTimeout(hideSplash, wait);
  }

  function gateShell(iconName, title, bodyHtml, actionsHtml) {
    const old = document.getElementById('gate-root');
    if (old) old.remove();
    const root = document.createElement('div');
    root.id = 'gate-root';
    root.className = 'gate-root';
    root.innerHTML = `<div class="gate-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="gate-logo">${ic(iconName || 'shield-alert')}</div>
      <h2>${esc(title)}</h2>
      <div class="gate-body">${bodyHtml}</div>
      <div class="gate-actions">${actionsHtml}</div>
    </div>`;
    document.body.appendChild(root);
    if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch (_) {} }
    return root;
  }
  function removeGate() {
    const old = document.getElementById('gate-root');
    if (old) old.remove();
  }

  function showStorageGate(info) {
    if (!info) return;
    const isCorrupt = info.type === 'corrupt';
    const body = isCorrupt
      ? `<p>La base de datos local está dañada y <b>no se ha sobrescrito</b> con datos demo.</p>
         <p>${info.quarantineKey ? 'Se guardó una copia literal de los datos dañados en cuarentena dentro del dispositivo.' : 'No se pudo crear la copia en cuarentena por falta de espacio; el contenido original permanece intacto.'}</p>
         <p class="gate-detail">${esc(info.message || '')}</p>`
      : `<p>No se pudo acceder al almacenamiento del dispositivo.</p><p class="gate-detail">${esc(info.message || '')}</p>`;
    const actions = isCorrupt
      ? `<button type="button" class="btn btn-neutral" data-gate="export-corrupt">${ic('download')} Exportar copia dañada</button>
         <button type="button" class="btn btn-primary" data-gate="empty">${ic('database')} Empezar con base vacía</button>
         <button type="button" class="btn btn-outline" data-gate="demo">${ic('rotate-ccw')} Restablecer demo</button>`
      : `<button type="button" class="btn btn-primary" data-gate="retry">${ic('refresh-cw')} Reintentar</button>`;
    const root = gateShell('shield-alert', isCorrupt ? 'Base de datos dañada' : 'Almacenamiento no disponible', body, actions);
    root.addEventListener('click', async (ev) => {
      const btn = ev.target.closest ? ev.target.closest('[data-gate]') : null;
      if (!btn) return;
      const act = btn.dataset.gate;
      if (act === 'retry') { location.reload(); return; }
      try {
        if (act === 'export-corrupt') {
          const res = await window.ERP_BACKUP.exportCorruptRaw();
          if (res && res.status === 'cancelled') UI.toast('Exportación cancelada.', 'info');
          else if (res && (res.status === 'shared' || res.status === 'downloaded')) UI.toast('Copia dañada exportada.');
          return;
        }
        if (act === 'empty') {
          const ok = await UI.confirm({
            title: 'Empezar con base vacía',
            message: 'Se descartará la base dañada (conserva la copia exportada si la hiciste) y se creará una base vacía. ¿Continuar?',
            confirmText: 'Crear base vacía', cancelText: 'Cancelar', tone: 'amber', icon: 'database',
          });
          if (!ok) return;
          window.ERP_BACKUP.chooseInitial('empty');
          removeGate();
          UI.toast('Base vacía creada. Ya puedes empezar a registrar.', 'success');
          await refreshAfterGate();
          return;
        }
        if (act === 'demo') {
          await window.ERP_BACKUP.resetDemo();
        }
      } catch (e) {
        UI.toast((e && e.message) || 'No se pudo completar la acción.', 'error');
      }
    });
  }

  function showFirstRunGate() {
    const body = `<p>Es la primera vez que abres ERP Cuba Menta en este dispositivo.</p>
      <p>Elige cómo quieres empezar. Podrás importar un respaldo o restablecer la demo más tarde desde <b>Fiscal → Config. Fiscal</b>.</p>
      <div class="gate-choices">
        <button type="button" class="choice gate-choice" data-gate="empty">
          <span class="row-ic">${ic('file-plus')}</span>
          <span class="t">Base vacía</span>
          <span class="d">Mi negocio desde cero, sin datos de ejemplo. Recomendado para uso real.</span>
        </button>
        <button type="button" class="choice gate-choice" data-gate="demo">
          <span class="row-ic amber">${ic('sparkles')}</span>
          <span class="t">Base demo</span>
          <span class="d">Datos de ejemplo de un mercado para explorar todos los módulos.</span>
        </button>
      </div>`;
    const root = gateShell('store', 'Bienvenido a ERP Cuba Menta', body, '');
    root.addEventListener('click', async (ev) => {
      const btn = ev.target.closest ? ev.target.closest('[data-gate]') : null;
      if (!btn) return;
      const mode = btn.dataset.gate === 'demo' ? 'demo' : 'empty';
      try {
        window.ERP_BACKUP.chooseInitial(mode);
        removeGate();
        await refreshAfterGate();
        UI.toast(mode === 'demo' ? 'Base demo cargada.' : 'Base vacía lista para empezar.', 'success');
      } catch (e) {
        UI.toast((e && e.message) || 'No se pudo crear la base inicial.', 'error');
      }
    });
  }

  async function refreshAfterGate() {
    try { state.config = await api('/api/config'); } catch (_) {}
    resetScrollChrome();
    await render();
  }

  function showBackupReminder(info) {
    if (!info) return;
    const when = info.never ? 'Nunca has exportado un respaldo.' : `Tu último respaldo fue hace ${info.days} día${info.days === 1 ? '' : 's'}.`;
    const body = `<div class="sheet-stack-body">
      <div class="alert amber">${ic('database-backup')}<div class="alert-body"><b>Respaldo pendiente:</b> ${esc(when)}</div></div>
      <div class="form-note">Si pierdes o cambias el teléfono, sin un respaldo se pierden todos los datos del negocio. Exporta una copia .json y guárdala fuera del dispositivo.</div>
    </div>`;
    const footer = `<button type="button" class="btn btn-neutral" data-action="backup-snooze" data-days="3">Recordar en 3 días</button>
      <button type="button" class="btn btn-primary" data-action="backup-now">${ic('download')} Exportar ahora</button>`;
    UI.sheet({ title: 'Recordatorio de respaldo', sub: 'Protege los datos de tu negocio', body, footer });
  }

  /* ---------- Arranque ---------- */
  async function init() {
    try {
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

      const issue = window.ERP_STORAGE_ISSUE;
      if (issue) {
        showStorageGate(issue);
      } else if (window.ERP_FIRST_RUN) {
        showFirstRunGate();
      } else {
        try {
          const rem = window.ERP_BACKUP && window.ERP_BACKUP.reminderInfo ? window.ERP_BACKUP.reminderInfo() : null;
          if (rem) setTimeout(() => { if (!UI.hasLayers() && !document.getElementById('gate-root')) showBackupReminder(rem); }, 1500);
        } catch (_) {}
      }

      // Botón físico atrás (solo si el plugin nativo @capacitor/app está instalado)
      const CapApp = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.App;
      if (CapApp && CapApp.addListener) {
        try {
          CapApp.addListener('backButton', () => {
            if (document.getElementById('gate-root')) return;
            if (document.body.classList.contains('drawer-open')) { closeDrawer(); return; }
            if (document.body.classList.contains('fab-open')) { closeFabMenu(); return; }
            if (UI.hasLayers()) { history.back(); return; }
            if (state.ui.tab !== 'inicio') { history.back(); return; }
            if (CapApp.exitApp) CapApp.exitApp();
          });
        } catch (e) { /* plugin no disponible */ }
      }
    } finally {
      finishSplash();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
