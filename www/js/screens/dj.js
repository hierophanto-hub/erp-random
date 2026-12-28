/* Menta ERP Cuba — Pantalla Declaración Jurada (DJ-01, DJ-08, Socios) */
(function () {
  'use strict';

  const DJ = window.DJ = { year: curYear(), model: null, prefill: null, sim: null, scenarios: [] };

  const MODELS = [
    ['DJ-01', 'DJ-01', 'Utilidades', 'landmark'],
    ['DJ-08', 'DJ-08', 'Ingresos personales', 'user-round'],
    ['SOCIOS', 'Socios', 'Dividendos', 'users'],
  ];

  function djCalcEscala(base, tramos) {
    let prev = 0, total = 0;
    const detalle = [];
    for (const [lim, rt] of (tramos || [])) {
      const cap = lim === null ? Infinity : lim;
      const tramoBase = base > prev ? Math.min(base, cap) - prev : 0;
      const imp = tramoBase * rt;
      detalle.push({ desde: prev, hasta: lim, tasa: rt, base: tramoBase, impuesto: imp });
      total += imp;
      prev = cap;
    }
    return { total, detalle };
  }

  function djCompute(model, vals, p) {
    const v = vals || {};
    const bonifPct = (v.bonif_pronto_pago ? 0.05 : 0) + (v.bonif_electronico ? 0.03 : 0);
    if (model === 'DJ-01') {
      const ventasNetas = Math.max(0, (v.ingresos_brutos || 0) - (v.devoluciones || 0) - (v.impuesto_ventas || 0));
      const utilContable = ventasNetas - (v.costo_venta || 0) - (v.gastos_deducibles || 0) - (v.otros_tributos_ded || 0);
      const baseImp = Math.max(0, utilContable + (v.gastos_no_deducibles || 0));
      const impDet = baseImp * ((v.tasa_utilidades_pct || 0) / 100);
      const bonif = impDet * bonifPct;
      const saldo = impDet - bonif - (v.pagos_a_cuenta || 0);
      return { ventasNetas, utilContable, baseImp, impDet, bonif, saldo, detalle: [] };
    }
    if (model === 'DJ-08') {
      const ing = v.ingresos_brutos || 0;
      const gJust = v.gastos_justificados || 0;
      const gNoJust = v.gastos_no_justificados || 0;
      const gTotal = gJust + gNoJust;
      const gDed = v.usar_regla_80_20 ? (gJust + Math.min(gNoJust, gTotal * 0.20)) : gJust;
      const ingNeto = Math.max(0, ing - gDed - (v.tributos_pagados || 0));
      const baseImp = Math.max(0, ingNeto - (p.minimo_exento || 0));
      const esc = djCalcEscala(baseImp, p.escala_dj_tramos);
      const bonif = esc.total * bonifPct;
      const saldo = esc.total - bonif - (v.pagos_a_cuenta || 0) - (v.retenciones || 0);
      return { gDed, ingNeto, baseImp, impDet: esc.total, bonif, saldo, detalle: esc.detalle };
    }
    const divBruto = v.dividendos_brutos || 0;
    const baseImp = Math.max(0, divBruto - (v.cess_pagada || 0) - (p.minimo_exento || 0));
    const esc = djCalcEscala(baseImp, p.escala_dividendos);
    const bonif = esc.total * bonifPct;
    const saldo = esc.total - bonif - (v.retencion_anticipada || 0);
    return { baseImp, impDet: esc.total, bonif, saldo, detalle: esc.detalle };
  }

  function djModelKey(m) { return m === 'DJ-01' ? 'dj01' : m === 'DJ-08' ? 'dj08' : 'socios'; }

  function diffSpan(diff) {
    const cls = diff === 0 ? 'zero' : diff > 0 ? 'up' : 'down';
    const txt = diff === 0 ? '—' : (diff > 0 ? '+' : '−') + fmt(Math.abs(diff)).replace(' CUP', '');
    return `<span class="dj-diff ${cls}">${esc(txt)}</span>`;
  }

  async function render(el, token) {
    const prefill = await api(`/api/dj/prefill?year=${DJ.year}`);
    if (token !== App.token) return;
    DJ.prefill = prefill;
    if (!['DJ-01', 'DJ-08', 'SOCIOS'].includes(DJ.model)) DJ.model = prefill.default_model;
    DJ.scenarios = await api(`/api/dj/scenarios?year=${DJ.year}&model=${encodeURIComponent(DJ.model)}`);
    if (token !== App.token) return;
    const mk = djModelKey(DJ.model);
    if (!DJ.sim) DJ.sim = { ...(prefill[mk] || {}) };

    const years = [2026, 2027];
    el.innerHTML = `<div class="screen">
      <div class="segmented dj-models">
        ${MODELS.map(([k, t1, t2, iconName]) => `<button type="button" class="${DJ.model === k ? 'active' : ''}" data-action="dj-model" data-model="${k}">${ic(iconName)}<span class="dj-m-seg"><b>${t1}</b><small>${t2}</small></span></button>`).join('')}
      </div>

      <div class="card tight">
        <div class="row-flex between wrap">
          <div>
            <div class="tiny fw7 t-muted">Ejercicio fiscal</div>
            <div class="chips noscroll" style="margin-top:6px">
              ${years.map((y) => `<button type="button" class="chip${DJ.year === y ? ' active' : ''}" data-action="dj-year" data-year="${y}">${y}</button>`).join('')}
            </div>
          </div>
          <div class="text-end">
            <div class="tiny fw7 t-muted">Modelo activo</div>
            <div style="margin-top:4px">${UI.badge(DJ.model === 'SOCIOS' ? 'Socios · Dividendos' : DJ.model, 'violet', 'file-text')}</div>
          </div>
        </div>
        <div class="dj-actions">
          <button type="button" class="btn btn-primary btn-sm dj-act-wide" data-action="dj-print">${ic('printer')} Imprimir / PDF</button>
          <button type="button" class="btn btn-soft btn-sm" data-action="dj-save">${ic('save')} Guardar escenario</button>
          <button type="button" class="btn btn-neutral btn-sm" data-action="dj-reset">${ic('rotate-ccw')} Restablecer simulado</button>
        </div>
      </div>

      ${DJ.scenarios.length ? `<div>
        <div class="tiny fw7 t-muted" style="margin-bottom:6px">Escenarios guardados</div>
        <div class="scenario-list">
          ${DJ.scenarios.map((sc) => `<span class="scenario-chip">
            <button type="button" class="row-flex grow" style="gap:6px;text-align:left;color:inherit;min-width:0" data-action="dj-load" data-id="${sc.id}" title="Cargar escenario">${ic('folder-open')}<span>${esc(sc.nombre)}</span></button>
            <button type="button" class="x" data-action="dj-del" data-id="${sc.id}" aria-label="Eliminar escenario ${esc(sc.nombre)}">${ic('x')}</button>
          </span>`).join('')}
        </div>
      </div>` : ''}

      <div id="dj-body" class="stack"></div>
    </div>`;

    djRenderBody();
    UI.icons();
  }

  function djSet(k, v) {
    if (!DJ.sim) DJ.sim = {};
    DJ.sim[k] = v;
  }

  function djOutputPairs(rRes, sRes) {
    const pairs = {
      baseImp: [rRes.baseImp, sRes.baseImp],
      impDet: [rRes.impDet, sRes.impDet],
      bonif: [-rRes.bonif, -sRes.bonif],
      saldo: [rRes.saldo, sRes.saldo],
    };
    if (DJ.model === 'DJ-01') pairs.ventasNetas = [rRes.ventasNetas, sRes.ventasNetas];
    if (DJ.model === 'DJ-08') { pairs.gDed = [rRes.gDed, sRes.gDed]; pairs.ingNeto = [rRes.ingNeto, sRes.ingNeto]; }
    return pairs;
  }

  function djTramosHtml(detalle) {
    return detalle.map((t) => `<div class="kv">
      <span class="k">${fmt(t.desde)} → ${t.hasta === null ? 'en adelante' : fmt(t.hasta)} <span class="badge neutral">${(t.tasa * 100).toFixed(0)}%</span></span>
      <span class="v num">${fmt(t.impuesto)}</span>
    </div>`).join('');
  }

  function djRefreshOutputs() {
    const box = document.getElementById('dj-body');
    if (!box || !DJ.prefill) return;
    const p = DJ.prefill, mk = djModelKey(DJ.model);
    const real = p[mk] || {}, sim = DJ.sim || {};
    const rRes = djCompute(DJ.model, real, p);
    const sRes = djCompute(DJ.model, sim, p);

    box.querySelectorAll('[data-dj-diff]').forEach((slot) => {
      const k = slot.dataset.djDiff;
      const rv = Number(real[k] || 0), sv = Number(sim[k] || 0);
      slot.innerHTML = diffSpan(sv - rv);
    });

    const pairs = djOutputPairs(rRes, sRes);
    Object.keys(pairs).forEach((k) => {
      const rv = pairs[k][0], sv = pairs[k][1];
      const rout = box.querySelector(`[data-dj-real-out="${k}"]`);
      if (rout) rout.textContent = fmt(rv);
      const out = box.querySelector(`[data-dj-out="${k}"]`);
      if (out) out.textContent = fmt(sv);
      const dif = box.querySelector(`[data-dj-diff-out="${k}"]`);
      if (dif) dif.innerHTML = diffSpan(sv - rv);
      if (k === 'saldo') {
        const row = box.querySelector('[data-dj-row-out="saldo"]');
        if (row) {
          row.classList.toggle('big', sv <= 0);
          row.classList.toggle('neg', sv > 0);
        }
      }
    });

    const kr = document.getElementById('dj-kpi-real');
    if (kr) {
      kr.innerHTML = `${money(rRes.saldo)}<small>CUP</small>`;
      kr.classList.toggle('pos', rRes.saldo < 0);
    }
    const ks = document.getElementById('dj-kpi-sim');
    if (ks) {
      ks.innerHTML = `${money(sRes.saldo)}<small>CUP</small>`;
      ks.classList.toggle('neg', sRes.saldo > 0);
      ks.classList.toggle('pos', sRes.saldo < 0);
    }
    const krSub = document.getElementById('dj-kpi-real-sub');
    if (krSub) krSub.textContent = rRes.saldo > 0 ? 'A pagar según tus registros' : 'A favor del contribuyente';

    const tramos = document.getElementById('dj-tramos');
    if (tramos) {
      tramos.hidden = !sRes.detalle.length;
      const list = tramos.querySelector('.summary-list');
      if (list) list.innerHTML = djTramosHtml(sRes.detalle);
    }
  }

  function djRenderBody() {
    const box = document.getElementById('dj-body');
    if (!box || !DJ.prefill) return;
    const p = DJ.prefill, mk = djModelKey(DJ.model), real = p[mk] || {}, sim = DJ.sim || {};
    const rRes = djCompute(DJ.model, real, p);
    const sRes = djCompute(DJ.model, sim, p);

    const editRow = (label, key, note, step, unit) => {
      const rv = Number(real[key] || 0), sv = Number(sim[key] || 0), diff = sv - rv;
      return `<div class="dj-row editable">
        <div class="dj-line">
          <div class="grow">
            <div class="dj-label">${label}</div>
            ${note ? `<div class="dj-note">${note}</div>` : ''}
          </div>
          <span class="dj-diff-slot" data-dj-diff="${key}">${diffSpan(diff)}</span>
        </div>
        <div class="dj-edit-grid">
          <div class="dj-real-box">
            <span class="dj-col-k">Real (auto)</span>
            <span class="dj-real num">${fmt(rv)}</span>
          </div>
          <label class="dj-sim-box">
            <span class="dj-col-k">Simulado · editable</span>
            <span class="dj-input-wrap">
              <input class="dj-input num" type="number" inputmode="decimal" step="${step || 'any'}" data-dj-key="${key}" value="${esc(String(sv))}" aria-label="${esc(label.replace(/<[^>]*>/g, ''))} simulado" />
              <span class="dj-unit">${unit || 'CUP'}</span>
            </span>
          </label>
        </div>
      </div>`;
    };

    const calcRow = (label, rv, sv, opts) => {
      const o = opts || {};
      const diff = sv - rv;
      const cls = ['dj-row', 'calc', o.big ? 'big' : '', o.neg ? 'neg' : ''].filter(Boolean).join(' ');
      return `<div class="${cls}"${o.out === 'saldo' ? ' data-dj-row-out="saldo"' : ''}>
        <div class="dj-line">
          <div class="dj-label grow">${label}</div>
          <div class="dj-sim num"${o.out ? ` data-dj-out="${o.out}"` : ''}>${fmt(sv)}</div>
        </div>
        <div class="dj-values">
          <span class="k">Real (automático)</span><span class="v num"${o.out ? ` data-dj-real-out="${o.out}"` : ''}>${fmt(rv)}</span>
          <span class="k">Diferencia vs. real</span><span class="v"${o.out ? ` data-dj-diff-out="${o.out}"` : ''}>${diffSpan(diff)}</span>
        </div>
      </div>`;
    };

    const saldoRow = (rv, sv) => calcRow('SALDO A PAGAR / (A FAVOR)', rv, sv, { big: sv <= 0, neg: sv > 0, out: 'saldo' });

    let rowsHtml = '';
    if (DJ.model === 'DJ-01') {
      const refMip = p.anio_fiscal >= 2027 ? '30%' : '35%';
      const refNomina = p.referencia ? fmt(p.referencia.nomina_bruta) : fmt(0);
      rowsHtml = [
        editRow('Ingresos brutos (ventas del año)', 'ingresos_brutos'),
        editRow('(−) Devoluciones / rebajas', 'devoluciones'),
        editRow('(−) Impuesto sobre ventas (10%)', 'impuesto_ventas'),
        calcRow('= Ventas netas', rRes.ventasNetas, sRes.ventasNetas, { big: true, out: 'ventasNetas' }),
        editRow('(−) Costo de venta', 'costo_venta'),
        editRow('(−) Gastos operativos deducibles', 'gastos_deducibles', `Incluye nómina registrada: <b>${refNomina}</b>`),
        editRow('(−) Otros tributos deducibles (Territ. + FT + SS)', 'otros_tributos_ded'),
        editRow('(+) Gastos NO deducibles (ajuste fiscal)', 'gastos_no_deducibles'),
        calcRow('= Base imponible (utilidad fiscal)', rRes.baseImp, sRes.baseImp, { big: true, out: 'baseImp' }),
        editRow('Tipo impositivo (%)', 'tasa_utilidades_pct', `Ref.: MIPYME ${refMip} · CNA 25%`, '0.1', '%'),
        calcRow('= Impuesto sobre utilidades determinado', rRes.impDet, sRes.impDet, { big: true, out: 'impDet' }),
        calcRow('(−) Bonificaciones (pronto pago / electrónico)', -rRes.bonif, -sRes.bonif, { out: 'bonif' }),
        editRow('(−) Pagos a cuenta realizados', 'pagos_a_cuenta'),
        saldoRow(rRes.saldo, sRes.saldo),
      ].join('');
    } else if (DJ.model === 'DJ-08') {
      const minimo = Number(p.minimo_exento || 0);
      rowsHtml = [
        editRow('Sección A · Ingresos brutos anuales', 'ingresos_brutos'),
        editRow('Gastos con justificación documental', 'gastos_justificados'),
        editRow('Gastos sin justificación (límite 20%)', 'gastos_no_justificados'),
        calcRow('(−) Total gastos deducibles admitidos', rRes.gDed, sRes.gDed, { big: true, out: 'gDed' }),
        editRow('Sección F · Tributos asociados a la actividad', 'tributos_pagados'),
        calcRow('= Ingreso neto', rRes.ingNeto, sRes.ingNeto, { big: true, out: 'ingNeto' }),
        calcRow(`(−) Mínimo exento anual (${p.anio_fiscal})`, minimo, minimo),
        calcRow('= Base imponible (va a escala progresiva)', rRes.baseImp, sRes.baseImp, { big: true, out: 'baseImp' }),
        calcRow('= Impuesto según escala (Sección G)', rRes.impDet, sRes.impDet, { big: true, out: 'impDet' }),
        calcRow('(−) Bonificaciones (pronto pago / electrónico)', -rRes.bonif, -sRes.bonif, { out: 'bonif' }),
        editRow('Sección C · Pagos a cuenta (cuota 5%)', 'pagos_a_cuenta'),
        editRow('(−) Retenciones practicadas', 'retenciones'),
        saldoRow(rRes.saldo, sRes.saldo),
      ].join('');
    } else {
      const utilRef = p.referencia ? fmt(p.referencia.utilidad_neta_erp) : fmt(0);
      rowsHtml = [
        editRow('Dividendos brutos percibidos', 'dividendos_brutos', `Utilidad neta ERP ref.: <b>${utilRef}</b>`),
        editRow('(−) Contribución Especial a la SS pagada', 'cess_pagada'),
        calcRow(`(−) Mínimo exento anual socios (${p.anio_fiscal})`, Number(p.minimo_exento || 0), Number(p.minimo_exento || 0)),
        calcRow('= Base imponible', rRes.baseImp, sRes.baseImp, { big: true, out: 'baseImp' }),
        calcRow('= Impuesto según escala de dividendos', rRes.impDet, sRes.impDet, { big: true, out: 'impDet' }),
        calcRow('(−) Bonificaciones (pronto pago / electrónico)', -rRes.bonif, -sRes.bonif, { out: 'bonif' }),
        editRow('(−) Retención anticipada 5%', 'retencion_anticipada'),
        saldoRow(rRes.saldo, sRes.saldo),
      ].join('');
    }

    const deadline = DJ.model === 'DJ-01' ? '31 de marzo' : '30 de abril';
    const onatCaja = p.referencia ? fmt(p.referencia.pagos_onat_caja) : fmt(0);
    const refTrab = p.trabajadores || [];

    const toggleRows = [];
    if (DJ.model === 'DJ-08') toggleRows.push(['usar_regla_80_20', 'Regla 80/20', 'Gastos sin justificar hasta 20%']);
    toggleRows.push(['bonif_pronto_pago', 'Pronto pago (−5%)', 'Pago dentro del plazo']);
    toggleRows.push(['bonif_electronico', 'Pago electrónico (−3%)', 'Canales electrónicos']);
    const bonusesHtml = `<div class="card tight dj-toggles">
      <div class="card-title" style="font-size:15px">Bonificaciones y reglas</div>
      <div class="card-sub">Actívalas en el escenario <b>real automático</b> y compáralas con el simulado.</div>
      <div class="dj-toggle-grid">
        <div></div>
        <div class="dj-tg-head real">Real</div>
        <div class="dj-tg-head sim">Sim</div>
        ${toggleRows.map(([k, t, d]) => `<div class="dj-tg-label"><b>${t}</b><small>${d}</small></div>
          <label class="switch mini" title="Real: ${esc(t)}"><input type="checkbox" data-dj-real-key="${k}" ${real[k] ? 'checked' : ''} aria-label="${esc(t)} en escenario real" /><span class="track"></span></label>
          <label class="switch mini" title="Simulado: ${esc(t)}"><input type="checkbox" data-dj-key="${k}" ${sim[k] ? 'checked' : ''} aria-label="${esc(t)} en escenario simulado" /><span class="track"></span></label>`).join('')}
      </div>
      <div class="dj-toggle-note">${ic('info')}<span>Las opciones del escenario real se guardan en este dispositivo y se aplican al saldo real.</span></div>
    </div>`;

    const escHtml = sRes.detalle.length ? `<div class="card tight" id="dj-tramos">
      <div class="card-title" style="font-size:15px">Desglose por tramos de la escala progresiva</div>
      <div class="card-sub">Cálculo simulado · ${esc(DJ.model === 'SOCIOS' ? 'Escala de dividendos' : 'Escala DJ ' + p.anio_fiscal)}</div>
      <div class="summary-list" style="margin-top:8px">${djTramosHtml(sRes.detalle)}</div>
    </div>` : '';

    const workersHtml = DJ.model === 'DJ-08' ? `<div class="card tight">
      <div class="card-title" style="font-size:15px">Trabajadores contratados</div>
      <div class="card-sub">DJ-08 filas 69–86 · datos tomados de Nómina</div>
      <div class="summary-list" style="margin-top:6px">
        ${refTrab.length ? refTrab.map((w) => `<div class="row" style="padding-left:0;padding-right:0">
          <div class="row-ic avatar green">${esc(String(w.nombre || '?').trim().charAt(0).toUpperCase())}</div>
          <div class="row-main">
            <div class="row-title">${esc(w.nombre)}</div>
            <div class="row-meta">${esc(w.municipio || 'Sin municipio')} · CI ${esc(w.ci_nit || '—')}</div>
          </div>
          <div class="row-end"><span class="row-amount num">${fmt(w.salario_anual || 0)}</span></div>
        </div>`).join('') : `<div class="tiny t-faint" style="padding:10px 0">Sin trabajadores registrados en Nómina.</div>`}
      </div>
    </div>` : '';

    const simSaldo = sRes.saldo;
    box.innerHTML = `
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Saldo real (automático)', value: `${money(rRes.saldo)}<small>CUP</small>`, sub: rRes.saldo > 0 ? 'A pagar según tus registros' : 'A favor del contribuyente', icon: 'file-check-2', tone: rRes.saldo > 0 ? 'amber' : 'green', span: true, valueClass: rRes.saldo < 0 ? 'pos' : '', valueId: 'dj-kpi-real', subId: 'dj-kpi-real-sub' })}
        ${UI.kpi({ label: 'Saldo simulado', value: `${money(simSaldo)}<small>CUP</small>`, sub: 'Escenario editable · no altera tu contabilidad', icon: 'flask-conical', tone: 'violet', span: true, valueClass: simSaldo > 0 ? 'neg' : simSaldo < 0 ? 'pos' : '', valueId: 'dj-kpi-sim' })}
      </div>

      <div class="card tight">
        <div class="row-flex between wrap">
          <div class="grow">
            <div class="fw7" style="font-size:15px">${esc(p.empresa ? p.empresa.nombre : 'Empresa')}</div>
            <div class="tiny t-muted" style="margin-top:2px">NIT: <b>${esc((p.empresa && p.empresa.nit) || 'Sin NIT')}</b> · Vencimiento ref.: <b>${deadline}</b> · Ejercicio ${esc(p.year)}</div>
          </div>
        </div>
      </div>

      ${bonusesHtml}

      <div class="card tight">
        <div class="card-title" style="font-size:15px">Casillas de la declaración</div>
        <div class="card-sub">Edita la columna <b>simulada</b> para proyectar tu declaración. La columna real se calcula con tus datos y las bonificaciones reales.</div>
        <div class="summary-list" style="margin-top:4px">
          ${rowsHtml}
        </div>
        <div class="tiny t-faint" style="margin-top:10px;line-height:1.45">Los cambios en la columna simulada no alteran tu contabilidad real. Pagos ONAT registrados en caja (${esc(p.year)}): <b>${onatCaja}</b>.</div>
      </div>

      ${escHtml}
      ${workersHtml}
    `;

    box.querySelectorAll('[data-dj-real-key]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const k = inp.dataset.djRealKey;
        if (!DJ.prefill) return;
        const mk2 = djModelKey(DJ.model);
        if (!DJ.prefill[mk2]) DJ.prefill[mk2] = {};
        DJ.prefill[mk2][k] = inp.checked;
        djRefreshOutputs();
        const realOpts = {};
        ['bonif_pronto_pago', 'bonif_electronico', 'usar_regla_80_20'].forEach((kk) => {
          if (typeof DJ.prefill[mk2][kk] === 'boolean') realOpts[kk] = DJ.prefill[mk2][kk];
        });
        api('/api/dj/real-options', {
          method: 'POST',
          body: JSON.stringify({ year: DJ.year, model: DJ.model, options: realOpts }),
        }).catch((err) => UI.toast((err && err.message) || 'No se pudo guardar la opción real.', 'error'));
      });
    });

    box.querySelectorAll('[data-dj-key]').forEach((inp) => {
      const k = inp.dataset.djKey;
      if (inp.type === 'checkbox') {
        inp.addEventListener('change', () => {
          djSet(k, inp.checked);
          djRefreshOutputs();
        });
      } else {
        inp.addEventListener('input', () => {
          const n = inp.value === '' ? 0 : Number(inp.value);
          djSet(k, isFinite(n) ? n : 0);
          djRefreshOutputs();
        });
      }
    });
    UI.icons();
  }

  async function djSaveScenario() {
    const nombre = await UI.prompt({
      title: 'Guardar escenario',
      message: 'Se guarda una copia del escenario simulado actual para compararlo después.',
      label: 'Nombre del escenario',
      value: `${DJ.model} ${DJ.year} · Escenario`,
      placeholder: 'Ej. Escenario sin gastos deducibles',
      confirmText: 'Guardar escenario', cancelText: 'Cancelar',
    });
    if (nombre == null) return;
    const name = String(nombre).trim();
    if (!name) { UI.toast('Escribe un nombre para el escenario.', 'warning'); return; }
    await api('/api/dj/scenarios', {
      method: 'POST',
      body: JSON.stringify({ nombre: name, tipo_modelo: DJ.model, anio_fiscal: DJ.year, payload: DJ.sim }),
    });
    UI.toast('Escenario guardado.');
    App.render();
  }

  async function loadScenario(id) {
    const sc = (DJ.scenarios || []).find((x) => String(x.id) === String(id));
    if (!sc) return;
    let payload = sc.payload;
    if (typeof payload === 'string') { try { payload = JSON.parse(payload); } catch (e) { payload = null; } }
    if (!payload || typeof payload !== 'object') { UI.toast('El escenario no tiene datos válidos.', 'error'); return; }
    const mk = djModelKey(DJ.model);
    DJ.sim = { ...((DJ.prefill && DJ.prefill[mk]) || {}), ...payload };
    UI.toast(`Escenario cargado: ${sc.nombre}`, 'info');
    djRenderBody();
  }

  async function delScenario(id) {
    const sc = (DJ.scenarios || []).find((x) => String(x.id) === String(id));
    const ok = await UI.confirm({
      title: 'Eliminar escenario',
      message: `¿Eliminar el escenario guardado "${sc ? sc.nombre : ''}"?`,
      confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'rose', icon: 'trash-2',
    });
    if (!ok) return;
    await api(`/api/dj/scenarios/${id}`, { method: 'DELETE' });
    UI.toast('Escenario eliminado.');
    App.render();
  }

  Object.assign(Actions, {
    'dj-model': (t) => { DJ.model = t.dataset.model || 'DJ-01'; DJ.sim = null; window.scrollTo(0, 0); App.render(); },
    'dj-year': (t) => { DJ.year = Number(t.dataset.year) || curYear(); DJ.sim = null; App.render(); },
    'dj-reset': () => {
      const mk = djModelKey(DJ.model);
      DJ.sim = { ...((DJ.prefill && DJ.prefill[mk]) || {}) };
      UI.toast('Escenario simulado restablecido al real.', 'info');
      djRenderBody();
    },
    'dj-save': () => djSaveScenario(),
    'dj-load': (t) => loadScenario(t.dataset.id),
    'dj-del': (t) => delScenario(t.dataset.id),
    'dj-print': () => { try { window.print(); } catch (e) { UI.toast('Impresión no disponible en este dispositivo.', 'warning'); } },
  });

  Screens.dj = {
    title: 'Declaración Jurada',
    period: false,
    fab: null,
    render,
  };
})();
