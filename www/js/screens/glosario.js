/* Menta ERP Cuba — Pantalla Glosario de términos */
(function () {
  'use strict';

  const GLOSSARY_TERMS = [
    ['Rentabilidad', 'Punto de equilibrio', 'Nivel de ventas necesario para que tu ganancia neta sea exactamente 0 CUP (cubres costo de venta, gastos fijos y los impuestos que salen de las ventas, incluida la cuota consolidada en Simplificado).'],
    ['Rentabilidad', 'Margen bruto', 'Porcentaje que queda tras restar el costo de la mercancía vendida al precio de venta: (Ventas − Costo) / Ventas. Aún no descuenta gastos ni impuestos.'],
    ['Rentabilidad', 'Margen neto', 'Porcentaje real que queda en tu bolsillo después de restar costo, flete, merma, gastos operativos y todos los impuestos del perfil fiscal activo.'],
    ['Rentabilidad', 'ROI (lote / mensual / anualizado)', 'Retorno sobre el capital invertido en el lote. ROI lote = ganancia neta / capital invertido. Si un lote rota en menos de 30 días, el ROI mensual lo proyecta a 30 días (y el anualizado a 365 días).'],
    ['Rentabilidad', 'GMROI', 'Retorno bruto por cada peso invertido en inventario al año: (Margen bruto anualizado) / (Valor del inventario a costo landed). En este ERP: ≥4x verde, 2–3,99x ámbar, <2x rojo.'],
    ['Rentabilidad', 'Descapitalización', 'Pérdida de capacidad para volver a comprar el mismo stock cuando la última compra (con flete) cuesta más que el promedio histórico. Umbrales editables en Config. Fiscal: <1% sin aviso, 1–3% aviso suave, >3% alerta crítica (escala a alerta si come ≥25% de la ganancia/u.).'],
    ['Rentabilidad', 'Piso de supervivencia', 'Precio mínimo que cubre únicamente el costo del producto (con flete y merma) más los impuestos sobre ventas, sin cubrir gastos fijos. Úsalo solo para liquidar stock urgente.'],
    ['Rentabilidad', 'Piso de equilibrio total', 'Precio mínimo que cubre costo real, gastos operativos asignados e impuestos sobre ventas (ganancia neta = 0).'],
    ['Rentabilidad', 'Costo máximo de compra', 'Lo máximo que puedes pagar por unidad (sin flete) al proveedor para cumplir tu margen neto meta vendiendo al precio actual.'],
    ['Rentabilidad', 'Payback (días)', 'Días estimados para recuperar el capital invertido en el lote (más sus gastos) al ritmo de venta mensual proyectado.'],
    ['Rentabilidad', 'Puntos de quiebre', 'En la matriz de doble sensibilidad: precio mínimo antes de perder dinero y máxima subida porcentual de costo que aguanta el producto antes de entrar en pérdida.'],
    ['Rentabilidad', 'Base de gastos (periodo vs. 30 d)', 'Porcentaje que representan tus gastos operativos sobre el costo de venta. El módulo de Análisis compara la base del rango elegido contra la de los últimos 30 días para avisarte si el veredicto cambia.'],
    ['Inventario', 'Costo landed', 'Costo real de poner una unidad en tu almacén: precio de compra + flete proporcional asignado (repartido por valor dentro de la misma factura y fecha).'],
    ['Inventario', 'Costo de reposición vs. promedio', 'Reposición es lo que pagaste en la última compra (ideal con inflación para fijar precios); promedio es el costo medio de tus compras registradas.'],
    ['Inventario', 'Rotación anual y días de inventario', 'Cuántas veces al año se vende y repone tu stock actual, y cuántos días te duraría al ritmo reciente. Si un producto tiene stock 0 con ventas recientes aparece como "Agotado".'],
    ['Inventario', 'Valoración landed vs. venta', 'La valoración landed suma cuánto capital tienes invertido en stock (stock × costo landed). La valoración a precio de venta muestra cuánto ingresarías si vendes todo al precio sugerido actual.'],
    ['Impuestos', 'MIPYME / CNA', 'Regímenes con impuestos sobre ventas (10% + 1% territorial) y sobre utilidades al cierre: 35% en 2026 y 30% en 2027 para MIPYME (25% fijo en CNA).'],
    ['Impuestos', 'TCP Régimen General', 'Trabajador por Cuenta Propia que paga 10% sobre ventas + liquidación anual (DJ) con escala progresiva (mínimo exento de 39.120 CUP en 2026 y 82.800 CUP en 2027; tope 50% en 2026 y 45% en 2027).'],
    ['Impuestos', 'TCP Simplificado', 'Régimen simplificado con cuota consolidada. La reforma 2027 lo retoma hasta 600.000 CUP anuales (cuota sujeta a resolución del MFP).'],
    ['Impuestos', 'Regla del 80% documentado', 'Indica qué porcentaje de tus gastos tiene respaldo documental válido. Gastos sin soporte pueden no aceptarse como deducibles ante la ONAT.'],
    ['Impuestos', 'Gastos no deducibles', 'Gastos marcados como no deducibles que en MIPYME/CNA se suman de vuelta a la base imponible del impuesto sobre utilidades.'],
    ['Impuestos', 'Reserva ONAT', 'Monto estimado de impuestos devengados en el periodo menos los pagos ONAT ya registrados. Se muestra a nivel global de caja, no restado a un solo medio cuando filtras Efectivo o Banco.'],
    ['Impuestos', 'Contribución SS (TCP titular)', 'Aporte mensual a la seguridad social del titular TCP (20% de la base contributiva configurada).'],
    ['Caja y Clientes', 'Efectivo libre', 'Saldo total disponible (efectivo + banco) menos la reserva ONAT estimada. Representa lo que realmente puedes gastar o reinvertir sin comprometer impuestos.'],
    ['Caja y Clientes', 'Flujo NCC 2', 'Formato estándar de flujo de efectivo agrupado por actividades de operación, inversión y financiamiento.'],
    ['Caja y Clientes', 'Venta a Crédito', 'Al registrar una venta con método "Crédito", queda automáticamente como "Pendiente" y no suma dinero a caja/banco hasta que registres el cobro.'],
    ['Caja y Clientes', 'Segmento RFM', 'Clasificación de clientes según cuánto compran, qué tan reciente y con qué frecuencia (VIP si acumula ≥150.000 CUP).'],
  ];

  const CATS = [
    ['Todos', 'library', 'neutral'],
    ['Rentabilidad', 'trending-up', 'amber'],
    ['Inventario', 'package', 'blue'],
    ['Impuestos', 'landmark', 'violet'],
    ['Caja y Clientes', 'wallet', 'green'],
  ];

  function catMeta(cat) {
    return CATS.find((c) => c[0] === cat) || ['', 'circle', 'neutral'];
  }

  function termCard(item) {
    const [cat, term, desc] = item;
    const meta = catMeta(cat);
    const search = [cat, term, desc].join(' ').toLowerCase();
    return `<div class="card tight" data-search-item data-search="${esc(search)}">
      <div class="row-flex" style="align-items:flex-start;gap:12px">
        <span class="row-ic ${meta[2]}">${ic(meta[1])}</span>
        <div class="grow">
          <div class="row-flex between wrap" style="gap:6px">
            <div class="fw7" style="font-size:14.5px;line-height:1.3">${esc(term)}</div>
            ${UI.badge(cat, meta[2], meta[1])}
          </div>
          <div class="tiny t-muted" style="margin-top:6px;line-height:1.55;font-size:12.5px">${esc(desc)}</div>
        </div>
      </div>
    </div>`;
  }

  function render(el) {
    const cat = CATS.some((c) => c[0] === state.glossaryCat) ? state.glossaryCat : 'Todos';
    state.glossaryCat = cat;
    const total = GLOSSARY_TERMS.length;
    const items = GLOSSARY_TERMS.filter(([c]) => cat === 'Todos' || c === cat);

    el.innerHTML = `<div class="screen">
      <div class="hero">
        <div class="hero-top">
          <span class="hero-label">Conceptos clave del ERP</span>
          <span class="hero-icon">${ic('book-open')}</span>
        </div>
        <div class="hero-text" style="margin-top:6px">${total} términos de rentabilidad, inventario, impuestos y caja explicados con las fórmulas que usa la app.</div>
      </div>

      <div class="toolbar">
        <div class="chips noscroll">
          ${CATS.map(([c, iconName, tone]) => `<button type="button" class="chip${cat === c ? ' active' : ''}" data-action="gloss-cat" data-cat="${esc(c)}">${ic(iconName)} ${esc(c)}</button>`).join('')}
        </div>
        ${UI.searchBox('Buscar término, fórmula o concepto…')}
      </div>

      <div class="list-head">
        <div class="list-title">${ic('book-open')} ${cat === 'Todos' ? 'Todos los términos' : esc(cat)} <span class="count-badge" data-search-count>${items.length}</span></div>
      </div>

      <div class="list">${items.map(termCard).join('')}</div>
      ${UI.searchEmpty('No hay términos que coincidan con la búsqueda.')}

      <div class="info-note">${ic('info')} Este glosario es una guía rápida. Las tasas y reglas exactas aplicadas por la app se muestran en <b>Fiscal → Config. Fiscal</b>.</div>
    </div>`;
  }

  Object.assign(Actions, {
    'gloss-cat': (t) => {
      state.glossaryCat = t.dataset.cat || 'Todos';
      App.keepScrollRender();
    },
  });

  Screens.glossary = {
    title: 'Glosario',
    period: false,
    fab: null,
    render,
  };
})();
