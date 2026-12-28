/* Menta ERP Cuba — Pantalla Rentabilidad */
(function () {
  'use strict';

  function marginTone(m) {
    const v = Number(m);
    if (v >= 25) return 'green';
    if (v >= 10) return 'amber';
    return 'rose';
  }

  function rankSearch(r) {
    return `${r.nombre} ${r.sku} ${r.margen_pct}`.toLowerCase();
  }

  function rankCard(r, i, totalVentas) {
    const share = totalVentas > 0 ? (Number(r.ventas) / totalVentas) * 100 : 0;
    const tone = marginTone(r.margen_pct);
    const gan = Number(r.ganancia || 0);
    const search = rankSearch(r);
    const pos = r._rank != null ? r._rank : i;
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic ${tone === 'green' ? '' : tone} num">#${pos + 1}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(r.nombre)}</div>
          <div class="biz-meta"><span class="mono">${esc(r.sku || '')}</span><span class="sep">·</span><span class="num">Ventas ${fmt(r.ventas)}</span></div>
        </div>
        <div class="biz-end">
          <div class="biz-amount num ${gan >= 0 ? 'pos' : 'neg'}">${fmt(gan)}</div>
          ${UI.badge(`Margen ${Number(r.margen_pct).toFixed(1)}%`, tone, 'percent')}
        </div>
      </div>
      <div>
        <div class="row-flex between tiny t-muted" style="margin-bottom:6px"><span>Participación en ventas</span><span class="num fw6">${share.toFixed(1)}%</span></div>
        ${UI.progress(share, tone === 'amber' ? 'amber' : tone === 'rose' ? 'rose' : '')}
      </div>
    </div>`;
  }

  async function render(el, token) {
    const p = await api(`/api/profitability?${periodQuery()}`);
    if (token !== App.token) return;
    const ranking = (p.ranking || []).map((r, i) => Object.assign({ _rank: i }, r));
    const totalVentas = ranking.reduce((s, r) => s + Number(r.ventas || 0), 0);
    const card = (r, i) => rankCard(r, i, totalVentas);

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'ROI del periodo', value: `${Number(p.roi_pct || 0).toFixed(1)}%`, sub: 'Sobre costo de ventas + gastos', icon: 'percent', tone: Number(p.roi_pct) >= 0 ? 'green' : 'rose', valueClass: Number(p.roi_pct) < 0 ? 'neg' : '' })}
        ${UI.kpi({ label: 'Ticket promedio', value: `${money(p.ticket_promedio)}<small>CUP</small>`, sub: 'Por operación de venta', icon: 'receipt', tone: 'blue' })}
        ${UI.kpi({ label: 'Valor del inventario', value: `${money(p.valor_inventario)}<small>CUP</small>`, sub: 'Costo landed real', icon: 'package', tone: 'violet' })}
        ${UI.kpi({ label: 'Utilidad neta', value: `${money(p.util_neta)}<small>CUP</small>`, sub: 'Después de impuestos del periodo', icon: 'trending-up', tone: Number(p.util_neta) >= 0 ? 'green' : 'rose', valueClass: Number(p.util_neta) < 0 ? 'neg' : '' })}
      </div>

      ${ranking.length ? `
        <div class="toolbar">
          ${UI.searchBox('Buscar producto…')}
        </div>
        <div class="list-head">
          <div class="list-title">${ic('trophy')} Ranking por producto <span class="count-badge" data-search-count>${ranking.length}</span></div>
        </div>
        ${UI.pagedList('ranking-list', { items: ranking, render: card, search: rankSearch })}
        ${UI.searchEmpty('No hay productos que coincidan con la búsqueda.')}
        <div class="info-note">${ic('info')} El margen por producto usa el <b>costo histórico congelado</b> al momento de cada venta. El ROI compara la utilidad neta del periodo contra costo de ventas + gastos.</div>
      ` : UI.empty({
        icon: 'chart-no-axes-column',
        title: 'Sin ventas en el periodo',
        text: 'No hay productos vendidos en el rango seleccionado. Cambia el periodo o registra una venta.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="quick" data-quick="new-sale">${ic('plus')} Registrar venta</button>`,
      })}
    </div>`;
  }

  Screens.profitability = {
    title: 'Rentabilidad',
    period: true,
    fab: null,
    render,
  };
})();
