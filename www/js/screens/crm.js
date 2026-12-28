/* Menta ERP Cuba — Pantalla Clientes (CRM) */
(function () {
  'use strict';

  const RFM_TONE = { 'VIP': 'amber', 'Frecuente': 'green', 'Regular': 'blue', 'Nuevo': 'neutral' };
  const RFM_IC = { 'VIP': 'star', 'Frecuente': 'repeat', 'Regular': 'user-check', 'Nuevo': 'user-plus' };

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
  }

  function clientSearch(c) {
    return [c.nombre, c.ci_nit, c.telefono, c.email, c.segmento_rfm].join(' ').toLowerCase();
  }

  function clientCard(c) {
    const tone = RFM_TONE[c.segmento_rfm] || 'neutral';
    const porCobrar = Number(c.por_cobrar || 0);
    const search = clientSearch(c);
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic avatar ${tone === 'neutral' ? 'neutral' : tone}">${esc(initials(c.nombre))}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(c.nombre)}</div>
          <div class="biz-meta"><span>${esc(c.ci_nit || 'Sin CI/NIT')}</span><span class="sep">·</span><span>${esc(c.telefono || 'Sin teléfono')}</span></div>
          <div class="biz-meta"><span>${Number(c.num_compras || 0)} compras</span><span class="sep">·</span><span>Última: ${esc(c.ultima_compra || '—')}</span></div>
        </div>
        <div class="biz-end">
          <div class="biz-amount num">${fmt(c.total_compras)}</div>
          ${UI.badge(c.segmento_rfm || 'Nuevo', tone, RFM_IC[c.segmento_rfm] || 'user')}
        </div>
      </div>
      <div class="biz-foot">
        <div class="biz-tags">
          ${porCobrar > 0
            ? `<span class="tiny fw6 num t-amber">Por cobrar ${fmt(porCobrar)}</span>`
            : `<span class="tiny fw6 t-green">${ic('check-circle-2')} Al día</span>`}
        </div>
        <div class="biz-actions">
          ${porCobrar > 0 ? `<button type="button" class="btn-icon-label amber" data-action="client-collect">${ic('banknote')} Cobrar</button>` : ''}
          ${c.telefono ? `<a class="icon-action green" href="tel:${esc(String(c.telefono).replace(/[^+\d]/g, ''))}" aria-label="Llamar a ${esc(c.nombre)}">${ic('phone')}</a>` : ''}
          <button type="button" class="icon-action blue" data-action="client-edit" data-id="${c.id}" aria-label="Editar ${esc(c.nombre)}">${ic('pencil')}</button>
          <button type="button" class="icon-action rose" data-action="client-del" data-id="${c.id}" aria-label="Desactivar ${esc(c.nombre)}">${ic('trash-2')}</button>
        </div>
      </div>
    </div>`;
  }

  async function render(el, token) {
    const clis = await api('/api/clients');
    if (token !== App.token) return;
    state.clientsCache = clis;
    const porCobrar = clis.reduce((s, c) => s + Number(c.por_cobrar || 0), 0);
    const vip = clis.filter((c) => c.segmento_rfm === 'VIP').length;

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Clientes activos', value: `${clis.length}<small>${vip} VIP</small>`, sub: 'Cartera de clientes registrada', icon: 'users', tone: 'green' })}
        ${UI.kpi({ label: 'Total por cobrar', value: `${money(porCobrar)}<small>CUP</small>`, sub: 'Saldo pendiente de clientes', icon: 'clock', tone: 'amber', valueClass: porCobrar > 0 ? 'neg' : '' })}
      </div>

      ${clis.length ? `
        <div class="toolbar">
          ${UI.searchBox('Buscar nombre, CI/NIT, teléfono, RFM…')}
        </div>
        <div class="list-head">
          <div class="list-title">${ic('users')} Cartera <span class="count-badge" data-search-count>${clis.length}</span></div>
        </div>
        ${UI.pagedList('clients-list', { items: clis, render: clientCard, search: clientSearch })}
        ${UI.searchEmpty('No hay clientes que coincidan con la búsqueda.')}
      ` : UI.empty({
        icon: 'users',
        title: 'Aún no hay clientes',
        text: 'Agrega tu primer cliente para llevar su historial de compras y saldo pendiente.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="new-client">${ic('plus')} Nuevo cliente</button>`,
      })}
    </div>`;
  }

  function openForm(id) {
    const c = id ? (state.clientsCache || []).find((x) => Number(x.id) === Number(id)) : null;
    const data = c || { nombre: '', ci_nit: '', telefono: '', email: '', direccion: '' };
    const body = `<form id="client-form" data-form="client" class="sheet-stack-body" novalidate>
      <input type="hidden" name="id" value="${c ? c.id : ''}" />
      <div class="field">
        <label for="cf-nombre">Nombre o razón social</label>
        <input class="input" id="cf-nombre" name="nombre" value="${esc(data.nombre)}" placeholder="Ej. Hotel Boutique Habana" autocomplete="off" />
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="cf-nit">CI / NIT</label>
          <input class="input" id="cf-nit" name="ci_nit" value="${esc(data.ci_nit || '')}" inputmode="numeric" autocomplete="off" />
        </div>
        <div class="field">
          <label for="cf-tel">Teléfono</label>
          <input class="input" id="cf-tel" name="telefono" value="${esc(data.telefono || '')}" type="tel" inputmode="tel" autocomplete="off" />
        </div>
        <div class="field span2">
          <label for="cf-dir">Dirección</label>
          <input class="input" id="cf-dir" name="direccion" value="${esc(data.direccion || '')}" autocomplete="off" />
        </div>
        <div class="field span2">
          <label for="cf-email">Correo electrónico <span class="t-faint">(opcional)</span></label>
          <input class="input" id="cf-email" name="email" value="${esc(data.email || '')}" type="email" inputmode="email" autocomplete="off" />
        </div>
      </div>
      <div class="form-note">El segmento RFM (VIP, Frecuente, Regular, Nuevo) se calcula automáticamente con el historial de ventas.</div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="client-form" class="btn btn-primary">${ic('check')} ${c ? 'Guardar cambios' : 'Crear cliente'}</button>`;
    UI.sheet({ title: c ? 'Editar cliente' : 'Nuevo cliente', sub: c ? 'Los cambios de nombre se reflejan en sus ventas' : 'Directorio de clientes', body, footer });
  }

  async function save(form) {
    const el = (n) => form.elements[n];
    const id = el('id').value;
    const body = {
      nombre: el('nombre').value.trim(),
      ci_nit: el('ci_nit').value.trim(),
      telefono: el('telefono').value.trim(),
      direccion: el('direccion').value.trim(),
      email: el('email').value.trim(),
    };
    if (!body.nombre) throw new Error('El nombre es obligatorio.');
    if (id) await api(`/api/clients/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    else await api('/api/clients', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast('Cliente guardado.');
    refresh();
  }

  async function remove(id) {
    const ok = await UI.confirm({
      title: 'Desactivar cliente',
      message: '¿Desactivar este cliente? Su historial de ventas se conserva.',
      confirmText: 'Desactivar', cancelText: 'Cancelar', tone: 'rose', icon: 'user-x',
    });
    if (!ok) return;
    await api(`/api/clients/${id}`, { method: 'DELETE' });
    UI.toast('Cliente desactivado.');
    refresh();
  }

  Object.assign(Actions, {
    'new-client': () => openForm(),
    'client-edit': (t) => openForm(t.dataset.id),
    'client-del': (t) => remove(t.dataset.id),
    'client-collect': () => { state.salesFilter = 'Pendiente'; go('ventas', 'sales'); },
    'submit:client': (form) => save(form),
  });

  Screens.crm = {
    title: 'Clientes',
    period: false,
    fab: { label: 'Nuevo cliente', icon: 'user-plus', action: 'new-client' },
    render,
    openForm,
  };
})();
