/* ERP Cuba Menta — Pantalla Inventario (Productos) */
(function () {
  'use strict';

  function rotText(p) {
    const r = Number(p.rotacion_anual);
    if (!isFinite(r) || r < 0) return 'Agotado';
    return r.toFixed(2) + 'x';
  }

  function daysText(p) {
    const d = Number(p.dias_inventario);
    if (d >= 999) return '—';
    if (d === 0) return '0 d';
    return Math.round(d) + ' d';
  }

  function productSearch(p) {
    return [p.sku, p.nombre, p.categoria, p.unidad].join(' ').toLowerCase();
  }

  function adjustTypeLabel(t) {
    return ({ MERMA: 'Merma', ROTURA: 'Rotura', CONTEO: 'Conteo', AJUSTE_POS: 'Ajuste positivo', AJUSTE_NEG: 'Ajuste negativo' })[t] || t;
  }

  function adjustRow(a) {
    const d = Number(a.delta || 0);
    return `<div class="adjust-row">
      <div class="adjust-row-main">
        <div class="adjust-row-title">${esc(a.producto_nombre || a.sku)}</div>
        <div class="adjust-row-meta"><span class="mono">${esc(a.sku)}</span> · ${esc(adjustTypeLabel(a.tipo))} · <span class="num">${esc(a.fecha)}</span></div>
        <div class="adjust-row-meta">${esc(a.motivo || '')} · Stock ${Number(a.stock_anterior)} → <b class="num">${Number(a.stock_nuevo)}</b></div>
      </div>
      <div class="adjust-row-delta num ${d >= 0 ? 't-green' : 't-rose'}">${d > 0 ? '+' : ''}${d}</div>
    </div>`;
  }

  function productCard(p) {
    const stock = Number(p.stock_actual || 0);
    const min = Number(p.stock_min || 0);
    const low = stock < min;
    const landed = Number(p.costo_promedio_landed || 0);
    const precio = Number(p.precio_sugerido || 0);
    const valLanded = stock * landed;
    const valVenta = stock * precio;
    const search = productSearch(p);
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic ${low ? 'rose' : 'blue'}">${ic(low ? 'alert-triangle' : 'package')}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(p.nombre)}</div>
          <div class="biz-meta"><span class="mono">${esc(p.sku)}</span><span class="sep">·</span><span>${esc(p.categoria || 'General')}</span><span class="sep">·</span><span>${esc(p.unidad || 'Unidad')}</span></div>
          <div class="biz-meta"><span class="num ${low ? 't-rose fw7' : ''}">Stock ${stock} ${esc(p.unidad || 'u.')}</span><span class="sep">·</span><span>Mín. ${min}</span></div>
        </div>
        <div class="biz-end">
          <div class="biz-amount num">${fmt(precio)}</div>
          ${UI.badge(low ? 'Stock bajo' : 'Stock OK', low ? 'rose' : 'green', low ? 'alert-triangle' : 'check-circle-2')}
        </div>
      </div>
      <div class="biz-foot">
        <div class="biz-tags">
          <span class="tiny t-muted num">Costo landed ${fmt(landed)}</span>
          <span class="tiny t-faint">·</span>
          <span class="tiny t-muted num">Rot. ${rotText(p)} · ${daysText(p)}</span>
          <span class="tiny t-faint">·</span>
          <span class="tiny t-muted num">Valor ${fmt(valLanded)}</span>
        </div>
        <div class="biz-actions">
          <button type="button" class="icon-action green" data-action="prod-analyze" data-sku="${esc(p.sku)}" aria-label="Analizar ${esc(p.nombre)}" title="Analizar costo y rentabilidad">${ic('calculator')}</button>
          <button type="button" class="icon-action amber" data-action="prod-adjust" data-sku="${esc(p.sku)}" aria-label="Ajustar stock de ${esc(p.nombre)}" title="Ajustar stock">${ic('sliders-horizontal')}</button>
          <button type="button" class="icon-action blue" data-action="prod-edit" data-sku="${esc(p.sku)}" aria-label="Editar ${esc(p.nombre)}" title="Editar producto">${ic('pencil')}</button>
          <button type="button" class="icon-action rose" data-action="prod-del" data-sku="${esc(p.sku)}" aria-label="Desactivar ${esc(p.nombre)}" title="Desactivar producto">${ic('trash-2')}</button>
        </div>
      </div>
      <div class="mini-grid">
        <div class="mini"><div class="l">Valor a precio de venta</div><div class="v num t-green">${fmt(valVenta)}</div></div>
        <div class="mini"><div class="l">Margen potencial del stock</div><div class="v num ${(valVenta - valLanded) >= 0 ? 't-amber' : 't-rose'}">${fmt(valVenta - valLanded)}</div></div>
      </div>
    </div>`;
  }

  async function render(el, token) {
    const [prods, adjusts] = await Promise.all([
      api('/api/products'),
      api(`/api/adjustments?${periodQuery()}`).catch(() => []),
    ]);
    if (token !== App.token) return;
    state.productsCache = prods;
    const adjustments = Array.isArray(adjusts) ? adjusts : [];

    const totalVal = prods.reduce((a, p) => a + Number(p.stock_actual || 0) * Number(p.costo_promedio_landed || 0), 0);
    const totalVenta = prods.reduce((a, p) => a + Number(p.stock_actual || 0) * Number(p.precio_sugerido || 0), 0);
    const margenPot = totalVenta - totalVal;
    const margenPotPct = totalVenta > 0 ? (margenPot / totalVenta) * 100 : 0;
    const low = prods.filter((p) => Number(p.stock_actual) < Number(p.stock_min)).length;

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Productos activos', value: `${prods.length}`, sub: low ? `${low} bajo stock mínimo` : 'Stock saludable', icon: 'package', tone: low ? 'rose' : 'green' })}
        ${UI.kpi({ label: 'Valor inventario (landed)', value: `${money(totalVal)}<small>CUP</small>`, sub: 'Costo promedio + flete real', icon: 'coins', tone: 'violet' })}
        ${UI.kpi({ label: 'Valor a precio de venta', value: `${money(totalVenta)}<small>CUP</small>`, sub: 'Ingreso bruto potencial en stock', icon: 'tag', tone: 'blue' })}
        ${UI.kpi({ label: 'Margen bruto potencial', value: `${money(margenPot)}<small>CUP</small>`, sub: `${margenPotPct.toFixed(1)}% sobre precio de venta (antes de imp.)`, icon: 'trending-up', tone: margenPot >= 0 ? 'amber' : 'rose', valueClass: margenPot < 0 ? 'neg' : '' })}
      </div>

      ${prods.length ? `
        <div class="toolbar">
          ${UI.searchBox('Buscar SKU, nombre, categoría…')}
        </div>
        <div class="list-head">
          <div class="list-title">${ic('package')} Inventario <span class="count-badge" data-search-count>${prods.length}</span></div>
        </div>
        ${UI.pagedList('products-list', { items: prods, render: productCard, search: productSearch })}
        ${UI.searchEmpty('No hay productos que coincidan con la búsqueda.')}
        ${adjustments.length ? `
          <div class="list-head" style="margin-top:16px">
            <div class="list-title">${ic('sliders-horizontal')} Ajustes de inventario del periodo</div>
            <button type="button" class="section-link" data-action="prod-adjust-history">Ver todos</button>
          </div>
          <div class="list">${adjustments.slice(0, 4).map(adjustRow).join('')}</div>
        ` : ''}
        <div class="info-note">${ic('info')} El <b>valor landed</b> usa el costo promedio de compra más su flete real. El stock se ajusta automáticamente con ventas, compras, devoluciones y ajustes con motivo.</div>
      ` : UI.empty({
        icon: 'package',
        title: 'Tu inventario está vacío',
        text: 'Crea tu primer producto con su costo y precio de venta para empezar a vender.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="new-product">${ic('plus')} Nuevo producto</button>`,
      })}
    </div>`;
  }

  function openForm(sku) {
    const p = sku ? (state.productsCache || []).find((x) => x.sku === sku) : null;
    const isEdit = Boolean(p);
    const d = p || { sku: '', nombre: '', categoria: 'Alimentos', unidad: 'Unidad', stock_min: 10, precio_sugerido: 0, stock_actual: 0 };
    const body = `<form id="product-form" data-form="product" class="sheet-stack-body" novalidate>
      <input type="hidden" name="edit_sku" value="${isEdit ? esc(p.sku) : ''}" />
      <div class="form-grid">
        <div class="field">
          <label for="pf-sku">SKU</label>
          <input class="input mono" id="pf-sku" name="sku" value="${esc(d.sku)}" ${isEdit ? 'disabled' : ''} placeholder="Ej. ALI-001" autocomplete="off" autocapitalize="characters" />
        </div>
        <div class="field">
          <label for="pf-unidad">Unidad</label>
          <input class="input" id="pf-unidad" name="unidad" value="${esc(d.unidad || 'Unidad')}" autocomplete="off" />
        </div>
        <div class="field span2">
          <label for="pf-nombre">Nombre del producto</label>
          <input class="input" id="pf-nombre" name="nombre" value="${esc(d.nombre)}" placeholder="Ej. Arroz grano largo 1 kg" autocomplete="off" />
        </div>
        <div class="field">
          <label for="pf-cat">Categoría</label>
          <input class="input" id="pf-cat" name="categoria" value="${esc(d.categoria || 'General')}" list="pf-cat-list" autocomplete="off" />
          <datalist id="pf-cat-list">
            <option>Alimentos</option><option>Bebidas</option><option>Aseo</option><option>Construcción</option><option>Ferretería</option><option>General</option>
          </datalist>
        </div>
        <div class="field">
          <label for="pf-min">Stock mínimo</label>
          <input class="input num" id="pf-min" name="stock_min" type="number" inputmode="numeric" min="0" step="1" value="${Number(d.stock_min || 0)}" />
        </div>
        <div class="field">
          <label for="pf-precio">Precio de venta</label>
          <div class="input-row"><input id="pf-precio" name="precio_sugerido" type="number" inputmode="decimal" min="0" step="0.01" value="${Number(d.precio_sugerido || 0)}" /><span class="suffix">CUP</span></div>
        </div>
        <div class="field">
          <label for="pf-stock">Stock ${isEdit ? 'actual' : 'inicial'}</label>
          <input class="input num" id="pf-stock" name="stock_actual" type="number" inputmode="numeric" min="0" step="1" value="${Number(d.stock_actual || 0)}" ${isEdit ? 'disabled' : ''} />
        </div>
        ${isEdit ? '' : `<div class="field span2">
          <label for="pf-costo-ini">Costo inicial por unidad <span class="t-faint">(obligatorio si el stock inicial es mayor que 0)</span></label>
          <div class="input-row"><input id="pf-costo-ini" name="costo_inicial" type="number" inputmode="decimal" min="0" step="0.01" value="0" /><span class="suffix">CUP</span></div>
        </div>`}
      </div>
      ${isEdit
        ? `<div class="form-note">${ic('info')} El stock se modifica con <b>Compras</b>, <b>Ventas</b> o devoluciones. El costo landed se actualiza con cada compra registrada.</div>`
        : `<div class="form-note">${ic('info')} Si indicas stock inicial, se creará una compra de apertura con su costo para calcular bien el costo landed.</div>`}
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="product-form" class="btn btn-primary">${ic('check')} ${isEdit ? 'Guardar cambios' : 'Crear producto'}</button>`;
    UI.sheet({ title: isEdit ? 'Editar producto' : 'Nuevo producto', sub: isEdit ? esc(p.sku) : 'Registra un producto para venderlo y controlar su stock', body, footer });
  }

  async function save(form) {
    const el = (n) => form.elements[n];
    const editSku = el('edit_sku').value;
    const body = {
      nombre: el('nombre').value.trim(),
      categoria: el('categoria').value.trim() || 'General',
      unidad: el('unidad').value.trim() || 'Unidad',
      stock_min: Number(el('stock_min').value) || 0,
      precio_sugerido: Number(el('precio_sugerido').value) || 0,
    };
    if (!body.nombre) throw new Error('El nombre del producto es obligatorio.');
    if (editSku) {
      await api(`/api/products/${encodeURIComponent(editSku)}`, { method: 'PUT', body: JSON.stringify(body) });
    } else {
      const sku = el('sku').value.trim();
      if (!sku) throw new Error('El SKU es obligatorio.');
      const stock = Number(el('stock_actual').value) || 0;
      const costo = Number(el('costo_inicial').value) || 0;
      if (stock > 0 && costo <= 0) throw new Error('Para stock inicial mayor que 0 indica un costo inicial positivo.');
      await api('/api/products', { method: 'POST', body: JSON.stringify({ ...body, sku, stock_actual: stock, costo_inicial: costo }) });
    }
    UI.closeLayer();
    UI.toast(editSku ? 'Producto actualizado.' : 'Producto creado correctamente.');
    refresh();
  }

  async function remove(sku) {
    const ok = await UI.confirm({
      title: 'Desactivar producto',
      message: `¿Desactivar el producto ${sku}? No aparecerá en ventas ni inventario, pero su historial se conserva.`,
      confirmText: 'Desactivar', cancelText: 'Cancelar', tone: 'rose', icon: 'trash-2',
    });
    if (!ok) return;
    await api(`/api/products/${encodeURIComponent(sku)}`, { method: 'DELETE' });
    UI.toast('Producto desactivado.');
    refresh();
  }

  function openAdjust(sku) {
    const p = (state.productsCache || []).find((x) => x.sku === sku);
    if (!p) { UI.toast('Producto no encontrado.', 'error'); return; }
    const body = `<form id="adjust-form" data-form="adjust" data-kind="adjust" data-id="${esc(sku)}" class="sheet-stack-body" novalidate>
      <input type="hidden" name="sku" value="${esc(p.sku)}" />
      <div class="form-note" style="margin-top:0">${ic('package')} <b>${esc(p.nombre)}</b> · Stock actual: <b class="num">${Number(p.stock_actual)} ${esc(p.unidad || 'u.')}</b></div>
      <div class="form-grid">
        <div class="field">
          <label for="aj-tipo">Tipo de ajuste</label>
          <select class="select" id="aj-tipo" name="tipo">
            <option value="MERMA">Merma (pérdida)</option>
            <option value="ROTURA">Rotura</option>
            <option value="CONTEO">Conteo físico (fijar stock)</option>
            <option value="AJUSTE_NEG">Ajuste negativo</option>
            <option value="AJUSTE_POS">Ajuste positivo</option>
          </select>
        </div>
        <div class="field">
          <label for="aj-fecha">Fecha</label>
          <input class="input" id="aj-fecha" name="fecha" type="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="aj-cant" id="aj-cant-label">Cantidad</label>
          <input class="input num" id="aj-cant" name="cantidad" type="number" inputmode="decimal" min="0" step="any" value="" placeholder="0" />
        </div>
        <div class="field">
          <label for="aj-motivo">Motivo <span class="t-faint">(obligatorio)</span></label>
          <input class="input" id="aj-motivo" name="motivo" placeholder="Ej. Producto vencido, conteo mensual…" autocomplete="off" />
        </div>
      </div>
      <div class="preview-box" id="aj-preview"></div>
      <div class="form-note">${ic('info')} El ajuste modifica el stock del producto y queda registrado con fecha y motivo. No afecta ventas, compras ni impuestos.</div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="adjust-form" class="btn btn-primary">${ic('check')} Aplicar ajuste</button>`;
    const s = UI.sheet({ title: 'Ajustar stock', sub: `${p.sku} · ${p.nombre}`, body, footer });
    const $ = (id) => s.el.querySelector('#' + id);
    const tipoEl = $('aj-tipo'), cantEl = $('aj-cant'), prevEl = $('aj-preview'), lblEl = $('aj-cant-label');
    const sync = () => {
      const tipo = tipoEl.value;
      const actual = Number(p.stock_actual || 0);
      const val = Number(cantEl.value);
      lblEl.textContent = tipo === 'CONTEO' ? 'Stock contado (total real)' : 'Cantidad';
      let nuevo = actual;
      if (cantEl.value !== '' && isFinite(val)) {
        if (tipo === 'CONTEO') nuevo = Math.max(0, val);
        else if (tipo === 'AJUSTE_POS') nuevo = actual + Math.max(0, val);
        else nuevo = actual - Math.max(0, val);
      }
      const delta = Number((nuevo - actual).toFixed(4));
      prevEl.innerHTML = `
        <div class="preview-row"><span class="k">Stock actual</span><span class="v num">${actual}</span></div>
        <div class="preview-row"><span class="k">Stock resultante</span><span class="v num ${nuevo < 0 ? 't-rose' : 't-green'}">${Number(nuevo.toFixed(4))}</span></div>
        <div class="preview-row total"><span class="k">Diferencia</span><span class="v num ${delta >= 0 ? 't-green' : 't-rose'}">${delta > 0 ? '+' : ''}${delta}</span></div>`;
    };
    tipoEl.addEventListener('change', sync);
    cantEl.addEventListener('input', sync);
    sync();
  }

  async function saveAdjust(form) {
    const el = (n) => form.elements[n];
    const body = {
      sku: el('sku').value,
      tipo: el('tipo').value,
      fecha: el('fecha').value,
      cantidad: Number(el('cantidad').value),
      motivo: el('motivo').value.trim(),
    };
    if (!body.fecha) throw new Error('La fecha es obligatoria.');
    if (el('cantidad').value === '' || !isFinite(body.cantidad)) throw new Error('Indica la cantidad del ajuste.');
    if (body.tipo === 'CONTEO' && body.cantidad < 0) throw new Error('El stock contado no puede ser negativo.');
    if (body.tipo !== 'CONTEO' && !(body.cantidad > 0)) throw new Error('La cantidad debe ser mayor que 0.');
    if (!body.motivo) throw new Error('El motivo del ajuste es obligatorio.');
    await api('/api/adjustments', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast('Ajuste de inventario registrado.');
    refresh();
  }

  async function openAdjustHistory() {
    const rows = await api(`/api/adjustments?${periodQuery()}`).catch(() => []);
    const list = Array.isArray(rows) ? rows : [];
    const searchAdj = (a) => [a.fecha, a.producto_nombre, a.sku, adjustTypeLabel(a.tipo), a.motivo].join(' ').toLowerCase();
    const body = `<div class="sheet-stack-body">
      ${list.length ? `
        <div class="toolbar">${UI.searchBox('Buscar producto, motivo o fecha…')}</div>
        <div class="list-head"><div class="list-title">${ic('sliders-horizontal')} Ajustes del periodo <span class="count-badge" data-search-count>${list.length}</span></div></div>
        ${UI.pagedList('adjust-history-list', { items: list, render: adjustRow, search: searchAdj })}
        ${UI.searchEmpty('No hay ajustes que coincidan con la búsqueda.')}
      ` : UI.empty({ icon: 'sliders-horizontal', title: 'Sin ajustes en el periodo', text: 'Los ajustes de stock con motivo y fecha aparecerán aquí.' })}
    </div>`;
    UI.sheet({ title: 'Historial de ajustes', sub: 'Cambios manuales de stock del periodo', body, footer: `<button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cerrar</button>` });
  }

  Object.assign(Actions, {
    'new-product': () => openForm(null),
    'prod-edit': (t) => openForm(t.dataset.sku),
    'prod-del': (t) => remove(t.dataset.sku),
    'prod-adjust': (t) => openAdjust(t.dataset.sku),
    'prod-adjust-history': () => openAdjustHistory(),
    'prod-analyze': (t) => {
      const sku = t.dataset.sku;
      state.costSheetSku = sku;
      state.analysisTab = 'producto';
      if (window.AN) { AN.sku = sku; AN.f = null; AN.tab = 'producto'; }
      go('inventario', 'costsheet');
    },
    'submit:product': (form) => save(form),
    'submit:adjust': (form) => saveAdjust(form),
  });

  Screens.inventory = {
    title: 'Productos',
    period: false,
    fab: { label: 'Nuevo producto', icon: 'plus', action: 'new-product' },
    render,
    openForm,
  };
})();
