/* ERP Cuba Pro — Pantalla Ventas (y hoja de cobro/pago compartida con Compras) */
(function () {
  'use strict';

  function methodTone(metodo) {
    const m = String(metodo || '').toLowerCase();
    if (m.indexOf('créd') >= 0 || m.indexOf('cred') >= 0) return 'amber';
    if (m.indexOf('efect') >= 0) return 'green';
    return 'blue';
  }

  function saleCard(r) {
    const pend = r.estado_pago === 'Pendiente';
    const util = Number(r.utilidad || 0);
    const search = [r.fecha, r.cliente, r.producto_nombre, r.estado_pago, r.metodo_pago, r.sku].join(' ').toLowerCase();
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic ${pend ? 'amber' : ''}">${ic(pend ? 'clock' : 'shopping-bag')}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(r.producto_nombre || r.sku)}</div>
          <div class="biz-meta"><span>${esc(r.cliente || 'Público General')}</span><span class="sep">·</span><span class="num">${esc(r.fecha)}</span></div>
          <div class="biz-meta"><span class="num">${Number(r.cantidad)} × ${fmt(r.precio_unitario)}</span></div>
        </div>
        <div class="biz-end">
          <div class="biz-amount num">${fmt(r.total)}</div>
          ${UI.badge(r.estado_pago || 'Pagado', pend ? 'amber' : 'green', pend ? 'clock' : 'check-circle-2')}
        </div>
      </div>
      <div class="biz-foot">
        <div class="biz-tags">
          ${UI.badge(r.metodo_pago || 'Efectivo', methodTone(r.metodo_pago), 'credit-card')}
          <span class="tiny fw6 num ${util >= 0 ? 't-green' : 't-rose'}">Utilidad ${fmt(util)}</span>
        </div>
        <div class="biz-actions">
          ${pend ? `<button type="button" class="btn-icon-label green" data-action="sale-pay" data-kind="sales" data-id="${r.id}" data-medio="${esc(r.medio_pago || 'BANCO_FISCAL')}">${ic('banknote')} Cobrar</button>` : ''}
          <button type="button" class="icon-action rose" data-action="sale-del" data-id="${r.id}" aria-label="Eliminar venta">${ic('trash-2')}</button>
        </div>
      </div>
    </div>`;
  }

  async function render(el, token) {
    const filter = state.salesFilter || 'ALL';
    const data = await api(`/api/sales?${periodQuery()}&estado=${encodeURIComponent(filter)}`);
    if (token !== App.token) return;
    const s = data.summary || {};
    const items = data.items || [];
    const filters = [['ALL', 'Todas'], ['Pagado', 'Pagadas'], ['Pendiente', 'Pendientes']];

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Ventas del periodo', value: `${money(s.total_periodo)}<small>CUP</small>`, sub: `${s.count || 0} operaciones registradas`, icon: 'shopping-bag', tone: 'green', span: true })}
        ${UI.kpi({ label: 'Utilidad bruta', value: `${money(s.utilidad_periodo)}<small>CUP</small>`, sub: 'Costo histórico congelado', icon: 'trending-up', tone: 'blue', valueClass: Number(s.utilidad_periodo) < 0 ? 'neg' : '' })}
        ${UI.kpi({ label: 'Por cobrar', value: `${money(s.por_cobrar)}<small>CUP</small>`, sub: 'Ventas pendientes de pago', icon: 'clock', tone: 'amber', valueClass: Number(s.por_cobrar) > 0 ? 'neg' : '' })}
      </div>

      <div class="toolbar">
        <div class="chips noscroll">
          ${filters.map(([k, lbl]) => `<button type="button" class="chip${filter === k ? ' active' : ''}" data-action="sales-filter" data-filter="${k}">${lbl}</button>`).join('')}
        </div>
        ${UI.searchBox('Buscar cliente, producto, fecha…')}
      </div>

      ${items.length ? `
        <div class="list-head">
          <div class="list-title">${ic('list')} Movimientos <span class="count-badge" data-search-count>${items.length}</span></div>
        </div>
        <div class="list" id="sales-list">${items.slice(0, 50).map(saleCard).join('')}</div>
        ${items.length > 50 ? `<div class="load-more-wrap"><button type="button" class="btn btn-neutral btn-sm" id="sales-load-more">Mostrar más (${items.length - 50} restantes)</button></div>` : ''}
        ${UI.searchEmpty('No hay ventas que coincidan con la búsqueda.')}
      ` : UI.empty({
        icon: 'shopping-bag',
        title: 'Sin ventas en el periodo',
        text: filter === 'ALL' ? 'Registra una venta o elige otro periodo en la cabecera.' : 'No hay ventas con ese estado en el periodo seleccionado.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="quick" data-quick="new-sale">${ic('plus')} Registrar venta</button>`,
      })}
    </div>`;

    if (items.length > 50) {
      let shown = 50;
      const listEl = el.querySelector('#sales-list');
      const moreBtn = el.querySelector('#sales-load-more');
      if (moreBtn && listEl) {
        moreBtn.addEventListener('click', () => {
          const next = items.slice(shown, shown + 50);
          listEl.insertAdjacentHTML('beforeend', next.map(saleCard).join(''));
          shown += next.length;
          UI.icons(listEl);
          const rem = items.length - shown;
          if (rem > 0) moreBtn.textContent = `Mostrar más (${rem} restantes)`;
          else moreBtn.parentElement.remove();
        });
      }
    }
  }

  /* ---------- Formulario de venta ---------- */
  async function openForm() {
    const [prods, clis] = await Promise.all([api('/api/products'), api('/api/clients')]);
    state.productsCache = prods;
    state.clientsCache = clis;
    if (!prods.length) {
      UI.toast('Primero crea un producto en Inventario.', 'warning');
      go('inventario', 'inventory');
      return;
    }
    const presel = state.saleSku && prods.some((p) => p.sku === state.saleSku) ? state.saleSku : prods[0].sku;
    state.saleSku = null;
    const p0 = prods.find((p) => p.sku === presel) || prods[0];

    const DRAFT_KEY = 'erp_draft_sale_v1';
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) { draft = null; }
    const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch (_) {} };
    const body = `<form id="sale-form" data-form="sale" class="sheet-stack-body" novalidate>
      ${draft ? `<div class="draft-banner" id="sf-draft-banner"><span>Borrador recuperado</span><button type="button" id="sf-draft-discard">Descartar</button></div>` : ''}
      <div class="form-grid">
        <div class="field">
          <label for="sf-fecha">Fecha</label>
          <input class="input" id="sf-fecha" name="fecha" type="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="sf-cli">Cliente</label>
          <select class="select" id="sf-cli" name="cliente">
            <option value="Público General">Público General</option>
            ${clis.map((c) => `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`).join('')}
          </select>
        </div>
        <div class="field span2">
          <label for="sf-sku">Producto</label>
          <select class="select" id="sf-sku" name="sku">
            ${prods.map((p) => `<option value="${esc(p.sku)}" ${p.sku === presel ? 'selected' : ''}>${esc(p.nombre)} · stock ${Number(p.stock_actual)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="sf-cant">Cantidad</label>
          <input class="input num" id="sf-cant" name="cantidad" type="number" inputmode="decimal" min="1" step="any" value="1" />
        </div>
        <div class="field">
          <label for="sf-pre">Precio unitario</label>
          <div class="input-row"><input id="sf-pre" name="precio" type="number" inputmode="decimal" min="0" step="0.01" value="${Number(p0.precio_sugerido || 0)}" /><span class="suffix">CUP</span></div>
        </div>
        <div class="field">
          <label for="sf-met">Método de pago</label>
          <select class="select" id="sf-met" name="metodo">
            <option>Efectivo</option><option>Transferencia</option><option>En línea</option><option>Crédito</option>
          </select>
        </div>
        <div class="field">
          <label for="sf-est">Estado</label>
          <select class="select" id="sf-est" name="estado"><option>Pagado</option><option>Pendiente</option></select>
        </div>
      </div>
      <div class="form-note" id="sf-note"></div>
      <div class="preview-box">
        <div class="preview-row"><span class="k">Total de la venta</span><span class="v num" id="sf-total">—</span></div>
        <div class="preview-row"><span class="k">Stock después de vender</span><span class="v num" id="sf-after">—</span></div>
      </div>
    </form>`;

    const footer = `
      <button type="button" class="btn btn-neutral" id="sf-cancel-btn" data-action="close-sheet">Cancelar</button>
      <button type="submit" form="sale-form" class="btn btn-primary">${ic('check')} Registrar venta</button>`;

    const s = UI.sheet({ title: 'Registrar venta', sub: 'El stock y el costo histórico se actualizan automáticamente', body, footer });
    const f = s.el.querySelector('#sale-form');
    const $ = (id) => s.el.querySelector('#' + id);
    const skuEl = $('sf-sku'), cantEl = $('sf-cant'), preEl = $('sf-pre'), metEl = $('sf-met'), estEl = $('sf-est');
    const totalEl = $('sf-total'), afterEl = $('sf-after'), noteEl = $('sf-note');

    const currentProd = () => prods.find((p) => p.sku === skuEl.value);
    const sync = () => {
      const p = currentProd();
      const cant = Number(cantEl.value) || 0;
      const precio = Number(preEl.value) || 0;
      const after = p ? Number(p.stock_actual) - cant : 0;
      totalEl.textContent = fmt(cant * precio);
      afterEl.textContent = p ? `${after} ${p.unidad || 'u.'}` : '—';
      afterEl.classList.toggle('t-rose', after < 0);
      afterEl.classList.toggle('t-green', after >= 0);
      if (p) {
        const costo = Number(p.costo_promedio_landed || 0);
        const util = cant * (precio - costo);
        noteEl.innerHTML = `Stock actual: <b>${Number(p.stock_actual)}</b> · Costo landed: <b>${fmt(costo)}</b> · Utilidad estimada: <b class="${util >= 0 ? 't-green' : 't-rose'}">${fmt(util)}</b>`;
      } else {
        noteEl.textContent = '';
      }
    };
    skuEl.addEventListener('change', () => {
      const p = currentProd();
      if (p) preEl.value = Number(p.precio_sugerido || 0);
      sync();
    });
    metEl.addEventListener('change', () => {
      const m = metEl.value.toLowerCase();
      if (m.indexOf('créd') >= 0 || m.indexOf('cred') >= 0) estEl.value = 'Pendiente';
    });
    [cantEl, preEl, estEl].forEach((inp) => inp.addEventListener('input', sync));
    estEl.addEventListener('change', sync);
    const cliEl = $('sf-cli'), fechaEl = $('sf-fecha');
    if (draft) {
      if (draft.fecha) fechaEl.value = draft.fecha;
      if (draft.cliente && Array.from(cliEl.options).some(o => o.value === draft.cliente)) cliEl.value = draft.cliente;
      if (draft.sku && Array.from(skuEl.options).some(o => o.value === draft.sku)) skuEl.value = draft.sku;
      if (draft.cantidad) cantEl.value = draft.cantidad;
      if (draft.precio) preEl.value = draft.precio;
      if (draft.metodo) metEl.value = draft.metodo;
      if (draft.estado) estEl.value = draft.estado;
    }
    const saveDraft = () => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({
          fecha: fechaEl.value, cliente: cliEl.value, sku: skuEl.value,
          cantidad: cantEl.value, precio: preEl.value, metodo: metEl.value, estado: estEl.value,
        }));
      } catch (_) {}
    };
    [fechaEl, cliEl, skuEl, cantEl, preEl, metEl, estEl].forEach((inp) => {
      inp.addEventListener('input', saveDraft);
      inp.addEventListener('change', saveDraft);
    });
    const discBtn = $('sf-draft-discard');
    if (discBtn) {
      discBtn.addEventListener('click', () => {
        clearDraft();
        const b = $('sf-draft-banner');
        if (b) b.remove();
        fechaEl.value = todayStr(); cliEl.value = 'Público General';
        skuEl.value = presel; cantEl.value = 1; preEl.value = Number(p0.precio_sugerido || 0);
        metEl.value = 'Efectivo'; estEl.value = 'Pagado';
        sync();
      });
    }
    const cancelBtn = s.el.querySelector('#sf-cancel-btn');
    if (cancelBtn) cancelBtn.addEventListener('click', clearDraft);
    sync();
    void f;
  }

  async function saveSale(form) {
    const el = (name) => form.elements[name];
    const body = {
      fecha: el('fecha').value,
      cliente: el('cliente').value,
      sku: el('sku').value,
      cantidad: Number(el('cantidad').value),
      precio_unitario: Number(el('precio').value),
      metodo_pago: el('metodo').value,
      estado_pago: el('estado').value,
    };
    if (!body.fecha) throw new Error('La fecha es obligatoria.');
    if (!(body.cantidad > 0)) throw new Error('La cantidad debe ser mayor que 0.');
    if (!(body.precio_unitario > 0)) throw new Error('El precio unitario debe ser mayor que 0.');
    const esCred = String(body.metodo_pago || '').toLowerCase().includes('créd') || String(body.metodo_pago || '').toLowerCase().includes('cred');
    if (esCred && (!body.cliente || body.cliente === 'Público General')) {
      throw new Error('Para ventas a crédito debes elegir un cliente (no Público General).');
    }
    await api('/api/sales', { method: 'POST', body: JSON.stringify(body) });
    try { localStorage.removeItem('erp_draft_sale_v1'); } catch (_) {}
    UI.closeLayer();
    UI.toast('Venta registrada correctamente.');
    refresh();
  }

  /* ---------- Hoja de cobro (ventas) / pago (compras) ---------- */
  function openPaySheet(kind, id, currentMedio) {
    const isSale = kind === 'sales';
    const defMedio = currentMedio === 'EFECTIVO' ? 'EFECTIVO' : 'BANCO_FISCAL';
    const body = `<form id="pay-form" data-form="pay" class="sheet-stack-body" novalidate>
      <div class="field">
        <label for="pay-fecha">Fecha real de ${isSale ? 'cobro' : 'pago'}</label>
        <input class="input" id="pay-fecha" name="fecha_pago" type="date" value="${todayStr()}" />
      </div>
      <div class="field">
        <label for="pay-medio">Medio de pago</label>
        <select class="select" id="pay-medio" name="medio_pago">
          <option value="EFECTIVO" ${defMedio === 'EFECTIVO' ? 'selected' : ''}>Efectivo (caja)</option>
          <option value="BANCO_FISCAL" ${defMedio === 'BANCO_FISCAL' ? 'selected' : ''}>Banco fiscal</option>
        </select>
      </div>
      <div class="preview-box" id="pay-preview"></div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="close-sheet">Cancelar</button>
      <button type="submit" form="pay-form" class="btn btn-primary">${ic('check')} Confirmar ${isSale ? 'cobro' : 'pago'}</button>`;
    const s = UI.sheet({
      title: isSale ? 'Registrar cobro de venta' : 'Registrar pago de compra',
      sub: `Documento #${id} · se reflejará en Caja y Banco`,
      body, footer,
    });
    const form = s.el.querySelector('#pay-form');
    form.dataset.kind = kind;
    form.dataset.id = String(id);
    s.el.querySelector('#pay-preview').innerHTML = `<div class="form-note">Al confirmar, la operación pasa a estado <b>Pagado</b> con la fecha y el medio indicados.</div>`;
  }

  async function confirmPay(form) {
    const kind = form.dataset.kind, id = form.dataset.id;
    const fecha_pago = form.elements['fecha_pago'].value;
    const medio_pago = form.elements['medio_pago'].value;
    if (!fecha_pago) throw new Error('Indica la fecha del movimiento.');
    await api(`/api/${kind}/${id}/pay`, { method: 'PATCH', body: JSON.stringify({ fecha_pago, medio_pago }) });
    UI.closeLayer();
    UI.toast(kind === 'sales' ? 'Cobro registrado.' : 'Pago registrado.');
    refresh();
  }

  async function deleteSale(id) {
    const ok = await UI.confirm({
      title: 'Eliminar venta',
      message: '¿Eliminar esta venta y restaurar el stock del producto?',
      confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'rose', icon: 'trash-2',
    });
    if (!ok) return;
    await api(`/api/sales/${id}`, { method: 'DELETE' });
    UI.toast('Venta eliminada y stock restaurado.');
    refresh();
  }

  Object.assign(Actions, {
    'sales-filter': (t) => { state.salesFilter = t.dataset.filter || 'ALL'; refresh(); },
    'new-sale': () => openForm(),
    'sale-pay': (t) => openPaySheet(t.dataset.kind || 'sales', t.dataset.id, t.dataset.medio),
    'sale-del': (t) => deleteSale(t.dataset.id),
    'submit:sale': (form) => saveSale(form),
    'submit:pay': (form) => confirmPay(form),
  });

  Screens.sales = {
    title: 'Ventas',
    period: true,
    fab: { label: 'Nueva venta', icon: 'plus', action: 'new-sale' },
    render,
    openForm,
    openPaySheet,
  };
})();
