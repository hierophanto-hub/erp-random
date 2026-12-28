/* ERP Cuba Pro — Pantalla Inicio (Dashboard) */
(function () {
  'use strict';

  async function render(el, token) {
    const d = await api(`/api/dashboard?${periodQuery()}`);
    if (token !== App.token) return;

    const umbral = (state.config && state.config.umbral_doc_gastos) || 80;
    const docOk = Number(d.doc_pct) >= umbral;
    const libreNeg = Number(d.efectivo_libre) < 0;
    const eqAlcanzable = Number(d.pto_eq) > 0;
    const ticket = d.num_ventas > 0 ? d.ventas / d.num_ventas : 0;
    const low = Array.isArray(d.low_stock) ? d.low_stock : [];
    const trend = Array.isArray(d.trend) ? d.trend : [];
    const taxTotal = Number(d.taxes && d.taxes.total) || 0;
    const taxUtil = Number(d.taxes && d.taxes.utilidades) || 0;
    const fitHero = UI.fitClass(money(d.efectivo_total), 13, 16);

    el.innerHTML = `<div class="screen">
      <button type="button" class="hero" data-action="go" data-tab="finanzas" data-sub="cashflow" aria-label="Ver flujo de caja">
        <div class="hero-top">
          <span class="hero-label">Efectivo disponible</span>
          <span class="hero-icon">${ic('wallet')}</span>
        </div>
        <div class="hero-value num${fitHero}">${money(d.efectivo_total)}<small>CUP</small></div>
        <div class="hero-text">Caja + banco · toca para ver el flujo</div>
        <div class="hero-chips">
          <div class="hero-chip">
            <div class="l">Reserva ONAT</div>
            <div class="v num">${fmtShort(d.reserva_onat)}</div>
          </div>
          <div class="hero-chip">
            <div class="l">Libre p/ reponer</div>
            <div class="v num${libreNeg ? ' neg' : ''}">${fmtShort(d.efectivo_libre)}</div>
          </div>
        </div>
      </button>

      ${low.length ? `<button type="button" class="alert rose" data-action="go" data-tab="inventario" data-sub="inventory">
        ${ic('alert-triangle')}
        <div class="alert-body"><b>Stock crítico (${low.length}):</b> ${esc(low.slice(0, 4).map((p) => `${p.nombre} (${p.stock_actual}/${p.stock_min})`).join(', '))}${low.length > 4 ? '…' : ''}</div>
      </button>` : ''}

      <div class="kpi-grid">
        ${UI.kpi({ label: 'Ventas del periodo', value: `${money(d.ventas)}<small>CUP</small>`, sub: `${d.num_ventas} operaciones · ticket ${fmtShort(ticket)}`, icon: 'shopping-bag', tone: 'green', span: true })}
        ${UI.kpi({ label: 'Utilidad neta', value: `${money(d.util_neta)}<small>CUP</small>`, sub: 'Después de impuestos', icon: 'wallet', tone: Number(d.util_neta) >= 0 ? 'violet' : 'rose', valueClass: Number(d.util_neta) < 0 ? 'neg' : '' })}
        ${UI.kpi({ label: 'Utilidad bruta', value: `${money(d.util_bruta)}<small>CUP</small>`, sub: `Margen bruto ${Number(d.margen_bruto || 0).toFixed(1)}%`, icon: 'trending-up', tone: 'blue' })}
        ${UI.kpi({ label: 'Gastos operativos', value: `${money(d.g_tot)}<small>CUP</small>`, sub: `Fijos ${fmtShort(d.g_fijos)} · Var. ${fmtShort(d.g_var)}`, icon: 'receipt', tone: 'amber' })}
        ${UI.kpi({ label: 'Punto de equilibrio', value: eqAlcanzable ? `${money(d.pto_eq)}<small>CUP</small>` : 'Inalcanzable', sub: eqAlcanzable ? 'Meta mínima de ventas' : 'El margen no cubre los gastos fijos', icon: 'scale', tone: 'neutral' })}
      </div>

      <div class="card tight">
        <div class="detail-grid">
          <div class="detail-box">
            <div class="l">Cuentas por cobrar</div>
            <div class="v num${Number(d.por_cobrar) > 0 ? ' t-amber' : ''}">${fmt(d.por_cobrar)}</div>
          </div>
          <div class="detail-box">
            <div class="l">Impuestos estimados</div>
            <div class="v num">${fmt(taxTotal)}</div>
            <div class="l" style="margin-top:3px;font-weight:500">Utilidades ${fmtShort(taxUtil)}</div>
          </div>
          <div class="detail-box span2">
            <div class="row-flex between">
              <div class="l">Gastos documentados</div>
              <b class="num ${docOk ? 't-green' : 't-amber'}">${Number(d.doc_pct).toFixed(1)}%</b>
            </div>
            <div style="margin:8px 0 6px">${UI.progress(d.doc_pct, docOk ? '' : 'amber')}</div>
            <div class="l" style="font-weight:500">Mínimo legal: ${umbral}% ${docOk ? '· Cumples' : '· Por debajo del mínimo'}</div>
          </div>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">Acciones rápidas</h2>
      </div>
      <div class="quick-grid">
        <button type="button" class="quick" data-quick="new-sale"><span class="q-ic">${ic('shopping-bag')}</span>Venta</button>
        <button type="button" class="quick" data-quick="new-expense"><span class="q-ic amber">${ic('receipt')}</span>Gasto</button>
        <button type="button" class="quick" data-quick="new-purchase"><span class="q-ic blue">${ic('truck')}</span>Compra</button>
        <button type="button" class="quick" data-action="go" data-tab="inventario" data-sub="costsheet"><span class="q-ic violet">${ic('calculator')}</span>Análisis</button>
      </div>

      <div class="card">
        <div class="row-flex between">
          <div>
            <div class="card-title">Tendencia de ventas y utilidad</div>
            <div class="card-sub">Evolución diaria en el periodo seleccionado</div>
          </div>
        </div>
        ${trend.length ? `<div class="chart-box"><canvas id="chart-dash" aria-label="Gráfico de ventas y utilidad"></canvas></div>
          <div class="chart-legend">
            <span><i class="legend-dot" style="background:#12A47C"></i>Ventas</span>
            <span><i class="legend-dot" style="background:#4C8DFF"></i>Utilidad bruta</span>
          </div>` : `<div class="empty" style="padding:22px 10px">
            <div class="empty-ic">${ic('chart-line')}</div>
            <h3>Sin ventas en este periodo</h3>
            <p>Registra tu primera venta o cambia el periodo para ver la tendencia.</p>
            <button type="button" class="btn btn-soft btn-sm" data-quick="new-sale">${ic('plus')} Registrar venta</button>
          </div>`}
      </div>

      <div class="card">
        <div class="card-title">Gastos e impuestos</div>
        <div class="card-sub">Composición del costo operativo del periodo</div>
        ${(Number(d.g_fijos) + Number(d.g_var) + taxTotal) > 0 ? `<div class="chart-box sm"><canvas id="chart-mix" aria-label="Gráfico de gastos e impuestos"></canvas></div>
          <div class="chart-legend">
            <span><i class="legend-dot" style="background:#F2B84B"></i>Fijos ${fmtShort(d.g_fijos)}</span>
            <span><i class="legend-dot" style="background:#4C8DFF"></i>Variables ${fmtShort(d.g_var)}</span>
            <span><i class="legend-dot" style="background:#E5484D"></i>Impuestos ${fmtShort(taxTotal)}</span>
          </div>` : `<div class="empty" style="padding:22px 10px">
            <div class="empty-ic">${ic('pie-chart')}</div>
            <h3>Sin gastos ni impuestos</h3>
            <p>No hay gastos registrados ni impuestos calculados para este periodo.</p>
          </div>`}
      </div>
    </div>`;

    if (token !== App.token) return;
    const th = UI.chartTheme();

    if (trend.length) {
      const opts = UI.chartBaseOptions(th);
      opts.plugins.tooltip.callbacks = {
        title: (items) => (items && items.length ? items[0].label : ''),
        label: (ctx) => ` ${ctx.dataset.label}: ${fmt(ctx.parsed.y)}`,
      };
      UI.chart('chart-dash', {
        type: 'line',
        data: {
          labels: trend.map((x) => String(x.fecha || '').slice(5)),
          datasets: [
            {
              label: 'Ventas',
              data: trend.map((x) => Number(x.ventas != null ? x.ventas : (x.total || 0))),
              borderColor: th.primary, backgroundColor: 'rgba(18,164,124,0.12)', fill: true,
              tension: 0.35, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 4,
              pointBackgroundColor: th.primary, pointBorderColor: '#fff', pointBorderWidth: 2,
            },
            {
              label: 'Utilidad bruta',
              data: trend.map((x) => Number(x.utilidad || 0)),
              borderColor: th.blue, backgroundColor: 'rgba(76,141,255,0.10)', fill: true,
              tension: 0.35, borderWidth: 2.5, pointRadius: 0, pointHoverRadius: 4,
              pointBackgroundColor: th.blue, pointBorderColor: '#fff', pointBorderWidth: 2,
            },
          ],
        },
        options: Object.assign(opts, { interaction: { mode: 'index', intersect: false } }),
      });
    }

    if ((Number(d.g_fijos) + Number(d.g_var) + taxTotal) > 0) {
      UI.chart('chart-mix', {
        type: 'doughnut',
        data: {
          labels: ['Gastos fijos', 'Gastos variables', 'Impuestos'],
          datasets: [{
            data: [Number(d.g_fijos) || 0, Number(d.g_var) || 0, taxTotal],
            backgroundColor: [th.amber, th.blue, th.rose],
            borderWidth: 0, hoverOffset: 6,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '68%',
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(15,27,23,0.94)', titleColor: '#FFFFFF', bodyColor: '#ECF3F0',
              padding: 10, cornerRadius: 12, boxPadding: 4,
              callbacks: { label: (ctx) => ` ${ctx.label}: ${fmt(ctx.parsed)}` },
            },
          },
        },
      });
    }
  }

  Screens.dashboard = {
    title: 'Inicio',
    period: true,
    fab: { label: 'Nueva venta', icon: 'plus', action: 'new-sale' },
    render,
  };
})();
