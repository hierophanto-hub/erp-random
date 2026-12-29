/* ERP Cuba Menta — Pantalla Caja (flujo de efectivo, NCC2, pagos ONAT) */
(function () {
  'use strict';

  const MEDIO_LBL = { EFECTIVO: 'Efectivo', BANCO_FISCAL: 'Banco fiscal' };

  function movementSearch(r) {
    const m = r.m || r;
    const medio = m.medio === 'EFECTIVO' ? 'Efectivo' : 'Banco fiscal';
    return [m.fecha, m.concepto, medio, m.tipo].join(' ').toLowerCase();
  }

  function movementCard(m, saldo) {
    const ing = m.tipo === 'INGRESO';
    const medio = m.medio === 'EFECTIVO' ? 'Efectivo' : 'Banco fiscal';
    const search = [m.fecha, m.concepto, medio, m.tipo].join(' ').toLowerCase();
    const canDel = Boolean(m.manual && m.id);
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic ${ing ? '' : 'rose'}">${ic(ing ? 'arrow-down-left' : 'arrow-up-right')}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(m.concepto || (ing ? 'Ingreso' : 'Egreso'))}</div>
          <div class="biz-meta"><span class="num">${esc(m.fecha)}</span><span class="sep">·</span><span>${medio}</span>${m.es_onat ? `<span class="sep">·</span><span class="fw6 t-amber">ONAT</span>` : ''}</div>
        </div>
        <div class="biz-end">
          <div class="biz-amount num ${ing ? 'pos' : 'neg'}">${ing ? '+' : '−'}${fmt(m.monto)}</div>
          <span class="tiny t-muted num">Saldo ${fmt(saldo)}</span>
        </div>
      </div>
      ${canDel ? `<div class="biz-foot">
        <div class="biz-tags"><span class="tiny t-faint">Movimiento manual</span></div>
        <div class="biz-actions">
          <button type="button" class="icon-action rose" data-action="cash-del" data-id="${m.id}" aria-label="Eliminar movimiento manual">${ic('trash-2')}</button>
        </div>
      </div>` : ''}
    </div>`;
  }

  function nccCard(title, icon, tone, obj) {
    const neto = Number(obj.neto || 0);
    return `<div class="card">
      <div class="row-flex between">
        <div class="row-flex">
          <span class="row-ic ${tone}">${ic(icon)}</span>
          <div><div class="card-title" style="font-size:15px">${title}</div><div class="card-sub">Actividades de ${title.toLowerCase()}</div></div>
        </div>
        ${UI.badge(neto >= 0 ? 'Flujo positivo' : 'Flujo negativo', neto >= 0 ? 'green' : 'rose', neto >= 0 ? 'trending-up' : 'trending-down')}
      </div>
      <div class="summary-list" style="margin-top:10px">
        <div class="kv"><span class="k">Entradas</span><span class="v pos num">+${fmt(obj.ingresos)}</span></div>
        <div class="kv"><span class="k">Salidas</span><span class="v neg num">−${fmt(obj.egresos)}</span></div>
        <div class="kv"><span class="k fw7" style="color:var(--text)">Neto</span><span class="v num ${neto >= 0 ? 'pos' : 'neg'}">${neto >= 0 ? '+' : '−'}${fmt(Math.abs(neto))}</span></div>
      </div>
    </div>`;
  }

  async function render(el, token) {
    const medio = state.cashflowMedio || 'ALL';
    const tab = state.cashflowTab || 'diario';
    const cf = await api(`/api/cashflow?${periodQuery()}&medio=${encodeURIComponent(medio)}`);
    if (token !== App.token) return;
    const neg = Number(cf.saldo_final) < 0;
    const libre = cf.efectivo_libre;
    const movs = cf.movimientos || [];
    const n = cf.ncc2 || { operacion: {}, inversion: {}, financiamiento: {} };

    // Saldo acumulado por movimiento (el motor devuelve los movimientos ordenados por fecha)
    let run = Number(cf.saldo_inicial || 0);
    const rows = movs.map((m) => {
      run += m.tipo === 'INGRESO' ? Number(m.monto || 0) : -Number(m.monto || 0);
      return { m, saldo: run };
    });

    const medios = [['ALL', 'Todos'], ['EFECTIVO', 'Efectivo'], ['BANCO_FISCAL', 'Banco fiscal']];

    el.innerHTML = `<div class="screen">
      <div class="hero${neg ? ' rose' : ''}">
        <div class="hero-top">
          <span class="hero-label">Saldo total en caja y banco</span>
          <span class="hero-icon">${ic('wallet')}</span>
        </div>
        <div class="hero-value num${UI.fitClass(money(cf.saldo_final), 13, 16)}">${money(cf.saldo_final)}<small>CUP</small></div>
        <div class="hero-text">${medio === 'ALL' ? 'Caja + banco antes de reserva fiscal' : (medio === 'EFECTIVO' ? 'Solo efectivo en caja' : 'Solo cuenta bancaria fiscal')} · ${esc(state.period.label)}</div>
        <div class="hero-chips">
          <div class="hero-chip">
            <div class="l">Reserva ONAT</div>
            <div class="v num">${fmtShort(cf.reserva_onat)}</div>
          </div>
          <div class="hero-chip">
            <div class="l">Efectivo libre real</div>
            <div class="v num${libre != null && libre < 0 ? ' neg' : ''}">${libre == null ? 'Ver todos' : fmtShort(libre)}</div>
          </div>
        </div>
      </div>

      ${neg ? `<div class="alert rose">${ic('alert-triangle')}<div class="alert-body"><b>Saldo negativo (${fmt(cf.saldo_final)}):</b> revisa si falta registrar un saldo inicial o si un pago se cargó al medio equivocado (Efectivo vs Banco Fiscal).</div></div>` : ''}

      <div class="kpi-grid">
        ${UI.kpi({ label: 'Saldo inicial', value: `${money(cf.saldo_inicial)}<small>CUP</small>`, sub: medio === 'ALL' ? 'Caja + banco al inicio del periodo' : `Saldo inicial · ${MEDIO_LBL[medio]}`, icon: 'landmark', tone: 'neutral', span: true })}
        ${UI.kpi({ label: 'Ingresos totales', value: `${money(cf.ingresos_totales)}<small>CUP</small>`, sub: 'Entradas efectivas del periodo', icon: 'arrow-down-left', tone: 'green' })}
        ${UI.kpi({ label: 'Egresos totales', value: `${money(cf.egresos_totales)}<small>CUP</small>`, sub: 'Salidas efectivas del periodo', icon: 'arrow-up-right', tone: 'rose' })}
      </div>

      <div class="toolbar-row">
        <button type="button" class="btn btn-neutral btn-sm" data-action="pay-onat">${ic('landmark')} Pago ONAT</button>
        <button type="button" class="btn btn-neutral btn-sm" data-action="new-cash">${ic('plus')} Movimiento manual</button>
      </div>

      <div class="segmented">
        <button type="button" class="${tab === 'diario' ? 'active' : ''}" data-action="cash-tab" data-tab="diario">${ic('list')} Control de caja</button>
        <button type="button" class="${tab === 'ncc2' ? 'active' : ''}" data-action="cash-tab" data-tab="ncc2">${ic('git-branch')} Flujo NCC 2</button>
      </div>

      ${tab === 'diario' ? `
        <div class="toolbar">
          <div class="chips noscroll">
            ${medios.map(([k, lbl]) => `<button type="button" class="chip${medio === k ? ' active' : ''}" data-action="cash-medio" data-medio="${k}">${lbl}</button>`).join('')}
          </div>
          ${UI.searchBox('Buscar concepto, fecha, medio…')}
        </div>

        ${rows.length ? `
          <div class="list-head">
            <div class="list-title">${ic('list')} Movimientos <span class="count-badge" data-search-count>${rows.length}</span></div>
          </div>
          ${UI.pagedList('cash-list', { items: rows, render: (r) => movementCard(r.m, r.saldo), search: movementSearch })}
          ${UI.searchEmpty('No hay movimientos que coincidan con la búsqueda.')}
          <div class="card tight">
            <div class="summary-list">
              <div class="kv"><span class="k">Total ingresos</span><span class="v pos num">+${fmt(cf.ingresos_totales)}</span></div>
              <div class="kv"><span class="k">Total egresos</span><span class="v neg num">−${fmt(cf.egresos_totales)}</span></div>
              <div class="kv"><span class="k fw7" style="color:var(--text)">Saldo final</span><span class="v num ${neg ? 'neg' : 'pos'}">${fmt(cf.saldo_final)}</span></div>
            </div>
          </div>
        ` : UI.empty({
          icon: 'wallet',
          title: 'Sin movimientos en el periodo',
          text: 'Las ventas cobradas, compras pagadas, gastos y movimientos manuales aparecen aquí. Prueba con otro periodo o medio de pago.',
          action: `<button type="button" class="btn btn-soft btn-sm" data-action="new-cash">${ic('plus')} Movimiento manual</button>`,
        })}
      ` : `
        ${nccCard('Operación', 'refresh-cw', '', n.operacion || {})}
        ${nccCard('Inversión', 'trending-up', 'blue', n.inversion || {})}
        ${nccCard('Financiamiento', 'landmark', 'violet', n.financiamiento || {})}
        <div class="info-note">${ic('info')} El flujo <b>NCC 2</b> agrupa los movimientos del periodo por actividades de operación, inversión y financiamiento. Los movimientos manuales permiten clasificar la actividad.</div>
      `}
    </div>`;
  }

  /* ---------- Movimiento manual ---------- */
  function openManualForm() {
    const body = `<form id="cash-form" data-form="cash" class="sheet-stack-body" novalidate>
      <div class="form-grid">
        <div class="field">
          <label for="cm-f">Fecha</label>
          <input class="input" id="cm-f" name="fecha" type="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="cm-t">Tipo</label>
          <select class="select" id="cm-t" name="tipo"><option value="INGRESO">Ingreso</option><option value="EGRESO">Egreso</option></select>
        </div>
        <div class="field span2">
          <label for="cm-c">Concepto</label>
          <input class="input" id="cm-c" name="concepto" placeholder="Ej. Aporte de capital, retiro, ajuste de caja…" autocomplete="off" />
        </div>
        <div class="field">
          <label for="cm-a">Actividad NCC 2</label>
          <select class="select" id="cm-a" name="actividad_ncc2">
            <option value="OPERACION">Operación</option>
            <option value="INVERSION">Inversión</option>
            <option value="FINANCIAMIENTO">Financiamiento</option>
          </select>
        </div>
        <div class="field">
          <label for="cm-m">Medio</label>
          <select class="select" id="cm-m" name="medio">
            <option value="EFECTIVO">Efectivo en caja</option>
            <option value="BANCO_FISCAL">Banco fiscal</option>
          </select>
        </div>
        <div class="field span2">
          <label for="cm-v">Monto</label>
          <div class="input-row"><input id="cm-v" name="monto" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00" /><span class="suffix">CUP</span></div>
        </div>
      </div>
      <div class="form-note">${ic('info')} Los movimientos manuales no afectan ventas ni gastos: solo entran o salen de caja/banco según el medio elegido.</div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="cash-form" class="btn btn-primary">${ic('check')} Guardar movimiento</button>`;
    UI.sheet({ title: 'Movimiento manual de caja', sub: 'Entradas o salidas que no vienen de ventas, compras o gastos', body, footer });
  }

  async function saveManual(form) {
    const el = (n) => form.elements[n];
    const body = {
      fecha: el('fecha').value,
      tipo: el('tipo').value,
      concepto: el('concepto').value.trim(),
      actividad_ncc2: el('actividad_ncc2').value,
      medio: el('medio').value,
      monto: Number(el('monto').value),
    };
    if (!body.fecha) throw new Error('La fecha es obligatoria.');
    if (!body.concepto) throw new Error('Indica el concepto del movimiento.');
    if (!(body.monto > 0)) throw new Error('El monto debe ser mayor que 0.');
    await api('/api/cashflow/manual', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast('Movimiento guardado.');
    refresh();
  }

  async function removeManual(id) {
    const ok = await UI.confirm({
      title: 'Eliminar movimiento manual',
      message: '¿Eliminar este movimiento manual de caja? El saldo se recalculará.',
      confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'rose', icon: 'trash-2',
    });
    if (!ok) return;
    await api(`/api/cashflow/manual/${id}`, { method: 'DELETE' });
    UI.toast('Movimiento eliminado.');
    refresh();
  }

  /* ---------- Pago ONAT ---------- */
  async function payOnat() {
    const raw = await UI.prompt({
      title: 'Pago a la ONAT',
      message: 'Registra el importe pagado a la ONAT. Se descuenta de la reserva pendiente y del medio que elijas.',
      label: 'Importe pagado',
      type: 'number', min: 0.01, step: '0.01', inputmode: 'decimal',
      placeholder: '0.00', suffix: 'CUP', confirmText: 'Continuar', cancelText: 'Cancelar',
    });
    if (raw == null) return;
    const monto = Number(raw);
    if (!(monto > 0)) return;
    const medio = await UI.choose({
      title: 'Medio de pago ONAT',
      sub: `Importe: ${fmt(monto)}`,
      options: [
        { label: 'Banco fiscal', desc: 'Transferencia o cheque desde la cuenta fiscal', value: 'BANCO_FISCAL', icon: 'landmark', tone: 'blue' },
        { label: 'Efectivo en caja', desc: 'Salida en efectivo de caja', value: 'EFECTIVO', icon: 'banknote', tone: 'green' },
      ],
    });
    if (!medio) return;
    await api('/api/cashflow/onat', { method: 'POST', body: JSON.stringify({ fecha: todayStr(), monto, medio }) });
    UI.toast('Pago ONAT registrado.');
    refresh();
  }

  Object.assign(Actions, {
    'cash-tab': (t) => { state.cashflowTab = t.dataset.tab === 'ncc2' ? 'ncc2' : 'diario'; App.render(); },
    'cash-medio': (t) => { state.cashflowMedio = t.dataset.medio || 'ALL'; refresh(); },
    'new-cash': () => openManualForm(),
    'cash-del': (t) => removeManual(t.dataset.id),
    'pay-onat': () => payOnat(),
    'submit:cash': (form) => saveManual(form),
  });

  Screens.cashflow = {
    title: 'Caja',
    period: true,
    fab: { label: 'Movimiento', icon: 'plus', action: 'new-cash' },
    render,
    openManualForm,
    payOnat,
  };
})();
