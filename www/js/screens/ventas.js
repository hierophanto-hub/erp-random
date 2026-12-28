/* Menta ERP Cuba — Pantalla Ventas (y hoja de cobro/pago compartida con Compras) */
(function () {
  'use strict';

  function methodTone(metodo) {
    const m = String(metodo || '').toLowerCase();
    if (m.indexOf('créd') >= 0 || m.indexOf('cred') >= 0) return 'amber';
    if (m.indexOf('efect') >= 0) return 'green';
    return 'blue';
  }

  function saleSearch(r) {
    return [r.fecha, r.cliente, r.producto_nombre, r.estado_pago, r.metodo_pago, r.sku].join(' ').toLowerCase();
  }

  function saleCard(r) {
    const pend = r.estado_pago === 'Pendiente';
    const util = Number(r.utilidad || 0);
    const search = saleSearch(r);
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
        ${UI.pagedList('sales-list', { items, render: saleCard, search: saleSearch })}
        ${UI.searchEmpty('No hay ventas que coincidan con la búsqueda.')}
      ` : UI.empty({
        icon: 'shopping-bag',
        title: 'Sin ventas en el periodo',
        text: filter === 'ALL' ? 'Registra una venta o elige otro periodo en la cabecera.' : 'No hay ventas con ese estado en el periodo seleccionado.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="quick" data-quick="new-sale">${ic('plus')} Registrar venta</button>`,
      })}
    </div>`;
  }

  /* ---------- Formulario de venta (carrito multi-producto) ---------- */
  const moneyFmt = (n) => fmt(n);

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

    const body = `<form id="sale-form" data-form="sale" class="sheet-stack-body" novalidate>
      <div class="form-grid">
        <div class="field">
          <label for="sf-fecha">Fecha</label>
          <input class="input" id="sf-fecha" name="fecha" type="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="sf-cli">Cliente</label>
          <div class="row-flex" style="gap:8px;align-items:stretch">
            <div class="grow">
              <select class="select" id="sf-cli" name="cliente">
                <option value="Público General">Público General</option>
                ${clis.map((c) => `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`).join('')}
              </select>
            </div>
            <button type="button" class="icon-action blue" data-action="sale-new-client" aria-label="Crear cliente nuevo" title="Crear cliente nuevo">${ic('user-plus')}</button>
          </div>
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
      <div class="form-note t-amber" id="sf-credit-warn" hidden></div>

      <div class="form-section">Productos de la venta</div>
      <div class="cart-box">
        <div id="sf-cart"></div>
        <div class="card tight" style="box-shadow:none;background:var(--surface-2)">
          <div class="field">
            <label for="sf-sku">Producto</label>
            <select class="select" id="sf-sku" name="sku">
              ${prods.map((p) => `<option value="${esc(p.sku)}" ${p.sku === presel ? 'selected' : ''}>${esc(p.nombre)} · stock ${Number(p.stock_actual)}</option>`).join('')}
            </select>
          </div>
          <div class="cart-add-row" style="margin-top:10px">
            <div class="field grow">
              <label for="sf-cant">Cantidad</label>
              <input class="input num" id="sf-cant" name="cantidad" type="number" inputmode="decimal" min="1" step="any" value="1" />
            </div>
            <div class="field grow">
              <label for="sf-pre">Precio unitario</label>
              <div class="input-row"><input id="sf-pre" name="precio" type="number" inputmode="decimal" min="0" step="0.01" value="${Number(p0.precio_sugerido || 0)}" /><span class="suffix">CUP</span></div>
            </div>
            <button type="button" class="btn btn-soft" data-action="sale-add-item">${ic('plus')} Agregar</button>
          </div>
          <div class="form-note" id="sf-note" style="margin-top:8px"></div>
        </div>
        <textarea name="items_json" id="sf-items-json" hidden>[]</textarea>
      </div>

      <div class="preview-box">
        <div class="preview-row"><span class="k">Productos</span><span class="v num" id="sf-count">0</span></div>
        <div class="preview-row"><span class="k">Total de la venta</span><span class="v num" id="sf-total">—</span></div>
        <div class="preview-row"><span class="k">Utilidad estimada</span><span class="v num" id="sf-util">—</span></div>
        <div class="preview-row"><span class="k">Stock tras la venta <span class="t-faint">(producto seleccionado)</span></span><span class="v num" id="sf-after">—</span></div>
      </div>
      <div class="form-note">${ic('info')} Agrega varios productos para venderlos en una sola operación. Si no agregas ninguno, se venderá el producto seleccionado arriba con la cantidad y el precio indicados.</div>
    </form>`;

    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="sale-form" class="btn btn-primary">${ic('check')} Registrar venta</button>`;

    const s = UI.sheet({ title: 'Registrar venta', sub: 'El stock y el costo histórico se actualizan automáticamente', body, footer });
    const $ = (id) => s.el.querySelector('#' + id);
    const form = $('sale-form');
    const skuEl = $('sf-sku'), cantEl = $('sf-cant'), preEl = $('sf-pre'), metEl = $('sf-met'), estEl = $('sf-est'), cliEl = $('sf-cli');
    const totalEl = $('sf-total'), utilEl = $('sf-util'), afterEl = $('sf-after'), noteEl = $('sf-note'), warnEl = $('sf-credit-warn');
    const cartEl = $('sf-cart'), countEl = $('sf-count'), itemsEl = $('sf-items-json');

    let cart = [];

    const productOf = (sku) => prods.find((p) => p.sku === sku) || null;
    const isPublicClient = (name) => {
      const n = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
      return !n || n === 'publico general';
    };
    const creditRequired = () => estEl.value === 'Pendiente' || /cr[eé]dito|cred/i.test(metEl.value || '');
    const cartQtyFor = (sku) => cart.filter((l) => l.sku === sku).reduce((a, l) => a + Number(l.cantidad || 0), 0);
    const lineSubtotal = (l) => Number(l.cantidad || 0) * Number(l.precio_unitario || 0);
    const lineCost = (l) => {
      const p = productOf(l.sku);
      return p ? Number(p.costo_promedio_landed || 0) : 0;
    };

    function renderCart() {
      if (!cart.length) {
        cartEl.innerHTML = `<div class="cart-empty">${ic('shopping-cart')} Aún no hay productos en el carrito. Agrega varios si quieres venderlos juntos o registra la venta directamente con el producto seleccionado.</div>`;
        if (window.lucide && lucide.createIcons) { try { lucide.createIcons({ nodes: [cartEl] }); } catch (_) { try { lucide.createIcons(); } catch (__) {} } }
        return;
      }
      cartEl.innerHTML = cart.map((l, i) => {
        const p = productOf(l.sku);
        const qtyCart = cartQtyFor(l.sku);
        const stock = p ? Number(p.stock_actual || 0) : 0;
        const after = stock - qtyCart;
        return `<div class="cart-line">
          <div class="cart-line-main">
            <div class="cart-line-title">${esc(p ? p.nombre : l.sku)}</div>
            <div class="cart-line-meta"><span class="mono">${esc(l.sku)}</span> · ${Number(l.cantidad)} × ${fmt(l.precio_unitario)} · Stock ${stock}${after < 0 ? ` <b class="t-rose">(faltan ${Math.abs(after)})</b>` : ` · queda ${after}`}</div>
          </div>
          <div class="cart-line-end">
            <div class="cart-line-total num">${fmt(lineSubtotal(l))}</div>
            <button type="button" class="cart-line-del" data-action="sale-remove-item" data-index="${i}" aria-label="Quitar ${esc(p ? p.nombre : l.sku)}" title="Quitar">${ic('trash-2')}</button>
          </div>
        </div>`;
      }).join('');
      if (window.lucide && lucide.createIcons) { try { lucide.createIcons({ nodes: [cartEl] }); } catch (_) { try { lucide.createIcons(); } catch (__) {} } }
    }

    const sync = () => {
      const p = productOf(skuEl.value);
      const cant = Number(cantEl.value) || 0;
      const precio = Number(preEl.value) || 0;
      const cartQty = cartQtyFor(skuEl.value);
      const baseQty = cartQty + (cart.length ? 0 : cant);
      const after = p ? Number(p.stock_actual) - baseQty : 0;
      afterEl.textContent = p ? `${after} ${p.unidad || 'u.'}` : '—';
      afterEl.classList.toggle('t-rose', after < 0);
      afterEl.classList.toggle('t-green', after >= 0);

      let total = 0, util = 0;
      if (cart.length) {
        cart.forEach((l) => { total += lineSubtotal(l); util += Number(l.cantidad || 0) * (Number(l.precio_unitario || 0) - lineCost(l)); });
      } else if (p) {
        total = cant * precio;
        util = cant * (precio - Number(p.costo_promedio_landed || 0));
      }
      totalEl.textContent = fmt(total);
      utilEl.textContent = fmt(util);
      utilEl.classList.toggle('t-green', util >= 0);
      utilEl.classList.toggle('t-rose', util < 0);
      countEl.textContent = cart.length ? `${cart.length} agregado${cart.length === 1 ? '' : 's'}` : (p ? '1 (seleccionado)' : '0');

      if (p) {
        const costo = Number(p.costo_promedio_landed || 0);
        noteEl.innerHTML = `Stock actual: <b>${Number(p.stock_actual)}</b> · Costo landed: <b>${fmt(costo)}</b>${cartQty ? ` · En carrito: <b>${cartQty}</b>` : ''}`;
      } else {
        noteEl.textContent = '';
      }
      const need = creditRequired();
      if (need && isPublicClient(cliEl.value)) {
        warnEl.hidden = false;
        warnEl.innerHTML = `${ic('alert-triangle')} Venta a crédito o pendiente: elige un cliente registrado (no Público General) o crea uno nuevo.`;
        if (window.lucide && lucide.createIcons) { try { lucide.createIcons(); } catch (_) {} }
      } else {
        warnEl.hidden = true;
        warnEl.textContent = '';
      }
      const serialized = JSON.stringify(cart);
      if (itemsEl.value !== serialized) {
        itemsEl.value = serialized;
        // Notificar al formulario para que el borrador guarde el carrito actualizado
        try { itemsEl.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
      }
    };

    const pushItem = () => {
      const p = productOf(skuEl.value);
      if (!p) { UI.toast('Selecciona un producto válido.', 'warning'); return; }
      const cant = Number(cantEl.value);
      const precio = Number(preEl.value);
      if (!(cant > 0)) { UI.toast('La cantidad debe ser mayor que 0.', 'warning'); return; }
      if (!(precio > 0)) { UI.toast('El precio unitario debe ser mayor que 0.', 'warning'); return; }
      const same = cart.find((l) => l.sku === p.sku && Number(l.precio_unitario) === precio);
      if (same) same.cantidad = Number((Number(same.cantidad) + cant).toFixed(4));
      else cart.push({ sku: p.sku, cantidad: cant, precio_unitario: precio });
      renderCart();
      cantEl.value = '1';
      sync();
      UI.toast(`${p.nombre} agregado a la venta.`, 'info');
    };

    const removeItem = (idx) => {
      if (!(idx >= 0 && idx < cart.length)) return;
      cart.splice(idx, 1);
      renderCart();
      sync();
    };

    // Restaurar carrito desde borrador (textarea oculto con nombre items_json)
    itemsEl.addEventListener('input', () => {
      try {
        const arr = JSON.parse(itemsEl.value);
        if (!Array.isArray(arr)) return;
        cart = arr.filter((l) => l && typeof l.sku === 'string' && Number(l.cantidad) > 0 && Number(l.precio_unitario) > 0)
          .map((l) => ({ sku: l.sku, cantidad: Number(l.cantidad), precio_unitario: Number(l.precio_unitario) }));
        renderCart();
        sync();
      } catch (_) { /* borrador antiguo o inválido */ }
    });

    form.__saleCartApi = { add: pushItem, remove: removeItem };

    skuEl.addEventListener('change', () => {
      const p = productOf(skuEl.value);
      if (p) preEl.value = Number(p.precio_sugerido || 0);
      sync();
    });
    metEl.addEventListener('change', () => {
      const m = metEl.value.toLowerCase();
      if (m.indexOf('créd') >= 0 || m.indexOf('cred') >= 0) estEl.value = 'Pendiente';
      sync();
    });
    [cantEl, preEl].forEach((inp) => inp.addEventListener('input', sync));
    estEl.addEventListener('change', sync);
    cliEl.addEventListener('change', sync);
    renderCart();
    sync();

    // Callback para crear cliente sin salir del formulario
    openSaleFormHook = (client) => {
      if (!client || !client.nombre) return;
      if (!clis.some((c) => c.nombre === client.nombre)) clis.push(client);
      if (!Array.from(cliEl.options).some((o) => o.value === client.nombre)) {
        const opt = document.createElement('option');
        opt.value = client.nombre;
        opt.textContent = client.nombre;
        cliEl.appendChild(opt);
      }
      cliEl.value = client.nombre;
      cliEl.dispatchEvent(new Event('change', { bubbles: true }));
      sync();
    };
  }

  let openSaleFormHook = null;

  function openInlineClient() {
    const body = `<form id="sale-client-form" data-form="sale-client" class="sheet-stack-body" novalidate>
      <div class="field">
        <label for="scf-nombre">Nombre o razón social</label>
        <input class="input" id="scf-nombre" name="nombre" placeholder="Ej. Hotel Boutique Habana" autocomplete="off" />
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="scf-nit">CI / NIT</label>
          <input class="input" id="scf-nit" name="ci_nit" inputmode="numeric" autocomplete="off" />
        </div>
        <div class="field">
          <label for="scf-tel">Teléfono</label>
          <input class="input" id="scf-tel" name="telefono" type="tel" inputmode="tel" autocomplete="off" />
        </div>
      </div>
      <div class="form-note">El cliente se guarda en tu cartera y queda seleccionado en esta venta.</div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="sale-client-form" class="btn btn-primary">${ic('check')} Guardar cliente</button>`;
    UI.sheet({ title: 'Nuevo cliente', sub: 'Crear cliente sin salir de la venta', body, footer });
  }

  async function saveSale(form) {
    const el = (name) => form.elements[name];
    const cliente = String(el('cliente').value || '').trim();
    const fecha = el('fecha').value;
    const metodo = el('metodo').value;
    const estado = el('estado').value;
    if (!fecha) throw new Error('La fecha es obligatoria.');
    let items = [];
    try {
      const raw = el('items_json') ? el('items_json').value : '[]';
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        items = arr.filter((l) => l && typeof l.sku === 'string' && Number(l.cantidad) > 0 && Number(l.precio_unitario) > 0)
          .map((l) => ({ sku: l.sku, cantidad: Number(l.cantidad), precio_unitario: Number(l.precio_unitario) }));
      }
    } catch (_) { items = []; }
    if (!items.length) {
      const sku = el('sku').value;
      const cantidad = Number(el('cantidad').value);
      const precio = Number(el('precio').value);
      if (!(cantidad > 0)) throw new Error('La cantidad debe ser mayor que 0.');
      if (!(precio > 0)) throw new Error('El precio unitario debe ser mayor que 0.');
      items = [{ sku, cantidad, precio_unitario: precio }];
    }
    const needClient = estado === 'Pendiente' || /cr[eé]dito|cred/i.test(metodo || '');
    const normCli = cliente.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    if (needClient && (!normCli || normCli === 'publico general')) {
      throw new Error('Para una venta a crédito o pendiente selecciona un cliente registrado (no Público General).');
    }
    // Validar stock agregado por SKU en el cliente (el servidor offline también lo valida)
    const prods = state.productsCache || [];
    const qty = {};
    for (const it of items) qty[it.sku] = (qty[it.sku] || 0) + Number(it.cantidad);
    for (const [sku, total] of Object.entries(qty)) {
      const p = prods.find((x) => x.sku === sku);
      if (p && total > Number(p.stock_actual || 0)) {
        throw new Error(`Stock insuficiente para ${p.nombre || sku} (${p.stock_actual} disponibles).`);
      }
    }
    const body = { fecha, cliente, metodo_pago: metodo, estado_pago: estado, items };
    await api('/api/sales', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast(items.length > 1 ? `Venta registrada con ${items.length} productos.` : 'Venta registrada correctamente.');
    refresh();
  }

  async function saveInlineClient(form) {
    const el = (n) => form.elements[n];
    const body = {
      nombre: String(el('nombre').value || '').trim(),
      ci_nit: String(el('ci_nit').value || '').trim(),
      telefono: String(el('telefono').value || '').trim(),
    };
    if (!body.nombre) throw new Error('El nombre del cliente es obligatorio.');
    const res = await api('/api/clients', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast('Cliente creado y seleccionado.');
    let list = [];
    try { list = await api('/api/clients'); } catch (_) { list = []; }
    state.clientsCache = list;
    const created = (Array.isArray(list) && list.find((c) => c.id === (res && res.id))) || { nombre: body.nombre, ci_nit: body.ci_nit, telefono: body.telefono };
    if (typeof openSaleFormHook === 'function') openSaleFormHook(created);
  }

  /* ---------- Hoja de cobro (ventas) / pago (compras) ---------- */
  function openPaySheet(kind, id, currentMedio) {
    const isSale = kind === 'sales';
    const defMedio = currentMedio === 'EFECTIVO' ? 'EFECTIVO' : 'BANCO_FISCAL';
    const body = `<form id="pay-form" data-form="pay" data-kind="${esc(kind)}" data-id="${esc(id)}" class="sheet-stack-body" novalidate>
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
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="pay-form" class="btn btn-primary">${ic('check')} Confirmar ${isSale ? 'cobro' : 'pago'}</button>`;
    const s = UI.sheet({
      title: isSale ? 'Registrar cobro de venta' : 'Registrar pago de compra',
      sub: `Documento #${id} · se reflejará en Caja y Banco`,
      body, footer,
    });
    const form = s.el.querySelector('#pay-form');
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
    'sale-new-client': () => openInlineClient(),
    'sale-add-item': (t) => {
      const form = t.closest ? t.closest('form') : null;
      if (form && form.__saleCartApi) form.__saleCartApi.add();
    },
    'sale-remove-item': (t) => {
      const form = t.closest ? t.closest('form') : null;
      if (form && form.__saleCartApi) form.__saleCartApi.remove(Number(t.dataset.index));
    },
    'sale-pay': (t) => openPaySheet(t.dataset.kind || 'sales', t.dataset.id, t.dataset.medio),
    'sale-del': (t) => deleteSale(t.dataset.id),
    'submit:sale': (form) => saveSale(form),
    'submit:sale-client': (form) => saveInlineClient(form),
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
