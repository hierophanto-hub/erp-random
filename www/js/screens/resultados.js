/* Menta ERP Cuba — Pantalla Resultados (Estado de Rendimiento Financiero NCIF) */
(function () {
  'use strict';

  function row(label, value, opts) {
    const o = opts || {};
    const f = row.f;
    const v = Number(value || 0);
    const pct = f.ventas > 0 ? ((v / f.ventas) * 100).toFixed(1) + '%' : '—';
    const cls = ['statement-row', o.cls || '', v < 0 && !o.keepColor ? 'neg' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}">
      <span class="k">${label}</span>
      <span class="v num">${fmt(v)}</span>
      <span class="pct num">${pct}</span>
    </div>`;
  }

  async function render(el, token) {
    const f = await api(`/api/income-statement?${periodQuery()}`);
    if (token !== App.token) return;
    const taxes = f.taxes || {};
    const utilNeta = Number(f.util_neta || 0);
    const utilAntes = Number(f.util_antes_imp_util || 0);
    const utilBruta = Number(f.util_bruta || 0);
    const utilOp = Number(f.util_op || 0);
    const laborales = Number(taxes.fuerza_trabajo || 0) + Number(taxes.seg_social || 0);
    const neg = utilNeta < 0;

    row.f = f;
    const rows = [
      row('Ventas netas', f.ventas, { cls: 'fw7' }),
      row('(−) Costo de ventas (histórico)', -Number(f.costo_ventas || 0)),
      row('(=) Utilidad bruta', utilBruta, { cls: 'sub ' + (utilBruta >= 0 ? 'pos' : 'neg'), keepColor: true }),
      row('(−) Gastos fijos', -Number(f.g_fijos || 0)),
      row('(−) Gastos variables', -Number(f.g_var || 0)),
      row('(=) Utilidad operativa', utilOp, { cls: 'sub ' + (utilOp >= 0 ? 'pos' : 'neg'), keepColor: true }),
      Number(taxes.ventas || 0) > 0 ? row('(−) Impuesto sobre ventas', -Number(taxes.ventas)) : '',
      Number(taxes.territorial || 0) > 0 ? row('(−) Contribución territorial (s/ ventas)', -Number(taxes.territorial)) : '',
      laborales > 0 ? row('(−) Impuestos laborales (FT + SS)', -laborales) : '',
      Number(taxes.cess || 0) > 0 ? row('(−) Contribución SS del titular (TCP)', -Number(taxes.cess)) : '',
      row('(=) Utilidad antes de imp. utilidades', utilAntes, { cls: 'sub ' + (utilAntes >= 0 ? 'pos' : 'neg'), keepColor: true }),
      Number(taxes.ing_pers_cuenta || 0) > 0 ? row('(−) Pago a cuenta Ing. personales (s/ ventas)', -Number(taxes.ing_pers_cuenta)) : '',
      Number(taxes.utilidades || 0) > 0 ? row('(−) Impuesto utilidades / saldo DJ', -Number(taxes.utilidades)) : '',
      row('(=) Utilidad neta del periodo', utilNeta, { cls: 'total ' + (neg ? 'neg' : 'pos'), keepColor: true }),
    ].join('');

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Margen bruto', value: `${Number(f.margen_bruto || 0).toFixed(1)}%`, sub: 'Utilidad bruta sobre ventas', icon: 'percent', tone: 'blue' })}
        ${UI.kpi({ label: 'Utilidad neta', value: `${money(utilNeta)}<small>CUP</small>`, sub: 'Después de todos los impuestos', icon: 'trending-up', tone: neg ? 'rose' : 'green', valueClass: neg ? 'neg' : '' })}
        ${UI.kpi({ label: 'Punto de equilibrio', value: Number(f.pto_eq) > 0 ? `${money(f.pto_eq)}<small>CUP</small>` : 'Inalcanzable', sub: 'Ventas mínimas para no perder', icon: 'scale', tone: 'amber' })}
        ${UI.kpi({ label: 'Reserva ONAT pendiente', value: `${money(f.por_pagar_onat || 0)}<small>CUP</small>`, sub: `Pagado en el periodo: ${fmtShort(f.onat_pagado || 0)}`, icon: 'landmark', tone: 'violet' })}
      </div>

      ${neg ? `<div class="alert amber">${ic('alert-triangle')}<div class="alert-body"><b>El periodo cierra con pérdida (${fmt(utilNeta)}).</b> Revisa precios, gastos fijos y la carga tributaria en Análisis.</div></div>` : ''}

      <div class="card">
        <div class="row-flex between" style="align-items:flex-start">
          <div>
            <div class="card-title">Estado de Rendimiento Financiero</div>
            <div class="card-sub">NCIF · ${esc(state.period.start)} → ${esc(state.period.end)} · ${esc(state.period.label)}</div>
          </div>
          ${UI.badge(state.config && state.config.fiscal_rules ? state.config.fiscal_rules.label : `Año ${f.anio_fiscal || ''}`, 'neutral', 'scale')}
        </div>
        <div class="tiny t-faint" style="display:grid;grid-template-columns:minmax(0,1fr) auto 46px;gap:8px;padding:12px 2px 6px;font-weight:700;letter-spacing:.05em;text-transform:uppercase">
          <span>Concepto</span><span style="text-align:right">Importe</span><span style="text-align:right">% Ventas</span>
        </div>
        ${rows}
      </div>

      <div class="card tight">
        <div class="card-title" style="font-size:15px">Composición de los gastos</div>
        <div class="tiny t-muted" style="margin-top:3px">Total gastos operativos del periodo: <b class="num">${fmt(f.g_tot)}</b></div>
        <div class="stack-bar">
          <i style="width:${Number(f.g_tot) > 0 ? (Number(f.g_fijos) / Number(f.g_tot) * 100).toFixed(1) : 50}%;background:var(--violet)"></i>
          <i style="width:${Number(f.g_tot) > 0 ? (Number(f.g_var) / Number(f.g_tot) * 100).toFixed(1) : 50}%;background:var(--amber)"></i>
        </div>
        <div class="chart-legend" style="margin-top:2px">
          <span><i class="legend-dot" style="background:var(--violet)"></i>Fijos ${fmtShort(f.g_fijos)}</span>
          <span><i class="legend-dot" style="background:var(--amber)"></i>Variables ${fmtShort(f.g_var)}</span>
        </div>
      </div>

      <div class="info-note">${ic('info')} Los impuestos se calculan con las tasas activas de tu perfil fiscal y el año del periodo. Cambia el perfil o las tasas en <b>Fiscal → Config. Fiscal</b>.</div>
    </div>`;
  }

  Screens.income = {
    title: 'Resultados',
    period: true,
    fab: null,
    render,
  };
})();
