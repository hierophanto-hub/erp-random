/* ERP Cuba Menta — Movimientos (feed unificado: Todo / Ventas / Compras / Gastos) */
(function () {
  'use strict';

  const MV = {
    filter: 'all',
    limit: 50,
    q: '',
    rows: [],
  };

  function rowHtml(it) {
    const isSale = it.kind === 'venta';
    const isBuy = it.kind === 'compra';
    const icName = isSale ? 'shopping-bag' : isBuy ? 'truck' : 'receipt';
    const icCls = isSale ? 'mint' : isBuy ? 'blue' : 'amber';
    const amtCls = isSale ? 'pos' : 'neg';
    const sign = isSale ? '+' : '−';
    const hay = `${it.title} ${it.sub} ${it.fecha} ${it.kind}`.toLowerCase();
    return `<div class="list-row mv-row" data-search-item data-search="${esc(hay)}">
      <span class="row-ic ${icCls}">${ic(icName)}</span>
      <div class="grow">
        <div class="row-title">${esc(it.title)}</div>
        <div class="row-meta">${esc(it.sub)} · <span class="num">${esc(it.fecha)}</span></div>
      </div>
      <div class="row-end">
        <div class="row-amt num ${amtCls}">${sign}${fmt(it.monto)}</div>
        ${it.badge ? UI.badge(it.badge, it.badgeTone || 'neutral') : ''}
      </div>
    </div>`;
  }

  function renderList(container) {
    const filtered = MV.rows.filter((it) => {
      if (MV.filter !== 'all' && it.kind !== MV.filter) return false;
      if (MV.q && !(`${it.title} ${it.sub} ${it.fecha} ${it.kind}`.toLowerCase().includes(MV.q))) return false;
      return true;
    });
    const shown = filtered.slice(0, MV.limit);
    const listEl = container.querySelector('#mv-list');
    const cntEl = container.querySelector('#mv-count');
    const moreEl = container.querySelector('#mv-more');
    if (cntEl) cntEl.textContent = `${filtered.length} movimiento${filtered.length === 1 ? '' : 's'}`;
    if (listEl) {
      if (!shown.length) {
        listEl.innerHTML = UI.empty({
          icon: 'arrow-left-right',
          title: 'Sin movimientos',
          text: MV.q ? 'No hay resultados para tu búsqueda.' : 'Toca el botón + para registrar una venta, compra o gasto.',
        });
      } else {
        listEl.innerHTML = shown.map(rowHtml).join('');
      }
    }
    if (moreEl) {
      if (filtered.length > MV.limit) {
        moreEl.innerHTML = `<button type="button" class="btn btn-soft btn-block" data-action="mv-more">Mostrar más (${filtered.length - MV.limit} restantes)</button>`;
      } else {
        moreEl.innerHTML = '';
      }
    }
    UI.icons();
  }

  Screens.movimientos = {
    title: 'Movimientos',
    period: true,
    fab: { action: '__speeddial__', label: 'Nuevo', icon: 'plus' },
    async render(view, token) {
      const pq = periodQuery();
      const [ventasRaw, comprasRaw, gastosRaw] = await Promise.all([
        api(`/api/sales?${pq}`).catch(() => []),
        api(`/api/purchases?${pq}`).catch(() => []),
        api(`/api/expenses?${pq}`).catch(() => []),
      ]);
      if (token !== App.token) return;
      const asRows = (x) => (Array.isArray(x) ? x : (x && Array.isArray(x.items) ? x.items : []));
      const ventas = asRows(ventasRaw), compras = asRows(comprasRaw), gastos = asRows(gastosRaw);

      const items = [];
      ventas.forEach((v) => {
        const qty = Number(v.cantidad || 0);
        const tot = v.total != null ? Number(v.total) : qty * Number(v.precio_unitario || 0);
        items.push({
          kind: 'venta',
          fecha: v.fecha || '',
          id: Number(v.id || 0),
          title: `Venta · ${v.producto_nombre || v.nombre || v.sku || 'Producto'}`,
          sub: `${qty} u. · ${v.cliente || 'Público General'}`,
          monto: tot,
          badge: v.estado_pago === 'Pendiente' ? 'Crédito' : '',
          badgeTone: 'amber',
        });
      });
      compras.forEach((c) => {
        if (c.factura === 'APERTURA') return;
        const tot = Number(c.cantidad || 0) * (Number(c.costo_unitario || 0) + Number(c.flete_asignado || 0));
        items.push({
          kind: 'compra',
          fecha: c.fecha || '',
          id: Number(c.id || 0),
          title: `Compra · ${c.producto_nombre || c.nombre || c.sku || 'Mercancía'}`,
          sub: `${Number(c.cantidad || 0)} u.${c.factura ? ' · ' + c.factura : ''}`,
          monto: tot,
          badge: c.estado_pago === 'Pendiente' ? 'Por pagar' : '',
          badgeTone: 'rose',
        });
      });
      gastos.forEach((g) => {
        items.push({
          kind: 'gasto',
          fecha: g.fecha || '',
          id: Number(g.id || 0),
          title: `Gasto · ${g.descripcion || g.concepto || g.categoria || 'Operativo'}`,
          sub: `${g.categoria || 'General'} · ${g.tipo || 'Variable'}`,
          monto: Number(g.monto || 0),
          badge: g.documentado ? '' : 'Sin comp.',
          badgeTone: 'amber',
        });
      });

      items.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
      MV.rows = items;
      MV.limit = 50;

      MV.filter = 'all';
      view.innerHTML = `<div class="screen stack">
        <div class="mv-search">
          <span class="mv-search-ic">${ic('search')}</span>
          <input type="search" id="mv-search-input" class="input" placeholder="Buscar venta, compra, gasto, cliente…" value="${esc(MV.q)}" autocomplete="off" />
        </div>
        <div class="row-flex between" style="padding:0 2px">
          <span class="muted" id="mv-count">${items.length} movimientos</span>
        </div>
        <div class="card tight" id="mv-list" style="padding:6px 12px"></div>
        <div id="mv-more"></div>
      </div>`;

      renderList(view);

      const inp = view.querySelector('#mv-search-input');
      if (inp) {
        inp.addEventListener('input', () => {
          MV.q = String(inp.value || '').trim().toLowerCase();
          MV.limit = 50;
          renderList(view);
        });
      }
    },
  };

  Actions['mv-filter'] = (t) => {
    MV.filter = t.dataset.filter || 'all';
    MV.limit = 50;
    const view = document.getElementById('view');
    if (!view) return;
    view.querySelectorAll('.mv-chip').forEach((el) => {
      el.classList.toggle('active', el.dataset.filter === MV.filter);
    });
    renderList(view);
  };
  Actions['mv-more'] = () => {
    MV.limit += 50;
    const view = document.getElementById('view');
    if (view) renderList(view);
  };
})();
