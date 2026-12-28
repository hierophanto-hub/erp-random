/* ERP Cuba Pro — Pantalla Inventario (Productos) */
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

  function productCard(p) {
    const stock = Number(p.stock_actual || 0);
    const min = Number(p.stock_min || 0);
    const low = stock < min;
    const landed = Number(p.costo_promedio_landed || 0);
    const precio = Number(p.precio_sugerido || 0);
    const valLanded = stock * landed;
    const valVenta = stock * precio;
    const search = [p.sku, p.nombre, p.categoria, p.unidad].join(' ').toLowerCase();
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
    const prods = await api('/api/products');
    if (token !== App.token) return;
    state.productsCache = prods;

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
        <div class="list">${prods.map(productCard).join('')}</div>
        ${UI.searchEmpty('No hay productos que coincidan con la búsqueda.')}
        <div class="info-note">${ic('info')} El <b>valor landed</b> usa el costo promedio de compra más su flete real. El stock se ajusta automáticamente con ventas, compras y devoluciones.</div>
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
      <button type="button" class="btn btn-neutral" data-action="close-sheet">Cancelar</button>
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

  Object.assign(Actions, {
    'new-product': () => openForm(null),
    'prod-edit': (t) => openForm(t.dataset.sku),
    'prod-del': (t) => remove(t.dataset.sku),
    'prod-analyze': (t) => {
      const sku = t.dataset.sku;
      state.costSheetSku = sku;
      state.analysisTab = 'producto';
      if (window.AN) { AN.sku = sku; AN.f = null; AN.tab = 'producto'; }
      go('inventario', 'costsheet');
    },
    'submit:product': (form) => save(form),
  });

  Screens.inventory = {
    title: 'Productos',
    period: false,
    fab: { label: 'Nuevo producto', icon: 'plus', action: 'new-product' },
    render,
    openForm,
  };
})();
