/* ERP Cuba Menta — Pantalla Gastos */
(function () {
  'use strict';

  function expenseSearch(e) {
    return [e.fecha, e.categoria, e.descripcion, e.tipo, e.medio_pago].join(' ').toLowerCase();
  }

  function expenseCard(e) {
    const fijo = e.tipo === 'Fijo';
    const doc = Boolean(e.documentado);
    const medio = e.medio_pago || 'EFECTIVO';
    const search = expenseSearch(e);
    return `<div class="biz" data-search-item data-search="${esc(search)}">
      <div class="biz-top">
        <div class="row-ic ${fijo ? 'violet' : 'amber'}">${ic(fijo ? 'building-2' : 'receipt')}</div>
        <div class="biz-main">
          <div class="biz-title">${esc(e.categoria || 'Gasto')}</div>
          <div class="biz-meta"><span class="num">${esc(e.fecha)}</span>${e.descripcion ? `<span class="sep">·</span><span>${esc(e.descripcion)}</span>` : ''}</div>
        </div>
        <div class="biz-end">
          <div class="biz-amount neg num">-${fmt(e.monto)}</div>
          ${UI.badge(e.tipo || 'Variable', fijo ? 'violet' : 'amber', fijo ? 'building-2' : 'receipt')}
        </div>
      </div>
      <div class="biz-foot">
        <div class="biz-tags">
          ${UI.badge(medio === 'EFECTIVO' ? 'Efectivo' : 'Banco fiscal', medio === 'EFECTIVO' ? 'green' : 'blue', 'credit-card')}
          ${doc
            ? UI.badge('Documentado', 'green', 'file-check')
            : UI.badge('Sin comprobante', 'amber', 'file-warning')}
          ${(e.deducible === 0 || e.deducible === false) ? UI.badge('No deducible', 'rose', 'file-x') : ''}
        </div>
        <div class="biz-actions">
          <button type="button" class="icon-action rose" data-action="expense-del" data-id="${e.id}" aria-label="Eliminar gasto">${ic('trash-2')}</button>
        </div>
      </div>
    </div>`;
  }

  async function render(el, token) {
    const tab = state.expenseTab || 'ALL';
    const data = await api(`/api/expenses?${periodQuery()}&tipo=${encodeURIComponent(tab)}`);
    if (token !== App.token) return;
    const s = data.summary || {};
    const items = data.items || [];
    const umbral = Number((state.config && state.config.umbral_doc_gastos) || 80);
    const docOk = Number(s.doc_pct) >= umbral;
    const tabs = [['ALL', 'Todos'], ['Fijo', 'Fijos'], ['Variable', 'Variables']];

    el.innerHTML = `<div class="screen">
      <div class="kpi-grid">
        ${UI.kpi({ label: 'Total gastos del periodo', value: `${money(s.total)}<small>CUP</small>`, sub: `${items.length} registros mostrados`, icon: 'receipt', tone: 'blue', span: true })}
        ${UI.kpi({ label: 'Gastos fijos', value: `${money(s.fijos)}<small>CUP</small>`, sub: 'Renta, electricidad, nómina…', icon: 'building-2', tone: 'violet' })}
        ${UI.kpi({ label: 'Gastos variables', value: `${money(s.variables)}<small>CUP</small>`, sub: 'Acarreo, combustible, empaque…', icon: 'receipt', tone: 'amber' })}
      </div>

      <div class="card tight">
        <div class="row-flex between">
          <div>
            <div class="tiny fw7">Gastos documentados</div>
            <div class="tiny t-muted" style="margin-top:2px">Mínimo legal: ${umbral}% ${docOk ? '· Cumples' : '· Por debajo del mínimo'}</div>
          </div>
          <b class="num ${docOk ? 't-green' : 't-amber'}" style="font-size:18px">${Number(s.doc_pct || 0).toFixed(1)}%</b>
        </div>
        <div style="margin:10px 0 6px">${UI.progress(s.doc_pct, docOk ? '' : 'amber')}</div>
        <div class="tiny t-faint">Porcentaje del monto total con comprobante fiscal. Los gastos sin respaldo pueden no ser deducibles ante la ONAT.</div>
      </div>

      <div class="toolbar">
        <div class="chips noscroll">
          ${tabs.map(([k, lbl]) => `<button type="button" class="chip${tab === k ? ' active' : ''}" data-action="expense-filter" data-filter="${k}">${lbl}</button>`).join('')}
        </div>
        ${UI.searchBox('Buscar categoría, descripción…')}
      </div>

      ${items.length ? `
        <div class="list-head">
          <div class="list-title">${ic('receipt')} Movimientos <span class="count-badge" data-search-count>${items.length}</span></div>
        </div>
        ${UI.pagedList('expenses-list', { items, render: expenseCard, search: expenseSearch })}
        ${UI.searchEmpty('No hay gastos que coincidan con la búsqueda.')}
      ` : UI.empty({
        icon: 'receipt',
        title: 'Sin gastos en el periodo',
        text: tab === 'ALL' ? 'Registra tus gastos fijos y variables para calcular la utilidad real y la reserva ONAT.' : 'No hay gastos de ese tipo en el periodo seleccionado. Cambia el filtro o el periodo.',
        action: `<button type="button" class="btn btn-soft btn-sm" data-action="new-expense">${ic('plus')} Nuevo gasto</button>`,
      })}
    </div>`;
  }

  function openForm() {
    const body = `<form id="expense-form" data-form="expense" class="sheet-stack-body" novalidate>
      <div class="form-grid">
        <div class="field">
          <label for="ef-fecha">Fecha</label>
          <input class="input" id="ef-fecha" name="fecha" type="date" value="${todayStr()}" />
        </div>
        <div class="field">
          <label for="ef-tipo">Tipo</label>
          <select class="select" id="ef-tipo" name="tipo"><option>Fijo</option><option>Variable</option></select>
        </div>
        <div class="field span2">
          <label for="ef-cat">Categoría</label>
          <input class="input" id="ef-cat" name="categoria" placeholder="Renta, Electricidad, Transporte…" list="ef-cat-list" autocomplete="off" />
          <datalist id="ef-cat-list">
            <option>Renta</option><option>Electricidad</option><option>Agua</option><option>Teléfono / Internet</option><option>Nómina</option><option>Transporte</option><option>Combustible</option><option>Empaque</option><option>Mantenimiento</option><option>Publicidad</option><option>Otros</option>
          </datalist>
        </div>
        <div class="field">
          <label for="ef-mon">Monto</label>
          <div class="input-row"><input id="ef-mon" name="monto" type="number" inputmode="decimal" min="0" step="0.01" value="" placeholder="0.00" /><span class="suffix">CUP</span></div>
        </div>
        <div class="field">
          <label for="ef-med">Medio de pago</label>
          <select class="select" id="ef-med" name="medio_pago">
            <option value="EFECTIVO">Efectivo en caja</option>
            <option value="BANCO_FISCAL">Cuenta bancaria fiscal</option>
          </select>
        </div>
        <div class="field span2">
          <label for="ef-desc">Descripción <span class="t-faint">(opcional)</span></label>
          <input class="input" id="ef-desc" name="descripcion" placeholder="Detalle del gasto" autocomplete="off" />
        </div>
      </div>
      <label class="switch-row">
        <span class="switch-text"><span class="t">Documentado</span><span class="d">Tiene comprobante o factura fiscal</span></span>
        <span class="switch"><input id="ef-doc" name="documentado" type="checkbox" checked /><span class="track"></span></span>
      </label>
      <label class="switch-row">
        <span class="switch-text"><span class="t">Deducible</span><span class="d">Se descuenta de la base del impuesto sobre utilidades</span></span>
        <span class="switch"><input id="ef-ded" name="deducible" type="checkbox" checked /><span class="track"></span></span>
      </label>
      <div class="form-note">${ic('info')} Los gastos fijos y variables alimentan el punto de equilibrio, el estado de resultados y el cálculo de la reserva ONAT.</div>
    </form>`;
    const footer = `
      <button type="button" class="btn btn-neutral" data-action="cancel-sheet">Cancelar</button>
      <button type="submit" form="expense-form" class="btn btn-primary">${ic('check')} Guardar gasto</button>`;
    UI.sheet({ title: 'Registrar gasto', sub: 'Se refleja en Resultados, Caja y la reserva ONAT', body, footer });
  }

  async function save(form) {
    const el = (n) => form.elements[n];
    const body = {
      fecha: el('fecha').value,
      tipo: el('tipo').value,
      categoria: el('categoria').value.trim(),
      monto: Number(el('monto').value),
      descripcion: el('descripcion').value.trim(),
      documentado: el('documentado').checked,
      deducible: el('deducible').checked,
      medio_pago: el('medio_pago').value,
    };
    if (!body.fecha) throw new Error('La fecha es obligatoria.');
    if (!body.categoria) throw new Error('Indica la categoría del gasto.');
    if (!(body.monto > 0)) throw new Error('El monto debe ser mayor que 0.');
    await api('/api/expenses', { method: 'POST', body: JSON.stringify(body) });
    UI.closeLayer();
    UI.toast('Gasto guardado.');
    refresh();
  }

  async function remove(id) {
    const ok = await UI.confirm({
      title: 'Eliminar gasto',
      message: '¿Eliminar este gasto? Afecta la utilidad, la reserva ONAT y el flujo de caja.',
      confirmText: 'Eliminar', cancelText: 'Cancelar', tone: 'rose', icon: 'trash-2',
    });
    if (!ok) return;
    await api(`/api/expenses/${id}`, { method: 'DELETE' });
    UI.toast('Gasto eliminado.');
    refresh();
  }

  Object.assign(Actions, {
    'new-expense': () => openForm(),
    'expense-filter': (t) => { state.expenseTab = t.dataset.filter || 'ALL'; refresh(); },
    'expense-del': (t) => remove(t.dataset.id),
    'submit:expense': (form) => save(form),
  });

  Screens.expenses = {
    title: 'Gastos',
    period: true,
    fab: { label: 'Nuevo gasto', icon: 'plus', action: 'new-expense' },
    render,
    openForm,
  };
})();
