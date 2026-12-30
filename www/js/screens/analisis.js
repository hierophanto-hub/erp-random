/* ERP Cuba Menta — Pantalla Análisis (producto, cartera GMROI y ficha de costos) */
(function () {
  'use strict';

  const AN = window.AN = { tab: ['producto', 'cartera', 'ficha'].indexOf(state.analysisTab) >= 0 ? state.analysisTab : 'producto', sku: null, f: null, data: null, useReposicion: true, usdRate: 0, sensMetric: 'neto', rangeKey: null };
  const anPct = (x) => (isFinite(x) ? (x * 100).toFixed(1) + '%' : '—');

  /* ---------- Motor de cálculo (idéntico al original) ---------- */
  function anCalcProfile(f, tasaVentas, tasaUtil) {
    const t = tasaVentas, r = f.gastos / 100, util = f.merma < 100 ? 1 - f.merma / 100 : 0.0001;
    const costoBase = f.compra + f.flete;
    const costo = costoBase / util, gasto = costo * r;
    const antes = f.precio * (1 - t) - costo - gasto;
    const neto = antes - Math.max(0, antes) * tasaUtil;
    const margen = f.precio ? neto / f.precio : 0;
    const pisoSupervivencia = (1 - t) > 0 ? costo / (1 - t) : Infinity;
    const minimo = (1 - t) > 0 ? (costo + gasto) / (1 - t) : Infinity;
    const den = 1 - t - (f.meta / 100) / (1 - tasaUtil);
    const objetivo = den > 0 ? (costo + gasto) / den : Infinity;
    const costoMax = Math.max(0, f.precio * den / (1 + r) * util - f.flete);
    const capital = costoBase * f.cant;
    const lote = neto * f.cant * util;
    const dias = f.mes > 0 ? (f.cant / f.mes) * 30 : Infinity;
    const roi = capital > 0 ? lote / capital : 0;
    const roiMes = isFinite(dias) && dias > 0 ? roi * (30 / Math.max(1, dias)) : 0;
    const roiAnual = isFinite(dias) && dias > 0 ? roi * (365 / Math.max(1, dias)) : 0;
    const eqUnidades = (f.precio * (1 - t) - costo * r) > 0 ? Math.ceil(capital / Math.max(0.01, f.precio * (1 - t) - gasto)) : Infinity;
    const paybackDias = (f.mes > 0 && f.precio * (1 - t) > 0) ? Math.ceil(((capital + gasto * f.cant) / (f.mes * (f.precio * (1 - t)))) * 30) : Infinity;
    const lowMargin = margen * 100 < f.meta;
    const slowRot = f.mes > 0 && dias > 60;
    const noSales = f.mes <= 0;
    const compraQuiebre = Math.max(0, f.precio * (1 - t) / (1 + r) * util - f.flete);
    const maxCostUpPct = f.compra > 0 ? ((compraQuiebre - f.compra) / f.compra) * 100 : 0;
    let v = ['Da negocio', 'ok'], vCode = 'ok';
    if (neto <= 0) { v = ['Pierde dinero', 'loss']; vCode = 'loss'; }
    else if (f.tope > 0 && minimo > f.tope) { v = ['No viable con precio máximo', 'loss']; vCode = 'loss'; }
    else if (noSales && lowMargin) { v = ['Sin ventas · Rinde poco', 'warn']; vCode = 'warn'; }
    else if (noSales) { v = ['Sin ventas en el periodo', 'idle']; vCode = 'idle'; }
    else if (lowMargin && slowRot) { v = ['Rinde poco y rota lento', 'warn']; vCode = 'warn'; }
    else if (lowMargin) { v = ['Rinde poco', 'warn']; vCode = 'warn'; }
    else if (slowRot) { v = ['Rota lento', 'warn']; vCode = 'warn'; }
    return {
      costo, gasto, neto, margen, pisoSupervivencia, minimo, objetivo, costoMax,
      compraQuiebre, maxCostUpPct, lowMargin, slowRot, noSales,
      capital, lote, dias, roi, roiMes, roiAnual, eqUnidades, paybackDias, v, vCode,
      trib: f.precio * t + Math.max(0, antes) * tasaUtil, mensual: neto * f.mes,
    };
  }

  function anCalc(f, d) { return anCalcProfile(f, d.tasa, d.tasa_util); }

  function anLoad(sku) {
    const d = AN.data;
    if (!d) return;
    const p = (d.items || []).find((x) => x.sku === sku);
    AN.sku = p ? p.sku : '';
    const useRepo = AN.useReposicion && p && p.compra_reposicion > 0;
    const compra = p ? (useRepo ? p.compra_reposicion : p.compra) : 0;
    const flete = p ? (useRepo ? p.flete_reposicion : p.flete) : 0;
    const precioBase = p ? (useRepo ? p.precio_actual : p.precio_promedio_periodo) : 0;
    AN.f = {
      compra, flete, precio: precioBase, merma: 0,
      cant: p ? p.stock : 0, mes: p ? p.vendidas_mes_norm : 0,
      gastos: +(d.gastos_ratio * 100).toFixed(2), meta: 10, tope: 0,
      compraProm: p ? p.compra : 0, compraRepo: p ? p.compra_reposicion : 0,
      fleteProm: p ? p.flete : 0, fleteRepo: p ? p.flete_reposicion : 0,
    };
  }

  /* ---------- Pestaña Producto: formulario + salida ---------- */
  function renderProducto(body) {
    const d = AN.data;
    const items = d.items || [];
    if (!AN.f) anLoad(AN.sku || (items[0] && items[0].sku));
    const f = AN.f;
    const campos = [
      ['compra', AN.useReposicion ? 'Costo compra (reposición/u.)' : 'Costo compra (promedio/u.)', false],
      ['flete', 'Flete por unidad', false],
      ['precio', 'Precio de venta', false],
      ['merma', 'Merma %', false],
      ['cant', 'Cantidad del lote', false],
      ['mes', 'Ventas esperadas al mes (u.)', false],
      ['gastos', 'Gastos como % del costo', false],
      ['meta', 'Margen neto meta %', false],
      ['tope', 'Precio máximo del mercado (0 = sin tope)', true],
    ];
    body.innerHTML = `<div class="an-layout">
      <div class="card tight">
        <div class="an-head-note">Filtro del periodo: <code>${esc(d.start)} → ${esc(d.end)}</code> (${d.period_days} días · año fiscal ${esc(d.anio_fiscal)}).</div>
        <div class="field" style="margin-top:10px">
          <label for="an-sel">Producto a analizar</label>
          <select class="select" id="an-sel">
            <option value="" ${AN.sku === '' ? 'selected' : ''}>➕ Producto nuevo (aún no está en inventario)</option>
            ${items.map((p) => `<option value="${esc(p.sku)}" ${p.sku === AN.sku ? 'selected' : ''}>${esc(p.nombre)} · stock ${Number(p.stock || 0)}</option>`).join('')}
          </select>
        </div>
        <div class="an-field-grid" style="margin-top:12px">
          ${campos.map(([k, label, span2]) => `<div class="field${span2 ? ' span2' : ''}">
            <label for="an-f-${k}">${label}</label>
            <input class="input num" id="an-f-${k}" data-an-field="${k}" type="number" inputmode="decimal" min="0" step="any" value="${Number(f[k] || 0).toFixed(2)}" />
          </div>`).join('')}
        </div>
        <div class="form-note" style="margin-top:12px">${ic('info')} Cambiar estos valores solo simula: no modifica tu inventario ni tus registros contables.</div>
      </div>
      <div id="an-out" class="stack"></div>
    </div>`;

    const sel = body.querySelector('#an-sel');
    sel.addEventListener('change', () => {
      anLoad(sel.value);
      renderProducto(body);
    });
    body.querySelectorAll('[data-an-field]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.anField;
        AN.f[k] = Number(inp.value) || 0;
        anOut();
      });
    });
    anOut();
  }

  function anOut() {
    const f = AN.f, d = AN.data, o = document.getElementById('an-out');
    if (!o || !f || !d) return;
    if (!(f.precio > 0 && f.compra > 0)) {
      o.innerHTML = UI.empty({
        icon: 'calculator',
        title: 'Completa costo y precio',
        text: 'Escribe el costo de compra y el precio de venta para simular la rentabilidad del producto.',
      });
      return;
    }
    const usd = AN.usdRate > 0 ? AN.usdRate : 0;
    const fU = (v) => fmt(v) + fmtUsd(v, usd);
    const a = anCalc(f, d);
    const kv = (k, v, cls = '') => `<div class="kv"><span class="k">${k}</span><span class="v num ${cls}">${v}</span></div>`;

    /* Alerta escalonada de descapitalización (costo landed = compra + flete) */
    let alertHtml = '';
    const landedProm = (f.compraProm || 0) + (f.fleteProm || 0);
    const landedRepo = (f.compraRepo || 0) + (f.fleteRepo || 0);
    const uAviso = d.descap_aviso_pct != null ? d.descap_aviso_pct : 1.0;
    const uAlerta = d.descap_alerta_pct != null ? d.descap_alerta_pct : 3.0;
    const uGan = d.descap_ganancia_pct != null ? d.descap_ganancia_pct : 25.0;
    if (landedRepo > landedProm && landedProm > 0) {
      const diffAbs = landedRepo - landedProm;
      const diffPct = (diffAbs / landedProm) * 100;
      const aProm = anCalc({ ...f, compra: f.compraProm, flete: f.fleteProm }, d);
      const pctGanancia = aProm.neto > 0 ? (diffAbs / aProm.neto) * 100 : (diffAbs > 0 ? 100 : 0);
      const escalada = diffPct >= uAviso && diffPct <= uAlerta && pctGanancia >= uGan;
      if (diffPct >= uAviso) {
        const esAlerta = diffPct > uAlerta || escalada;
        const titulo = esAlerta
          ? (escalada ? 'Alerta de descapitalización (escalada por impacto en ganancia)' : 'Alerta de descapitalización')
          : 'Aviso suave de costo';
        const extraGan = aProm.neto > 0 ? ` Se come el <b>${pctGanancia.toFixed(0)}%</b> de tu ganancia por unidad.` : '';
        alertHtml = `<div class="alert ${esAlerta ? 'rose' : 'amber'}">${ic('alert-triangle')}<div class="alert-body">
          <b>${titulo}:</b> el costo con flete subió de ${fmt(landedProm)} a ${fmt(landedRepo)} (<b>+${diffPct.toFixed(1)}%</b>).${extraGan}
          <div class="tiny" style="opacity:.8;margin-top:3px">Umbrales: aviso ${uAviso}%, alerta ${uAlerta}%, impacto en ganancia ${uGan}%.</div>
        </div></div>`;
      }
    }

    /* Diagnóstico */
    const pctOfP = (x) => (f.precio > 0 ? Math.round((x / f.precio) * 100) : 0);
    const diagItems = [];
    diagItems.push(`De <b>${fmt(f.precio)}</b>: costo <b>${fmt(a.costo)}</b> (${pctOfP(a.costo)}%), gastos <b>${fmt(a.gasto)}</b> (${pctOfP(a.gasto)}%), tributos <b>${fmt(a.trib)}</b> (${pctOfP(a.trib)}%), ganancia <b>${fmt(a.neto)}</b> (${pctOfP(a.neto)}%).`);
    if (a.lowMargin || a.neto <= 0) {
      const subObj = (isFinite(a.objetivo) && f.precio > 0) ? ((a.objetivo - f.precio) / f.precio * 100).toFixed(1) : null;
      diagItems.push(`Opciones para meta ${f.meta}%: ${isFinite(a.objetivo) ? `vender a <b>${fmt(a.objetivo)}</b> (${subObj > 0 ? '+' : ''}${subObj}%)` : 'precio objetivo inalcanzable'} o comprar a <b>${fmt(a.costoMax)}</b> o menos, sin flete.`);
    }
    if (a.slowRot) {
      diagItems.push(`Rotación lenta: al ritmo de ${Number(f.mes).toFixed(1)} u./mes tardarás <b>${Math.ceil(a.dias)} días</b> en liquidar el lote (límite sugerido: 60 días).`);
    }
    const basePeriodoPct = +(d.gastos_ratio * 100).toFixed(1);
    const base30Pct = +(((d.gastos_ratio_30d != null ? d.gastos_ratio_30d : d.gastos_ratio) * 100)).toFixed(1);
    const a30 = anCalc({ ...f, gastos: base30Pct }, d);
    const cambiaBase = a30.v[0] !== a.v[0];
    const baseNote = `Base de gastos usada: <b>${Number(f.gastos).toFixed(1)}%</b> · Periodo (${d.period_days} d): <b>${basePeriodoPct}%</b> · Últimos 30 d: <b>${base30Pct}%</b>${cambiaBase ? ` <span class="t-amber fw7">(con 30 d el veredicto cambia a: ${a30.v[0]})</span>` : ''}.`;

    /* Matrices de doble sensibilidad */
    const sm = AN.sensMetric || 'neto';
    const cellVal = (res) => (sm === 'margen' ? anPct(res.margen) : sm === 'mensual' ? fmt(res.mensual) : fmt(res.neto));
    const cellCls = (res) => {
      if (res.neto <= 0) return 'loss';
      if (res.margen * 100 < f.meta) return 'low';
      return 'ok';
    };
    const deltaLbl = (v) => (v === 0 ? 'Actual' : (v > 0 ? '+' : '−') + Math.abs(v) + '%');
    const pDeltas = [-10, -5, 0, 5, 10];
    const cDeltas = [-5, 0, 5, 10, 20];
    const vDeltas = [-30, -20, -10, 0, 20];
    const matPC = pDeltas.map((dp) => `<tr>
      <th>${deltaLbl(dp)}</th>
      ${cDeltas.map((dc) => {
        const rCell = anCalc({ ...f, precio: f.precio * (1 + dp / 100), compra: f.compra * (1 + dc / 100) }, d);
        const cur = dp === 0 && dc === 0 ? ' cur' : '';
        return `<td class="${cellCls(rCell)}${cur}">${cellVal(rCell)}</td>`;
      }).join('')}
    </tr>`).join('');
    const matPV = pDeltas.map((dp) => `<tr>
      <th>${deltaLbl(dp)}</th>
      ${vDeltas.map((dv) => {
        const rCell = anCalc({ ...f, precio: f.precio * (1 + dp / 100), mes: f.mes * (1 + dv / 100) }, d);
        const cur = dp === 0 && dv === 0 ? ' cur' : '';
        const tip = isFinite(rCell.dias) ? `Lote en ${Math.ceil(rCell.dias)} días` : 'Sin ventas';
        return `<td class="${cellCls(rCell)}${cur}" title="${tip}">${cellVal(rCell)}</td>`;
      }).join('')}
    </tr>`).join('');

    /* Choque de velocidad (−20% ventas) */
    const slow = anCalc({ ...f, mes: f.mes * 0.8 }, d);

    /* Comparador TCP General vs MIPYME */
    const escalaDjJs = (base) => {
      if (base <= 0 || !d.escala_dj_tramos) return 0;
      let prev = 0, tax = 0;
      for (const [lim, rt] of d.escala_dj_tramos) {
        const cap = lim === null ? Infinity : lim;
        if (base <= prev) break;
        tax += (Math.min(base, cap) - prev) * rt;
        prev = cap;
      }
      return tax;
    };
    const tcpP = d.compare_profiles.tcp_general, mipP = d.compare_profiles.mipyme;
    const aTcpBase = anCalcProfile(f, tcpP.tasa_ventas_sin_cuenta || 0.10, 0.0);
    const baseAnualTcp = Math.max(0, aTcpBase.mensual * 12 - (d.minimo_exento_anual || 0));
    const djAnualTcp = escalaDjJs(baseAnualTcp);
    const djUnitTcp = f.mes > 0 ? (djAnualTcp / 12) / f.mes : 0;
    const mermaFactor = f.merma < 100 ? 1 - f.merma / 100 : 0.0001;
    const aTcp = {
      ...aTcpBase,
      trib: aTcpBase.trib + djUnitTcp,
      neto: aTcpBase.neto - djUnitTcp,
      lote: (aTcpBase.neto - djUnitTcp) * f.cant * mermaFactor,
      roi: aTcpBase.capital > 0 ? ((aTcpBase.neto - djUnitTcp) * f.cant * mermaFactor) / aTcpBase.capital : 0,
    };
    aTcp.roiAnual = isFinite(aTcp.dias) && aTcp.dias > 0 ? aTcp.roi * (365 / Math.max(1, aTcp.dias)) : 0;
    const aMip = anCalcProfile(f, mipP.tasa_ventas, mipP.tasa_util);

    const metricBtn = (k, lbl) => `<button type="button" class="${sm === k ? 'active' : ''}" data-action="an-metric" data-metric="${k}">${lbl}</button>`;

    o.innerHTML = `<div class="stack">
      ${alertHtml}

      <div class="card tight">
        <div class="an-verdict ${a.vCode}">
          <h3>${a.v[0]}</h3>
          ${diagItems.map((t) => `<p>${t}</p>`).join('')}
          <p style="font-size:11.5px;opacity:.85;margin-top:6px">${baseNote}</p>
        </div>
        <div class="summary-list">
          ${kv('Costo real/u. (con flete y merma)', fU(a.costo))}
          ${kv('Gastos operativos asignados/u.', fU(a.gasto))}
          ${kv('Tributos/u. (perfil activo)', fU(a.trib))}
          ${kv('Ganancia neta/u.', fU(a.neto), a.neto > 0 ? 'pos' : 'neg')}
          ${kv('Margen neto sobre precio', anPct(a.margen), a.margen * 100 >= f.meta ? 'pos' : 'neg')}
          ${kv('Capital requerido del lote', fU(a.capital))}
          ${kv('Ganancia neta del lote', fU(a.lote), a.lote > 0 ? 'pos' : 'neg')}
          ${kv('Días p/ vender lote · Payback', `${isFinite(a.dias) ? Math.ceil(a.dias) + ' d' : '—'} · ${isFinite(a.paybackDias) ? a.paybackDias + ' d' : '—'}`)}
          ${kv('ROI lote / mensual / anualizado', `${anPct(a.roi)} / ${anPct(a.roiMes)} / ${anPct(a.roiAnual)}`)}
          ${kv('Ganancia mensual estimada', fU(a.mensual), a.mensual > 0 ? 'pos' : 'neg')}
        </div>
      </div>

      <div class="card tight">
        <div class="card-title" style="font-size:15px">Pisos mínimos de liquidación</div>
        <div class="card-sub">Referencia para stock lento: hasta dónde puedes bajar el precio sin perder dinero.</div>
        <div class="summary-list" style="margin-top:8px">
          ${kv('Piso de supervivencia <small>(costo + imp. ventas, sin gastos)</small>', fU(a.pisoSupervivencia), 't-amber')}
          ${kv('Piso de equilibrio total <small>(cubre gastos asignados)</small>', fU(a.minimo), 't-blue')}
          ${kv('Precio objetivo <small>(margen meta ' + f.meta + '%)</small>', isFinite(a.objetivo) ? fU(a.objetivo) : 'Inalcanzable', 't-green')}
          ${kv('Costo máximo de compra p/ tu meta', fU(a.costoMax))}
        </div>
      </div>

      <div class="card tight">
        <div class="card-title" style="font-size:15px">Antes de comprar: TCP General vs MIPYME (${esc(d.anio_fiscal)})</div>
        <div class="card-sub">Simulación del mismo lote con ambos regímenes vigentes en ${esc(d.anio_fiscal)}.</div>
        <div class="table-wrap" style="margin-top:10px">
          <table class="an-table">
            <thead><tr><th>Métrica</th><th>${esc(tcpP.label)}</th><th>${esc(mipP.label)}</th></tr></thead>
            <tbody>
              <tr><td>Tributos / unidad</td><td>${fmt(aTcp.trib)}</td><td>${fmt(aMip.trib)}</td></tr>
              <tr><td>Ganancia neta / unidad</td><td class="${aTcp.neto >= 0 ? 't-green' : 't-rose'} fw7">${fmt(aTcp.neto)}</td><td class="${aMip.neto >= 0 ? 't-green' : 't-rose'} fw7">${fmt(aMip.neto)}</td></tr>
              <tr><td>Ganancia del lote</td><td>${fmt(aTcp.lote)}</td><td>${fmt(aMip.lote)}</td></tr>
              <tr><td>Equilibrio lote (u.)</td><td>${isFinite(aTcp.eqUnidades) ? aTcp.eqUnidades : '—'}</td><td>${isFinite(aMip.eqUnidades) ? aMip.eqUnidades : '—'}</td></tr>
              <tr><td>Payback (días)</td><td>${isFinite(aTcp.paybackDias) ? aTcp.paybackDias + ' d' : '—'}</td><td>${isFinite(aMip.paybackDias) ? aMip.paybackDias + ' d' : '—'}</td></tr>
              <tr><td>ROI lote / anualizado</td><td>${anPct(aTcp.roi)} / ${anPct(aTcp.roiAnual)}</td><td>${anPct(aMip.roi)} / ${anPct(aMip.roiAnual)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card tight">
        <div class="card-title" style="font-size:15px">Matrices de doble sensibilidad</div>
        <div class="card-sub">Puntos de quiebre: precio mínimo <b>${isFinite(a.minimo) ? fmt(a.minimo) : '—'}</b> · máxima subida de costo que aguanta <b>${a.maxCostUpPct >= 0 ? '+' : ''}${a.maxCostUpPct.toFixed(1)}%</b>.</div>
        <div class="segmented" style="margin-top:10px">
          ${metricBtn('neto', 'Ganancia/u.')}${metricBtn('margen', 'Margen %')}${metricBtn('mensual', 'Ganancia/mes')}
        </div>
        <div class="matrix-legend" style="margin-top:8px">
          <span><i style="background:var(--rose)"></i>Pérdida</span>
          <span><i style="background:var(--amber)"></i>Bajo meta (${f.meta}%)</span>
          <span><i style="background:var(--primary)"></i>Cumple meta</span>
        </div>
        <div class="matrix-wrap">
          <div class="matrix-title">1. Precio (filas) × Costo de compra (columnas)</div>
          <table class="matrix">
            <thead><tr><th>Precio \\ Costo</th>${cDeltas.map((dc) => `<th class="${dc === 0 ? 't-blue' : ''}">${deltaLbl(dc)}</th>`).join('')}</tr></thead>
            <tbody>${matPC}</tbody>
          </table>
          <div class="matrix-title">2. Precio (filas) × Volumen mensual (columnas)${sm !== 'mensual' ? ' · usa "Ganancia/mes" para ver el impacto en volumen' : ''}</div>
          <table class="matrix">
            <thead><tr><th>Precio \\ Ventas</th>${vDeltas.map((dv) => `<th class="${dv === 0 ? 't-blue' : ''}">${deltaLbl(dv)}</th>`).join('')}</tr></thead>
            <tbody>${matPV}</tbody>
          </table>
        </div>
        <div class="tiny t-muted" style="margin-top:8px;line-height:1.45">Si la velocidad de venta cae <b>−20%</b>: tardarás <b>${isFinite(slow.dias) ? Math.ceil(slow.dias) + ' d' : '—'}</b> en vender el lote (ROI anualizado: <b>${anPct(slow.roiAnual)}</b>). Toca una celda de la matriz 2 para ver los días del lote.</div>
      </div>
    </div>`;
  }

  /* ---------- Pestaña Cartera (GMROI) ---------- */
  function renderCartera(body) {
    const d = AN.data;
    const rows = (d.items || []).map((p) => {
      const useRepo = AN.useReposicion && p.compra_reposicion > 0;
      const compra = useRepo ? p.compra_reposicion : p.compra;
      const flete = useRepo ? p.flete_reposicion : p.flete;
      const precioBase = useRepo ? p.precio_actual : p.precio_promedio_periodo;
      const f = { compra, flete, precio: precioBase, merma: 0, cant: p.stock, mes: p.vendidas_mes_norm, meta: 10, tope: 0, gastos: d.gastos_ratio * 100 };
      return { p, a: anCalc(f, d), venta: Number(p.ingresos_periodo || 0) };
    });
    const tv = rows.reduce((s, x) => s + x.venta, 0);
    rows.sort((x, y) => y.a.mensual - x.a.mensual);

    if (!rows.length) {
      body.innerHTML = UI.empty({
        icon: 'package',
        title: 'Sin productos en inventario',
        text: 'Agrega productos y registra compras para analizar la rentabilidad de tu cartera.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="go" data-tab="inventario" data-sub="inventory">${ic('package')} Ir a Productos</button>`,
      });
      return;
    }

    const cardFor = ({ p, a, venta }) => {
      const ok = (p.compra > 0 || p.compra_reposicion > 0) && p.precio > 0;
      const ver = !ok ? 'Faltan datos' : !p.vendidas ? (a.neto > 0 ? 'Sin ventas en rango' : a.v[0]) : a.v[0];
      const code = !ok ? 'idle' : a.vCode;
      const tone = code === 'ok' ? 'green' : code === 'warn' ? 'amber' : code === 'loss' ? 'rose' : 'neutral';
      const gmroiTone = p.gmroi >= 4 ? 'green' : p.gmroi >= 2 ? 'amber' : 'rose';
      return `<div class="biz" data-search-item>
        <div class="biz-top">
          <div class="row-ic ${tone === 'neutral' ? 'neutral' : tone}">${ic(code === 'loss' ? 'trending-down' : code === 'warn' ? 'alert-circle' : 'package')}</div>
          <div class="biz-main">
            <div class="biz-title">${esc(p.nombre)}</div>
            <div class="biz-meta"><span class="mono">${esc(p.sku)}</span><span class="sep">·</span><span>${esc(p.categoria || 'General')}</span></div>
            <div class="biz-meta"><span class="num">Neto/u. ${ok ? fmt(a.neto) : '—'}</span><span class="sep">·</span><span class="num">Margen ${ok ? anPct(a.margen) : '—'}</span></div>
          </div>
          <div class="biz-end">
            <div class="biz-amount num">${fmt(a.mensual)}</div>
            <span class="tiny t-faint">Ganancia/mes est.</span>
            ${UI.badge(`GMROI ${Number(p.gmroi || 0).toFixed(2)}x`, gmroiTone, 'repeat')}
          </div>
        </div>
        <div class="mini-grid">
          <div class="mini"><div class="l">ROI anualizado</div><div class="v num">${ok ? anPct(a.roiAnual) : '—'}</div></div>
          <div class="mini"><div class="l">Participación en ventas</div><div class="v num">${anPct(tv ? venta / tv : 0)}</div></div>
          <div class="mini"><div class="l">Capital en stock</div><div class="v num">${fmt(Number(p.stock || 0) * Number(p.landed_reposicion || p.landed_prom || 0))}</div></div>
          <div class="mini"><div class="l">Veredicto</div><div class="v ${code === 'ok' ? 't-green' : code === 'warn' ? 't-amber' : code === 'loss' ? 't-rose' : ''}" style="font-size:13px">${esc(ver)}</div></div>
        </div>
        <div class="biz-foot">
          <div class="biz-tags">
            ${UI.badge(AN.useReposicion ? 'Base: reposición' : 'Base: promedio', 'neutral', 'layers')}
            <span class="tiny t-muted num">${Number(p.vendidas || 0)} u. vendidas en el periodo</span>
          </div>
          <div class="biz-actions">
            <button type="button" class="btn-icon-label green" data-action="an-open" data-sku="${esc(p.sku)}">${ic('calculator')} Analizar</button>
          </div>
        </div>
      </div>`;
    };
    const searchFor = ({ p, a }) => {
      const ok = (p.compra > 0 || p.compra_reposicion > 0) && p.precio > 0;
      const ver = !ok ? 'Faltan datos' : !p.vendidas ? (a.neto > 0 ? 'Sin ventas en rango' : a.v[0]) : a.v[0];
      return [p.nombre, p.sku, p.categoria, ver].join(' ').toLowerCase();
    };

    body.innerHTML = `<div class="stack">
      <div class="info-note">${ic('info')} Rango analizado: <b>${esc(d.start)} → ${esc(d.end)}</b> (${d.period_days} días) · Base de costo: <b>${AN.useReposicion ? 'Reposición (última compra)' : 'Costo promedio'}</b> · GMROI ≥ 4x verde, 2–3,99x ámbar, &lt; 2x rojo.</div>
      <div class="toolbar">
        ${UI.searchBox('Filtrar producto o veredicto…')}
      </div>
      <div class="list-head">
        <div class="list-title">${ic('layers')} Cartera por ganancia mensual <span class="count-badge" data-search-count>${rows.length}</span></div>
      </div>
      ${UI.pagedList('cartera-list', { items: rows, render: cardFor, search: searchFor })}
      ${UI.searchEmpty('No hay productos que coincidan con la búsqueda.')}
    </div>`;
  }

  /* ---------- Pestaña Ficha de costos ---------- */
  async function renderCostSheet(el, token) {
    const prods = await api('/api/products');
    if (token !== App.token) return;
    if (!prods.length) {
      el.innerHTML = UI.empty({
        icon: 'calculator',
        title: 'Sin productos para costear',
        text: 'Agrega productos en Inventario para generar su ficha de costos y precio sugerido.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="go" data-tab="inventario" data-sub="inventory">${ic('package')} Ir a Productos</button>`,
      });
      return;
    }
    if (!prods.some((p) => p.sku === state.costSheetSku)) state.costSheetSku = prods[0].sku;
    const cs = await api(`/api/cost-sheet/${encodeURIComponent(state.costSheetSku)}?base=${encodeURIComponent(state.costSheetBase)}&manual_cost=${encodeURIComponent(state.costSheetManualCost)}&include_var=${state.costSheetIncludeVar}`);
    if (token !== App.token) return;

    const pppLanded = Number(cs.landed != null ? cs.landed : Number(cs.avg_buy || 0) + Number(cs.avg_freight || 0));
    const landed = (state.costSheetUseRepl && Number(cs.last_landed || 0) > 0) ? Number(cs.last_landed) : pppLanded;
    const overhead = Number(cs.overhead_unit || 0);
    const tasa = Number(cs.tasa_ventas_pct || 0);
    const margenMax = Number(cs.margen_max_legal != null ? cs.margen_max_legal : ((state.config && state.config.margen_max_legal) || 30));
    const costoTotal = landed + overhead + (state.costSheetIncludeLabor ? Number(state.costSheetLabor || 0) * (1 + Number(cs.carga_nomina_pct || 0) / 100) : 0);
    const margin = Number(state.costSheetMargin);
    const util = costoTotal * (margin / 100);
    const sinImp = costoTotal + util;
    const sugerido = tasa < 100 ? sinImp / (1 - tasa / 100) : 0;
    const exceeds = margin > margenMax;
    const gastosPct = cs.gastos_pct_costo != null ? cs.gastos_pct_costo : (landed > 0 ? (overhead / landed) * 100 : 0);

    el.innerHTML = `<div class="stack">
      <div class="card tight">
        <div class="field">
          <label for="cs-prod">Producto</label>
          <select class="select" id="cs-prod">
            ${prods.map((p) => `<option value="${esc(p.sku)}" ${p.sku === state.costSheetSku ? 'selected' : ''}>${esc(p.sku)} — ${esc(p.nombre)}</option>`).join('')}
          </select>
        </div>
        <div class="form-grid" style="margin-top:12px">
          <div class="field">
            <label for="cs-base">Base de gastos</label>
            <select class="select" id="cs-base">
              <option value="PROM_3M" ${state.costSheetBase === 'PROM_3M' ? 'selected' : ''}>Promedio 3 meses</option>
              <option value="MES_ACTUAL" ${state.costSheetBase === 'MES_ACTUAL' ? 'selected' : ''}>Mes actual</option>
              <option value="MANUAL" ${state.costSheetBase === 'MANUAL' ? 'selected' : ''}>Manual</option>
            </select>
          </div>
          ${state.costSheetBase === 'MANUAL' ? `<div class="field">
            <label for="cs-manual">Costo de ventas mensual esperado</label>
            <div class="input-row"><input id="cs-manual" type="number" inputmode="decimal" min="1" step="1000" value="${Number(state.costSheetManualCost) || 0}" /><span class="suffix">CUP</span></div>
          </div>` : `<div class="field">
            <label>Referencia normativa</label>
            <div style="display:flex;align-items:center;min-height:52px">${UI.badge('Resolución 210/2026 · MEF', 'blue', 'scale')}</div>
          </div>`}
        </div>
        ${(Number(cs.last_landed || 0) > pppLanded) ? `<div style="margin-top:10px">${UI.badge('Reposición > PPP · Inflación', 'amber', 'trending-up')}</div>` : ''}
        ${(Number(cs.last_landed || 0) > 0) ? `<div class="form-note" style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span><b>PPP contable:</b> ${fmt(pppLanded)} · <b>Costo reposición:</b> ${fmt(cs.last_landed)}${cs.overhead_unit > 0 ? ` · <b>Gasto/u.:</b> ${fmt(cs.overhead_unit)}` : ''}</span>
          <button type="button" class="seg-pill" id="cs-use-repl" style="min-height:30px;padding:4px 10px;font-size:11.5px">${state.costSheetUseRepl ? 'Usando reposición (ver PPP)' : 'Usar reposición'}</button>
        </div>` : ''}
        <label class="switch-row" style="margin-top:6px">
          <span class="switch-text"><span class="t">Incluir gastos variables</span><span class="d">Además de los gastos fijos, suma los variables al prorrateo</span></span>
          <span class="switch"><input id="cs-var" type="checkbox" ${state.costSheetIncludeVar ? 'checked' : ''} /><span class="track"></span></span>
        </label>
      </div>

      <div class="card tight">
        <div class="card-title" style="font-size:15px">Desglose de costo real por unidad</div>
        <div class="card-sub">${esc(cs.producto ? cs.producto.nombre : state.costSheetSku)}</div>
        <div class="summary-list" style="margin-top:8px">
          <div class="kv"><span class="k">Compra promedio</span><span class="v num">${fmt(cs.avg_buy)}</span></div>
          <div class="kv"><span class="k">Flete unitario real</span><span class="v num">${fmt(cs.avg_freight)}</span></div>
          <div class="kv"><span class="k fw7" style="color:var(--text)">Subtotal landed</span><span class="v num t-blue">${fmt(landed)}</span></div>
          <div class="kv"><span class="k">Gastos asignados <small>(${Number(gastosPct).toFixed(1)}% del costo)</small></span><span class="v num">${fmt(overhead)}</span></div>
          <div class="kv"><span class="k fw7" style="color:var(--text)">Costo total unitario</span><span class="v num">${fmt(costoTotal)}</span></div>
        </div>
      </div>

      <div class="card tight">
        <div class="card-title" style="font-size:15px">Simulador de precio legal</div>
        <div class="card-sub">Ajusta el margen y mira el precio sugerido con los tributos sobre ventas de tu perfil (${tasa.toFixed(1)}%).</div>
        <div class="row-flex between" style="margin-top:14px">
          <span class="tiny fw6 t-muted">Margen de utilidad</span>
          <b id="cs-margin-lbl" class="num ${exceeds ? 't-amber' : 't-green'}">${margin}%${exceeds ? ' (supera referencia ' + margenMax + '%)' : ''}</b>
        </div>
        <input type="range" id="cs-range" class="range" min="0" max="60" step="1" value="${margin}" aria-label="Margen de utilidad" style="width:100%;margin-top:8px" />
        <div class="preview-box" style="margin-top:12px">
          <div class="preview-row"><span class="k">Precio sin tributos</span><span class="v num" id="cs-sin-imp">${fmt(sinImp)}</span></div>
          <div class="preview-row"><span class="k">Tributos sobre el precio (${tasa.toFixed(1)}%)</span><span class="v num" id="cs-imp">${fmt(sugerido - sinImp)}</span></div>
          <div class="preview-row total"><span class="k">Precio sugerido</span><span class="v num t-green" id="cs-sug">${fmt(sugerido)}</span></div>
        </div>
        <button type="button" class="btn btn-primary" id="cs-save-btn" style="margin-top:12px">${ic('save')} Guardar ficha y aplicar precio</button>
        <div class="form-note" style="margin-top:10px">${ic('info')} Al guardar se actualiza el <b>precio sugerido</b> del producto con el margen elegido. Los cálculos usan el costo landed real de tu inventario.</div>
      </div>
    </div>`;

    const root = el;
    const prodSel = root.querySelector('#cs-prod');
    const baseSel = root.querySelector('#cs-base');
    const manualInp = root.querySelector('#cs-manual');
    const varChk = root.querySelector('#cs-var');
    const range = root.querySelector('#cs-range');
    const saveBtn = root.querySelector('#cs-save-btn');

    prodSel.addEventListener('change', () => { state.costSheetSku = prodSel.value; App.render(); });
    if (baseSel) baseSel.addEventListener('change', () => { state.costSheetBase = baseSel.value; App.render(); });
    if (manualInp) manualInp.addEventListener('change', () => { state.costSheetManualCost = Number(manualInp.value) || 1; App.render(); });
    const replBtn = root.querySelector('#cs-use-repl');
    if (replBtn) replBtn.addEventListener('click', () => { state.costSheetUseRepl = !state.costSheetUseRepl; App.render(); });
    varChk.addEventListener('change', () => { state.costSheetIncludeVar = varChk.checked; App.render(); });

    const recalc = () => {
      const m = Number(range.value);
      state.costSheetMargin = m;
      const si = costoTotal * (1 + m / 100);
      const su = tasa < 100 ? si / (1 - tasa / 100) : 0;
      const ex = m > margenMax;
      const lbl = root.querySelector('#cs-margin-lbl');
      if (lbl) {
        lbl.className = 'num ' + (ex ? 't-amber' : 't-green');
        lbl.textContent = `${m}%${ex ? ' (supera referencia ' + margenMax + '%)' : ''}`;
      }
      const sinEl = root.querySelector('#cs-sin-imp');
      const impEl = root.querySelector('#cs-imp');
      const sugEl = root.querySelector('#cs-sug');
      if (sinEl) sinEl.textContent = fmt(si);
      if (impEl) impEl.textContent = fmt(su - si);
      if (sugEl) sugEl.textContent = fmt(su);
    };
    range.addEventListener('input', recalc);

    saveBtn.addEventListener('click', async () => {
      const m = Number(state.costSheetMargin);
      const si = costoTotal * (1 + m / 100);
      const su = tasa < 100 ? si / (1 - tasa / 100) : 0;
      saveBtn.disabled = true;
      try {
        await api('/api/cost-sheet/save', {
          method: 'POST',
          body: JSON.stringify({
            sku: cs.producto ? cs.producto.sku : state.costSheetSku,
            costo_compra: cs.avg_buy, flete_unit: cs.avg_freight,
            gastos_prorrateados: cs.overhead_unit,
            margen_pct: m, precio_sin_imp: si, precio_sugerido: su, apply_price: true,
          }),
        });
        UI.toast('Ficha guardada y precio aplicado.');
        refresh();
      } catch (e) {
        saveBtn.disabled = false;
        UI.toast(e.message || String(e), 'error');
      }
    });
  }

  /* ---------- Render principal ---------- */
  async function render(el, token) {
    AN.data = await api(`/api/analysis?${periodQuery()}`);
    if (token !== App.token) return;
    if (!AN.usdRate && AN.data.tasa_cambio_usd > 0) AN.usdRate = AN.data.tasa_cambio_usd;
    const rangeKey = `${state.period.start}|${state.period.end}`;
    if (!AN.f || (AN.rangeKey && AN.rangeKey !== rangeKey)) {
      if (AN.sku) anLoad(AN.sku);
      else if (!AN.f) anLoad(AN.data.items[0] && AN.data.items[0].sku);
      else AN.f.gastos = +(AN.data.gastos_ratio * 100).toFixed(2);
    }
    AN.rangeKey = rangeKey;

    const tabs = [['producto', 'Producto', 'calculator'], ['cartera', 'Mi inventario', 'layers'], ['ficha', 'Ficha de costos', 'file-text']];
    el.innerHTML = `<div class="screen">
      <div class="segmented">
        ${tabs.map(([k, lbl, iconName]) => `<button type="button" class="${AN.tab === k ? 'active' : ''}" data-action="an-tab" data-tab="${k}">${ic(iconName)} ${lbl}</button>`).join('')}
      </div>
      <div class="card tight">
        <div class="row-flex between wrap" style="gap:10px">
          <label class="row-flex" style="gap:10px;cursor:pointer;min-height:44px">
            <span class="switch"><input type="checkbox" id="an-repo" ${AN.useReposicion ? 'checked' : ''} /><span class="track"></span></span>
            <span class="switch-text"><span class="t" style="font-size:13.5px">Costo de reposición</span><span class="d">Usar última compra (ideal con inflación)</span></span>
          </label>
          <label class="row-flex" style="gap:8px">
            <span class="tiny t-muted fw6">USD ref.</span>
            <input class="input num" id="an-usd" type="number" inputmode="decimal" min="0" step="1" value="${AN.usdRate || 0}" aria-label="Tipo de cambio USD de referencia" style="width:92px;min-height:42px;text-align:right" />
          </label>
        </div>
      </div>
      <div id="an-body"></div>
    </div>`;

    const body = el.querySelector('#an-body');
    const repoEl = el.querySelector('#an-repo');
    const usdEl = el.querySelector('#an-usd');
    repoEl.addEventListener('change', () => {
      AN.useReposicion = repoEl.checked;
      if (AN.tab === 'cartera') renderCartera(body);
      else if (AN.tab === 'producto') { anLoad(AN.sku); renderProducto(body); }
    });
    usdEl.addEventListener('input', () => {
      AN.usdRate = Number(usdEl.value) || 0;
      if (AN.tab === 'producto') anOut();
    });

    if (AN.tab === 'ficha') { await renderCostSheet(body, token); return; }
    if (AN.tab === 'cartera') { renderCartera(body); return; }
    renderProducto(body);
  }

  Object.assign(Actions, {
    'an-tab': (t) => {
      AN.tab = ['producto', 'cartera', 'ficha'].indexOf(t.dataset.tab) >= 0 ? t.dataset.tab : 'producto';
      state.analysisTab = AN.tab;
      App.render();
    },
    'an-metric': (t) => { AN.sensMetric = t.dataset.metric || 'neto'; anOut(); },
    'an-open': (t) => { anLoad(t.dataset.sku); AN.tab = 'producto'; state.analysisTab = 'producto'; App.render(); },
  });

  Screens.costsheet = {
    title: 'Análisis',
    period: true,
    fab: null,
    render,
    resetAN: () => { AN.f = null; AN.rangeKey = null; },
  };
})();
