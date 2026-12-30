/* ERP Cuba Menta — Pantalla Nómina (pagos y trabajadores) */
(function () {
  'use strict';

  const PAY = { tab: 'payments', workers: [], payments: [], tipoEntidad: 'MIPYME', limiteTcp: null };
  window.PAY = PAY;

  function payCalcPreview(bruto, tipoEntidad, periodicidad, year) {
    const b = Math.max(0, Number(bruto) || 0);
    const yr = Number(year || (state.config && state.config.anio_fiscal) || 2026);
    const factor = { Diario: 24, Semanal: 4.3333, Quincenal: 2, Mensual: 1 }[periodicidad] || 1;
    const equiv = b * factor;
    const ex = yr >= 2027 ? 6900 : 3260;
    let retMes = 0;
    if (equiv > ex) retMes += (Math.min(equiv, 9510) - ex) * 0.03;
    if (equiv > 9510) retMes += (Math.min(equiv, 15000) - 9510) * 0.05;
    if (equiv > 15000) retMes += (Math.min(equiv, 25000) - 15000) * 0.075;
    if (equiv > 25000) retMes += (equiv - 25000) * 0.10;
    let cessMes = 0;
    if (tipoEntidad === 'MIPYME' || tipoEntidad === 'CNA') {
      if (equiv > 0) cessMes += Math.min(equiv, 15000) * 0.05;
      if (equiv > 15000) cessMes += (equiv - 15000) * 0.10;
    }
    const ret = Number((retMes / factor).toFixed(2));
    const cess = Number((cessMes / factor).toFixed(2));
    const ft = Number((b * 0.05).toFixed(2));
    const ss = (tipoEntidad === 'MIPYME' || tipoEntidad === 'CNA') ? Number((b * 0.14).toFixed(2)) : 0;
    const vac = Number((b / 11).toFixed(2));
    return { bruto: b, ret, cess, ft, ss, vac, neto: Number((b - ret - cess).toFixed(2)), costoEmp: Number((b + ft + ss).toFixed(2)) };
  }

  function workerSearch(w) {
    return [w.nombre, w.ci_nit, w.municipio, w.cargo, w.periodicidad].join(' ').toLowerCase();
  }

  function workerCard(w, yr) {
    const search = workerSearch(w);
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic avatar green">${ic('user-round')}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(w.nombre)}</div>
          <div class="biz-meta"><span>${esc(w.cargo || 'Sin cargo')}</span><span class="sep">·</span><span>${esc(w.municipio || 'Sin municipio')}</span></div>
          <div class="biz-meta"><span class="mono">CI ${esc(w.ci_nit || '—')}</span><span class="sep">·</span><span>${esc(w.periodicidad || 'Mensual')}</span></div>
        </div>
        <div class="biz-end">
          <div class="biz-amount num">${fmt(w.salario_base)}</div>
          <span class="tiny t-faint">Salario base</span>
        </div>
      </div>
      <div class="biz-foot">
        <div class="biz-tags">
          <span class="tiny t-muted">Pagado en ${yr}: <b class="num t-green">${fmt(w.salario_anual || 0)}</b></span>
        </div>
        <div class="biz-actions">
          <button type="button" class="icon-action blue" data-action="worker-edit" data-id="${w.id}" aria-label="Editar ${esc(w.nombre)}">${ic('pencil')}</button>
          <button type="button" class="icon-action rose" data-action="worker-del" data-id="${w.id}" aria-label="Desactivar ${esc(w.nombre)}">${ic('trash-2')}</button>
        </div>
      </div>
    </div>`;
  }

  function paymentSearch(p) {
    const medio = p.medio_pago === 'EFECTIVO' ? 'EFECTIVO' : 'BANCO_FISCAL';
    return [p.fecha_pago, p.trabajador_nombre, p.periodo, medio].join(' ').toLowerCase();
  }

  function paymentCard(p) {
    const medio = p.medio_pago === 'EFECTIVO' ? 'EFECTIVO' : 'BANCO_FISCAL';
    const search = paymentSearch(p);
    const onat = Number(p.fuerza_trabajo || 0) + Number(p.seg_social || 0);
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic">${ic('banknote')}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(p.trabajador_nombre || '—')}</div>
          <div class="biz-meta"><span class="num">${esc(p.fecha_pago || '')}</span><span class="sep">·</span><span>Periodo ${esc(p.periodo || '—')}</span>${p.cargo ? `<span class="sep">·</span><span>${esc(p.cargo)}</span>` : ''}</div>
        </div>
        <div class="biz-end">
          <div class="biz-amount pos num">${fmt(p.salario_neto)}</div>
          ${UI.badge(medio === 'EFECTIVO' ? 'Efectivo' : 'Banco fiscal', medio === 'EFECTIVO' ? 'green' : 'blue', 'credit-card')}
        </div>
      </div>
      <div class="mini-grid">
        <div class="mini"><div class="l">Salario bruto</div><div class="v num">${fmt(p.salario_bruto)}</div></div>
        <div class="mini"><div class="l">Retención IP (trabajador)</div><div class="v num t-amber">${fmt(p.retencion_ip)}</div></div>
        <div class="mini"><div class="l">Contrib. especial SS (trabajador)</div><div class="v num t-amber">${fmt(p.contrib_esp_ss || 0)}</div></div>
        <div class="mini"><div class="l">Aportes ONAT (FT 5% + SS)</div><div class="v num t-rose">${fmt(onat)}</div></div>
        <div class="mini"><div class="l">Costo total empleador</div><div class="v num">${fmt(p.costo_total_empleador)}</div></div>
      </div>
      <div class="biz-foot">
        <div class="biz-tags">
          <span class="tiny t-muted">Prov. vacaciones <b class="num">${fmt(p.prov_vacaciones)}</b></span>
        </div>
        <div class="biz-actions">
          <button type="button" class="icon-action rose" data-action="payment-del" data-id="${p.id}" aria-label="Eliminar pago de nómina">${ic('trash-2')}</button>
        </div>
      </div>
    </div>`;
  }

  async function render(el, token) {
    const yr = Number(String(state.period.end || '').slice(0, 4)) || curYear();
    const [wData, pData] = await Promise.all([
      api(`/api/payroll/workers?year=${yr}`),
      api(`/api/payroll/payments?${periodQuery()}`),
    ]);
    if (token !== App.token) return;
    PAY.workers = wData.workers || [];
    PAY.payments = pData.payments || [];
    PAY.tipoEntidad = wData.tipo_entidad || 'MIPYME';
    PAY.limiteTcp = wData.limite_tcp;
    const r = pData.resumen || {};
    const tab = PAY.tab;
    const seguroPct = (PAY.tipoEntidad === 'MIPYME' || PAY.tipoEntidad === 'CNA') ? '14%' : '0% TCP';

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Trabajadores activos', value: `${PAY.workers.length}${PAY.limiteTcp ? ' / ' + PAY.limiteTcp : ''}`, sub: PAY.limiteTcp ? 'Límite legal TCP: máx. 3' : `Régimen ${PAY.tipoEntidad}`, icon: 'users', tone: 'blue' })}
        ${UI.kpi({ label: 'Nómina bruta del periodo', value: `${money(r.salario_bruto || 0)}<small>CUP</small>`, sub: `${PAY.payments.length} pagos registrados`, icon: 'banknote', tone: 'green' })}
        ${UI.kpi({ label: 'Retención IP (trabajador)', value: `${money(r.retencion_ip || 0)}<small>CUP</small>`, sub: 'Escala progresiva 2026/2027', icon: 'scissors', tone: 'amber' })}
        ${UI.kpi({ label: 'ONAT nómina total', value: `${money(r.onat_nomina || 0)}<small>CUP</small>`, sub: `FT 5%: ${fmtShort(r.fuerza_trabajo || 0)} · SS ${seguroPct}: ${fmtShort(r.seg_social || 0)}`, icon: 'landmark', tone: 'rose' })}
      </div>

      <div class="info-note">${ic('info')} Referencia 2026: salario mínimo <b>3.210 CUP/mes</b> · provisión de vacaciones <b>9,09%</b> (acumulada en el periodo: <b>${fmt(r.prov_vacaciones || 0)}</b>) · costo total empleador: <b>${fmt(r.costo_total_empleador || 0)}</b>. Cada pago crea automáticamente el gasto deducible en <b>Gastos → Nómina</b>.</div>

      <div class="segmented">
        <button type="button" class="${tab === 'payments' ? 'active' : ''}" data-action="pay-tab" data-tab="payments">${ic('receipt')} Pagos (${PAY.payments.length})</button>
        <button type="button" class="${tab === 'workers' ? 'active' : ''}" data-action="pay-tab" data-tab="workers">${ic('users')} Trabajadores (${PAY.workers.length})</button>
      </div>

      <div class="toolbar-row">
        <button type="button" class="btn btn-neutral btn-sm" data-action="new-worker">${ic('user-plus')} Trabajador</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="new-payroll-pay">${ic('plus')} Registrar pago</button>
      </div>

      ${tab === 'workers' ? `
        ${PAY.workers.length ? `
          <div class="toolbar">${UI.searchBox('Buscar nombre, cargo, municipio…')}</div>
          <div class="list-head">
            <div class="list-title">${ic('users')} Plantilla <span class="count-badge" data-search-count>${PAY.workers.length}</span></div>
          </div>
          ${UI.pagedList('workers-list', { items: PAY.workers, render: (w) => workerCard(w, yr), search: workerSearch })}
          ${UI.searchEmpty('No hay trabajadores que coincidan con la búsqueda.')}
          <div class="info-note">${ic('info')} La plantilla alimenta la <b>DJ-08 (filas 69–86)</b> y el cálculo de nómina. En régimen TCP el máximo legal es de 3 trabajadores contratados.</div>
        ` : UI.empty({
          icon: 'users',
          title: 'Sin trabajadores en la plantilla',
          text: 'Agrega a tus trabajadores para registrar pagos de nómina y calcular retenciones y aportes.',
          action: `<button type="button" class="btn btn-soft btn-sm" data-action="new-worker">${ic('user-plus')} Agregar trabajador</button>`,
        })}
      ` : `
        ${PAY.payments.length ? `
          <div class="toolbar">${UI.searchBox('Buscar trabajador, periodo o fecha…')}</div>
          <div class="list-head">
            <div class="list-title">${ic('receipt')} Pagos del periodo <span class="count-badge" data-search-count>${PAY.payments.length}</span></div>
          </div>
          ${UI.pagedList('payments-list', { items: PAY.payments, render: paymentCard, search: paymentSearch })}
          ${UI.searchEmpty('No hay pagos que coincidan con la búsqueda.')}
        ` : UI.empty({
          icon: 'banknote',
          title: 'Sin pagos de nómina en el periodo',
          text: PAY.workers.length
            ? 'Registra el pago de un trabajador; se calcularán retenciones, aportes y el gasto vinculado.'
            : 'Primero agrega al menos un trabajador a la plantilla.',
          action: PAY.workers.length
            ? `<button type="button" class="btn btn-soft btn-sm" data-action="new-payroll-pay">${ic('plus')} Registrar pago</button>`
            : `<button type="button" class="btn btn-soft btn-sm" data-action="new-worker">${ic('user-plus')} Agregar trabajador</button>`,
        })}
      `}
    </div>`;
  }

  /* ---------- Trabajadores ---------- */
  function openWorkerForm(id) {
    const w = id ? (PAY.workers || []).find((x) => Number(x.id) === Number(id)) : null;
    const d = w || { nombre: '', ci_nit: '', municipio: '', cargo: '', salario_base: 5000, periodicidad: 'Mensual', medio_pago: 'EFECTIVO', fecha_alta: todayStr() };
    const body = `<form id="worker-form" data-form="worker" class="sheet-stack-body" novalidate>
      <input type="hidden" name="id" value="${w ? w.id : ''}" />
      <div class="field">
        <label for="wf-nom">Nombre completo</label>
        <input class="input" id="wf-nom" name="nombre" value="${esc(d.nombre)}" autocomplete="off" />
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="wf-nit">CI / NIT <span class="t-faint">(DJ-08)</span></label>
          <input class="input mono" id="wf-nit" name="ci_nit" value="${esc(d.ci_nit || '')}" inputmode="numeric" autocomplete="off" />
        </div>
        <div class="field">
          <label for="wf-mun">Municipio de residencia</label>
          <input class="input" id="wf-mun" name="municipio" value="${esc(d.municipio || '')}" autocomplete="off" />
        </div>
        <div class="field">
          <label for="wf-car">Cargo</label>
          <input class="input" id="wf-car" name="cargo" value="${esc(d.cargo || '')}" autocomplete="off" />
        </div>
        <div class="field">
          <label for="wf-sal">Salario base</label>
          <div class="input-row"><input id="wf-sal" name="salario_base" type="number" inputmode="decimal" min="0" step="10" value="${Number(d.salario_base || 0)}" /><span class="suffix">CUP</span></div>
        </div>
        <div class="field">
          <label for="wf-per">Periodicidad</label>
          <select class="select" id="wf-per" name="periodicidad">${['Diario', 'Semanal', 'Quincenal', 'Mensual'].map((p) => `<option ${d.periodicidad === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="wf-med">Medio de pago</label>
          <select class="select" id="wf-med" name="medio_pago">
            <option value="EFECTIVO" ${d.medio_pago === 'EFECTIVO' ? 'selected' : ''}>Efectivo</option>
            <option value="BANCO_FISCAL" ${d.medio_pago === 'BANCO_FISCAL' ? 'selected' : ''}>Banco fiscal</option>
          </select>
        </div>
        <div class="field span2">
          <label for="wf-fa">Fecha de alta</label>
          <input class="input" id="wf-fa" name="fecha_alta" type="date" value="${esc(d.fecha_alta || todayStr())}" />
        </div>
      </div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="worker-form" class="btn btn-primary">${ic('check')} ${w ? 'Guardar cambios' : 'Agregar trabajador'}</button>`;
    UI.sheet({ title: w ? 'Editar trabajador' : 'Nuevo trabajador', sub: 'Datos para nómina y DJ-08', body, footer });
  }

  async function saveWorker(form) {
    const el = (n) => form.elements[n];
    const id = el('id').value;
    const body = {
      nombre: el('nombre').value.trim(),
      ci_nit: el('ci_nit').value.trim(),
      municipio: el('municipio').value.trim(),
      cargo: el('cargo').value.trim(),
      salario_base: Number(el('salario_base').value) || 0,
      periodicidad: el('periodicidad').value,
      medio_pago: el('medio_pago').value,
      fecha_alta: el('fecha_alta').value || todayStr(),
    };
    if (!body.nombre) throw new Error('El nombre del trabajador es obligatorio.');
    await api(id ? `/api/payroll/workers/${id}` : '/api/payroll/workers', { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast(id ? 'Trabajador actualizado.' : 'Trabajador agregado.');
    refresh();
  }

  async function removeWorker(id) {
    const ok = await UI.confirm({
      title: 'Desactivar trabajador',
      message: '¿Desactivar este trabajador? Los pagos ya registrados se conservan.',
      confirmText: 'Desactivar', cancelText: 'Cancelar', tone: 'rose', icon: 'user-x',
    });
    if (!ok) return;
    await api(`/api/payroll/workers/${id}`, { method: 'DELETE' });
    UI.toast('Trabajador desactivado.');
    refresh();
  }

  /* ---------- Pago de nómina ---------- */
  function openPayForm() {
    if (!PAY.workers.length) {
      UI.toast('Primero agrega al menos un trabajador.', 'warning');
      openWorkerForm(null);
      return;
    }
    const w0 = PAY.workers[0];
    const body = `<form id="payroll-form" data-form="payroll" class="sheet-stack-body" novalidate>
      <div class="field">
        <label for="pf-wid">Trabajador</label>
        <select class="select" id="pf-wid" name="trabajador_id">
          ${PAY.workers.map((w) => `<option value="${w.id}">${esc(w.nombre)} · ${fmt(w.salario_base)}</option>`).join('')}
        </select>
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="pf-fecha">Fecha de pago</label>
          <input class="input" id="pf-fecha" name="fecha_pago" type="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="pf-periodo">Periodo <span class="t-faint">(ej. 2026-12)</span></label>
          <input class="input" id="pf-periodo" name="periodo" value="${todayStr().slice(0, 7)}" autocomplete="off" />
        </div>
        <div class="field">
          <label for="pf-bruto">Salario bruto</label>
          <div class="input-row"><input id="pf-bruto" name="salario_bruto" type="number" inputmode="decimal" min="0" step="10" value="${Number(w0.salario_base || 0)}" /><span class="suffix">CUP</span></div>
        </div>
        <div class="field">
          <label for="pf-per">Periodicidad</label>
          <select class="select" id="pf-per" name="periodicidad">${['Diario', 'Semanal', 'Quincenal', 'Mensual'].map((p) => `<option ${w0.periodicidad === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        </div>
        <div class="field span2">
          <label for="pf-med">Medio de pago</label>
          <select class="select" id="pf-med" name="medio_pago">
            <option value="EFECTIVO" ${w0.medio_pago === 'EFECTIVO' ? 'selected' : ''}>Efectivo (caja)</option>
            <option value="BANCO_FISCAL" ${w0.medio_pago === 'BANCO_FISCAL' ? 'selected' : ''}>Banco fiscal</option>
          </select>
        </div>
      </div>
      <div class="preview-box" id="pf-preview"></div>
      <div class="form-note">${ic('info')} Al registrar el pago se crea el gasto deducible <b>Nómina</b> y el egreso en caja o banco según el medio elegido.</div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="payroll-form" class="btn btn-primary">${ic('check')} Registrar pago</button>`;
    const s = UI.sheet({ title: 'Registrar pago de nómina', sub: 'Cálculo automático de retenciones y aportes', body, footer });
    const $ = (n) => s.el.querySelector('#' + n);
    const wid = $('pf-wid'), bruto = $('pf-bruto'), per = $('pf-per'), med = $('pf-med'), prev = $('pf-preview'), fecha = $('pf-fecha');
    const sync = () => {
      const b = Number(bruto.value) || 0;
      const year = Number(String($('pf-fecha').value || '').slice(0, 4)) || (state.config && state.config.anio_fiscal) || curYear();
      const c = payCalcPreview(b, PAY.tipoEntidad, per.value, year);
      const ssLbl = (PAY.tipoEntidad === 'MIPYME' || PAY.tipoEntidad === 'CNA') ? 'Seguridad social (14%)' : 'Seguridad social (0% TCP)';
      prev.innerHTML = `
        <div class="preview-row"><span class="k">Retención IP del trabajador</span><span class="v num t-amber">-${fmt(c.ret)}</span></div>
        <div class="preview-row"><span class="k">Contribución especial SS (trabajador)</span><span class="v num t-amber">-${fmt(c.cess)}</span></div>
        <div class="preview-row"><span class="k">Neto a entregar</span><span class="v num t-green">${fmt(c.neto)}</span></div>
        <div class="preview-row"><span class="k">Fuerza de trabajo (5%)</span><span class="v num">${fmt(c.ft)}</span></div>
        <div class="preview-row"><span class="k">${ssLbl}</span><span class="v num">${fmt(c.ss)}</span></div>
        <div class="preview-row"><span class="k">Provisión de vacaciones (9,09%)</span><span class="v num">${fmt(c.vac)}</span></div>
        <div class="preview-row total"><span class="k">Costo total empleador</span><span class="v num">${fmt(c.costoEmp)}</span></div>`;
    };
    wid.addEventListener('change', () => {
      const w = PAY.workers.find((x) => String(x.id) === String(wid.value));
      if (w) { bruto.value = Number(w.salario_base || 0); per.value = w.periodicidad || 'Mensual'; med.value = w.medio_pago || 'EFECTIVO'; }
      sync();
    });
    bruto.addEventListener('input', sync);
    per.addEventListener('change', sync);
    if (fecha) fecha.addEventListener('change', sync);
    sync();
  }

  async function savePayment(form) {
    const el = (n) => form.elements[n];
    const body = {
      trabajador_id: Number(el('trabajador_id').value),
      fecha_pago: el('fecha_pago').value,
      periodo: el('periodo').value.trim(),
      salario_bruto: Number(el('salario_bruto').value) || 0,
      periodicidad: el('periodicidad').value,
      medio_pago: el('medio_pago').value,
    };
    if (!body.fecha_pago) throw new Error('La fecha de pago es obligatoria.');
    if (!(body.salario_bruto > 0)) throw new Error('El salario bruto debe ser mayor que 0.');
    await api('/api/payroll/payments', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast('Pago de nómina registrado y vinculado a Gastos.');
    refresh();
  }

  async function removePayment(id) {
    const ok = await UI.confirm({
      title: 'Eliminar pago de nómina',
      message: '¿Eliminar este pago de nómina y su gasto vinculado?',
      confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'rose', icon: 'trash-2',
    });
    if (!ok) return;
    await api(`/api/payroll/payments/${id}`, { method: 'DELETE' });
    UI.toast('Pago de nómina eliminado.');
    refresh();
  }

  Object.assign(Actions, {
    'pay-tab': (t) => { PAY.tab = t.dataset.tab === 'workers' ? 'workers' : 'payments'; App.render(); },
    'new-worker': () => openWorkerForm(null),
    'worker-edit': (t) => openWorkerForm(t.dataset.id),
    'worker-del': (t) => removeWorker(t.dataset.id),
    'new-payroll-pay': () => openPayForm(),
    'payment-del': (t) => removePayment(t.dataset.id),
    'submit:worker': (form) => saveWorker(form),
    'submit:payroll': (form) => savePayment(form),
  });

  Screens.payroll = {
    title: 'Nómina',
    period: true,
    fab: { label: 'Registrar pago', icon: 'plus', action: 'new-payroll-pay' },
    render,
    openWorkerForm,
    openPayForm,
  };
})();
