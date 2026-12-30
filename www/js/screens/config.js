/* ERP Cuba Menta — Pantalla Configuración Fiscal (perfil, año, impuestos, respaldo) */
(function () {
  'use strict';

  function resetAnalysis() {
    if (window.AN) { AN.f = null; AN.rangeKey = null; }
    if (Screens.costsheet && typeof Screens.costsheet.resetAN === 'function') Screens.costsheet.resetAN();
  }

  function numVal(cfg, key, fallback) {
    return cfg[key] != null ? cfg[key] : fallback;
  }

  function resetClientCaches() {
    state.productsCache = [];
    state.clientsCache = [];
    state.costSheetSku = null;
    state.saleSku = null;
    state.analysisTab = 'producto';
    if (window.AN) { AN.sku = null; AN.f = null; AN.data = null; AN.rangeKey = null; AN.tab = 'producto'; }
    if (window.PAY) { PAY.workers = []; PAY.payments = []; }
    if (window.DJ) { DJ.prefill = null; DJ.sim = null; DJ.scenarios = []; }
  }

  async function render(el, token) {
    const [cfg, stats] = await Promise.all([
      api('/api/config'),
      api('/api/admin/stats').catch(() => null),
    ]);
    if (token !== App.token) return;
    state.config = cfg;
    const yr = Number(cfg.anio_fiscal) || curYear();
    const years = Object.keys(cfg.fiscal_years || { 2026: 1, 2027: 1 }).map(Number).sort();
    const rule = cfg.fiscal_rules || {};
    const profiles = cfg.profiles || {};
    const taxes = cfg.taxes || [];
    const profLabel = profiles[cfg.tipo_entidad] ? profiles[cfg.tipo_entidad].label : cfg.tipo_entidad;
    const lastBackup = window.ERP_BACKUP && window.ERP_BACKUP.lastExportLabel ? window.ERP_BACKUP.lastExportLabel() : 'Nunca';
    const reminder = window.ERP_BACKUP && window.ERP_BACKUP.reminderInfo ? window.ERP_BACKUP.reminderInfo() : null;

    el.innerHTML = `<div class="screen">
      <div class="card tight">
        <div class="row-flex between wrap">
          <div class="grow">
            <div class="card-title">Perfil de entidad y año fiscal</div>
            <div class="card-sub">Define qué impuestos y escalas se aplican en todos los módulos.</div>
          </div>
          ${UI.badge(`Perfil: ${profLabel}`, 'green', 'shield-check')}
        </div>

        <div class="segmented" style="margin-top:12px">
          ${years.map((y) => `<button type="button" class="${yr === y ? 'active' : ''}" data-action="cfg-year" data-year="${y}">Ejercicio ${y}</button>`).join('')}
        </div>

        <div class="info-note" style="margin-top:12px">
          ${ic('landmark')} <b>Marco vigente:</b> ${esc(rule.label || 'Año ' + yr)} · MEF (antes MFP, Ley 186/2026) · Res. 210/2026 (Precios) · Res. 272/2024 (Contabilidad TCP).
          ${yr >= 2027
            ? `<br><b>Cambios 2027:</b> Utilidades MIPYME <b>30%</b> · Mínimo exento DJ <b>82.800 CUP</b> · tope escala progresiva <b>45%</b> · CNA <b>25%</b> fijo.`
            : `<br><b>Cambios 2027 aprobados (ANPP 18/12/2026):</b> Utilidades baja de <b>35% → 30%</b> · Mínimo exento DJ anual sube de <b>39.120 → 82.800 CUP</b> · Tope escala progresiva baja de <b>50% → 45%</b> · Simplificado amplía tope a <b>600.000 CUP/año</b> · CNA tributa <b>25%</b> fijo.`}
        </div>

        <div class="tiny fw7 t-muted" style="margin:14px 0 8px">Régimen / perfil fiscal</div>
        <div class="choice-grid">
          ${Object.entries(profiles).map(([k, v]) => `<button type="button" class="choice${cfg.tipo_entidad === k ? ' active' : ''}" data-action="cfg-profile" data-profile="${esc(k)}">
            <span class="row-ic ${cfg.tipo_entidad === k ? '' : 'neutral'}">${ic(k === 'MIPYME' ? 'store' : k === 'CNA' ? 'building-2' : k === 'TCP_GENERAL' ? 'user-round' : 'receipt')}</span>
            <span class="t">${esc(v.label)}</span>
            <span class="d">Límite de utilidad de referencia: ${Number(v.margen_max_legal || 0)}%</span>
          </button>`).join('')}
        </div>
      </div>

      <form id="config-form" data-form="config" class="stack" novalidate>
        <div class="card tight">
          <div class="card-title" style="font-size:15px">Datos del negocio y saldos</div>
          <div class="card-sub">Se guardan localmente en este dispositivo.</div>
          <div class="form-grid" style="margin-top:12px">
            <div class="field span2">
              <label for="cfg-nom">Nombre del negocio</label>
              <input class="input" id="cfg-nom" name="nombre" value="${esc(cfg.nombre || '')}" autocomplete="organization" />
            </div>
            <div class="field">
              <label for="cfg-mar">Límite de utilidad de ref. (%)</label>
              <div class="input-row"><input id="cfg-mar" name="margen_max_legal" type="number" inputmode="decimal" min="0" max="100" step="1" value="${Number(numVal(cfg, 'margen_max_legal', 30))}" /><span class="suffix">%</span></div>
            </div>
            <div class="field">
              <label for="cfg-usd">Tasa de cambio ref. (CUP/USD)</label>
              <div class="input-row"><input id="cfg-usd" name="tasa_cambio_usd" type="number" inputmode="decimal" min="0" step="1" value="${Number(cfg.tasa_cambio_usd || 0)}" /><span class="suffix">CUP</span></div>
              <div class="tiny t-faint" style="margin-top:4px">0 = ocultar equivalencia en USD</div>
            </div>
            <div class="field">
              <label for="cfg-sal">Saldo inicial · efectivo</label>
              <div class="input-row"><input id="cfg-sal" name="saldo_inicial_caja" type="number" inputmode="decimal" min="0" step="100" value="${Number(cfg.saldo_inicial_caja || 0)}" /><span class="suffix">CUP</span></div>
            </div>
            <div class="field">
              <label for="cfg-ban">Saldo inicial · banco</label>
              <div class="input-row"><input id="cfg-ban" name="saldo_inicial_banco" type="number" inputmode="decimal" min="0" step="100" value="${Number(cfg.saldo_inicial_banco || 0)}" /><span class="suffix">CUP</span></div>
            </div>
            <div class="field span2">
              <label for="cfg-cess">Base de contribución SS del titular TCP <span class="t-faint">(mensual)</span></label>
              <div class="input-row"><input id="cfg-cess" name="base_cess" type="number" inputmode="decimal" min="0" step="100" value="${Number(cfg.base_cess || 0)}" /><span class="suffix">CUP</span></div>
            </div>
          </div>
        </div>

        <div class="card tight">
          <div class="card-title" style="font-size:15px">Alertas de descapitalización</div>
          <div class="card-sub">Umbrales con los que Análisis avisa cuando el costo de reposición sube frente al promedio.</div>
          <div class="form-grid" style="margin-top:12px">
            <div class="field">
              <label for="cfg-d-aviso">Aviso suave · subida costo</label>
              <div class="input-row"><input id="cfg-d-aviso" name="descap_aviso_pct" type="number" inputmode="decimal" min="0" step="0.1" value="${Number(numVal(cfg, 'descap_aviso_pct', 1))}" /><span class="suffix">%</span></div>
            </div>
            <div class="field">
              <label for="cfg-d-alerta">Alerta crítica · subida costo</label>
              <div class="input-row"><input id="cfg-d-alerta" name="descap_alerta_pct" type="number" inputmode="decimal" min="0" step="0.1" value="${Number(numVal(cfg, 'descap_alerta_pct', 3))}" /><span class="suffix">%</span></div>
            </div>
            <div class="field span2">
              <label for="cfg-d-gan">Escalar a alerta si se come ≥ % de la ganancia/u.</label>
              <div class="input-row"><input id="cfg-d-gan" name="descap_ganancia_pct" type="number" inputmode="decimal" min="0" max="100" step="1" value="${Number(numVal(cfg, 'descap_ganancia_pct', 25))}" /><span class="suffix">%</span></div>
            </div>
          </div>
        </div>

        <div class="card flush">
          <div style="padding:18px 18px 6px">
            <div class="card-title" style="font-size:15px">Impuestos · activar / editar %</div>
            <div class="card-sub">Los cambios aplican al ejercicio ${yr} y al perfil activo (${esc(profLabel)}).</div>
          </div>
          <div class="summary-list" style="padding:0 18px 6px">
            ${taxes.map((t, i) => {
              const code = esc(t.codigo);
              const on = Boolean(t.activo);
              return `<div class="row" data-tax-row style="align-items:flex-start;padding-left:0;padding-right:0">
                <div class="row-main">
                  <div class="row-title" style="white-space:normal;line-height:1.3">${esc(t.nombre)}</div>
                  <div class="row-sub" style="white-space:normal">Base: ${esc(t.base_calculo || '—')} · ${esc(t.frecuencia || '—')}</div>
                  <div class="row-flex between" style="margin-top:8px;gap:8px">
                    <label class="row-flex" style="gap:6px">
                      <span class="tiny fw6 t-muted">Tasa</span>
                      <input class="input num" data-tax-rate="${code}" id="tx-r-${i}" type="number" inputmode="decimal" min="0" max="100" step="0.5" value="${Number(t.tasa_pct || 0)}" aria-label="Tasa ${esc(t.nombre)}" style="width:88px;min-height:42px;padding:0 10px;text-align:right" />
                      <span class="tiny fw6 t-muted">%</span>
                    </label>
                    <label class="row-flex" style="gap:8px;cursor:pointer;min-height:42px">
                      <span class="tiny fw6 t-muted">Activo</span>
                      <span class="switch"><input type="checkbox" data-tax-active="${code}" id="tx-a-${i}" ${on ? 'checked' : ''} aria-label="Activar ${esc(t.nombre)}" /><span class="track"></span></span>
                    </label>
                  </div>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>

        <button type="submit" class="btn btn-primary">${ic('save')} Guardar configuración fiscal</button>
      </form>

      <div class="card tight">
        <div class="row-flex">
          <span class="row-ic amber">${ic('eraser')}</span>
          <div class="grow">
            <div class="card-title" style="font-size:15px">Datos y pruebas</div>
            <div class="card-sub">Elimina las operaciones registradas para empezar a probar el ERP desde cero. Esta acción no se puede deshacer.</div>
          </div>
        </div>
        ${stats ? `<div class="mini-grid" style="margin-top:14px">
          <div class="mini"><div class="l">Ventas</div><div class="v num">${stats.ventas}</div></div>
          <div class="mini"><div class="l">Compras</div><div class="v num">${stats.compras}</div></div>
          <div class="mini"><div class="l">Gastos</div><div class="v num">${stats.gastos}</div></div>
          <div class="mini"><div class="l">Nóminas</div><div class="v num">${stats.nominas}</div></div>
          <div class="mini"><div class="l">Movimientos de caja</div><div class="v num">${stats.movimientos_caja}</div></div>
          <div class="mini"><div class="l">Escenarios DJ</div><div class="v num">${stats.dj_escenarios}</div></div>
          <div class="mini"><div class="l">Productos</div><div class="v num">${stats.productos}</div></div>
          <div class="mini"><div class="l">Clientes</div><div class="v num">${stats.clientes}</div></div>
          <div class="mini"><div class="l">Trabajadores</div><div class="v num">${stats.trabajadores}</div></div>
          <div class="mini"><div class="l">Ajustes de inventario</div><div class="v num">${stats.ajustes_inventario != null ? stats.ajustes_inventario : 0}</div></div>
          <div class="mini"><div class="l">Almacenamiento</div><div class="v num">${stats.storage_kb} KB</div></div>
        </div>` : ''}
        <div class="stack stack-sm" style="margin-top:14px">
          <button type="button" class="btn btn-danger" data-action="cfg-clear-ops">${ic('eraser')} Vaciar operaciones (empezar de cero)</button>
          <button type="button" class="btn btn-outline" data-action="cfg-clear-all" style="color:var(--rose-strong);border-color:var(--rose)">${ic('trash-2')} Borrar todo (base vacía)</button>
        </div>
        <div class="form-note" style="margin-top:10px"><b>Vaciar operaciones</b> borra ventas, compras, gastos, nóminas, movimientos de caja y escenarios DJ; conserva productos (con stock en 0), clientes, trabajadores y la configuración fiscal. <b>Borrar todo</b> elimina además productos, clientes y trabajadores, y deja los saldos iniciales en 0.</div>
      </div>

      <div class="card tight" id="backup-card" data-backup-section>
        <div class="row-flex">
          <span class="row-ic violet">${ic('database-backup')}</span>
          <div class="grow">
            <div class="card-title" style="font-size:15px">Respaldo offline</div>
            <div class="card-sub">Todos los datos viven en este dispositivo, sin internet ni servidor. Exporta una copia periódicamente y guárdala fuera del teléfono.</div>
          </div>
        </div>
        ${reminder ? `<div class="alert amber" style="margin-top:12px">${ic('database-backup')}<div class="alert-body"><b>Respaldo pendiente:</b> ${reminder.never ? 'nunca has exportado una copia' : 'han pasado ' + reminder.days + ' días desde tu último respaldo'}. <button type="button" class="section-link" style="min-height:0;padding:0;font-size:12.5px" data-action="cfg-snooze">Recordar en 3 días</button></div></div>` : ''}
        <div class="mini-grid" style="margin-top:14px">
          <div class="mini"><div class="l">Último respaldo</div><div class="v num" style="font-size:13px">${esc(lastBackup)}</div></div>
          <div class="mini"><div class="l">Copia de seguridad</div><div class="v ${reminder ? 't-amber' : 't-green'}" style="font-size:13px">${reminder ? 'Pendiente' : 'Al día'}</div></div>
        </div>
        <div class="stack stack-sm" style="margin-top:14px">
          <button type="button" class="btn btn-primary" data-action="cfg-export">${ic('download')} Exportar respaldo (.json)</button>
          <label class="btn btn-neutral" style="cursor:pointer">
            ${ic('upload')} <span>Importar respaldo (.json)</span>
            <input type="file" id="cfg-import" accept=".json,application/json" hidden />
          </label>
          <button type="button" class="btn btn-outline" data-action="cfg-reset" style="color:var(--amber-strong);border-color:var(--amber)">${ic('rotate-ccw')} Restablecer datos demo</button>
        </div>
        <div class="form-note" style="margin-top:10px"><b>Exportar</b> guarda todos tus datos en un archivo .json (en el teléfono se abre el menú para guardarlo o compartirlo). <b>Importar</b> valida el archivo, te muestra un resumen y pide confirmación antes de reemplazar los datos; si algo falla, tus datos actuales se conservan. Al importar o restablecer la app se recarga.</div>
      </div>
    </div>`;

    const fileInput = el.querySelector('#cfg-import');
    if (fileInput) {
      fileInput.addEventListener('change', async () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        try {
          if (window.ERP_BACKUP && window.ERP_BACKUP.importJson) {
            const res = await window.ERP_BACKUP.importJson(f);
            if (res && res.status === 'cancelled') UI.toast('Importación cancelada. Tus datos no se modificaron.', 'info');
            else if (res && res.status === 'imported') UI.toast('Respaldo importado correctamente.');
          }
        } catch (e) {
          UI.toast((e && e.message) || 'No se pudo importar el respaldo.', 'error');
        } finally {
          fileInput.value = '';
        }
      });
    }
  }

  async function saveConfig(form) {
    const el = (n) => form.elements[n];
    const nombre = String(el('nombre').value || '').trim();
    if (!nombre) throw new Error('El nombre del negocio es obligatorio.');
    const taxes = Array.from(form.querySelectorAll('[data-tax-active]')).map((chk) => {
      const codigo = chk.dataset.taxActive;
      const rate = form.querySelector(`[data-tax-rate="${codigo}"]`);
      const tasa = Number(rate ? rate.value : 0);
      return { codigo, activo: chk.checked, tasa_pct: isFinite(tasa) ? tasa : 0 };
    });
    const base = state.config || {};
    const n = (key, dflt) => {
      const v = Number(el(key).value);
      return isFinite(v) && String(el(key).value).trim() !== '' ? v : dflt;
    };
    const body = {
      nombre,
      margen_max_legal: n('margen_max_legal', base.margen_max_legal != null ? base.margen_max_legal : 30),
      saldo_inicial_caja: n('saldo_inicial_caja', 0),
      saldo_inicial_banco: n('saldo_inicial_banco', 0),
      base_cess: n('base_cess', 0),
      tasa_cambio_usd: n('tasa_cambio_usd', 0),
      descap_aviso_pct: n('descap_aviso_pct', base.descap_aviso_pct != null ? base.descap_aviso_pct : 1),
      descap_alerta_pct: n('descap_alerta_pct', base.descap_alerta_pct != null ? base.descap_alerta_pct : 3),
      descap_ganancia_pct: n('descap_ganancia_pct', base.descap_ganancia_pct != null ? base.descap_ganancia_pct : 25),
      taxes,
    };
    const cfg = await api('/api/config', { method: 'PUT', body: JSON.stringify(body) });
    state.config = cfg;
    resetAnalysis();
    UI.toast('Configuración fiscal guardada en el dispositivo.');
    refresh();
  }

  async function applyYear(yr) {
    const c = await api(`/api/config/year/${encodeURIComponent(yr)}`, { method: 'POST' });
    state.config = c;
    resetAnalysis();
    UI.toast(`Año fiscal ${yr} aplicado.`);
    window.scrollTo(0, 0);
    refresh();
  }

  async function applyProfile(key) {
    if (!key) return;
    const c = await api(`/api/config/profile/${encodeURIComponent(key)}`, { method: 'POST' });
    state.config = c;
    resetAnalysis();
    UI.toast('Perfil fiscal cambiado.');
    window.scrollTo(0, 0);
    refresh();
  }

  async function exportBackup() {
    if (!window.ERP_BACKUP || !window.ERP_BACKUP.exportJson) { UI.toast('Respaldo no disponible.', 'error'); return; }
    try {
      const res = await window.ERP_BACKUP.exportJson();
      if (res && res.status === 'shared') {
        UI.toast('Respaldo listo: elige dónde guardarlo o compartirlo.');
        refresh();
      } else if (res && res.status === 'downloaded') {
        UI.toast('Respaldo exportado correctamente.');
        refresh();
      } else if (res && res.status === 'manual') {
        UI.toast('Copia el contenido del respaldo y guárdalo en un lugar seguro.', 'info');
      } else if (res && res.status === 'cancelled') {
        UI.toast('Exportación cancelada. No se marcó como respaldado.', 'info');
      }
    } catch (e) {
      UI.toast((e && e.message) || 'No se pudo exportar el respaldo.', 'error');
    }
  }

  async function resetDemo() {
    if (!window.ERP_BACKUP || !window.ERP_BACKUP.resetDemo) { UI.toast('Restablecer demo no disponible.', 'error'); return; }
    try {
      const res = await window.ERP_BACKUP.resetDemo();
      if (res && res.status === 'cancelled') UI.toast('Restablecimiento cancelado. Tus datos no se modificaron.', 'info');
    } catch (e) {
      UI.toast((e && e.message) || 'No se pudo restablecer la base demo.', 'error');
    }
  }

  async function clearData(mode) {
    const isAll = mode === 'all';
    const ok = await UI.confirm({
      title: isAll ? '¿Borrar todo y empezar de cero?' : '¿Vaciar todas las operaciones?',
      message: isAll
        ? 'Se eliminarán TODAS las operaciones (ventas, compras, gastos, nóminas, movimientos de caja y escenarios DJ), además de productos, clientes y trabajadores. Se conserva la configuración fiscal y los saldos iniciales vuelven a 0. Esta acción no se puede deshacer.'
        : 'Se eliminarán ventas, compras, gastos, nóminas, movimientos de caja y escenarios DJ. Se conservan productos (con stock en 0), clientes, trabajadores y la configuración fiscal. Esta acción no se puede deshacer.',
      confirmText: isAll ? 'Sí, borrar todo' : 'Sí, vaciar',
      cancelText: 'Cancelar',
      tone: 'danger',
      icon: isAll ? 'trash-2' : 'eraser',
    });
    if (!ok) return;
    const res = await api('/api/admin/clear', { method: 'POST', body: JSON.stringify({ mode: isAll ? 'all' : 'operations' }) });
    resetClientCaches();
    go('inicio');
    UI.toast(res.message || (isAll ? 'Base vaciada. Ya puedes empezar de cero.' : 'Operaciones eliminadas. Ya puedes empezar de cero.'), 'success');
  }

  Object.assign(Actions, {
    'cfg-year': (t) => applyYear(Number(t.dataset.year)),
    'cfg-profile': (t) => applyProfile(t.dataset.profile),
    'cfg-export': () => exportBackup(),
    'cfg-snooze': () => {
      if (window.ERP_BACKUP && window.ERP_BACKUP.snoozeReminder) window.ERP_BACKUP.snoozeReminder(3);
      UI.toast('Recordatorio de respaldo pospuesto 3 días.', 'info');
      refresh();
    },
    'cfg-reset': () => resetDemo(),
    'cfg-clear-ops': () => clearData('operations'),
    'cfg-clear-all': () => clearData('all'),
    'submit:config': (form) => saveConfig(form),
  });

  Screens.config = {
    title: 'Config. Fiscal',
    period: false,
    fab: null,
    render,
    saveConfig,
  };
})();
