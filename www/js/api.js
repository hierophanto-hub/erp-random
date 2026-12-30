/* ERP Cuba Menta — Capa de datos y utilidades compartidas (Fase rediseño) */
(function () {
  'use strict';

  /* ---------- Almacenamiento seguro ---------- */
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      let json;
      try { json = JSON.stringify(value); }
      catch (e) {
        const err = new Error('No se pudo preparar la preferencia para guardar.');
        err.code = 'STORAGE_FULL';
        throw err;
      }
      try {
        localStorage.setItem(key, json);
        return true;
      } catch (e) {
        console.error('No se pudo guardar en almacenamiento local:', e);
        const err = new Error('No se pudo guardar: el almacenamiento del dispositivo está lleno o bloqueado.');
        err.code = 'STORAGE_FULL';
        throw err;
      }
    },
    remove(key) {
      try { localStorage.removeItem(key); return true; }
      catch (e) {
        console.error('No se pudo eliminar del almacenamiento local:', e);
        const err = new Error('No se pudo actualizar el almacenamiento del dispositivo.');
        err.code = 'STORAGE_FULL';
        throw err;
      }
    }
  };

  /* ---------- Estado global ---------- */
  const state = window.state = {
    config: null,
    productsCache: [],
    clientsCache: [],
    salesFilter: 'ALL',
    expenseTab: 'ALL',
    cashflowTab: 'diario',
    cashflowMedio: 'ALL',
    costSheetSku: null,
    costSheetBase: 'PROM_3M',
    costSheetManualCost: 1000000,
    costSheetIncludeVar: true,
    costSheetUseRepl: false,
    costSheetIncludeLabor: false,
    costSheetLabor: 0,
    costSheetMargin: 28,
    analysisTab: 'producto',
    glossaryCat: 'Todos',
    period: { preset: 'YEAR', start: '', end: '', label: '' },
    ui: { tab: 'inicio', subs: {}, theme: 'light' },
  };

  /* ---------- Utilidades de formato ---------- */
  const nf2 = () => new Intl.NumberFormat('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf0 = () => new Intl.NumberFormat('es-CU', { maximumFractionDigits: 0 });

  function num(n) {
    const v = Number(n);
    return (isFinite(v) ? v : 0).toLocaleString('es-CU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  const fmt = (n) => num(n) + ' CUP';
  const fmtShort = (n) => Number(n || 0).toLocaleString('es-CU', { maximumFractionDigits: 0 }) + ' CUP';
  const money = (n) => num(n);
  function fmtCompact(n) {
    const v = Number(n) || 0, a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toLocaleString('es-CU', { maximumFractionDigits: 1 }) + 'M';
    if (a >= 1e3) return (v / 1e3).toLocaleString('es-CU', { maximumFractionDigits: 0 }) + 'k';
    return String(Math.round(v));
  }
  function fmtUsd(cup, rate) {
    if (!(rate > 0)) return '';
    return ` <span class="t-faint tiny">($${(Number(cup || 0) / rate).toFixed(2)})</span>`;
  }
  const fmtPct = (x, digits = 1) => {
    const v = Number(x);
    return isFinite(v) ? v.toFixed(digits) + '%' : '—';
  };
  const pctOf = (part, total) => (total > 0 ? ((Number(part) || 0) / total) * 100 : 0);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const ic = (name, cls) => `<i data-lucide="${name}"${cls ? ` class="${cls}"` : ''}></i>`;

  const curYear = () => new Date().getFullYear();
  const localDateStr = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayStr = () => localDateStr(new Date());

  function debounce(fn, ms) {
    let t = null;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(ctx, args), ms || 180);
    };
  }

  /* ---------- Periodo global ---------- */
  const PERIOD_KEY = 'erp_period_v1';

  function computePeriod(preset, start, end) {
    const today = todayStr();
    const now = new Date();
    let s = start, e = end, label = '';
    switch (preset) {
      case 'TODAY':
        s = today; e = today; label = 'Hoy'; break;
      case '7D': {
        const d = new Date(); d.setDate(d.getDate() - 6);
        s = localDateStr(d); e = today; label = 'Últimos 7 días'; break;
      }
      case 'MONTH':
        s = today.slice(0, 8) + '01'; e = today; label = 'Este mes'; break;
      case 'QUARTER': {
        const d = new Date(now.getFullYear(), now.getMonth() - 2, 1);
        s = localDateStr(d); e = today; label = 'Últimos 3 meses'; break;
      }
      case 'YEAR': {
        const y = curYear();
        s = `${y}-01-01`; e = `${y}-12-31`; label = `Año ${y}`; break;
      }
      case 'ALL':
        s = `${curYear() - 5}-01-01`; e = today; label = 'Todo el histórico'; break;
      default: {
        const okS = /^\d{4}-\d{2}-\d{2}$/.test(String(start || ''));
        const okE = /^\d{4}-\d{2}-\d{2}$/.test(String(end || ''));
        if (!okS || !okE) { const y = curYear(); s = `${y}-01-01`; e = `${y}-12-31`; return { preset: 'YEAR', start: s, end: e, label: `Año ${y}` }; }
        if (s > e) { const t = s; s = e; e = t; }
        label = `${s} → ${e}`;
      }
    }
    return { preset, start: s, end: e, label };
  }

  function loadPeriod() {
    const saved = store.get(PERIOD_KEY, null);
    if (saved && saved.preset) {
      const p = computePeriod(saved.preset, saved.start, saved.end);
      state.period = p;
      if (p.preset !== saved.preset) {
        try { savePeriod(); } catch (e) { console.warn('No se pudo guardar el periodo:', e); } // p. ej. YEAR guardado de un año anterior
      }
    } else {
      state.period = computePeriod('YEAR');
    }
  }
  function savePeriod() { store.set(PERIOD_KEY, { preset: state.period.preset, start: state.period.start, end: state.period.end }); }
  function setPeriod(preset, start, end) {
    state.period = computePeriod(preset, start, end);
    savePeriod();
    return state.period;
  }
  const periodQuery = () => `start=${encodeURIComponent(state.period.start)}&end=${encodeURIComponent(state.period.end)}`;

  const PERIOD_PRESETS = [
    { key: 'TODAY', label: 'Hoy', icon: 'sun' },
    { key: '7D', label: 'Últimos 7 días', icon: 'calendar-days' },
    { key: 'MONTH', label: 'Este mes', icon: 'calendar-range' },
    { key: 'QUARTER', label: 'Últimos 3 meses', icon: 'calendar-clock' },
    { key: 'YEAR', label: 'Año fiscal en curso', icon: 'calendar' },
    { key: 'ALL', label: 'Todo el histórico', icon: 'history' },
  ];

  /* ---------- Cliente API (motor offline) ---------- */
  async function api(path, opts = {}) {
    if (opts.method && opts.method !== 'GET' && opts.body) {
      let parsed = null;
      try { parsed = JSON.parse(opts.body); } catch (e) { parsed = null; }
      if (parsed && parsed.fecha) {
        const f = parsed.fecha, hoy = todayStr();
        if (/^\d{4}-\d{2}-\d{2}$/.test(f) && f > hoy) {
          let ok = true;
          if (window.UI && UI.confirm) {
            ok = await UI.confirm({
              title: 'Fecha futura',
              message: `La fecha ${f} es posterior a hoy. ¿Registrar de todos modos?`,
              confirmText: 'Registrar', cancelText: 'Cancelar', tone: 'amber', icon: 'calendar-clock',
            });
          }
          if (!ok) throw new Error('Registro cancelado');
        }
      }
    }
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    if (!res.ok) {
      let msg = `Error HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (Array.isArray(err.detail)) msg = err.detail.map((e) => `${(e.loc || []).slice(-1)[0] || 'campo'}: ${e.msg}`).join('; ');
        else if (typeof err.detail === 'string') msg = err.detail;
        else if (err.detail) msg = JSON.stringify(err.detail);
      } catch (e) { /* sin cuerpo JSON */ }
      throw new Error(msg);
    }
    return res.json();
  }

  const refresh = (showToast) => window.App && App.refresh(!!showToast);
  const go = (tab, sub) => window.App && App.navigate(tab, sub);

  /* ---------- Namespaces globales ---------- */
  window.store = store;
  window.Screens = window.Screens || {};
  window.Actions = window.Actions || {};
  window.ERP = {
    fmt, fmtShort, fmtCompact, fmtUsd, fmtPct, fmtPctRaw: fmtPct, num, money, esc, ic, pctOf,
    curYear, localDateStr, todayStr, debounce,
    computePeriod, loadPeriod, setPeriod, savePeriod, periodQuery, PERIOD_PRESETS,
    api, refresh, go, state, store,
  };
  window.api = api;
  window.periodQuery = periodQuery;
  window.refresh = refresh;
  window.go = go;
  window.computePeriod = computePeriod;
  window.loadPeriod = loadPeriod;
  window.setPeriod = setPeriod;
  window.savePeriod = savePeriod;
  window.PERIOD_PRESETS = PERIOD_PRESETS;
  window.fmt = fmt;
  window.fmtShort = fmtShort;
  window.fmtCompact = fmtCompact;
  window.fmtUsd = fmtUsd;
  window.money = money;
  window.pctOf = pctOf;
  window.debounce = debounce;
  window.todayStr = todayStr;
  window.curYear = curYear;
  window.localDateStr = localDateStr;
  window.esc = esc;
  window.ic = ic;
  window.num = num;
  window.anEsc = esc;
  window.fmtPct = fmtPct;
})();
