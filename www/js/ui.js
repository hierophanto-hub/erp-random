/* Menta ERP Cuba — Componentes de interfaz: bottom sheets, diálogos, toasts, gráficos */
(function () {
  'use strict';

  const layers = [];          // pila de capas abiertas (sheets, diálogos, prompts)
  const charts = {};          // instancias Chart.js por id de canvas
  let toastSeq = 0;

  /* ---------- Iconos ---------- */
  function icons(root) {
    try { enhanceSelects(root || document); } catch (e) { /* sin selectores */ }
    try { enhanceDates(root || document); } catch (e) { /* sin fechas */ }
    if (!window.lucide || !window.lucide.createIcons) return;
    try { lucide.createIcons(); } catch (e) { /* sin iconos */ }
  }

  /* ---------- Selector propio (evita el popup nativo de <select> en WebView) ---------- */
  const enhancedSelects = new WeakSet();
  const selectValueDesc = typeof HTMLSelectElement !== 'undefined'
    ? Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')
    : null;

  function pickerLabelEl(sel) {
    let label = null;
    if (sel.id) {
      try { label = document.querySelector(`label[for="${String(sel.id).replace(/["\\]/g, '\\$&')}"]`); } catch (e) { label = null; }
    }
    if (!label && sel.closest) {
      const field = sel.closest('.field');
      if (field) label = field.querySelector('label');
    }
    return label;
  }

  function pickerTitle(sel) {
    if (sel.dataset && sel.dataset.pickerTitle) return sel.dataset.pickerTitle;
    const label = pickerLabelEl(sel);
    const txt = label ? String(label.textContent || '').replace(/\s+/g, ' ').trim() : '';
    return txt || sel.getAttribute('aria-label') || 'Seleccionar opción';
  }

  function syncPickerTrigger(sel) {
    const btn = sel.__pickerBtn;
    if (!btn) return;
    const opt = sel.options && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex] : null;
    const label = opt ? String(opt.textContent || opt.label || opt.value || '') : '';
    const lab = btn.querySelector('.picker-label');
    if (lab) lab.textContent = label || 'Seleccionar';
    btn.disabled = !!sel.disabled;
  }

  function enhanceSelect(sel) {
    if (!sel || sel.nodeType !== 1 || enhancedSelects.has(sel)) return;
    if (!sel.classList || !sel.classList.contains('select')) return;
    enhancedSelects.add(sel);
    sel.classList.add('select-native');
    sel.setAttribute('tabindex', '-1');
    sel.setAttribute('aria-hidden', 'true');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'select picker-btn';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    if (sel.id) btn.id = sel.id + '-picker';
    btn.innerHTML = '<span class="picker-label"></span>';
    if (sel.parentNode) sel.parentNode.insertBefore(btn, sel.nextSibling);
    sel.__pickerBtn = btn;
    syncPickerTrigger(sel);

    if (selectValueDesc) {
      try {
        Object.defineProperty(sel, 'value', {
          configurable: true,
          get() { return selectValueDesc.get.call(this); },
          set(v) { selectValueDesc.set.call(this, v); syncPickerTrigger(this); },
        });
      } catch (e) { /* sin override, se sincroniza con change */ }
    }

    btn.addEventListener('click', () => {
      if (sel.disabled) return;
      const options = Array.from(sel.options || []).map((o) => ({
        label: o.textContent || o.value || '',
        desc: (o.dataset && o.dataset.desc) || '',
        value: o.value,
      }));
      if (!options.length) return;
      choose({
        title: pickerTitle(sel),
        options,
        current: sel.value,
      }).then((val) => {
        if (val == null) return;
        if (selectValueDesc) selectValueDesc.set.call(sel, val);
        else sel.value = val;
        syncPickerTrigger(sel);
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }).catch(() => {});
    });
    const labelEl = pickerLabelEl(sel);
    if (labelEl) {
      labelEl.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (!sel.disabled) btn.click();
      });
    }
    sel.addEventListener('change', () => {
      syncPickerTrigger(sel);
      if (btn.isConnected && btn.parentNode) {
        const cur = sel.value;
        const opt = sel.options[sel.selectedIndex];
        if (opt && opt.value !== cur) {
          for (let i = 0; i < sel.options.length; i++) {
            if (sel.options[i].value === cur) { sel.selectedIndex = i; break; }
          }
        }
      }
    });
  }

  function enhanceSelects(root) {
    const scope = root && root.querySelectorAll ? root : document;
    if (scope.matches && scope.matches('select.select:not(.select-native)')) enhanceSelect(scope);
    if (scope.querySelectorAll) {
      scope.querySelectorAll('select.select:not(.select-native)').forEach(enhanceSelect);
    }
  }

  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    try {
      const obs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          for (const n of m.addedNodes) {
            if (n && n.nodeType === 1) {
              if (n.matches && n.matches('select.select:not(.select-native)')) enhanceSelect(n);
              if (n.querySelectorAll) n.querySelectorAll('select.select:not(.select-native)').forEach(enhanceSelect);
              if (n.matches && n.matches('input[type="date"]:not(.date-native)')) enhanceDate(n);
              if (n.querySelectorAll) n.querySelectorAll('input[type="date"]:not(.date-native)').forEach(enhanceDate);
            }
          }
        }
      });
      obs.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) { /* sin observer */ }
  }

  /* ---------- Selector de fecha propio (evita el picker nativo blanco en WebView) ---------- */
  const enhancedDates = new WeakSet();
  const dateValueDesc = typeof HTMLInputElement !== 'undefined'
    ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
    : null;
  const MONTHS_LONG = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const WEEKDAYS_SHORT = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const WEEKDAYS_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const pad2 = (n) => String(n).padStart(2, '0');

  function dateToIso(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function todayIso() { return dateToIso(new Date()); }
  function parseIsoDate(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str == null ? '' : str));
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
    const dt = new Date(y, mo, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
    return { y, m: mo, d };
  }
  function formatDateHuman(iso) {
    const p = parseIsoDate(iso);
    return p ? `${p.d} ${MONTHS_SHORT[p.m]} ${p.y}` : '';
  }
  function dateLongLabel(d) {
    return `${WEEKDAYS_LONG[(d.getDay() + 6) % 7]} ${d.getDate()} de ${MONTHS_LONG[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`;
  }
  function dateTitle(inp) {
    if (inp.dataset && inp.dataset.pickerTitle) return inp.dataset.pickerTitle;
    const label = pickerLabelEl(inp);
    const txt = label ? String(label.textContent || '').replace(/\s+/g, ' ').trim() : '';
    return txt || inp.getAttribute('aria-label') || 'Seleccionar fecha';
  }
  function syncDateTrigger(inp) {
    const btn = inp.__pickerBtn;
    if (!btn) return;
    const lab = btn.querySelector('.picker-label');
    const txt = formatDateHuman(inp.value);
    if (lab) lab.textContent = txt || 'Seleccionar fecha';
    btn.disabled = !!inp.disabled;
    btn.classList.toggle('is-empty', !txt);
  }

  function enhanceDate(inp) {
    if (!inp || inp.nodeType !== 1 || enhancedDates.has(inp)) return;
    if (inp.type !== 'date') return;
    enhancedDates.add(inp);
    inp.classList.add('date-native');
    inp.setAttribute('tabindex', '-1');
    inp.setAttribute('aria-hidden', 'true');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'input picker-btn date-picker-btn';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    if (inp.id) btn.id = inp.id + '-picker';
    btn.innerHTML = '<span class="picker-label"></span>';
    if (inp.parentNode) inp.parentNode.insertBefore(btn, inp.nextSibling);
    inp.__pickerBtn = btn;
    syncDateTrigger(inp);

    if (dateValueDesc) {
      try {
        Object.defineProperty(inp, 'value', {
          configurable: true,
          get() { return dateValueDesc.get.call(this); },
          set(v) { dateValueDesc.set.call(this, v); syncDateTrigger(this); },
        });
      } catch (e) { /* sin override, se sincroniza con eventos */ }
    }

    btn.addEventListener('click', () => {
      if (inp.disabled) return;
      pickDate({
        title: dateTitle(inp),
        value: inp.value,
        min: inp.getAttribute('min') || '',
        max: inp.getAttribute('max') || '',
      }).then((val) => {
        if (val == null) return;
        if (dateValueDesc) dateValueDesc.set.call(inp, val);
        else inp.value = val;
        syncDateTrigger(inp);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      }).catch(() => {});
    });

    const labelEl = pickerLabelEl(inp);
    if (labelEl) {
      labelEl.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (!inp.disabled) btn.click();
      });
    }
    inp.addEventListener('change', () => syncDateTrigger(inp));
    inp.addEventListener('input', () => syncDateTrigger(inp));
  }

  function enhanceDates(root) {
    const scope = root && root.querySelectorAll ? root : document;
    if (scope.matches && scope.matches('input[type="date"]:not(.date-native)')) enhanceDate(scope);
    if (scope.querySelectorAll) {
      scope.querySelectorAll('input[type="date"]:not(.date-native)').forEach(enhanceDate);
    }
  }

  /* Calendario en bottom sheet (reemplaza el date picker nativo) */
  function pickDate(opts) {
    const o = Object.assign({ title: 'Seleccionar fecha', value: '', min: '', max: '' }, opts);
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => { if (settled) return; settled = true; resolve(val); };
      const today = todayIso();
      const minP = parseIsoDate(o.min);
      const maxP = parseIsoDate(o.max);
      const minIso = minP ? o.min : '';
      const maxIso = maxP ? o.max : '';
      const isDisabled = (iso) => !!((minIso && iso < minIso) || (maxIso && iso > maxIso));
      const clampIso = (iso) => (minIso && iso < minIso ? minIso : (maxIso && iso > maxIso ? maxIso : iso));
      let sel = parseIsoDate(o.value) ? o.value : '';
      const start = parseIsoDate(clampIso(sel || today));
      const view = { y: start.y, m: start.m };
      let mode = 'days';

      const entry = openLayer(`
        <div class="backdrop" data-action="close-sheet"></div>
        <section class="sheet autosize date-sheet" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
          <div class="sheet-handle"></div>
          <div class="sheet-head">
            <div class="grow">
              <div class="sheet-title">${esc(o.title)}</div>
              <div class="sheet-sub" data-date-sub></div>
            </div>
            <button class="sheet-close" type="button" data-action="close-sheet" aria-label="Cerrar">${ic('x')}</button>
          </div>
          <div class="sheet-body">
            <div class="date-head">
              <button type="button" class="date-nav-btn" data-date-nav="-1" aria-label="Anterior">${ic('chevron-left')}</button>
              <button type="button" class="date-nav-title" data-date-toggle aria-label="Elegir mes y año"><span data-date-title-text></span><span class="date-caret">${ic('chevron-down')}</span></button>
              <button type="button" class="date-nav-btn" data-date-nav="1" aria-label="Siguiente">${ic('chevron-right')}</button>
            </div>
            <div class="date-grid" data-date-grid></div>
          </div>
          <div class="sheet-foot">
            <button type="button" class="btn btn-neutral" data-x="cancel">Cancelar</button>
            <button type="button" class="btn btn-soft" data-x="today">${ic('calendar-check')} Hoy</button>
          </div>
        </section>`, { kind: 'sheet', onClose: () => done(null) });

      const subEl = entry.root.querySelector('[data-date-sub]');
      const titleText = entry.root.querySelector('[data-date-title-text]');
      const titleBtn = entry.root.querySelector('[data-date-toggle]');
      const gridEl = entry.root.querySelector('[data-date-grid]');
      const prevBtn = entry.root.querySelector('[data-date-nav="-1"]');
      const nextBtn = entry.root.querySelector('[data-date-nav="1"]');
      const todayBtn = entry.root.querySelector('[data-x="today"]');
      todayBtn.disabled = isDisabled(today);

      function canNav(delta) {
        if (mode === 'days') {
          const target = new Date(view.y, view.m + delta, 1);
          const ty = target.getFullYear(), tm = target.getMonth();
          if (minP && (ty < minP.y || (ty === minP.y && tm < minP.m))) return false;
          if (maxP && (ty > maxP.y || (ty === maxP.y && tm > maxP.m))) return false;
          return true;
        }
        const ty = view.y + delta;
        if (minP && ty < minP.y) return false;
        if (maxP && ty > maxP.y) return false;
        return true;
      }

      function render() {
        subEl.textContent = sel ? `Seleccionado: ${formatDateHuman(sel)}` : 'Selecciona un día';
        titleText.textContent = mode === 'days' ? `${MONTHS_LONG[view.m]} ${view.y}` : String(view.y);
        titleBtn.querySelector('.date-caret').style.display = mode === 'days' ? '' : 'none';
        prevBtn.disabled = !canNav(-1);
        nextBtn.disabled = !canNav(1);
        if (mode === 'days') {
          const offset = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
          const todayNow = todayIso();
          const cells = [];
          for (let i = 0; i < 42; i++) {
            const dt = new Date(view.y, view.m, 1 - offset + i);
            const iso = dateToIso(dt);
            const inMonth = dt.getMonth() === view.m;
            const dis = isDisabled(iso);
            const isSel = iso === sel;
            const isToday = iso === todayNow;
            cells.push(`<button type="button" class="date-cell${inMonth ? '' : ' muted'}${isSel ? ' selected' : ''}${isToday ? ' today' : ''}" data-date-pick="${iso}"${dis ? ' disabled' : ''} aria-label="${esc(dateLongLabel(dt))}"${isSel ? ' aria-pressed="true"' : ''}>${dt.getDate()}</button>`);
          }
          gridEl.className = 'date-grid';
          gridEl.innerHTML = WEEKDAYS_SHORT.map((d, i) => `<span class="date-dow" aria-label="${esc(WEEKDAYS_LONG[i])}">${d}</span>`).join('') + cells.join('');
        } else {
          gridEl.className = 'date-grid months';
          gridEl.innerHTML = MONTHS_SHORT.map((m, i) => {
            const dis = (minP && view.y === minP.y && i < minP.m) || (maxP && view.y === maxP.y && i > maxP.m);
            return `<button type="button" class="date-month${i === view.m ? ' selected' : ''}" data-date-month="${i}"${dis ? ' disabled' : ''} aria-label="${esc(MONTHS_LONG[i])}">${esc(MONTHS_LONG[i])}</button>`;
          }).join('');
        }
      }

      prevBtn.addEventListener('click', () => {
        if (!canNav(-1)) return;
        if (mode === 'days') {
          const target = new Date(view.y, view.m - 1, 1);
          view.y = target.getFullYear(); view.m = target.getMonth();
        } else view.y -= 1;
        render();
      });
      nextBtn.addEventListener('click', () => {
        if (!canNav(1)) return;
        if (mode === 'days') {
          const target = new Date(view.y, view.m + 1, 1);
          view.y = target.getFullYear(); view.m = target.getMonth();
        } else view.y += 1;
        render();
      });
      titleBtn.addEventListener('click', () => {
        mode = mode === 'days' ? 'months' : 'days';
        render();
      });
      gridEl.addEventListener('click', (ev) => {
        const dayBtn = ev.target.closest ? ev.target.closest('[data-date-pick]') : null;
        if (dayBtn && !dayBtn.disabled) { done(dayBtn.dataset.datePick); dismiss(entry, false); return; }
        const monthBtn = ev.target.closest ? ev.target.closest('[data-date-month]') : null;
        if (monthBtn && !monthBtn.disabled) { view.m = Number(monthBtn.dataset.dateMonth); mode = 'days'; render(); }
      });
      todayBtn.addEventListener('click', () => {
        if (isDisabled(today)) return;
        done(today);
        dismiss(entry, false);
      });
      entry.root.querySelector('[data-x="cancel"]').addEventListener('click', () => { done(null); dismiss(entry, false); });
      render();
      return entry;
    });
  }

  /* ---------- Borradores de formularios en hojas ---------- */
  const DRAFT_PREFIX = 'erp_cuba_draft_';

  function isDraftField(el) {
    if (!el || !el.name || el.disabled) return false;
    const tag = el.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') return false;
    if (tag === 'INPUT') {
      const t = (el.type || 'text').toLowerCase();
      if (['hidden', 'file', 'submit', 'button', 'reset', 'password', 'image'].indexOf(t) >= 0) return false;
    }
    return true;
  }
  function draftFields(form) {
    return Array.from(form.elements || []).filter(isDraftField);
  }
  function serializeDraftForm(form) {
    const out = {};
    for (const el of draftFields(form)) {
      if (el.type === 'checkbox') out[el.name] = !!el.checked;
      else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
      else out[el.name] = el.value == null ? '' : String(el.value);
    }
    return out;
  }
  function applyDraftForm(form, values) {
    const fields = draftFields(form);
    for (const el of fields) {
      if (!Object.prototype.hasOwnProperty.call(values, el.name)) continue;
      const val = values[el.name];
      try {
        if (el.type === 'checkbox') el.checked = !!val;
        else if (el.type === 'radio') el.checked = String(el.value) === String(val);
        else el.value = val == null ? '' : String(val);
      } catch (_) {}
    }
    // Primero los textarea (suelen serializar estado compuesto, p. ej. el carrito de venta)
    // para que los eventos de los demás campos no sobrescriban ese estado antes de cargarlo.
    const ordered = fields.filter((el) => el.tagName === 'TEXTAREA').concat(fields.filter((el) => el.tagName !== 'TEXTAREA'));
    for (const el of ordered) {
      try {
        if (el.type === 'checkbox' || el.type === 'radio') {
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (el.tagName === 'SELECT') {
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (el.type === 'date') {
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } catch (_) {}
    }
  }
  function draftScope(form) {
    const type = form.dataset ? form.dataset.form : '';
    if (!type) return null;
    if (form.dataset.draft === 'off') return null;
    let suffix = '';
    const idEl = form.querySelector('input[name="id"]');
    const editEl = form.querySelector('input[name="edit_sku"]');
    if (idEl && idEl.value) suffix = '_' + idEl.value;
    else if (editEl && editEl.value) suffix = '_' + editEl.value;
    if (form.dataset.kind) suffix += '_' + form.dataset.kind + (form.dataset.id ? '_' + form.dataset.id : '');
    return type + suffix;
  }
  function clearDraftForm(form) {
    if (!form) return;
    const scope = draftScope(form);
    if (!scope) return;
    try { localStorage.removeItem(DRAFT_PREFIX + scope); } catch (_) {}
  }
  function initSheetDraft(entry) {
    const form = entry.root.querySelector('form[data-form]');
    if (!form || form.dataset.draft === 'off') return;
    if (!draftScope(form) && !form.dataset.form) return;
    const initial = serializeDraftForm(form);
    const getKey = () => {
      const scope = draftScope(form);
      return scope ? DRAFT_PREFIX + scope : null;
    };
    const clearDraft = () => {
      const key = getKey();
      if (!key) return;
      try { localStorage.removeItem(key); } catch (_) {}
    };
    entry.clearDraft = clearDraft;
    const saveDraft = () => {
      if (entry.closed) return;
      const key = getKey();
      if (!key) return;
      const cur = serializeDraftForm(form);
      if (JSON.stringify(cur) === JSON.stringify(initial)) {
        try { localStorage.removeItem(key); } catch (_) {}
        return;
      }
      try {
        localStorage.setItem(key, JSON.stringify({ v: 1, savedAt: Date.now(), values: cur }));
      } catch (e) { console.warn('No se pudo guardar el borrador del formulario:', e); }
    };
    form.addEventListener('input', saveDraft);
    form.addEventListener('change', saveDraft);

    const restore = () => {
      if (entry.closed) return;
      const key = getKey();
      if (!key) return;
      let draft = null;
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const obj = JSON.parse(raw);
          if (obj && obj.values && typeof obj.values === 'object') draft = obj.values;
        }
      } catch (_) { draft = null; }
      if (!draft) return;
      applyDraftForm(form, draft);
      const bodyEl = entry.root.querySelector('.sheet-body');
      if (!bodyEl) return;
      const banner = document.createElement('div');
      banner.className = 'draft-banner';
      banner.setAttribute('data-draft-banner', '');
      banner.innerHTML = `<span class="draft-banner-text">${ic('history')} Borrador recuperado</span><span class="draft-sep">·</span><button type="button" class="draft-discard" data-draft-discard>Descartar</button>`;
      bodyEl.insertBefore(banner, bodyEl.firstChild);
      if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch (_) {} }
      const discardBtn = banner.querySelector('[data-draft-discard]');
      if (discardBtn) {
        discardBtn.addEventListener('click', () => {
          clearDraft();
          applyDraftForm(form, initial);
          banner.remove();
        });
      }
    };
    Promise.resolve().then(restore);
  }

  /* ---------- Listas grandes: paginación 50 en 50 + búsqueda ---------- */
  const LIST_PAGE = 50;
  const listRegistry = {};

  function resetLists() {
    Object.keys(listRegistry).forEach((k) => delete listRegistry[k]);
  }
  function listElById(id) {
    try { return document.querySelector(`[data-paged-list="${String(id).replace(/["\\]/g, '\\$&')}"]`); }
    catch (_) { return null; }
  }
  function listMatches(reg) {
    const q = reg.q;
    if (!q) return reg.items;
    const search = reg.search;
    return reg.items.filter((it) => {
      let hay = '';
      try { hay = String(search ? search(it) : (it && it.search != null ? it.search : '')).toLowerCase(); } catch (_) { hay = ''; }
      return hay.indexOf(q) >= 0;
    });
  }
  function listMoreHtml(reg, total) {
    if (reg.shown >= total || total === 0) return '';
    const count = Math.min(reg.perPage, total - reg.shown);
    return `<button type="button" class="btn btn-neutral btn-sm list-more-btn" data-action="list-more" data-list="${esc(reg.id)}">${ic('chevron-down')} Cargar ${count} más <span class="list-more-count">${reg.shown} de ${total}</span></button>`;
  }
  function updateListMeta(reg, matches) {
    const el = listElById(reg.id);
    const scope = (el && (el.closest('.screen') || el.closest('.layer'))) || document;
    const cnt = scope.querySelector('[data-search-count]');
    if (cnt) cnt.textContent = reg.q ? `${matches.length} / ${reg.items.length}` : String(reg.items.length);
    const emp = scope.querySelector('[data-search-empty]');
    if (emp) emp.hidden = !(reg.q && matches.length === 0);
    void reg.shown;
  }
  function pagedList(id, opts) {
    const o = opts || {};
    const items = Array.isArray(o.items) ? o.items : [];
    const perPage = Math.max(1, Number(o.perPage) || LIST_PAGE);
    const reg = {
      id, items,
      render: typeof o.render === 'function' ? o.render : (x) => String(x),
      search: typeof o.search === 'function' ? o.search : (x) => (x && x.search != null ? String(x.search) : ''),
      q: '', shown: Math.min(perPage, items.length), perPage,
    };
    listRegistry[id] = reg;
    const first = items.slice(0, reg.shown).map(reg.render).join('');
    return `<div class="list" id="${esc(id)}" data-paged-list="${esc(id)}">${first}</div>
      <div class="list-more" id="${esc(id)}-more">${listMoreHtml(reg, items.length)}</div>`;
  }
  function loadMoreList(id) {
    const reg = listRegistry[id];
    if (!reg) return;
    const listEl = listElById(id);
    if (!listEl) return;
    const matches = listMatches(reg);
    const next = matches.slice(reg.shown, reg.shown + reg.perPage);
    if (!next.length) return;
    reg.shown += next.length;
    listEl.insertAdjacentHTML('beforeend', next.map(reg.render).join(''));
    icons(listEl);
    const moreEl = document.getElementById(id + '-more');
    if (moreEl) moreEl.innerHTML = listMoreHtml(reg, matches.length);
    updateListMeta(reg, matches);
  }
  function filterList(id, q) {
    const reg = listRegistry[id];
    if (!reg) return;
    reg.q = String(q || '').trim().toLowerCase();
    const matches = listMatches(reg);
    reg.shown = Math.min(reg.perPage, matches.length);
    const listEl = listElById(id);
    if (!listEl) return;
    listEl.innerHTML = matches.slice(0, reg.shown).map(reg.render).join('');
    icons(listEl);
    const moreEl = document.getElementById(id + '-more');
    if (moreEl) moreEl.innerHTML = listMoreHtml(reg, matches.length);
    updateListMeta(reg, matches);
  }

  /* ---------- Menú rápido de acciones (FAB + en Inicio) ---------- */
  function actionMenu(opts) {
    const o = Object.assign({ title: 'Nuevo registro', items: [] }, opts);
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => { if (settled) return; settled = true; resolve(val); };
      const items = Array.isArray(o.items) ? o.items : [];
      const itemsHtml = items.map((it, i) => {
        const delay = Math.max(0, items.length - 1 - i) * 42;
        return `<button type="button" class="qm-fab-item" data-qm="${i}" role="menuitem" style="--d:${delay}ms" aria-label="${esc(it.label || '')}">
          <span class="qm-fab-label">${esc(it.label || '')}</span>
          <span class="qm-fab-btn">${ic(it.icon || 'plus')}</span>
        </button>`;
      }).join('');
      const html = `<div class="backdrop" data-action="close-sheet"></div>
        <button type="button" class="qm-fab-close" data-action="close-sheet" aria-label="Cerrar menú">${ic('plus')}</button>
        <div class="qm-fab-items" role="menu" aria-label="${esc(o.title)}">${itemsHtml}</div>`;
      const entry = openLayer(html, { kind: 'quick', layerClass: 'quick-layer', onClose: () => done(null) });
      entry.root.querySelectorAll('[data-qm]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const it = items[Number(btn.dataset.qm)];
          done(it ? it.value : null);
          dismiss(entry, false);
        });
      });
    });
  }

  /* ---------- Capas (sheets / dialogs) ---------- */
  function layerRoot() { return document.getElementById('layer-root') || document.body; }

  function openLayer(html, opts) {
    opts = opts || {};
    const root = document.createElement('div');
    root.className = 'layer' + (opts.kind === 'dialog' ? ' center' : '') + (opts.layerClass ? ' ' + opts.layerClass : '');
    root.innerHTML = html;
    layerRoot().appendChild(root);
    document.body.classList.add('locked');
    if (opts.kind === 'quick') document.body.classList.add('quick-open');

    const entry = {
      root, kind: opts.kind || 'sheet', opts, closed: false, clearDraft: null,
      close() { dismiss(entry, false); },
    };
    layers.push(entry);

    // Cierre por botón/backdrop genérico (conserva borrador si existe)
    root.querySelectorAll('[data-action="close-sheet"]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (opts.dismissible === false) return;
        if (entry === layers[layers.length - 1]) dismiss(entry, false);
      });
    });
    // Cancelar explícito: descarta el borrador y cierra
    root.querySelectorAll('[data-action="cancel-sheet"]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (opts.dismissible === false) return;
        if (entry !== layers[layers.length - 1]) return;
        if (typeof entry.clearDraft === 'function') entry.clearDraft();
        dismiss(entry, false);
      });
    });

    // Animación de entrada
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
    icons(root);
    if (opts.kind === 'sheet') initSheetSwipe(entry);
    if (window.App && App.onLayerOpen) App.onLayerOpen(entry);
    return entry;
  }

  /* ---------- Deslizar hoja hacia abajo para cerrar (barrita funcional) ---------- */
  function initSheetSwipe(entry) {
    if (!entry || !entry.opts || entry.opts.dismissible === false) return;
    const root = entry.root;
    const sheetEl = root.querySelector('.sheet');
    if (!sheetEl) return;
    const backdrop = root.querySelector('.backdrop');
    const targets = [root.querySelector('.sheet-handle'), root.querySelector('.sheet-head')].filter(Boolean);
    if (!targets.length) return;
    let drag = null;

    const resetSheet = (animate) => {
      if (animate) {
        sheetEl.style.transition = 'transform 0.26s cubic-bezier(0.32, 0.72, 0.22, 1)';
        sheetEl.style.transform = 'translateY(0px)';
        if (backdrop) backdrop.style.opacity = '';
        setTimeout(() => {
          if (entry.closed) return;
          sheetEl.style.transition = '';
          sheetEl.style.transform = '';
        }, 280);
      } else {
        sheetEl.style.transition = '';
        sheetEl.style.transform = '';
        if (backdrop) backdrop.style.opacity = '';
      }
    };

    const detachDrag = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };

    const onDown = (ev) => {
      if (entry.closed || (ev.button != null && ev.button !== 0)) return;
      if (ev.isPrimary === false) return;
      if (ev.target && ev.target.closest && ev.target.closest('button,a,input,select,textarea,label')) return;
      const y = ev.clientY != null ? ev.clientY : null;
      if (y == null) return;
      drag = { id: ev.pointerId, startY: y, startT: performance.now(), lastY: y, moved: false };
      sheetEl.style.transition = 'none';
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
      ev.preventDefault();
    };
    const onMove = (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const y = ev.clientY;
      if (y == null) return;
      const dy = Math.max(0, y - drag.startY);
      drag.lastY = y;
      if (dy > 3) drag.moved = true;
      if (dy > 0) {
        if (ev.cancelable) ev.preventDefault();
        sheetEl.style.transform = `translateY(${dy}px)`;
        if (backdrop) backdrop.style.opacity = String(Math.max(0, 1 - dy / 460));
      } else {
        sheetEl.style.transform = 'translateY(0px)';
        if (backdrop) backdrop.style.opacity = '';
      }
    };
    const onUp = (ev) => {
      if (!drag || (ev && ev.pointerId != null && ev.pointerId !== drag.id)) return;
      const d = drag;
      drag = null;
      detachDrag();
      const y = ev && ev.clientY != null ? ev.clientY : d.lastY;
      const dy = Math.max(0, y - d.startY);
      const dt = Math.max(1, performance.now() - d.startT);
      const velocity = dy / dt;
      if (dy > 96 || (dy > 26 && velocity > 0.55)) {
        sheetEl.style.transition = '';
        sheetEl.style.transform = '';
        if (backdrop) backdrop.style.opacity = '';
        dismiss(entry, false);
      } else {
        resetSheet(true);
      }
    };
    const onCancel = (ev) => {
      if (!drag || (ev && ev.pointerId != null && ev.pointerId !== drag.id)) return;
      drag = null;
      detachDrag();
      resetSheet(true);
    };
    targets.forEach((t) => {
      t.addEventListener('pointerdown', onDown);
    });
    // Si la hoja se cierra durante un arrastre, limpiar listeners globales
    const origDismiss = entry.close;
    entry.close = function () { detachDrag(); drag = null; origDismiss.call(entry); };
  }

  function dismiss(entry, fromHistory) {
    if (!entry || entry.closed) return;
    entry.closed = true;
    const idx = layers.indexOf(entry);
    if (idx >= 0) layers.splice(idx, 1);
    entry.root.classList.remove('open');
    if (!layers.length) document.body.classList.remove('locked');
    if (!layers.some((l) => l.kind === 'quick')) document.body.classList.remove('quick-open');
    setTimeout(() => {
      entry.root.remove();
      if (typeof entry.opts.onClose === 'function') entry.opts.onClose();
    }, 320);
    if (!fromHistory && window.App && App.onLayerClose) App.onLayerClose(entry);
  }

  function closeTop(opts) {
    const top = layers[layers.length - 1];
    if (!top) return false;
    if (opts && opts.fromHistory) { dismiss(top, true); return true; }
    if (top.opts && top.opts.dismissible === false && !(opts && opts.force)) return false;
    dismiss(top, false);
    return true;
  }

  /* Bottom sheet */
  function sheet(opts) {
    const o = opts || {};
    const sub = o.sub ? `<div class="sheet-sub">${o.sub}</div>` : '';
    const foot = o.footer ? `<div class="sheet-foot">${o.footer}</div>` : '';
    const html = `
      <div class="backdrop" data-action="close-sheet"></div>
      <section class="sheet${o.autosize ? ' autosize' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.title || '')}">
        <div class="sheet-handle"></div>
        <div class="sheet-head">
          <div class="grow"><div class="sheet-title">${o.title || ''}</div>${sub}</div>
          <button class="sheet-close" type="button" data-action="close-sheet" aria-label="Cerrar">${ic('x')}</button>
        </div>
        <div class="sheet-body">${o.body || ''}</div>
        ${foot}
      </section>`;
    const entry = openLayer(html, { kind: 'sheet', dismissible: o.dismissible !== false, onClose: o.onClose });
    initSheetDraft(entry);
    const handle = {
      entry,
      el: entry.root,
      sheetEl: entry.root.querySelector('.sheet'),
      bodyEl: entry.root.querySelector('.sheet-body'),
      footEl: entry.root.querySelector('.sheet-foot'),
      close() { dismiss(entry, false); },
      setBody(htmlBody) { handle.bodyEl.innerHTML = htmlBody; icons(handle.bodyEl); },
    };
    return handle;
  }

  /* Diálogo de confirmación */
  function confirmDialog(opts) {
    const o = Object.assign({ title: '¿Confirmar?', message: '', confirmText: 'Confirmar', cancelText: 'Cancelar', tone: 'primary', icon: 'help-circle' }, opts);
    const toneCls = o.tone === 'rose' || o.tone === 'danger' ? ' rose' : (o.tone === 'amber' ? ' amber' : '');
    const okCls = (o.tone === 'rose' || o.tone === 'danger') ? 'btn btn-danger' : 'btn btn-primary';
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => { if (settled) return; settled = true; resolve(val); };
      const html = `
        <div class="backdrop"></div>
        <div class="dialog" role="alertdialog" aria-modal="true" aria-label="${esc(o.title)}">
          <div class="dialog-ic${toneCls}">${ic(o.icon)}</div>
          <h3>${esc(o.title)}</h3>
          <p>${esc(o.message)}</p>
          <div class="dialog-actions">
            <button type="button" class="btn btn-neutral" data-x="cancel">${esc(o.cancelText)}</button>
            <button type="button" class="${okCls}" data-x="ok">${esc(o.confirmText)}</button>
          </div>
        </div>`;
      const entry = openLayer(html, { kind: 'dialog', onClose: () => done(false) });
      entry.root.querySelector('[data-x="cancel"]').addEventListener('click', () => { done(false); dismiss(entry, false); });
      entry.root.querySelector('[data-x="ok"]').addEventListener('click', () => { done(true); dismiss(entry, false); });
      entry.root.querySelector('.backdrop').addEventListener('click', () => { done(false); dismiss(entry, false); });
    });
  }

  /* Diálogo de entrada de texto / número */
  function promptDialog(opts) {
    const o = Object.assign({ title: 'Ingresar valor', message: '', label: '', value: '', placeholder: '', confirmText: 'Aceptar', cancelText: 'Cancelar', type: 'text', min: null, step: null, inputmode: null, suffix: null, autofocus: true }, opts);
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => { if (settled) return; settled = true; resolve(val); };
      const attrs = [
        `type="${o.type}"`, `id="ui-prompt-input"`, `class="input num"`, `value="${esc(o.value)}"`,
        o.placeholder ? `placeholder="${esc(o.placeholder)}"` : '',
        o.min != null ? `min="${o.min}"` : '', o.step != null ? `step="${o.step}"` : '',
        o.inputmode ? `inputmode="${o.inputmode}"` : '',
        'autocomplete="off"', 'enterkeyhint="done"',
      ].filter(Boolean).join(' ');
      const body = `
        <div class="sheet-stack-body">
          ${o.message ? `<div class="form-note">${esc(o.message)}</div>` : ''}
          <div class="field">
            ${o.label ? `<label for="ui-prompt-input">${esc(o.label)}</label>` : ''}
            ${o.suffix ? `<div class="input-row"><input ${attrs.replace('class="input num"', '')} /><span class="suffix">${esc(o.suffix)}</span></div>` : `<input ${attrs} />`}
          </div>
          <div class="form-note t-rose" id="ui-prompt-err" hidden></div>
        </div>`;
      const foot = `
        <button type="button" class="btn btn-neutral" data-x="cancel">${esc(o.cancelText)}</button>
        <button type="button" class="btn btn-primary" data-x="ok">${esc(o.confirmText)}</button>`;
      const entry = openLayer(`
        <div class="backdrop" data-action="close-sheet"></div>
        <section class="sheet autosize" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
          <div class="sheet-handle"></div>
          <div class="sheet-head">
            <div class="grow"><div class="sheet-title">${esc(o.title)}</div></div>
            <button class="sheet-close" type="button" data-action="close-sheet" aria-label="Cerrar">${ic('x')}</button>
          </div>
          <div class="sheet-body">${body}</div>
          <div class="sheet-foot">${foot}</div>
        </section>`, { kind: 'sheet', onClose: () => done(null) });

      const input = entry.root.querySelector('#ui-prompt-input');
      const errEl = entry.root.querySelector('#ui-prompt-err');
      const submit = () => {
        const raw = String(input.value == null ? '' : input.value).trim();
        if (o.type === 'number') {
          const n = Number(raw);
          if (raw === '' || !isFinite(n)) { errEl.textContent = 'Escribe un número válido.'; errEl.hidden = false; input.focus(); return; }
          if (o.min != null && n < o.min) { errEl.textContent = `El valor mínimo es ${o.min}.`; errEl.hidden = false; input.focus(); return; }
          done(raw); dismiss(entry, false); return;
        }
        done(raw); dismiss(entry, false);
      };
      entry.root.querySelector('[data-x="ok"]').addEventListener('click', submit);
      entry.root.querySelector('[data-x="cancel"]').addEventListener('click', () => { done(null); dismiss(entry, false); });
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); submit(); } });
      input.addEventListener('input', () => { errEl.hidden = true; });
      if (o.autofocus) setTimeout(() => { try { input.focus(); input.select && input.select(); } catch (e) {} }, 320);
    });
  }

  /* Selector de opciones (lista/radio en bottom sheet) */
  function choose(opts) {
    const o = Object.assign({ title: 'Elegir opción', sub: '', options: [], current: undefined }, opts);
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => { if (settled) return; settled = true; resolve(val); };
      let current = o.current;
      if (current === undefined) {
        const pre = o.options.find((op) => op && op.selected);
        current = pre ? pre.value : undefined;
      }
      const rows = o.options.map((op, i) => {
        const sel = current !== undefined && String(op.value) === String(current);
        const lead = op.icon
          ? `<span class="row-ic ${esc(op.tone || 'neutral')}">${ic(op.icon)}</span>`
          : `<span class="opt-radio" aria-hidden="true">${sel ? ic('check') : ''}</span>`;
        return `<button type="button" class="opt-row${sel ? ' active' : ''}" data-x="${i}" role="option" aria-selected="${sel ? 'true' : 'false'}">
          ${lead}
          <span class="grow opt-text"><span class="row-title">${esc(op.label)}</span>${op.desc ? `<span class="row-meta">${esc(op.desc)}</span>` : ''}</span>
          ${sel ? ic('check-circle-2', 'opt-check') : ic('chevron-right', 'chev-right')}
        </button>`;
      }).join('');
      const body = `<div class="sheet-stack-body"><div class="opt-list" role="listbox" aria-label="${esc(o.title)}">${rows}</div></div>`;
      const entry = openLayer(`
        <div class="backdrop" data-action="close-sheet"></div>
        <section class="sheet autosize" role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
          <div class="sheet-handle"></div>
          <div class="sheet-head">
            <div class="grow"><div class="sheet-title">${esc(o.title)}</div>${o.sub ? `<div class="sheet-sub">${esc(o.sub)}</div>` : ''}</div>
            <button class="sheet-close" type="button" data-action="close-sheet" aria-label="Cerrar">${ic('x')}</button>
          </div>
          <div class="sheet-body">${body}</div>
        </section>`, { kind: 'sheet', onClose: () => done(null) });
      entry.root.querySelectorAll('[data-x]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const op = o.options[Number(btn.dataset.x)];
          done(op ? op.value : null);
          dismiss(entry, false);
        });
      });
    });
  }

  /* ---------- Toast ---------- */
  function toast(msg, type) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const t = type || 'success';
    const iconName = t === 'error' ? 'alert-circle' : t === 'warning' ? 'alert-triangle' : t === 'info' ? 'info' : 'check-circle-2';
    const el = document.createElement('div');
    el.className = 'toast ' + (t === 'success' ? '' : t);
    el.innerHTML = `${ic(iconName)}<span></span>`;
    el.querySelector('span').textContent = String(msg || '');
    root.appendChild(el);
    icons(el);
    while (root.children.length > 3) root.removeChild(root.firstElementChild);
    const id = ++toastSeq;
    setTimeout(() => {
      if (!el.parentNode) return;
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    }, t === 'error' ? 4200 : 3000);
    return id;
  }

  /* ---------- Bloques HTML reutilizables ---------- */
  function fitClass(text, smLen, xsLen) {
    const s = String(text == null ? '' : text);
    if (s.length > (xsLen || 20)) return ' xs';
    if (s.length > (smLen || 16)) return ' sm';
    return '';
  }

  function kpi(opts) {
    const o = Object.assign({ label: '', value: '', sub: '', icon: '', tone: 'green', span: false, valueClass: '', valueId: '', subId: '' }, opts);
    const v = String(o.value == null ? '' : o.value);
    const size = fitClass(v.replace(/<[^>]*>/g, ''), 9, 12);
    return `<div class="kpi tone-${o.tone}${o.span ? ' span2' : ''}">
      <div class="kpi-top">${o.icon ? `<span class="kpi-ic">${ic(o.icon)}</span>` : ''}<span class="kpi-label">${esc(o.label)}</span></div>
      <div class="kpi-value num${size}${o.valueClass ? ' ' + o.valueClass : ''}"${o.valueId ? ` id="${o.valueId}"` : ''}>${v}</div>
      ${o.sub ? `<div class="kpi-sub"${o.subId ? ` id="${o.subId}"` : ''}>${o.sub}</div>` : ''}
    </div>`;
  }

  function badge(text, tone, iconName) {
    return `<span class="badge ${tone || 'neutral'}">${iconName ? ic(iconName) : ''}${esc(text)}</span>`;
  }

  function progress(pct, tone) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    return `<div class="progress${tone ? ' ' + tone : ''}"><i style="width:${p}%"></i></div>`;
  }

  function empty(opts) {
    const o = Object.assign({ icon: 'inbox', title: 'Sin datos', text: '', action: '' }, opts);
    return `<div class="empty">
      <div class="empty-ic">${ic(o.icon)}</div>
      <h3>${esc(o.title)}</h3>
      ${o.text ? `<p>${esc(o.text)}</p>` : ''}
      ${o.action || ''}
    </div>`;
  }

  function searchBox(placeholder) {
    return `<div class="search">${ic('search')}<input type="search" data-search-input placeholder="${esc(placeholder || 'Buscar...')}" autocomplete="off" enterkeyhint="search" /></div>`;
  }

  function searchEmpty(text) {
    return `<div class="empty search-empty" data-search-empty hidden>
      <div class="empty-ic">${ic('search-x')}</div>
      <h3>Sin resultados</h3>
      <p>${esc(text || 'Prueba con otro término de búsqueda.')}</p>
    </div>`;
  }

  function skeleton() {
    return `<div class="screen" aria-busy="true" aria-label="Cargando">
      <div class="skeleton" style="height:118px;border-radius:28px"></div>
      <div class="kpi-grid">
        <div class="skeleton" style="height:104px;border-radius:22px"></div>
        <div class="skeleton" style="height:104px;border-radius:22px"></div>
      </div>
      <div class="skeleton" style="height:22px;width:45%"></div>
      <div class="skeleton" style="height:84px;border-radius:22px"></div>
      <div class="skeleton" style="height:84px;border-radius:22px"></div>
      <div class="skeleton" style="height:84px;border-radius:22px"></div>
    </div>`;
  }

  function alertTone(text, tone, iconName) {
    return `<div class="alert ${tone || 'neutral'}">${ic(iconName || 'info')}<div class="alert-body">${text}</div></div>`;
  }

  /* ---------- Respaldo: pegar/ copiar JSON (fallback WebView sin descargas) ---------- */
  function backupFallback(data, filename) {
    const boxId = 'bk-json-' + Date.now();
    const s = sheet({
      title: 'Respaldo de datos',
      sub: `Copia este contenido y guárdalo como ${esc(filename)}`,
      body: `<div class="sheet-stack-body">
        <div class="form-note">Tu dispositivo no permite descargar archivos directamente. Pulsa <b>Copiar</b> y pega el contenido en una nota o archivo, o compártelo desde el menú.</div>
        <textarea id="${boxId}" class="input" rows="9" readonly style="height:auto;padding:12px 14px;font-family:ui-monospace,monospace;font-size:12px;line-height:1.4">${esc(data)}</textarea>
      </div>`,
    });
    const ta = s.el.querySelector('#' + boxId);
    ta.addEventListener('focus', () => ta.select());
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  /* ---------- Gráficos ---------- */
  function cssVar(name, fallback) {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }
  function chartTheme() {
    return {
      text: cssVar('--text-2', '#64736C'),
      grid: cssVar('--border', 'rgba(15,27,23,.07)'),
      surface: cssVar('--surface', '#FFFFFF'),
      primary: '#12A47C', blue: '#4C8DFF', amber: '#F2B84B', rose: '#E5484D', violet: '#8B7CF6',
    };
  }
  function destroyCharts() {
    Object.keys(charts).forEach((k) => {
      try { charts[k].destroy(); } catch (e) {}
      delete charts[k];
    });
  }
  function chart(canvasId, config) {
    if (!window.Chart) return null;
    const el = document.getElementById(canvasId);
    if (!el) return null;
    if (charts[canvasId]) { try { charts[canvasId].destroy(); } catch (e) {} delete charts[canvasId]; }
    try {
      Chart.defaults.font.family = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
      Chart.defaults.font.size = 11;
      const c = new Chart(el, config);
      charts[canvasId] = c;
      return c;
    } catch (e) {
      console.warn('Chart error', e);
      return null;
    }
  }

  function chartBaseOptions(th) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(15,27,23,0.94)', titleColor: '#FFFFFF', bodyColor: '#ECF3F0',
          padding: 10, cornerRadius: 12, boxPadding: 4, displayColors: true,
        },
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: th.text, maxTicksLimit: 5, maxRotation: 0, font: { size: 10.5 } } },
        y: { grid: { color: th.grid }, border: { display: false }, ticks: { color: th.text, maxTicksLimit: 5, font: { size: 10.5 }, callback: (v) => fmtCompact(v) } },
      },
    };
  }

  /* ---------- Exposición ---------- */
  window.UI = {
    icons, toast, sheet, confirm: confirmDialog, prompt: promptDialog, choose, chooseSheet: choose,
    enhanceSelects, enhanceDates, pickDate,
    kpi, badge, progress, empty, searchBox, searchEmpty, skeleton, alert: alertTone,
    backupFallback, copyText,
    fitClass,
    actionMenu,
    pagedList, loadMore: loadMoreList, filterList, resetLists,
    clearDraft: clearDraftForm,
    hasLayers: () => layers.length > 0,
    layerCount: () => layers.length,
    closeLayer: (opts) => closeTop(opts),
    closeFromHistory: () => closeTop({ fromHistory: true }),
    topLayer: () => layers[layers.length - 1] || null,
    destroyCharts, chart, chartTheme, chartBaseOptions,
    layerClose: () => {},
  };
})();
