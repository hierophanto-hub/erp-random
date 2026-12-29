/* ERP Cuba Pro — Pantalla Compras y Fletes */
(function () {
  'use strict';

  function purchaseTotal(r) {
    return Number(r.cantidad || 0) * Number(r.costo_landed != null ? r.costo_landed : Number(r.costo_unitario || 0) + Number(r.flete_asignado || 0));
  }

  function purchaseCard(r) {
    const pend = (r.estado_pago || 'Pagado') === 'Pendiente';
    const medio = r.medio_pago || 'BANCO_FISCAL';
    const total = purchaseTotal(r);
    const landed = Number(r.costo_landed != null ? r.costo_landed : Number(r.costo_unitario || 0) + Number(r.flete_asignado || 0));
    const search = [r.fecha, r.factura, r.producto_nombre, r.sku, r.medio_pago, r.estado_pago].join(' ').toLowerCase();
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic ${pend ? 'amber' : 'blue'}">${ic('truck')}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(r.producto_nombre || r.sku)}</div>
          <div class="biz-meta"><span>Factura <b class="mono">${esc(r.factura || 'S/N')}</b></span><span class="sep">·</span><span class="num">${esc(r.fecha)}</span></div>
          <div class="biz-meta"><span class="num">${Number(r.cantidad)} u. × ${fmt(r.costo_unitario)}</span><span class="sep">+</span><span class="num">flete ${fmt(r.flete_asignado)}/u.</span></div>
        </div>
        <div class="biz-end">
          <div class="biz-amount num">${fmt(total)}</div>
          ${UI.badge(r.estado_pago || 'Pagado', pend ? 'amber' : 'green', pend ? 'clock' : 'check-circle-2')}
        </div>
      </div>
      <div class="biz-foot">
        <div class="biz-tags">
          ${UI.badge(medio === 'EFECTIVO' ? 'Efectivo' : 'Banco fiscal', medio === 'EFECTIVO' ? 'green' : 'blue', 'credit-card')}
          <span class="tiny fw6 num t-blue">Landed ${fmt(landed)}/u.</span>
          ${r.documentado === 0 || r.documentado === false ? `<span class="tiny fw6 t-amber">${ic('file-warning')} Sin factura</span>` : ''}
        </div>
        <div class="biz-actions">
          ${pend ? `<button type="button" class="btn-icon-label green" data-action="sale-pay" data-kind="purchases" data-id="${r.id}" data-medio="${esc(medio)}">${ic('banknote')} Pagar</button>` : ''}
          <button type="button" class="icon-action rose" data-action="purchase-del" data-id="${r.id}" aria-label="Eliminar compra">${ic('trash-2')}</button>
        </div>
      </div>
    </div>`;
  }

  async function render(el, token) {
    const rows = await api(`/api/purchases?${periodQuery()}`);
    if (token !== App.token) return;
    const list = Array.isArray(rows) ? rows : [];
    const totalCompra = list.reduce((s, r) => s + purchaseTotal(r), 0);
    const fleteTotal = list.reduce((s, r) => s + Number(r.cantidad || 0) * Number(r.flete_asignado || 0), 0);
    const porPagar = list.filter((r) => (r.estado_pago || 'Pagado') === 'Pendiente').reduce((s, r) => s + purchaseTotal(r), 0);

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Compras del periodo', value: `${money(totalCompra)}<small>CUP</small>`, sub: `${list.length} compras registradas`, icon: 'truck', tone: 'blue', span: true })}
        ${UI.kpi({ label: 'Flete asignado', value: `${money(fleteTotal)}<small>CUP</small>`, sub: 'Repartido en el costo landed', icon: 'ship', tone: 'violet' })}
        ${UI.kpi({ label: 'Por pagar', value: `${money(porPagar)}<small>CUP</small>`, sub: 'Compras a crédito pendientes', icon: 'clock', tone: 'amber', valueClass: porPagar > 0 ? 'neg' : '' })}
      </div>

      ${list.length ? `
        <div class="toolbar">
          ${UI.searchBox('Buscar factura, producto, medio…')}
        </div>
        <div class="list-head">
          <div class="list-title">${ic('truck')} Compras y fletes <span class="count-badge" data-search-count>${list.length}</span></div>
        </div>
        <div class="list">${list.map(purchaseCard).join('')}</div>
        ${UI.searchEmpty('No hay compras que coincidan con la búsqueda.')}
        <div class="info-note">${ic('info')} El <b>costo landed</b> suma el flete repartido por unidad (por valor o por unidades). Las compras a crédito quedan pendientes hasta que registres el pago.</div>
      ` : UI.empty({
        icon: 'truck',
        title: 'Sin compras en el periodo',
        text: 'Registra una compra para aumentar el stock y actualizar el costo promedio de tus productos.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="new-purchase">${ic('plus')} Nueva compra</button>`,
      })}
    </div>`;
  }

  async function openForm() {
    const prods = await api('/api/products');
    state.productsCache = prods;
    if (!prods.length) {
      UI.toast('Primero crea un producto en Inventario.', 'warning');
      go('inventario', 'inventory');
      return;
    }
    const p0 = prods[0];
    const body = `<form id="purchase-form" data-form="purchase" class="sheet-stack-body" novalidate>
      <div class="form-grid">
        <div class="field">
          <label for="pc-fecha">Fecha</label>
          <input class="input" id="pc-fecha" name="fecha" type="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="pc-fac">No. factura</label>
          <input class="input mono" id="pc-fac" name="factura" value="" placeholder="003" autocomplete="off" />
        </div>
        <div class="field span2">
          <label for="pc-sku">Producto</label>
          <select class="select" id="pc-sku" name="sku">
            ${prods.map((p) => `<option value="${esc(p.sku)}">${esc(p.nombre)} · stock ${Number(p.stock_actual)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="pc-q">Cantidad</label>
          <input class="input num" id="pc-q" name="cantidad" type="number" inputmode="decimal" min="1" step="any" value="10" />
        </div>
        <div class="field">
          <label for="pc-cu">Costo unitario</label>
          <div class="input-row"><input id="pc-cu" name="costo_unitario" type="number" inputmode="decimal" min="0" step="0.01" value="${Number(p0.costo_promedio_landed || 0).toFixed(2)}" /><span class="suffix">CUP</span></div>
        </div>
        <div class="field">
          <label for="pc-ft">Flete total</label>
          <div class="input-row"><input id="pc-ft" name="flete_total" type="number" inputmode="decimal" min="0" step="0.01" value="0" /><span class="suffix">CUP</span></div>
        </div>
        <div class="field">
          <label for="pc-crit">Repartir flete</label>
          <select class="select" id="pc-crit" name="flete_criterio"><option value="VALOR">Por valor</option><option value="UNIDADES">Por unidades</option></select>
        </div>
        <div class="field">
          <label for="pc-med">Medio de pago</label>
          <select class="select" id="pc-med" name="medio_pago">
            <option value="EFECTIVO">Efectivo en caja</option>
            <option value="BANCO_FISCAL" selected>Cuenta bancaria fiscal</option>
          </select>
        </div>
        <div class="field">
          <label for="pc-est">Estado de pago</label>
          <select class="select" id="pc-est" name="estado_pago"><option value="Pagado">Pagado</option><option value="Pendiente">Pendiente (crédito)</option></select>
        </div>
        <label class="switch-row span2">
          <span class="switch-text"><span class="t">Compra documentada</span><span class="d">Tiene factura o comprobante fiscal</span></span>
          <span class="switch"><input id="pc-doc" name="documentado" type="checkbox" checked /><span class="track"></span></span>
        </label>
      </div>
      <div class="preview-box">
        <div class="preview-row"><span class="k">Flete por unidad</span><span class="v num" id="pc-prev-flete">—</span></div>
        <div class="preview-row"><span class="k">Costo landed por unidad</span><span class="v num" id="pc-prev-landed">—</span></div>
        <div class="preview-row total"><span class="k">Total de la compra</span><span class="v num" id="pc-prev-total">—</span></div>
      </div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="close-sheet">Cancelar</button>
      <button type="submit" form="purchase-form" class="btn btn-primary">${ic('check')} Guardar compra</button>`;
    const s = UI.sheet({ title: 'Registrar compra', sub: 'El stock y el costo landed se recalculan automáticamente', body, footer });
    const $ = (n) => s.el.querySelector('#pc-' + n);
    const q = $('q'), cu = $('cu'), ft = $('ft'), est = $('est');
    const sync = () => {
      const n = Math.max(0, Number(q.value) || 0);
      const costo = Math.max(0, Number(cu.value) || 0);
      const flete = Math.max(0, Number(ft.value) || 0);
      const fleteU = n > 0 ? flete / n : 0;
      const landed = costo + fleteU;
      $('prev-flete').textContent = fmt(fleteU);
      $('prev-landed').textContent = fmt(landed);
      $('prev-total').textContent = fmt(n * landed);
    };
    [q, cu, ft].forEach((inp) => inp.addEventListener('input', sync));
    $('sku').addEventListener('change', () => {
      const p = prods.find((x) => x.sku === $('sku').value);
      if (p) cu.value = Number(p.costo_promedio_landed || 0).toFixed(2);
      sync();
    });
    sync();
    void est;
  }

  async function save(form) {
    const el = (n) => form.elements[n];
    const body = {
      fecha: el('fecha').value,
      factura: el('factura').value.trim() || 'S/N',
      sku: el('sku').value,
      cantidad: Number(el('cantidad').value),
      costo_unitario: Number(el('costo_unitario').value),
      flete_total: Number(el('flete_total').value) || 0,
      flete_criterio: el('flete_criterio').value,
      documentado: el('documentado').checked,
      medio_pago: el('medio_pago').value,
      estado_pago: el('estado_pago').value,
    };
    if (!body.fecha) throw new Error('La fecha es obligatoria.');
    if (!(body.cantidad > 0)) throw new Error('La cantidad debe ser mayor que 0.');
    if (!(body.costo_unitario > 0)) throw new Error('El costo unitario debe ser mayor que 0.');
    await api('/api/purchases', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast('Compra guardada y stock actualizado.');
    refresh();
  }

  async function remove(id) {
    const ok = await UI.confirm({
      title: 'Eliminar compra',
      message: '¿Eliminar esta compra? Se descontará del stock la cantidad comprada y se recalculará el costo promedio.',
      confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'rose', icon: 'trash-2',
    });
    if (!ok) return;
    await api(`/api/purchases/${id}`, { method: 'DELETE' });
    UI.toast('Compra eliminada y stock ajustado.');
    refresh();
  }

  Object.assign(Actions, {
    'new-purchase': () => openForm(),
    'purchase-del': (t) => remove(t.dataset.id),
    'submit:purchase': (form) => save(form),
  });

  Screens.purchases = {
    title: 'Compras',
    period: true,
    fab: { label: 'Nueva compra', icon: 'plus', action: 'new-purchase' },
    render,
    openForm,
  };
})();
