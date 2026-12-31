/* ERP Cuba Menta — Pantalla Inicio (Dashboard) */
(function () {
  'use strict';

  async function render(el, token) {
    const [d, al] = await Promise.all([api(`/api/dashboard?${periodQuery()}`), api('/api/alerts').catch(() => ({ reposicion: [], baja_rotacion: [], por_cobrar: [] }))]);
    if (token !== App.token) return;

    const umbral = (state.config && state.config.umbral_doc_gastos) || 80;
    const docOk = Number(d.doc_pct) >= umbral;
    const libreNeg = Number(d.efectivo_libre) < 0;
    const eqAlcanzable = Number(d.pto_eq) > 0;
    const ticket = d.num_ventas > 0 ? d.ventas / d.num_ventas : 0;
    const low = Array.isArray(d.low_stock) ? d.low_stock : [];

    const alRep = Array.isArray(al && al.reposicion) ? al.reposicion : [];
    const alSlow = Array.isArray(al && al.baja_rotacion) ? al.baja_rotacion : [];
    const alCob = Array.isArray(al && al.por_cobrar) ? al.por_cobrar : [];
    const totalAlerts = alRep.length + alSlow.length + alCob.length;
    const alertsCard = totalAlerts ? `<div class="card tight">
      <div class="card-head">
        <div>
          <div class="card-title">Alertas operativas</div>
          <div class="card-sub">Reposición, baja rotación y cobros más antiguos</div>
        </div>
        ${UI.badge(`${totalAlerts}`, 'amber', 'bell')}
      </div>
      <div class="stack" style="gap:10px;margin-top:8px">
        ${alRep.length ? `<div>
          <div class="muted" style="font-size:11.5px;font-weight:700;margin-bottom:4px">REPONER (${alRep.length})</div>
          ${alRep.slice(0, 3).map((x) => `<div class="row-flex between" style="padding:4px 0;font-size:13px"><span>${esc(x.nombre)}</span><span class="num t-amber fw7">${x.stock_actual} / mín ${x.stock_minimo}</span></div>`).join('')}
        </div>` : ''}
        ${alSlow.length ? `<div>
          <div class="muted" style="font-size:11.5px;font-weight:700;margin-bottom:4px">BAJA ROTACIÓN (${alSlow.length})</div>
          ${alSlow.slice(0, 3).map((x) => `<div class="row-flex between" style="padding:4px 0;font-size:13px"><span>${esc(x.nombre)}</span><span class="num muted">${x.rotacion_anual === 0 ? 'Sin salidas' : `${Math.round(x.dias_inventario)} d inv.`}</span></div>`).join('')}
        </div>` : ''}
        ${alCob.length ? `<div>
          <div class="muted" style="font-size:11.5px;font-weight:700;margin-bottom:4px">POR COBRAR MÁS ANTIGUO (${alCob.length})</div>
          ${alCob.slice(0, 3).map((x) => `<div class="row-flex between" style="padding:4px 0;font-size:13px"><span>${esc(x.cliente)}</span><span class="num t-rose fw7">${fmt(x.monto)} · ${x.dias} d</span></div>`).join('')}
        </div>` : ''}
      </div>
    </div>` : '';

    const trend = Array.isArray(d.trend) ? d.trend : [];
    const taxTotal = Number(d.taxes && d.taxes.total) || 0;
    const taxUtil = Number(d.taxes && d.taxes.utilidades) || 0;
    const fitHero = UI.fitClass(money(d.efectivo_total), 13, 16);
    const lastBk = window.ERP_BACKUP && window.ERP_BACKUP.getLastBackupTs ? window.ERP_BACKUP.getLastBackupTs() : 0;
    const daysSinceBk = lastBk ? Math.floor((Date.now() - lastBk) / 86400000) : 999;
    const showBkRemind = Number(d.num_ventas || 0) > 0 && daysSinceBk >= 7;

    el.innerHTML = `<div class="screen">
      <button type="button" class="hero" data-action="go" data-tab="finanzas" data-sub="cashflow" aria-label="Ver flujo de caja">
        <div class="hero-top">
          <span class="hero-label">Efectivo disponible</span>
          <span class="hero-icon">${ic('wallet')}</span>
        </div>
        <div class="hero-value num${fitHero}" data-countup="${Number(d.efectivo_total || 0)}">${money(d.efectivo_total)}<small>CUP</small></div>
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

      ${showBkRemind ? `<button type="button" class="alert amber" data-action="go" data-tab="fiscal" data-sub="config">
        ${ic('database-backup')}
        <div class="alert-body"><b>Recordatorio de respaldo:</b> ${lastBk ? `Hace ${daysSinceBk} días` : 'Aún no has exportado'} una copia de tus datos. Toca para respaldar.</div>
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
            <button type="button" class="btn btn-soft btn-sm" data-action="quick" data-quick="new-sale">${ic('plus')} Registrar venta</button>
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
    ${alertsCard}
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

    // Micro-animación CountUp ligera en el saldo principal (solo transform/texto, rAF)
    const cuEl = el.querySelector('[data-countup]');
    if (cuEl && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      const target = Number(cuEl.dataset.countup || 0);
      if (isFinite(target) && Math.abs(target) > 0.01) {
        const t0 = performance.now();
        const dur = 420;
        const step = (now) => {
          if (token !== App.token || !cuEl.isConnected) return;
          const p = Math.min(1, (now - t0) / dur);
          const eased = 1 - Math.pow(1 - p, 3);
          cuEl.innerHTML = `${money(target * eased)}<small>CUP</small>`;
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
    }
  }

  Screens.dashboard = {
    title: 'Inicio',
    period: true,
    fab: { label: 'Nueva venta', icon: 'plus', action: 'new-sale' },
    render,
  };
})();
