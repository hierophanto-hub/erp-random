/* ERP Cuba Menta — Motor Offline (100% local para Android Capacitor / WebView)
 * Reemplaza las llamadas /api/* de FastAPI operando sobre localStorage
 * con los mismos cálculos fiscales, de costos, nómina y DJ de database.py.
 */
(function () {
  "use strict";

  const STORE_KEY = "erp_cuba_pro_offline_v1";

  const FISCAL_YEAR_RULES = {
    2026: {
      label: "2026 (Ley 174/2024)",
      utilidades_mipyme: 35.0,
      utilidades_cna: 25.0,
      minimo_exento_anual: 39120.0,
      tope_escala_dj: 0.50,
    },
    2027: {
      label: "2027 (Reforma Ley 113)",
      utilidades_mipyme: 30.0,
      utilidades_cna: 25.0,
      minimo_exento_anual: 82800.0,
      tope_escala_dj: 0.45,
    },
  };

  const ESCALA_DJ_TRAMOS = {
    2026: [
      [100000, 0.15],
      [200000, 0.20],
      [350000, 0.30],
      [500000, 0.40],
      [Infinity, 0.50],
    ],
    2027: [
      [192000, 0.05],
      [400000, 0.10],
      [600000, 0.15],
      [800000, 0.20],
      [1050000, 0.25],
      [1300000, 0.30],
      [1600000, 0.35],
      [2000000, 0.40],
      [Infinity, 0.45],
    ],
  };

  const ESCALA_DIVIDENDOS = [
    [75000, 0.03],
    [150000, 0.05],
    [250000, 0.10],
    [350000, 0.15],
    [null, 0.20],
  ];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  const DB_ARRAY_KEYS = [
    "empresa_config", "impuestos_config", "impuestos_config_anual", "productos", "clientes",
    "compras", "ventas", "gastos", "movimientos_caja", "trabajadores", "nominas",
    "dj_escenarios", "ajustes_inventario",
  ];

  let STORAGE_ISSUE = null;
  let FIRST_RUN = false;
  let DB_PROTECTED = false;
  let lastSavedJson = null;

  function makeEmptyDB() {
    const seed = window.ERP_SEED_DATA || {};
    const baseEmp = (seed.empresa_config && seed.empresa_config[0]) || {
      id: 1, tipo_entidad: "MIPYME", nombre: "Mi negocio", nit: "", moneda: "CUP",
      margen_max_legal: 30, umbral_doc_gastos: 80, saldo_inicial_caja: 0, saldo_inicial_banco: 0,
      base_cess: 0, anio_fiscal: 2026, tasa_cambio_usd: 0,
      descap_aviso_pct: 1.0, descap_alerta_pct: 3.0, descap_ganancia_pct: 25.0,
    };
    const emp = clone(baseEmp);
    Object.assign(emp, {
      nombre: "Mi negocio", nit: "", saldo_inicial_caja: 0, saldo_inicial_banco: 0,
      base_cess: 0, tasa_cambio_usd: 0,
    });
    return {
      empresa_config: [emp],
      impuestos_config: clone(seed.impuestos_config || []),
      impuestos_config_anual: clone(seed.impuestos_config_anual || []),
      productos: [],
      clientes: [],
      compras: [],
      ventas: [],
      gastos: [],
      movimientos_caja: [],
      trabajadores: [],
      nominas: [],
      dj_escenarios: [],
      dj_opciones_reales: {},
      ajustes_inventario: [],
    };
  }

  function normalizeDB(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("La base de datos no es un objeto válido.");
    }
    if (!Array.isArray(parsed.empresa_config) || !parsed.empresa_config.length) {
      throw new Error("Falta la configuración de la empresa (empresa_config).");
    }
    for (const k of ["productos", "ventas", "compras", "gastos"]) {
      if (!Array.isArray(parsed[k])) throw new Error(`Falta la colección obligatoria: ${k}.`);
    }
    for (const k of DB_ARRAY_KEYS) {
      if (!Array.isArray(parsed[k])) parsed[k] = [];
    }
    if (!parsed.dj_opciones_reales || typeof parsed.dj_opciones_reales !== "object" || Array.isArray(parsed.dj_opciones_reales)) {
      parsed.dj_opciones_reales = {};
    }
    return parsed;
  }

  function loadDB() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORE_KEY);
    } catch (e) {
      STORAGE_ISSUE = {
        type: "read",
        message: "No se pudo acceder al almacenamiento del dispositivo: " + (e && e.message ? e.message : "error desconocido"),
        quarantineKey: null,
        protectedOriginal: false,
      };
      return makeEmptyDB();
    }
    if (raw == null) {
      FIRST_RUN = true;
      return makeEmptyDB();
    }
    try {
      const parsed = normalizeDB(JSON.parse(raw));
      lastSavedJson = JSON.stringify(parsed);
      return parsed;
    } catch (e) {
      // Base dañada: NUNCA sobrescribir con datos demo. Preservar el contenido crudo en cuarentena.
      let quarantineKey = null;
      let preserved = false;
      try {
        quarantineKey = STORE_KEY + "_corrupt_" + Date.now();
        localStorage.setItem(quarantineKey, raw);
        preserved = true;
      } catch (_) { preserved = false; }
      if (preserved) {
        try { localStorage.removeItem(STORE_KEY); } catch (_) {}
      }
      DB_PROTECTED = !preserved;
      STORAGE_ISSUE = {
        type: "corrupt",
        message: e && e.message ? e.message : "La base de datos está dañada.",
        quarantineKey: preserved ? quarantineKey : null,
        protectedOriginal: !preserved,
        rawLength: raw.length,
      };
      return makeEmptyDB();
    }
  }

  let DB = null;

  function saveDB(db) {
    if (DB_PROTECTED) {
      if (lastSavedJson) { try { DB = JSON.parse(lastSavedJson); } catch (_) {} }
      const err = new Error("La base de datos dañada está preservada sin modificar. Descarga la copia dañada y elige 'Usar base vacía' para continuar.");
      err.code = "STORAGE_PROTECTED";
      throw err;
    }
    const target = db || DB;
    let json;
    try {
      json = JSON.stringify(target);
    } catch (e) {
      throw new Error("No se pudieron preparar los datos para guardar.");
    }
    try {
      localStorage.setItem(STORE_KEY, json);
    } catch (e) {
      // Revertir cambios en memoria para que la app no muestre como guardado algo que falló.
      if (lastSavedJson) {
        try { DB = JSON.parse(lastSavedJson); } catch (_) {}
      }
      const err = new Error("No se pudo guardar: el almacenamiento del dispositivo está lleno o bloqueado. Los cambios NO se guardaron.");
      err.code = "STORAGE_FULL";
      throw err;
    }
    DB = target;
    lastSavedJson = json;
    return DB;
  }

  DB = loadDB();
  window.ERP_FIRST_RUN = FIRST_RUN;
  window.ERP_STORAGE_ISSUE = STORAGE_ISSUE;

  function normTxt(v) {
    return String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  }
  function isPublicoGeneral(name) {
    const n = normTxt(name);
    return !n || n === "publico general";
  }
  function findActiveClient(name) {
    const n = normTxt(name);
    return (DB.clientes || []).find((c) => (c.activo ?? 1) === 1 && normTxt(c.nombre) === n) || null;
  }
  function findProduct(sku, opts) {
    const list = (DB.productos || []).filter((p) => p.sku === sku);
    if (!list.length) return null;
    const active = list.find((p) => (p.activo ?? 1) === 1);
    if (active) return active;
    if (opts && opts.allowInactive) return list[list.length - 1];
    return null;
  }
  function productNameMap() {
    const map = {};
    for (const p of DB.productos || []) {
      if (!(p.sku in map)) map[p.sku] = p.nombre;
      else if ((p.activo ?? 1) === 1) map[p.sku] = p.nombre;
    }
    return map;
  }

  function nextId(arr) {
    let m = 0;
    for (const r of arr || []) if (Number(r.id) > m) m = Number(r.id);
    return m + 1;
  }

  function todayIso() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function normDate(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(String(s).trim())) return null;
    return String(s).trim();
  }

  function normMedio(v) {
    if (!v) return null;
    const u = String(v).trim().toUpperCase();
    if (u === "EFECTIVO" || u === "CAJA") return "EFECTIVO";
    if (u === "BANCO_FISCAL" || u === "BANCO" || u === "TRANSFERENCIA") return "BANCO_FISCAL";
    return null;
  }

  function medioFromMetodo(metodo) {
    const m = String(metodo || "").toLowerCase();
    return m.includes("efectivo") ? "EFECTIVO" : "BANCO_FISCAL";
  }

  function inRange(f, start, end) {
    if (!f) return false;
    if (start && f < start) return false;
    if (end && f > end) return false;
    return true;
  }

  function yrKey(y) {
    return Number(y) >= 2027 ? 2027 : 2026;
  }

  function getEmp() {
    const e = DB.empresa_config[0] || {
      id: 1,
      tipo_entidad: "MIPYME",
      nombre: "ERP Cuba Menta",
      nit: "",
      moneda: "CUP",
      margen_max_legal: 30,
      umbral_doc_gastos: 80,
      saldo_inicial_caja: 0,
      saldo_inicial_banco: 0,
      base_cess: 0,
      anio_fiscal: 2026,
      tasa_cambio_usd: 0,
      descap_aviso_pct: 1.0,
      descap_alerta_pct: 3.0,
      descap_ganancia_pct: 25.0,
    };
    e.anio_fiscal = Number(e.anio_fiscal || 2026);
    e.tasa_cambio_usd = Number(e.tasa_cambio_usd || 0);
    e.descap_aviso_pct = e.descap_aviso_pct != null ? Number(e.descap_aviso_pct) : 1.0;
    e.descap_alerta_pct = e.descap_alerta_pct != null ? Number(e.descap_alerta_pct) : 3.0;
    e.descap_ganancia_pct = e.descap_ganancia_pct != null ? Number(e.descap_ganancia_pct) : 25.0;
    return e;
  }

  function buildTaxProfiles(year) {
    const yk = yrKey(year);
    const rules = FISCAL_YEAR_RULES[yk];
    return {
      MIPYME: {
        label: `MIPYME (${rules.utilidades_mipyme}% Util.)`,
        margen_max_legal: 30,
        taxes: [
          { codigo: "VENTAS", nombre: "Imp. sobre Ventas / Servicios", activo: 1, tasa_pct: 10.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "TERRITORIAL", nombre: "Contribución Territorial", activo: 1, tasa_pct: 1.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "UTILIDADES", nombre: `Imp. sobre Utilidades (${yk})`, activo: 1, tasa_pct: rules.utilidades_mipyme, base_calculo: "UTILIDAD", frecuencia: "Anual (provisión)" },
          { codigo: "ING_PERS_CUENTA", nombre: "Pago a cuenta Ing. Personales", activo: 0, tasa_pct: 5.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "FUERZA_TRAB", nombre: "Imp. Fuerza de Trabajo", activo: 1, tasa_pct: 5.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
          { codigo: "SEG_SOCIAL", nombre: "Contribución Seg. Social", activo: 1, tasa_pct: 14.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
        ],
      },
      CNA: {
        label: "CNA (25% Util.)",
        margen_max_legal: 30,
        taxes: [
          { codigo: "VENTAS", nombre: "Imp. sobre Ventas / Servicios", activo: 1, tasa_pct: 10.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "TERRITORIAL", nombre: "Contribución Territorial", activo: 1, tasa_pct: 1.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "UTILIDADES", nombre: `Imp. sobre Utilidades CNA (${yk})`, activo: 1, tasa_pct: 25.0, base_calculo: "UTILIDAD", frecuencia: "Anual (provisión)" },
          { codigo: "ING_PERS_CUENTA", nombre: "Pago a cuenta Ing. Personales", activo: 0, tasa_pct: 5.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "FUERZA_TRAB", nombre: "Imp. Fuerza de Trabajo", activo: 1, tasa_pct: 5.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
          { codigo: "SEG_SOCIAL", nombre: "Contribución Seg. Social", activo: 1, tasa_pct: 14.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
        ],
      },
      TCP_GENERAL: {
        label: "TCP Régimen General",
        margen_max_legal: 30,
        taxes: [
          { codigo: "VENTAS", nombre: "Imp. sobre Ventas / Servicios", activo: 1, tasa_pct: 10.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "TERRITORIAL", nombre: "Contribución Territorial", activo: 0, tasa_pct: 0.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "UTILIDADES", nombre: `Liquidación anual DJ (escala progresiva, tope ${Math.round(rules.tope_escala_dj * 100)}%)`, activo: 1, tasa_pct: 25.0, base_calculo: "UTILIDAD", frecuencia: "Anual (provisión)" },
          { codigo: "ING_PERS_CUENTA", nombre: "Pago a cuenta Ing. Personales", activo: 1, tasa_pct: 5.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "FUERZA_TRAB", nombre: "Imp. Fuerza de Trabajo", activo: 1, tasa_pct: 5.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
          { codigo: "SEG_SOCIAL", nombre: "Contribución Seg. Social", activo: 0, tasa_pct: 0.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
        ],
      },
      TCP_SIMPLIFICADO: {
        label: "TCP Simplificado",
        margen_max_legal: 30,
        taxes: [
          { codigo: "VENTAS", nombre: "Imp. sobre Ventas / Servicios", activo: 0, tasa_pct: 0.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "TERRITORIAL", nombre: "Contribución Territorial", activo: 0, tasa_pct: 0.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "UTILIDADES", nombre: "Cuota Consolidada Simplificada (verificar res. MFP)", activo: 1, tasa_pct: 20.0, base_calculo: "VENTAS_EXENTO", frecuencia: "Mensual" },
          { codigo: "ING_PERS_CUENTA", nombre: "Pago a cuenta Ing. Personales", activo: 0, tasa_pct: 0.0, base_calculo: "VENTAS", frecuencia: "Mensual" },
          { codigo: "FUERZA_TRAB", nombre: "Imp. Fuerza de Trabajo", activo: 0, tasa_pct: 0.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
          { codigo: "SEG_SOCIAL", nombre: "Contribución Seg. Social", activo: 0, tasa_pct: 0.0, base_calculo: "NOMINA", frecuencia: "Mensual" },
        ],
      },
    };
  }

  function getTaxesForYear(y) {
    const yk = yrKey(y);
    const list = (DB.impuestos_config_anual || []).filter((r) => Number(r.anio) === yk);
    let src;
    if (list.length) {
      src = list;
    } else {
      const emp = getEmp();
      if (yk !== Number(emp.anio_fiscal)) {
        const profs = buildTaxProfiles(yk);
        const p = profs[emp.tipo_entidad];
        src = p && p.taxes ? p.taxes : (DB.impuestos_config || []);
      } else {
        src = DB.impuestos_config || [];
      }
    }
    const out = {};
    for (const r of src) if (r.activo) out[r.codigo] = r;
    return out;
  }

  function getConfig() {
    const emp = clone(getEmp());
    const profiles = buildTaxProfiles(emp.anio_fiscal);
    emp.taxes = clone(DB.impuestos_config || []);
    emp.fiscal_rules = FISCAL_YEAR_RULES[yrKey(emp.anio_fiscal)];
    emp.profiles = {};
    for (const k of Object.keys(profiles)) {
      emp.profiles[k] = { label: profiles[k].label, margen_max_legal: profiles[k].margen_max_legal };
    }
    emp.fiscal_years = { 2026: FISCAL_YEAR_RULES[2026], 2027: FISCAL_YEAR_RULES[2027] };
    return emp;
  }

  function escalaDj(base, year) {
    const b = Math.max(0, Number(base || 0));
    const tramos = ESCALA_DJ_TRAMOS[yrKey(year)];
    let prev = 0, total = 0;
    for (const [lim, rt] of tramos) {
      if (b <= prev) break;
      total += (Math.min(b, lim) - prev) * rt;
      prev = lim;
    }
    return total;
  }

  function getLandedBreakdown(sku) {
    const buys = (DB.compras || [])
      .filter((c) => c.sku === sku)
      .map((c) => ({ tipo: "BUY", fecha: c.fecha || "", id: Number(c.id || 0), qty: Number(c.cantidad || 0), buy: Number(c.costo_unitario || 0), fr: Number(c.flete_asignado || 0) }));
    const sales = (DB.ventas || [])
      .filter((v) => v.sku === sku)
      .map((v) => ({ tipo: "SELL", fecha: v.fecha || "", id: Number(v.id || 0), qty: Number(v.cantidad || 0) }));
    if (!buys.length) {
      return { avg_buy: 0, avg_freight: 0, landed: 0, last_buy: 0, last_freight: 0, last_landed: 0 };
    }
    const events = buys.concat(sales).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.tipo === b.tipo ? a.id - b.id : (a.tipo === "BUY" ? -1 : 1))));
    let stk = 0, valBuy = 0, valFr = 0;
    for (const ev of events) {
      if (ev.tipo === "BUY") {
        if (stk <= 0) { stk = 0; valBuy = 0; valFr = 0; }
        stk += ev.qty;
        valBuy += ev.qty * ev.buy;
        valFr += ev.qty * ev.fr;
      } else {
        if (stk <= 0) { stk = 0; valBuy = 0; valFr = 0; continue; }
        const ratio = Math.min(1, ev.qty / stk);
        valBuy *= (1 - ratio);
        valFr *= (1 - ratio);
        stk = Math.max(0, stk - ev.qty);
        if (stk === 0) { valBuy = 0; valFr = 0; }
      }
    }
    const sortedBuys = buys.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id - b.id));
    const last = sortedBuys[sortedBuys.length - 1];
    const lb = last.buy, lf = last.fr;
    const ab = stk > 0 ? valBuy / stk : lb;
    const af = stk > 0 ? valFr / stk : lf;
    return {
      avg_buy: ab,
      avg_freight: af,
      landed: ab + af,
      last_buy: lb,
      last_freight: lf,
      last_landed: lb + lf,
    };
  }

  function recalcAllProducts() {
    const d90 = new Date();
    d90.setDate(d90.getDate() - 90);
    const cut90 = d90.toISOString().slice(0, 10);
    for (const p of DB.productos || []) {
      const lc = getLandedBreakdown(p.sku);
      p.costo_promedio = Number(lc.landed.toFixed(4));
      const v90 = (DB.ventas || [])
        .filter((v) => v.sku === p.sku && v.fecha >= cut90)
        .reduce((s, v) => s + Number(v.cantidad || 0), 0);
      const st = Number(p.stock_actual || 0);
      if (st <= 0 && v90 > 0) {
        p.rotacion_anual = -1.0;
        p.dias_inventario = 0.0;
      } else if (st > 0 && v90 > 0) {
        const ann = (v90 / 90) * 365;
        p.rotacion_anual = Number((ann / st).toFixed(2));
        p.dias_inventario = Number((365 / p.rotacion_anual).toFixed(1));
      } else {
        p.rotacion_anual = 0.0;
        p.dias_inventario = 0.0;
      }
    }
  }

  function recalcRfm() {
    for (const c of DB.clientes || []) {
      const vs = (DB.ventas || []).filter((v) => v.cliente === c.nombre);
      const total = vs.reduce((s, v) => s + Number(v.cantidad || 0) * Number(v.precio_unitario || 0), 0);
      const porCobrar = vs
        .filter((v) => v.estado_pago === "Pendiente")
        .reduce((s, v) => s + Number(v.cantidad || 0) * Number(v.precio_unitario || 0), 0);
      c.total_compras = Number(total.toFixed(2));
      c.por_cobrar = Number(porCobrar.toFixed(2));
      c.segmento_rfm = total >= 150000 ? "VIP" : vs.length >= 6 ? "Frecuente" : vs.length >= 2 ? "Regular" : "Nuevo";
    }
  }

  function calcTaxes(ventas, utilOp, nomina, start, end, gastosNoDed) {
    const emp = getEmp();
    const yk = yrKey(end ? Number(end.slice(0, 4)) : emp.anio_fiscal);
    const act = getTaxesForYear(yk);
    const rate = (c) => (act[c] ? Number(act[c].tasa_pct || 0) / 100 : 0);
    const impVentas = ventas * rate("VENTAS");
    const territorial = ventas * rate("TERRITORIAL");
    const ingPersCuenta = ventas * rate("ING_PERS_CUENTA");
    const fuerzaTrab = nomina * rate("FUERZA_TRAB");
    const segSocial = nomina * rate("SEG_SOCIAL");
    const u = act.UTILIDADES;
    let impUtil = 0;
    const deduciblesFiscales = impVentas + territorial + fuerzaTrab + segSocial;
    const baseUtil = Math.max(0, utilOp + Number(gastosNoDed || 0) - deduciblesFiscales);
    if (u) {
      if (u.base_calculo === "VENTAS_EXENTO") {
        let meses = 12;
        if (start && end) {
          const d1 = new Date(start + "T00:00:00"), d2 = new Date(end + "T00:00:00");
          meses = Math.max(1, Math.round((d2 - d1) / (86400000 * 30.4)));
        }
        impUtil = Math.max(0, ventas - 3260 * meses) * (Number(u.tasa_pct || 0) / 100);
      } else if (emp.tipo_entidad === "TCP_GENERAL") {
        const minEx = FISCAL_YEAR_RULES[yk].minimo_exento_anual;
        impUtil = escalaDj(Math.max(0, baseUtil - minEx), yk);
      } else {
        impUtil = baseUtil * (Number(u.tasa_pct || 0) / 100);
      }
    }
    let mesesCess = 12;
    if (start && end) {
      const d1 = new Date(start + "T00:00:00"), d2 = new Date(end + "T00:00:00");
      const diffDays = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
      mesesCess = Math.min(12, Math.max(diffDays / 30.4375, 1 / 30.4375));
    }
    const cess = emp.tipo_entidad.startsWith("TCP") ? Number((Number(emp.base_cess || 0) * 0.20 * mesesCess).toFixed(2)) : 0;
    const total = impVentas + territorial + ingPersCuenta + fuerzaTrab + segSocial + impUtil + cess;
    return {
      ventas: impVentas,
      territorial,
      ing_pers_cuenta: ingPersCuenta,
      fuerza_trabajo: fuerzaTrab,
      seg_social: segSocial,
      utilidades: impUtil,
      cess,
      total,
    };
  }

  function periodFinancials(start, end) {
    const vs = (DB.ventas || []).filter((v) => inRange(v.fecha, start, end));
    const gs = (DB.gastos || []).filter((g) => inRange(g.fecha, start, end));
    const ventas = vs.reduce((s, v) => s + Number(v.cantidad || 0) * Number(v.precio_unitario || 0), 0);
    const costo = vs.reduce((s, v) => s + Number(v.cantidad || 0) * Number(v.costo_historico || 0), 0);
    const utilBruta = ventas - costo;
    const gFijos = gs.filter((g) => g.tipo === "Fijo").reduce((s, g) => s + Number(g.monto || 0), 0);
    const gVar = gs.filter((g) => g.tipo !== "Fijo").reduce((s, g) => s + Number(g.monto || 0), 0);
    const gTot = gFijos + gVar;
    const gDoc = gs.filter((g) => g.documentado).reduce((s, g) => s + Number(g.monto || 0), 0);
    const gNoDed = gs.filter((g) => g.deducible === 0 || g.deducible === false).reduce((s, g) => s + Number(g.monto || 0), 0);
    const nomina = (DB.nominas || []).filter((n) => inRange(n.fecha_pago, start, end)).reduce((s, n) => s + Number(n.salario_bruto || 0), 0);
    const mermasCosto = (DB.ajustes_inventario || [])
      .filter((a) => {
        if (!inRange(a.fecha, start, end)) return false;
        const delta = Number(a.delta != null ? a.delta : (a.cantidad || 0));
        if (!(delta < 0)) return false;
        const tipo = String(a.tipo || "").toUpperCase();
        const motivo = String(a.motivo || "");
        return tipo === "MERMA" || tipo === "ROTURA" || /merma|rotura|venci|p[eé]rdida/i.test(motivo);
      })
      .reduce((s, a) => {
        const delta = Number(a.delta != null ? a.delta : (a.cantidad || 0));
        const cu = Number(a.costo_unitario || 0) || getLandedBreakdown(a.sku).landed;
        return s + Math.abs(delta) * cu;
      }, 0);
    const utilOp = utilBruta - gTot - mermasCosto;
    const taxes = calcTaxes(ventas, utilOp, nomina, start, end, gNoDed);
    const utilAntesImpUtil = utilBruta - gTot - (taxes.ventas + taxes.territorial + taxes.fuerza_trabajo + taxes.seg_social);
    const utilNeta = utilOp - taxes.total;
    const margenBruto = ventas > 0 ? (utilBruta / ventas) * 100 : 0;

    // Punto de equilibrio
    const emp = getEmp();
    const yk = yrKey(end ? Number(end.slice(0, 4)) : emp.anio_fiscal);
    const act = getTaxesForYear(yk);
    const rate = (c) => (act[c] ? Number(act[c].tasa_pct || 0) / 100 : 0);
    let tVentas = rate("VENTAS") + rate("TERRITORIAL") + rate("ING_PERS_CUENTA");
    if (act.UTILIDADES && act.UTILIDADES.base_calculo === "VENTAS_EXENTO") tVentas += Number(act.UTILIDADES.tasa_pct || 0) / 100;
    const ratioCV = ventas > 0 ? (costo + gVar) / ventas : 0.6;
    const den = 1 - ratioCV - tVentas;
    const ptoEq = den > 0 ? gFijos / den : 0;

    const porCobrar = (DB.ventas || [])
      .filter((v) => v.estado_pago === "Pendiente")
      .reduce((s, v) => s + Number(v.cantidad || 0) * Number(v.precio_unitario || 0), 0);
    const onatPagado = (DB.movimientos_caja || [])
      .filter((m) => m.es_onat && inRange(m.fecha, start, end))
      .reduce((s, m) => s + Number(m.monto || 0), 0);

    return {
      ventas,
      costo_ventas: costo,
      util_bruta: utilBruta,
      g_fijos: gFijos,
      g_var: gVar,
      g_tot: gTot,
      util_op: utilOp,
      taxes,
      util_antes_imp_util: utilAntesImpUtil,
      util_neta: utilNeta,
      margen_bruto: Number(margenBruto.toFixed(2)),
      pto_eq: Number(ptoEq.toFixed(2)),
      por_cobrar: Number(porCobrar.toFixed(2)),
      doc_pct: gTot > 0 ? Number(((gDoc / gTot) * 100).toFixed(1)) : 100.0,
      num_ventas: vs.length,
      por_pagar_onat: Math.max(0, taxes.total - onatPagado),
      onat_pagado: onatPagado,
    };
  }

  function calcCashflow(start, end, medioFilter) {
    const emp = getEmp();
    const mf = (medioFilter || "ALL").toUpperCase();
    const sCaja = Number(emp.saldo_inicial_caja || 0);
    const sBanco = Number(emp.saldo_inicial_banco || 0);
    const saldoInicial = mf === "EFECTIVO" ? sCaja : mf === "BANCO_FISCAL" ? sBanco : sCaja + sBanco;

    const movs = [];
    for (const v of DB.ventas || []) {
      if (v.estado_pago !== "Pagado") continue;
      const f = v.fecha_pago || v.fecha;
      const m = normMedio(v.medio_pago) || medioFromMetodo(v.metodo_pago);
      if (mf !== "ALL" && m !== mf) continue;
      movs.push({ fecha: f, concepto: `Venta: ${v.cliente || "Público"}`, tipo: "INGRESO", actividad_ncc2: "OPERACION", medio: m, monto: Number(v.cantidad) * Number(v.precio_unitario), es_onat: 0 });
    }
    for (const c of DB.compras || []) {
      if (c.factura === "APERTURA") continue;
      if ((c.estado_pago || "Pagado") !== "Pagado") continue;
      const f = c.fecha_pago || c.fecha;
      const m = normMedio(c.medio_pago) || "BANCO_FISCAL";
      if (mf !== "ALL" && m !== mf) continue;
      const tot = Number(c.cantidad) * (Number(c.costo_unitario) + Number(c.flete_asignado || 0));
      movs.push({ fecha: f, concepto: `Compra fac. ${c.factura}`, tipo: "EGRESO", actividad_ncc2: "OPERACION", medio: m, monto: tot, es_onat: 0 });
    }
    for (const g of DB.gastos || []) {
      const m = normMedio(g.medio_pago) || "EFECTIVO";
      if (mf !== "ALL" && m !== mf) continue;
      movs.push({ fecha: g.fecha, concepto: `Gasto: ${g.categoria}`, tipo: "EGRESO", actividad_ncc2: "OPERACION", medio: m, monto: Number(g.monto), es_onat: 0 });
    }
    for (const mc of DB.movimientos_caja || []) {
      const m = normMedio(mc.medio) || "BANCO_FISCAL";
      if (mf !== "ALL" && m !== mf) continue;
      movs.push({ id: mc.id, fecha: mc.fecha, concepto: mc.concepto, tipo: mc.tipo, actividad_ncc2: mc.actividad_ncc2 || "OPERACION", medio: m, monto: Number(mc.monto), es_onat: mc.es_onat || 0, manual: true });
    }

    const beforePeriod = start ? movs.filter((m) => m.fecha && m.fecha < start) : [];
    const saldoPrevio = beforePeriod.reduce((s, m) => s + (m.tipo === "INGRESO" ? m.monto : -m.monto), 0);
    const saldoInicialPeriodo = saldoInicial + saldoPrevio;
    const inPeriod = movs.filter((m) => inRange(m.fecha, start, end)).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    const ingresos = inPeriod.filter((m) => m.tipo === "INGRESO").reduce((s, m) => s + m.monto, 0);
    const egresos = inPeriod.filter((m) => m.tipo === "EGRESO").reduce((s, m) => s + m.monto, 0);
    const saldoFinal = saldoInicialPeriodo + ingresos - egresos;

    const pf = periodFinancials(start, end);
    const reservaOnat = pf.por_pagar_onat;
    const efectivoLibre = mf === "ALL" ? saldoFinal - reservaOnat : null;

    const ncc = { operacion: { ingresos: 0, egresos: 0, neto: 0 }, inversion: { ingresos: 0, egresos: 0, neto: 0 }, financiamiento: { ingresos: 0, egresos: 0, neto: 0 } };
    for (const m of inPeriod) {
      const k = (m.actividad_ncc2 || "OPERACION").toLowerCase().startsWith("inv") ? "inversion" : (m.actividad_ncc2 || "").toLowerCase().startsWith("fin") ? "financiamiento" : "operacion";
      if (m.tipo === "INGRESO") ncc[k].ingresos += m.monto;
      else ncc[k].egresos += m.monto;
      ncc[k].neto = ncc[k].ingresos - ncc[k].egresos;
    }

    return {
      saldo_inicial: saldoInicialPeriodo,
      ingresos_totales: ingresos,
      egresos_totales: egresos,
      saldo_final: saldoFinal,
      reserva_onat: reservaOnat,
      efectivo_libre: efectivoLibre,
      movimientos: inPeriod,
      ncc2: ncc,
    };
  }

  function calcNominaLine(bruto, tipoEntidad, periodicidad, year) {
    const b = Math.max(0, Number(bruto || 0));
    const emp = getEmp();
    const yr = Number(year || emp.anio_fiscal || 2026);
    const factor = { Diario: 24, Semanal: 4.3333, Quincenal: 2, Mensual: 1 }[periodicidad] || 1;
    const eq = b * factor;
    // Escala mensual IP salarios (exento 3,260 en 2026; 6,900 en 2027)
    const ex = yr >= 2027 ? 6900 : 3260;
    let retMes = 0;
    if (eq > ex) retMes += (Math.min(eq, 9510) - ex) * 0.03;
    if (eq > 9510) retMes += (Math.min(eq, 15000) - 9510) * 0.05;
    if (eq > 15000) retMes += (Math.min(eq, 25000) - 15000) * 0.075;
    if (eq > 25000) retMes += (eq - 25000) * 0.10;
    // Contribución especial a la Seguridad Social (trabajador, 5% hasta 15k y 10% exceso en MIPYME/CNA)
    let cessTrabMes = 0;
    if (tipoEntidad === "MIPYME" || tipoEntidad === "CNA") {
      if (eq > 0) cessTrabMes += Math.min(eq, 15000) * 0.05;
      if (eq > 15000) cessTrabMes += (eq - 15000) * 0.10;
    }
    const ret = Number((retMes / factor).toFixed(2));
    const cessTrab = Number((cessTrabMes / factor).toFixed(2));
    const ft = Number((b * 0.05).toFixed(2));
    const ss = tipoEntidad === "MIPYME" || tipoEntidad === "CNA" ? Number((b * 0.14).toFixed(2)) : 0;
    const vac = Number((b / 11).toFixed(2));
    return {
      salario_bruto: Number(b.toFixed(2)),
      retencion_ip: ret,
      contrib_esp_ss: cessTrab,
      fuerza_trabajo: ft,
      seg_social: ss,
      prov_vacaciones: vac,
      salario_neto: Number((b - ret - cessTrab).toFixed(2)),
      costo_total_empleador: Number((b + ft + ss).toFixed(2)),
    };
  }

  function jsonResp(data, status) {
    return new Response(JSON.stringify(data), {
      status: status || 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  function errResp(detail, status) {
    return jsonResp({ detail }, status || 400);
  }

  async function handleApi(urlStr, opts) {
    try {
      return await handleApiInner(urlStr, opts);
    } catch (e) {
      if (e && (e.code === "STORAGE_FULL" || /preservada sin modificar|almacenamiento/i.test(String(e.message || "")))) {
        return errResp(e.message || "No se pudo guardar en el almacenamiento del dispositivo.", 507);
      }
      throw e;
    }
  }

  async function handleApiInner(urlStr, opts) {
    const u = new URL(urlStr, "http://offline.local");
    const p = u.pathname;
    const method = ((opts && opts.method) || "GET").toUpperCase();
    let body = null;
    if (opts && opts.body) {
      try { body = JSON.parse(opts.body); } catch (_) { body = {}; }
    }
    const q = (k) => u.searchParams.get(k);

    // CONFIG
    if (p === "/api/payroll/calc" && method === "GET") {
      const emp = getEmp();
      return jsonResp(calcNominaLine(q("salario_bruto"), emp.tipo_entidad, q("periodicidad") || "Mensual", q("year") || emp.anio_fiscal));
    }
    if (p === "/api/alerts" && method === "GET") {
      recalcAllProducts();
      const today = new Date();
      const activeProds = (DB.productos || []).filter((x) => (x.activo ?? 1) === 1);
      const reposicion = activeProds
        .filter((x) => Number(x.stock_actual || 0) <= Number(x.stock_min || 0))
        .sort((a, b) => (Number(a.stock_actual || 0) - Number(a.stock_min || 0)) - (Number(b.stock_actual || 0) - Number(b.stock_min || 0)))
        .slice(0, 8)
        .map((x) => ({ sku: x.sku, nombre: x.nombre, stock_actual: Number(x.stock_actual || 0), stock_minimo: Number(x.stock_min || 0) }));
      const baja_rotacion = activeProds
        .filter((x) => Number(x.stock_actual || 0) > 0 && (Number(x.rotacion_anual || 0) === 0 || Number(x.dias_inventario || 0) > 60))
        .sort((a, b) => Number(b.dias_inventario || 9999) - Number(a.dias_inventario || 9999))
        .slice(0, 8)
        .map((x) => ({ sku: x.sku, nombre: x.nombre, stock_actual: Number(x.stock_actual || 0), dias_inventario: Number(x.dias_inventario || 0), rotacion_anual: Number(x.rotacion_anual || 0) }));
      const por_cobrar = (DB.ventas || [])
        .filter((v) => v.estado_pago === "Pendiente")
        .map((v) => {
          const d = new Date((v.fecha || todayIso()) + "T00:00:00");
          const dias = Math.max(0, Math.floor((today - d) / 86400000));
          return { id: v.id, fecha: v.fecha, cliente: v.cliente || "Sin nombre", monto: Number((Number(v.cantidad || 0) * Number(v.precio_unitario || 0)).toFixed(2)), dias };
        })
        .sort((a, b) => b.dias - a.dias)
        .slice(0, 8);
      return jsonResp({ reposicion, baja_rotacion, por_cobrar });
    }
    if (p === "/api/config" && method === "GET") return jsonResp(getConfig());
    if (p.startsWith("/api/config/profile/") && method === "POST") {
      const k = decodeURIComponent(p.split("/").pop());
      const emp = getEmp();
      const prof = buildTaxProfiles(emp.anio_fiscal)[k];
      if (!prof) return errResp("Perfil inválido", 400);
      emp.tipo_entidad = k;
      emp.margen_max_legal = prof.margen_max_legal;
      DB.impuestos_config = clone(prof.taxes);
      DB.impuestos_config_anual = (DB.impuestos_config_anual || []).filter((r) => Number(r.anio) !== yrKey(emp.anio_fiscal));
      for (const t of prof.taxes) DB.impuestos_config_anual.push({ anio: yrKey(emp.anio_fiscal), ...t });
      saveDB();
      return jsonResp(getConfig());
    }
    if (p.startsWith("/api/config/year/") && method === "POST") {
      const yr = yrKey(p.split("/").pop());
      const emp = getEmp();
      emp.anio_fiscal = yr;
      const saved = (DB.impuestos_config_anual || []).filter((r) => Number(r.anio) === yr);
      if (saved.length) DB.impuestos_config = clone(saved);
      else {
        const prof = buildTaxProfiles(yr)[emp.tipo_entidad] || buildTaxProfiles(yr).MIPYME;
        DB.impuestos_config = clone(prof.taxes);
        for (const t of prof.taxes) DB.impuestos_config_anual.push({ anio: yr, ...t });
      }
      saveDB();
      return jsonResp(getConfig());
    }
    if (p === "/api/config" && method === "PUT") {
      const emp = getEmp();
      for (const k of ["nombre", "nit", "margen_max_legal", "umbral_doc_gastos", "saldo_inicial_caja", "saldo_inicial_banco", "base_cess", "tasa_cambio_usd", "descap_aviso_pct", "descap_alerta_pct", "descap_ganancia_pct"]) {
        if (body[k] !== undefined && body[k] !== null) emp[k] = body[k];
      }
      if (Array.isArray(body.taxes)) {
        const yr = yrKey(emp.anio_fiscal);
        for (const t of body.taxes) {
          const row = (DB.impuestos_config || []).find((x) => x.codigo === t.codigo);
          if (row) { row.activo = t.activo ? 1 : 0; row.tasa_pct = Number(t.tasa_pct); }
          const arow = (DB.impuestos_config_anual || []).find((x) => Number(x.anio) === yr && x.codigo === t.codigo);
          if (arow) { arow.activo = t.activo ? 1 : 0; arow.tasa_pct = Number(t.tasa_pct); }
        }
      }
      saveDB();
      return jsonResp(getConfig());
    }

    // ADMINISTRACIÓN DE DATOS (zona de pruebas)
    function dataStats() {
      let kb = 0;
      try { kb = Math.round(((localStorage.getItem(STORE_KEY) || "").length * 2) / 1024); } catch (_) { kb = 0; }
      return {
        ventas: (DB.ventas || []).length,
        compras: (DB.compras || []).length,
        gastos: (DB.gastos || []).length,
        nominas: (DB.nominas || []).length,
        movimientos_caja: (DB.movimientos_caja || []).length,
        dj_escenarios: (DB.dj_escenarios || []).length,
        productos: (DB.productos || []).filter((x) => (x.activo ?? 1) === 1).length,
        clientes: (DB.clientes || []).filter((x) => (x.activo ?? 1) === 1).length,
        trabajadores: (DB.trabajadores || []).filter((x) => (x.activo ?? 1) === 1).length,
        ajustes_inventario: (DB.ajustes_inventario || []).length,
        storage_kb: kb,
      };
    }
    if (p === "/api/admin/stats" && method === "GET") return jsonResp(dataStats());
    if (p === "/api/admin/clear" && method === "POST") {
      const mode = body && body.mode === "all" ? "all" : "operations";
      const cleared = dataStats();
      DB.ventas = [];
      DB.compras = [];
      DB.gastos = [];
      DB.nominas = [];
      DB.movimientos_caja = [];
      DB.dj_escenarios = [];
      DB.dj_opciones_reales = {};
      DB.ajustes_inventario = [];
      for (const prod of DB.productos || []) {
        prod.stock_actual = 0;
        prod.costo_promedio = 0;
        prod.rotacion_anual = 0;
        prod.dias_inventario = 0;
      }
      if (mode === "all") {
        DB.productos = [];
        DB.clientes = [];
        DB.trabajadores = [];
        const emp = getEmp();
        emp.saldo_inicial_caja = 0;
        emp.saldo_inicial_banco = 0;
        emp.base_cess = 0;
      } else {
        for (const cli of DB.clientes || []) {
          cli.total_compras = 0;
          cli.por_cobrar = 0;
          cli.num_compras = 0;
          cli.ultima_compra = null;
          cli.segmento_rfm = "Nuevo";
        }
      }
      recalcAllProducts();
      recalcRfm();
      saveDB();
      return jsonResp({
        ok: true,
        mode,
        cleared,
        remaining: dataStats(),
        message: mode === "all"
          ? "Base vacía: se eliminaron todas las operaciones, productos, clientes y trabajadores."
          : "Operaciones eliminadas. Catálogo y configuración conservados.",
      });
    }

    // PRODUCTS
    if (p === "/api/products" && method === "GET") {
      recalcAllProducts();
      const rows = (DB.productos || []).filter((x) => (x.activo ?? 1) === 1).sort((a, b) => a.nombre.localeCompare(b.nombre));
      // Mismos campos derivados que backend_api.list_products (valoración landed, reposición, etc.)
      return jsonResp(rows.map((x) => {
        const lc = getLandedBreakdown(x.sku);
        return {
          ...x,
          costo_promedio_landed: Number(lc.landed.toFixed(4)),
          costo_compra_prom: Number(lc.avg_buy.toFixed(4)),
          flete_prom: Number(lc.avg_freight.toFixed(4)),
          costo_ultimo_compra: Number(lc.last_buy.toFixed(4)),
          flete_ultimo: Number(lc.last_freight.toFixed(4)),
          costo_reposicion_landed: Number(lc.last_landed.toFixed(4)),
        };
      }));
    }
    if (p === "/api/products" && method === "POST") {
      const sku = String(body.sku || "").trim();
      if (!sku) return errResp("SKU obligatorio");
      if ((DB.productos || []).some((x) => x.sku === sku && (x.activo ?? 1) === 1)) return errResp("SKU ya existe", 409);
      const st = Number(body.stock_actual || 0);
      const ci = Number(body.costo_inicial || 0);
      if (st > 0 && ci <= 0) return errResp("Para stock inicial mayor que 0 debes indicar un costo inicial positivo.");
      DB.productos.push({ sku, nombre: body.nombre, categoria: body.categoria || "General", unidad: body.unidad || "Unidad", precio_sugerido: Number(body.precio_sugerido || 0), stock_actual: st, stock_min: Number(body.stock_min || 0), costo_promedio: ci, rotacion_anual: 0, dias_inventario: 0, activo: 1 });
      if (st > 0) {
        DB.compras.push({ id: nextId(DB.compras), fecha: todayIso(), factura: "APERTURA", sku, cantidad: st, costo_unitario: ci, flete_asignado: 0, flete_criterio: "VALOR", estado_pago: "Apertura", medio_pago: "APERTURA", fecha_pago: todayIso(), documentado: 1 });
      }
      recalcAllProducts();
      saveDB();
      return jsonResp({ ok: true, sku });
    }
    if (p.startsWith("/api/products/") && (method === "PUT" || method === "DELETE")) {
      const sku = decodeURIComponent(p.slice("/api/products/".length));
      const prod = findProduct(sku) || findProduct(sku, { allowInactive: true });
      if (!prod) return errResp("Producto no encontrado", 404);
      if (method === "DELETE") { prod.activo = 0; saveDB(); return jsonResp({ ok: true }); }
      Object.assign(prod, { nombre: body.nombre ?? prod.nombre, categoria: body.categoria ?? prod.categoria, unidad: body.unidad ?? prod.unidad, precio_sugerido: Number(body.precio_sugerido ?? prod.precio_sugerido), stock_min: Number(body.stock_min ?? prod.stock_min) });
      saveDB();
      return jsonResp({ ok: true });
    }

    // AJUSTES DE INVENTARIO (mermas, roturas, conteo físico) — rastro de auditoría
    if (p === "/api/adjustments" && method === "GET") {
      const s = q("start"), e = q("end"), sku = q("sku");
      const pmap = productNameMap();
      const rows = (DB.ajustes_inventario || [])
        .filter((a) => inRange(a.fecha, s, e) && (!sku || a.sku === sku))
        .map((a) => ({ ...a, producto_nombre: pmap[a.sku] || a.sku }))
        .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
      return jsonResp(rows);
    }
    if (p === "/api/adjustments" && method === "POST") {
      const fecha = normDate(body.fecha);
      if (!fecha) return errResp("Fecha inválida (YYYY-MM-DD)");
      const prod = findProduct(String(body.sku || ""));
      if (!prod) return errResp("Producto no encontrado", 404);
      const tipo = String(body.tipo || "").toUpperCase();
      if (!["MERMA", "ROTURA", "CONTEO", "AJUSTE_POS", "AJUSTE_NEG"].includes(tipo)) return errResp("Tipo de ajuste inválido");
      const motivo = String(body.motivo || "").trim();
      if (!motivo) return errResp("El motivo del ajuste es obligatorio");
      const anterior = Number(prod.stock_actual || 0);
      const mov = Number(body.cantidad);
      let nuevo = anterior;
      if (tipo === "CONTEO") {
        if (!isFinite(mov) || mov < 0) return errResp("El stock contado debe ser un número mayor o igual a 0");
        nuevo = mov;
      } else {
        if (!isFinite(mov) || mov <= 0) return errResp("La cantidad debe ser mayor que 0");
        if (tipo === "AJUSTE_POS") nuevo = anterior + mov;
        else {
          if (mov > anterior) return errResp(`Stock insuficiente (${anterior} disponibles)`);
          nuevo = anterior - mov;
        }
      }
      const delta = Number((nuevo - anterior).toFixed(4));
      const id = nextId(DB.ajustes_inventario);
      const lc = getLandedBreakdown(prod.sku);
      const row = {
        id, fecha, sku: prod.sku, tipo, motivo,
        cantidad: Number(body.cantidad), delta,
        stock_anterior: anterior, stock_nuevo: Number(nuevo.toFixed(4)),
        costo_unitario: Number(lc.landed.toFixed(4)), creado: new Date().toISOString(),
      };
      DB.ajustes_inventario.push(row);
      prod.stock_actual = Number(nuevo.toFixed(4));
      recalcAllProducts(); saveDB();
      return jsonResp({ ok: true, id, ajuste: row });
    }

    // SALES
    if (p === "/api/sales" && method === "GET") {
      const s = q("start"), e = q("end"), est = q("estado");
      const pmap = productNameMap();
      const allRows = (DB.ventas || [])
        .filter((v) => inRange(v.fecha, s, e))
        .map((v) => ({ ...v, producto_nombre: pmap[v.sku] || v.sku, total: Number(v.cantidad) * Number(v.precio_unitario), utilidad: Number(v.cantidad) * (Number(v.precio_unitario) - Number(v.costo_historico || 0)) }))
        .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
      const totalPeriodo = allRows.reduce((t, r) => t + r.total, 0);
      const utilPeriodo = allRows.reduce((t, r) => t + r.utilidad, 0);
      const porCobrar = allRows.filter((r) => r.estado_pago === "Pendiente").reduce((t, r) => t + r.total, 0);
      const items = !est || est === "ALL" ? allRows : allRows.filter((r) => r.estado_pago === est);
      return jsonResp({
        items,
        summary: {
          total_periodo: Number(totalPeriodo.toFixed(2)),
          utilidad_periodo: Number(utilPeriodo.toFixed(2)),
          por_cobrar: Number(porCobrar.toFixed(2)),
          count: allRows.length,
        },
      });
    }
    if (p === "/api/sales" && method === "POST") {
      const fecha = normDate(body.fecha);
      if (!fecha) return errResp("Fecha inválida (YYYY-MM-DD)");
      const rawItems = Array.isArray(body.items) && body.items.length
        ? body.items
        : [{ sku: body.sku, cantidad: body.cantidad, precio_unitario: body.precio_unitario != null ? body.precio_unitario : body.precio }];
      if (!rawItems.length) return errResp("La venta debe tener al menos un producto.");
      const lines = [];
      const qtyBySku = {};
      for (const it of rawItems) {
        const sku = String((it && it.sku) || "").trim();
        const prod = findProduct(sku);
        if (!prod) return errResp("Producto no encontrado: " + (sku || "(vacío)"), 404);
        const qty = Number(it.cantidad != null ? it.cantidad : (it.qty != null ? it.qty : (it.cantidad || 0)));
        const precio = Number(it.precio_unitario != null ? it.precio_unitario : it.precio);
        if (!(qty > 0)) return errResp("La cantidad debe ser mayor que 0");
        if (!(precio > 0)) return errResp("El precio unitario debe ser mayor que 0");
        qtyBySku[sku] = (qtyBySku[sku] || 0) + qty;
        lines.push({ sku, prod, qty, precio });
      }
      for (const [sku, totalQty] of Object.entries(qtyBySku)) {
        const prod = findProduct(sku);
        if (totalQty > Number(prod.stock_actual || 0)) return errResp(`Stock insuficiente para ${prod.nombre || sku} (${prod.stock_actual} disponibles)`);
      }
      const met = body.metodo_pago || "Efectivo";
      const esCred = met.toLowerCase().includes("cred") || met.toLowerCase().includes("créd");
      const estado = esCred ? "Pendiente" : (body.estado_pago === "Pendiente" ? "Pendiente" : "Pagado");
      const cliente = String(body.cliente || "").trim();
      if (estado === "Pendiente") {
        if (isPublicoGeneral(cliente)) return errResp("Para una venta a crédito o pendiente selecciona un cliente registrado (no Público General).");
        if (!findActiveClient(cliente)) return errResp("El cliente seleccionado no está registrado o está inactivo.");
      }
      const clienteFinal = cliente || "Público General";
      const mp = normMedio(body.medio_pago) || medioFromMetodo(met);
      const ids = [];
      let totalVenta = 0;
      for (const ln of lines) {
        const lc = getLandedBreakdown(ln.sku);
        const id = nextId(DB.ventas);
        ids.push(id);
        totalVenta += ln.qty * ln.precio;
        DB.ventas.push({ id, fecha, sku: ln.sku, cantidad: ln.qty, precio_unitario: ln.precio, costo_historico: lc.landed, cliente: clienteFinal, metodo_pago: met, estado_pago: estado, medio_pago: mp, fecha_pago: estado === "Pagado" ? fecha : null });
        ln.prod.stock_actual = Number(ln.prod.stock_actual || 0) - ln.qty;
      }
      recalcAllProducts(); recalcRfm(); saveDB();
      return jsonResp({ ok: true, id: ids[0], ids, estado_pago: estado, total: Number(totalVenta.toFixed(2)) });
    }
    if (p.match(/^\/api\/sales\/\d+\/pay$/) && method === "PATCH") {
      const id = Number(p.split("/")[3]);
      const v = (DB.ventas || []).find((x) => Number(x.id) === id);
      if (!v) return errResp("Venta no encontrada", 404);
      v.estado_pago = "Pagado";
      v.fecha_pago = (body && body.fecha_pago ? normDate(body.fecha_pago) : null) || todayIso();
      if (body && body.medio_pago) v.medio_pago = normMedio(body.medio_pago) || v.medio_pago;
      saveDB();
      return jsonResp({ ok: true, fecha_pago: v.fecha_pago, medio_pago: v.medio_pago });
    }
    if (p.match(/^\/api\/sales\/\d+$/) && method === "DELETE") {
      const id = Number(p.split("/")[3]);
      const idx = (DB.ventas || []).findIndex((x) => Number(x.id) === id);
      if (idx < 0) return errResp("Venta no encontrada", 404);
      const v = DB.ventas[idx];
      const prod = findProduct(v.sku, { allowInactive: true });
      if (prod) prod.stock_actual = Number(prod.stock_actual || 0) + Number(v.cantidad || 0);
      DB.ventas.splice(idx, 1);
      recalcAllProducts(); recalcRfm(); saveDB();
      return jsonResp({ ok: true });
    }

    // PURCHASES
    if (p === "/api/purchases" && method === "GET") {
      const s = q("start"), e = q("end");
      const pmap = productNameMap();
      const rows = (DB.compras || [])
        .filter((c) => inRange(c.fecha, s, e))
        .map((c) => ({ ...c, producto_nombre: pmap[c.sku] || c.sku, costo_landed: Number(c.costo_unitario) + Number(c.flete_asignado || 0) }))
        .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
      return jsonResp(rows);
    }
    if (p === "/api/purchases" && method === "POST") {
      const fecha = normDate(body.fecha);
      if (!fecha) return errResp("Fecha inválida");
      const prod = findProduct(String(body.sku || ""));
      if (!prod) return errResp("Producto no encontrado", 404);
      const qty = Number(body.cantidad || 0);
      const cu = Number(body.costo_unitario || 0);
      const fl = Number(body.flete_total || 0);
      if (qty <= 0) return errResp("Cantidad debe ser mayor que 0");
      const id = nextId(DB.compras);
      const mp = normMedio(body.medio_pago) || "BANCO_FISCAL";
      DB.compras.push({ id, fecha, factura: body.factura || "S/N", sku: prod.sku, cantidad: qty, costo_unitario: cu, flete_asignado: Number((fl / qty).toFixed(4)), flete_criterio: "UNIDADES", estado_pago: body.estado_pago || "Pagado", medio_pago: mp, fecha_pago: (body.estado_pago || "Pagado") === "Pagado" ? fecha : null, documentado: body.documentado !== false ? 1 : 0 });
      prod.stock_actual = Number(prod.stock_actual || 0) + qty;
      recalcAllProducts(); saveDB();
      return jsonResp({ ok: true, id, flete_unitario: Number((fl / qty).toFixed(4)) });
    }
    if (p.match(/^\/api\/purchases\/\d+\/pay$/) && method === "PATCH") {
      const id = Number(p.split("/")[3]);
      const c = (DB.compras || []).find((x) => Number(x.id) === id);
      if (!c) return errResp("Compra no encontrada", 404);
      c.estado_pago = "Pagado";
      c.fecha_pago = (body && body.fecha_pago ? normDate(body.fecha_pago) : null) || todayIso();
      if (body && body.medio_pago) c.medio_pago = normMedio(body.medio_pago) || c.medio_pago;
      saveDB();
      return jsonResp({ ok: true, fecha_pago: c.fecha_pago, medio_pago: c.medio_pago });
    }
    if (p.match(/^\/api\/purchases\/\d+$/) && method === "DELETE") {
      const id = Number(p.split("/")[3]);
      const idx = (DB.compras || []).findIndex((x) => Number(x.id) === id);
      if (idx < 0) return errResp("Compra no encontrada", 404);
      const c = DB.compras[idx];
      const prod = findProduct(c.sku, { allowInactive: true });
      if (prod && Number(prod.stock_actual || 0) < Number(c.cantidad || 0)) {
        return errResp(`No se puede borrar esta compra: ya se vendieron unidades (stock actual: ${prod.stock_actual}, compra: ${c.cantidad}).`, 409);
      }
      if (prod) prod.stock_actual = Number(prod.stock_actual || 0) - Number(c.cantidad || 0);
      DB.compras.splice(idx, 1);
      recalcAllProducts(); saveDB();
      return jsonResp({ ok: true });
    }

    // EXPENSES
    if (p === "/api/expenses" && method === "GET") {
      const s = q("start"), e = q("end"), t = q("tipo");
      const allRows = (DB.gastos || [])
        .filter((g) => inRange(g.fecha, s, e))
        .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.id - a.id));
      const fijos = allRows.filter((g) => g.tipo === "Fijo").reduce((a, g) => a + Number(g.monto || 0), 0);
      const variables = allRows.filter((g) => g.tipo !== "Fijo").reduce((a, g) => a + Number(g.monto || 0), 0);
      const total = fijos + variables;
      const docSum = allRows.filter((g) => g.documentado).reduce((a, g) => a + Number(g.monto || 0), 0);
      const items = !t || t === "ALL" ? allRows : allRows.filter((g) => g.tipo === t);
      return jsonResp({
        items,
        summary: {
          total: Number(total.toFixed(2)),
          fijos: Number(fijos.toFixed(2)),
          variables: Number(variables.toFixed(2)),
          doc_pct: total > 0 ? Number(((docSum / total) * 100).toFixed(1)) : 100,
        },
      });
    }
    if (p === "/api/expenses" && method === "POST") {
      const fecha = normDate(body.fecha);
      if (!fecha) return errResp("Fecha inválida");
      const id = nextId(DB.gastos);
      DB.gastos.push({ id, fecha, categoria: body.categoria, tipo: body.tipo || "Variable", monto: Number(body.monto || 0), descripcion: body.descripcion || "", documentado: body.documentado !== false ? 1 : 0, deducible: body.deducible !== false ? 1 : 0, medio_pago: normMedio(body.medio_pago) || "EFECTIVO" });
      saveDB();
      return jsonResp({ ok: true, id });
    }
    if (p.match(/^\/api\/expenses\/\d+$/) && (method === "PUT" || method === "DELETE")) {
      const id = Number(p.split("/")[3]);
      const idx = (DB.gastos || []).findIndex((x) => Number(x.id) === id);
      if (idx < 0) return errResp("Gasto no encontrado", 404);
      if (method === "DELETE") { DB.gastos.splice(idx, 1); saveDB(); return jsonResp({ ok: true }); }
      Object.assign(DB.gastos[idx], { ...body, monto: Number(body.monto ?? DB.gastos[idx].monto), documentado: body.documentado ? 1 : 0, deducible: body.deducible ? 1 : 0 });
      saveDB();
      return jsonResp({ ok: true });
    }

    // CASHFLOW
    if (p === "/api/cashflow" && method === "GET") return jsonResp(calcCashflow(q("start"), q("end"), q("medio")));
    if (p === "/api/cashflow/manual" && method === "POST") {
      const fecha = normDate(body.fecha);
      if (!fecha) return errResp("Fecha inválida");
      const id = nextId(DB.movimientos_caja);
      DB.movimientos_caja.push({ id, fecha, concepto: body.concepto, tipo: body.tipo, actividad_ncc2: body.actividad_ncc2 || "OPERACION", medio: normMedio(body.medio) || "BANCO_FISCAL", monto: Number(body.monto), es_onat: 0 });
      saveDB();
      return jsonResp({ ok: true, id });
    }
    if (p === "/api/cashflow/onat" && method === "POST") {
      const fecha = normDate(body.fecha);
      if (!fecha) return errResp("Fecha inválida");
      const id = nextId(DB.movimientos_caja);
      DB.movimientos_caja.push({ id, fecha, concepto: body.concepto || "Pago ONAT", tipo: "EGRESO", actividad_ncc2: "OPERACION", medio: normMedio(body.medio) || "BANCO_FISCAL", monto: Number(body.monto), es_onat: 1 });
      saveDB();
      return jsonResp({ ok: true, id });
    }
    if (p.match(/^\/api\/cashflow\/manual\/\d+$/) && method === "DELETE") {
      const id = Number(p.split("/")[4]);
      DB.movimientos_caja = (DB.movimientos_caja || []).filter((x) => Number(x.id) !== id);
      saveDB();
      return jsonResp({ ok: true });
    }

    // DASHBOARD / INCOME / PROFITABILITY
    if (p === "/api/dashboard" && method === "GET") {
      const s = q("start"), e = q("end");
      const pf = periodFinancials(s, e);
      const cf = calcCashflow(s, e, "ALL");
      const byDay = {};
      for (const v of DB.ventas || []) {
        if (!inRange(v.fecha, s, e)) continue;
        const tot = Number(v.cantidad) * Number(v.precio_unitario);
        const ut = Number(v.cantidad) * (Number(v.precio_unitario) - Number(v.costo_historico || 0));
        if (!byDay[v.fecha]) byDay[v.fecha] = { ventas: 0, utilidad: 0 };
        byDay[v.fecha].ventas += tot;
        byDay[v.fecha].utilidad += ut;
      }
      const trend = Object.keys(byDay).sort().map((f) => ({ fecha: f, total: byDay[f].ventas, ventas: byDay[f].ventas, utilidad: byDay[f].utilidad }));
      const lowStock = (DB.productos || []).filter((x) => (x.activo ?? 1) === 1 && Number(x.stock_actual || 0) <= Number(x.stock_min || 0));
      return jsonResp({ ...pf, trend, low_stock: lowStock, efectivo_total: cf.saldo_final, reserva_onat: cf.reserva_onat, efectivo_libre: cf.efectivo_libre });
    }
    if (p === "/api/income-statement" && method === "GET") return jsonResp(periodFinancials(q("start"), q("end")));
    if (p === "/api/profitability" && method === "GET") {
      const s = q("start"), e = q("end");
      const pf = periodFinancials(s, e);
      const bySku = {};
      for (const v of DB.ventas || []) {
        if (!inRange(v.fecha, s, e)) continue;
        if (!bySku[v.sku]) bySku[v.sku] = { ventas: 0, ganancia: 0 };
        const tot = Number(v.cantidad) * Number(v.precio_unitario);
        const cst = Number(v.cantidad) * Number(v.costo_historico || 0);
        bySku[v.sku].ventas += tot;
        bySku[v.sku].ganancia += tot - cst;
      }
      const ranking = Object.entries(bySku).map(([sku, val]) => {
        const pr = findProduct(sku, { allowInactive: true });
        return { sku, nombre: pr ? pr.nombre : sku, ventas: val.ventas, ganancia: val.ganancia, margen_pct: val.ventas > 0 ? Number(((val.ganancia / val.ventas) * 100).toFixed(1)) : 0 };
      }).sort((a, b) => b.ganancia - a.ganancia);
      const valorInv = (DB.productos || []).filter((x) => (x.activo ?? 1) === 1).reduce((s, x) => s + Number(x.stock_actual || 0) * getLandedBreakdown(x.sku).landed, 0);
      return jsonResp({
        roi_pct: pf.costo_ventas + pf.g_tot > 0 ? Number(((pf.util_neta / (pf.costo_ventas + pf.g_tot)) * 100).toFixed(1)) : 0,
        ticket_promedio: pf.num_ventas > 0 ? Number((pf.ventas / pf.num_ventas).toFixed(2)) : 0,
        valor_inventario: Number(valorInv.toFixed(2)),
        util_neta: pf.util_neta,
        ranking,
      });
    }

    // COST SHEET & ANALYSIS
    if (p.startsWith("/api/cost-sheet/") && p !== "/api/cost-sheet/save" && method === "GET") {
      const sku = decodeURIComponent(p.slice("/api/cost-sheet/".length));
      const prod = findProduct(sku) || findProduct(sku, { allowInactive: true });
      if (!prod) return errResp("Producto no encontrado", 404);
      const lc = getLandedBreakdown(sku);
      const emp = getEmp();
      const act = getTaxesForYear(emp.anio_fiscal);
      const tasaVentasPct = ["VENTAS", "TERRITORIAL", "ING_PERS_CUENTA"].reduce((s, k) => s + (act[k] ? Number(act[k].tasa_pct || 0) : 0), 0);
      const yr = emp.anio_fiscal || new Date().getFullYear();
      const sYr = `${yr}-01-01`, eYr = `${yr}-12-31`;
      const gTotYr = (DB.gastos || []).filter((g) => inRange(g.fecha, sYr, eYr)).reduce((s, g) => s + Number(g.monto || 0), 0);
      const uTotYr = (DB.ventas || []).filter((v) => inRange(v.fecha, sYr, eYr)).reduce((s, v) => s + Number(v.cantidad || 0), 0);
      const overheadUnit = uTotYr > 0 ? Number((gTotYr / uTotYr).toFixed(2)) : 0;
      return jsonResp({
        producto: prod,
        avg_buy: lc.avg_buy,
        avg_freight: lc.avg_freight,
        last_buy: lc.last_buy,
        last_freight: lc.last_freight,
        last_landed: lc.last_landed,
        overhead_unit: overheadUnit,
        tasa_ventas_pct: tasaVentasPct,
      });
    }
    if (p === "/api/cost-sheet/save" && method === "POST") {
      const prod = findProduct(String(body.sku || "")) || findProduct(String(body.sku || ""), { allowInactive: true });
      if (prod && body.apply_price) prod.precio_sugerido = Number(body.precio_sugerido || prod.precio_sugerido);
      saveDB();
      return jsonResp({ ok: true });
    }
    if (p === "/api/analysis" && method === "GET") {
      const start = q("start") || `${getEmp().anio_fiscal}-01-01`;
      const end = q("end") || `${getEmp().anio_fiscal}-12-31`;
      const d1 = new Date(start + "T00:00:00"), d2 = new Date(end + "T00:00:00");
      const periodDays = Math.max(1, Math.round((d2 - d1) / 86400000) + 1);
      const d30 = new Date(d2); d30.setDate(d30.getDate() - 29);
      const s30 = d30.toISOString().slice(0, 10);
      const emp = getEmp();
      const yk = yrKey(Number(end.slice(0, 4)));
      const yrRule = FISCAL_YEAR_RULES[yk];
      const act = getTaxesForYear(yk);
      const rate = (c) => (act[c] ? Number(act[c].tasa_pct || 0) / 100 : 0);
      let t = rate("VENTAS") + rate("TERRITORIAL") + rate("ING_PERS_CUENTA");
      let tUtil = 0;
      if (act.UTILIDADES && act.UTILIDADES.base_calculo === "VENTAS_EXENTO") t += Number(act.UTILIDADES.tasa_pct || 0) / 100;
      else if (act.UTILIDADES && emp.tipo_entidad !== "TCP_GENERAL") tUtil = Number(act.UTILIDADES.tasa_pct || 0) / 100;

      const gP = (DB.gastos || []).filter((g) => inRange(g.fecha, start, end)).reduce((s, g) => s + Number(g.monto || 0), 0);
      const cP = (DB.ventas || []).filter((v) => inRange(v.fecha, start, end)).reduce((s, v) => s + Number(v.cantidad) * Number(v.costo_historico || 0), 0);
      const g30 = (DB.gastos || []).filter((g) => inRange(g.fecha, s30, end)).reduce((s, g) => s + Number(g.monto || 0), 0);
      const c30 = (DB.ventas || []).filter((v) => inRange(v.fecha, s30, end)).reduce((s, v) => s + Number(v.cantidad) * Number(v.costo_historico || 0), 0);

      const items = (DB.productos || []).filter((x) => (x.activo ?? 1) === 1).map((pr) => {
        const vs = (DB.ventas || []).filter((v) => v.sku === pr.sku && inRange(v.fecha, start, end));
        const vendidas = vs.reduce((s, v) => s + Number(v.cantidad || 0), 0);
        const ing = vs.reduce((s, v) => s + Number(v.cantidad || 0) * Number(v.precio_unitario || 0), 0);
        const cv = vs.reduce((s, v) => s + Number(v.cantidad || 0) * Number(v.costo_historico || 0), 0);
        const mb = ing - cv;
        const lc = getLandedBreakdown(pr.sku);
        const st = Number(pr.stock_actual || 0);
        const invC = st * lc.landed;
        const gmroi = invC > 0 && mb > 0 ? (mb * (365 / periodDays)) / invC : 0;
        const pProm = vendidas > 0 ? Number((ing / vendidas).toFixed(2)) : Number(pr.precio_sugerido || 0);
        const pAct = Number(pr.precio_sugerido || 0) || pProm;
        return {
          sku: pr.sku, nombre: pr.nombre, categoria: pr.categoria || "General", stock: st,
          compra: Number(lc.avg_buy.toFixed(4)), flete: Number(lc.avg_freight.toFixed(4)),
          compra_reposicion: Number(lc.last_buy.toFixed(4)), flete_reposicion: Number(lc.last_freight.toFixed(4)),
          landed_prom: Number(lc.landed.toFixed(4)), landed_reposicion: Number(lc.last_landed.toFixed(4)),
          vendidas, vendidas_mes_norm: Number((vendidas * (30 / periodDays)).toFixed(2)),
          ingresos_periodo: Number(ing.toFixed(2)), margen_bruto_periodo: Number(mb.toFixed(2)),
          gmroi: Number(gmroi.toFixed(2)), precio: pProm, precio_promedio_periodo: pProm, precio_actual: pAct,
        };
      });
      return jsonResp({
        start, end, period_days: periodDays, anio_fiscal: yk, tipo_entidad: emp.tipo_entidad,
        tasa_cambio_usd: emp.tasa_cambio_usd, tasa: t, tasa_util: tUtil,
        gastos_ratio: cP > 0 ? gP / cP : 0, gastos_ratio_30d: c30 > 0 ? g30 / c30 : 0,
        descap_aviso_pct: emp.descap_aviso_pct, descap_alerta_pct: emp.descap_alerta_pct, descap_ganancia_pct: emp.descap_ganancia_pct,
        minimo_exento_anual: yrRule.minimo_exento_anual,
        escala_dj_tramos: ESCALA_DJ_TRAMOS[yk].map(([l, r]) => [l === Infinity ? null : l, r]),
        compare_profiles: {
          tcp_general: { label: "TCP Régimen General", tasa_ventas_sin_cuenta: 0.10, tasa_cuenta: 0.05, tasa_ventas: 0.15, tasa_util: 0.0 },
          mipyme: { label: `MIPYME (${yrRule.utilidades_mipyme}% Util.)`, tasa_ventas: 0.11, tasa_util: yrRule.utilidades_mipyme / 100 },
        },
        items,
      });
    }

    // CLIENTS
    if (p === "/api/clients" && method === "GET") {
      recalcRfm();
      return jsonResp((DB.clientes || []).filter((x) => (x.activo ?? 1) === 1).sort((a, b) => (b.total_compras || 0) - (a.total_compras || 0)));
    }
    if (p === "/api/clients" && method === "POST") {
      const nom = String(body.nombre || "").trim();
      if (!nom) return errResp("Nombre obligatorio");
      if ((DB.clientes || []).some((x) => (x.activo ?? 1) === 1 && x.nombre.toLowerCase() === nom.toLowerCase())) return errResp("Ya existe un cliente con ese nombre", 409);
      const id = nextId(DB.clientes);
      DB.clientes.push({ id, nombre: nom, ci_nit: body.ci_nit || "", email: body.email || "", telefono: body.telefono || "", direccion: body.direccion || "", notas: body.notas || "", total_compras: 0, por_cobrar: 0, segmento_rfm: "Nuevo", activo: 1 });
      recalcRfm(); saveDB();
      return jsonResp({ ok: true, id });
    }
    if (p.match(/^\/api\/clients\/\d+$/) && (method === "PUT" || method === "DELETE")) {
      const id = Number(p.split("/")[3]);
      const cli = (DB.clientes || []).find((x) => Number(x.id) === id);
      if (!cli) return errResp("Cliente no encontrado", 404);
      if (method === "DELETE") { cli.activo = 0; saveDB(); return jsonResp({ ok: true }); }
      const nuevo = String(body.nombre || "").trim();
      if (nuevo && nuevo !== cli.nombre) {
        if ((DB.clientes || []).some((x) => x.id !== id && (x.activo ?? 1) === 1 && x.nombre.toLowerCase() === nuevo.toLowerCase())) return errResp("Ya existe otro cliente con ese nombre", 409);
        for (const v of DB.ventas || []) if (v.cliente === cli.nombre) v.cliente = nuevo;
        cli.nombre = nuevo;
      }
      Object.assign(cli, { ci_nit: body.ci_nit ?? cli.ci_nit, email: body.email ?? cli.email, telefono: body.telefono ?? cli.telefono, direccion: body.direccion ?? cli.direccion });
      recalcRfm(); saveDB();
      return jsonResp({ ok: true });
    }

    // PAYROLL
    if (p === "/api/payroll/workers" && method === "GET") {
      const yr = String(q("year") || getEmp().anio_fiscal);
      const emp = getEmp();
      const workers = (DB.trabajadores || []).filter((w) => (w.activo ?? 1) === 1).map((w) => ({
        ...w,
        salario_anual: (DB.nominas || []).filter((n) => Number(n.trabajador_id) === Number(w.id) && String(n.fecha_pago).startsWith(yr)).reduce((s, n) => s + Number(n.salario_bruto || 0), 0),
      })).sort((a, b) => a.nombre.localeCompare(b.nombre));
      return jsonResp({ year: Number(yr), tipo_entidad: emp.tipo_entidad, limite_tcp: emp.tipo_entidad.startsWith("TCP") ? 3 : null, workers });
    }
    if (p === "/api/payroll/workers" && method === "POST") {
      const emp = getEmp();
      if (emp.tipo_entidad.startsWith("TCP") && (DB.trabajadores || []).filter((x) => (x.activo ?? 1) === 1).length >= 3) {
        return errResp("En régimen TCP solo se permiten hasta 3 trabajadores contratados.", 400);
      }
      const id = nextId(DB.trabajadores);
      DB.trabajadores.push({ id, nombre: String(body.nombre || "").trim(), ci_nit: body.ci_nit || "", municipio: body.municipio || "", cargo: body.cargo || "", salario_base: Number(body.salario_base || 0), periodicidad: body.periodicidad || "Mensual", medio_pago: normMedio(body.medio_pago) || "EFECTIVO", fecha_alta: body.fecha_alta || todayIso(), activo: 1 });
      saveDB();
      return jsonResp({ ok: true, id });
    }
    if (p.match(/^\/api\/payroll\/workers\/\d+$/) && (method === "PUT" || method === "DELETE")) {
      const id = Number(p.split("/")[4]);
      const w = (DB.trabajadores || []).find((x) => Number(x.id) === id);
      if (!w) return errResp("Trabajador no encontrado", 404);
      if (method === "DELETE") { w.activo = 0; saveDB(); return jsonResp({ ok: true }); }
      Object.assign(w, { nombre: body.nombre ?? w.nombre, ci_nit: body.ci_nit ?? w.ci_nit, municipio: body.municipio ?? w.municipio, cargo: body.cargo ?? w.cargo, salario_base: Number(body.salario_base ?? w.salario_base), periodicidad: body.periodicidad ?? w.periodicidad, medio_pago: normMedio(body.medio_pago) || w.medio_pago, fecha_alta: body.fecha_alta ?? w.fecha_alta });
      saveDB();
      return jsonResp({ ok: true });
    }
    if (p === "/api/payroll/payments" && method === "GET") {
      const s = q("start"), e = q("end");
      const wmap = Object.fromEntries((DB.trabajadores || []).map((w) => [w.id, w]));
      const rows = (DB.nominas || []).filter((n) => inRange(n.fecha_pago, s, e)).map((n) => {
        const w = wmap[n.trabajador_id] || {};
        return { ...n, trabajador_nombre: w.nombre || "—", cargo: w.cargo || "", municipio: w.municipio || "", ci_nit: w.ci_nit || "" };
      }).sort((a, b) => (a.fecha_pago < b.fecha_pago ? 1 : a.fecha_pago > b.fecha_pago ? -1 : b.id - a.id));
      const sum = (k) => Number(rows.reduce((t, r) => t + Number(r[k] || 0), 0).toFixed(2));
      const ret = sum("retencion_ip"), cess = sum("contrib_esp_ss"), ft = sum("fuerza_trabajo"), ss = sum("seg_social");
      return jsonResp({
        payments: rows,
        resumen: { salario_bruto: sum("salario_bruto"), retencion_ip: ret, contrib_esp_ss: cess, fuerza_trabajo: ft, seg_social: ss, prov_vacaciones: sum("prov_vacaciones"), salario_neto: sum("salario_neto"), costo_total_empleador: sum("costo_total_empleador"), onat_nomina: Number((ret + cess + ft + ss).toFixed(2)) },
      });
    }
    if (p === "/api/payroll/payments" && method === "POST") {
      const fp = normDate(body.fecha_pago);
      if (!fp) return errResp("Fecha inválida");
      const w = (DB.trabajadores || []).find((x) => Number(x.id) === Number(body.trabajador_id));
      if (!w) return errResp("Trabajador no encontrado", 404);
      const calc = calcNominaLine(body.salario_bruto, getEmp().tipo_entidad, body.periodicidad || w.periodicidad, Number(String(fp).slice(0, 4)) || getEmp().anio_fiscal);
      const mp = normMedio(body.medio_pago) || w.medio_pago || "EFECTIVO";
      const gid = nextId(DB.gastos);
      DB.gastos.push({ id: gid, fecha: fp, categoria: "Nómina", tipo: "Fijo", monto: calc.salario_bruto, descripcion: `Nómina: ${w.nombre}${body.periodo ? " (" + body.periodo + ")" : ""}`, documentado: 1, deducible: 1, medio_pago: mp });
      const pid = nextId(DB.nominas);
      DB.nominas.push({ id: pid, trabajador_id: w.id, fecha_pago: fp, periodo: body.periodo || "", ...calc, medio_pago: mp, gasto_id: gid, notas: body.notas || "" });
      saveDB();
      return jsonResp({ ok: true, id: pid, gasto_id: gid, ...calc });
    }
    if (p.match(/^\/api\/payroll\/payments\/\d+$/) && method === "DELETE") {
      const id = Number(p.split("/")[4]);
      const idx = (DB.nominas || []).findIndex((x) => Number(x.id) === id);
      if (idx < 0) return errResp("Pago no encontrado", 404);
      const gid = DB.nominas[idx].gasto_id;
      DB.nominas.splice(idx, 1);
      if (gid) DB.gastos = (DB.gastos || []).filter((g) => Number(g.id) !== Number(gid));
      saveDB();
      return jsonResp({ ok: true });
    }

    // DECLARACIÓN JURADA
    if (p === "/api/dj/prefill" && method === "GET") {
      const emp = getEmp();
      const yr = Number(q("year") || emp.anio_fiscal);
      const yk = yrKey(yr);
      const yrRule = FISCAL_YEAR_RULES[yk];
      const s = `${yr}-01-01`, e = `${yr}-12-31`;
      const pf = periodFinancials(s, e);
      const gs = (DB.gastos || []).filter((g) => inRange(g.fecha, s, e));
      const gDoc = gs.filter((g) => g.documentado).reduce((a, b) => a + Number(b.monto || 0), 0);
      const gNoDoc = gs.filter((g) => !g.documentado).reduce((a, b) => a + Number(b.monto || 0), 0);
      const gDed = gs.filter((g) => g.deducible !== 0 && g.deducible !== false).reduce((a, b) => a + Number(b.monto || 0), 0);
      const gNoDed = gs.filter((g) => g.deducible === 0 || g.deducible === false).reduce((a, b) => a + Number(b.monto || 0), 0);
      const ns = (DB.nominas || []).filter((n) => inRange(n.fecha_pago, s, e));
      const nBruta = ns.reduce((a, b) => a + Number(b.salario_bruto || 0), 0);
      const nFt = ns.reduce((a, b) => a + Number(b.fuerza_trabajo || 0), 0);
      const nSs = ns.reduce((a, b) => a + Number(b.seg_social || 0), 0);
      const onat = (DB.movimientos_caja || []).filter((m) => m.es_onat && inRange(m.fecha, s, e)).reduce((a, b) => a + Number(b.monto || 0), 0);
      const trabs = (DB.trabajadores || []).filter((w) => (w.activo ?? 1) === 1).map((w) => ({
        nombre: w.nombre, municipio: w.municipio, ci_nit: w.ci_nit,
        salario_anual: ns.filter((n) => Number(n.trabajador_id) === Number(w.id)).reduce((a, b) => a + Number(b.salario_bruto || 0), 0),
      }));
      const impV = Number((pf.ventas * 0.10).toFixed(2));
      const terr = Number((pf.ventas * 0.01).toFixed(2));
      const realOptsAll = (DB.dj_opciones_reales || {})[String(yr)] || {};
      const pickRealOpts = (mk, fallback) => {
        const saved = realOptsAll[mk];
        if (!saved || typeof saved !== "object") return fallback;
        const out = { ...fallback };
        for (const k of ["bonif_pronto_pago", "bonif_electronico", "usar_regla_80_20"]) {
          if (typeof saved[k] === "boolean") out[k] = saved[k];
        }
        return out;
      };
      return jsonResp({
        year: yr, anio_fiscal: yk, tipo_entidad: emp.tipo_entidad,
        default_model: emp.tipo_entidad === "MIPYME" || emp.tipo_entidad === "CNA" ? "DJ-01" : "DJ-08",
        empresa: { nombre: emp.nombre, nit: emp.nit },
        minimo_exento: yrRule.minimo_exento_anual,
        escala_dj_tramos: ESCALA_DJ_TRAMOS[yk].map(([l, r]) => [l === Infinity ? null : l, r]),
        escala_dividendos: ESCALA_DIVIDENDOS,
        dj01: pickRealOpts("dj01", { ingresos_brutos: Number(pf.ventas.toFixed(2)), devoluciones: 0, impuesto_ventas: impV, costo_venta: Number(pf.costo_ventas.toFixed(2)), gastos_deducibles: Number(gDed.toFixed(2)), gastos_no_deducibles: Number(gNoDed.toFixed(2)), otros_tributos_ded: Number((terr + nFt + nSs).toFixed(2)), tasa_utilidades_pct: emp.tipo_entidad === "CNA" ? 25 : yrRule.utilidades_mipyme, pagos_a_cuenta: 0, bonif_pronto_pago: false, bonif_electronico: false }),
        dj08: pickRealOpts("dj08", { ingresos_brutos: Number(pf.ventas.toFixed(2)), gastos_justificados: Number(gDoc.toFixed(2)), gastos_no_justificados: Number(gNoDoc.toFixed(2)), tributos_pagados: Number((impV + nFt).toFixed(2)), pagos_a_cuenta: Number((pf.ventas * 0.05).toFixed(2)), retenciones: 0, usar_regla_80_20: true, bonif_pronto_pago: false, bonif_electronico: false }),
        socios: pickRealOpts("socios", { dividendos_brutos: Number(Math.max(0, pf.util_neta).toFixed(2)), cess_pagada: Number(pf.taxes.cess.toFixed(2)), retencion_anticipada: Number((Math.max(0, pf.util_neta) * 0.05).toFixed(2)), bonif_pronto_pago: false, bonif_electronico: false }),
        referencia: { nomina_bruta: Number(nBruta.toFixed(2)), nomina_ft: Number(nFt.toFixed(2)), nomina_ss: Number(nSs.toFixed(2)), pagos_onat_caja: Number(onat.toFixed(2)), utilidad_neta_erp: Number(pf.util_neta.toFixed(2)) },
        trabajadores: trabs,
      });
    }
    if (p === "/api/dj/real-options" && (method === "POST" || method === "PUT")) {
      const emp = getEmp();
      const yr = String(Number(body.year) || Number(emp.anio_fiscal));
      const map = { "DJ-01": "dj01", "DJ-08": "dj08", "SOCIOS": "socios", dj01: "dj01", dj08: "dj08", socios: "socios" };
      const mk = map[body.model];
      if (!mk) return errResp("Modelo inválido", 400);
      const src = body.options && typeof body.options === "object" ? body.options : {};
      const clean = {};
      for (const k of ["bonif_pronto_pago", "bonif_electronico", "usar_regla_80_20"]) {
        if (typeof src[k] === "boolean") clean[k] = src[k];
      }
      if (!DB.dj_opciones_reales || typeof DB.dj_opciones_reales !== "object") DB.dj_opciones_reales = {};
      if (!DB.dj_opciones_reales[yr] || typeof DB.dj_opciones_reales[yr] !== "object") DB.dj_opciones_reales[yr] = {};
      DB.dj_opciones_reales[yr][mk] = { ...(DB.dj_opciones_reales[yr][mk] || {}), ...clean };
      saveDB();
      return jsonResp({ ok: true, year: Number(yr), model: mk, options: DB.dj_opciones_reales[yr][mk] });
    }
    if (p === "/api/dj/scenarios" && method === "GET") {
      const yr = q("year"), mod = q("model");
      return jsonResp((DB.dj_escenarios || []).filter((x) => (!yr || Number(x.anio_fiscal) === Number(yr)) && (!mod || x.tipo_modelo === mod)).map((x) => ({ ...x, payload: x.payload || (x.payload_json ? JSON.parse(x.payload_json) : {}) })));
    }
    if (p === "/api/dj/scenarios" && method === "POST") {
      const id = nextId(DB.dj_escenarios);
      DB.dj_escenarios.push({ id, nombre: body.nombre, tipo_modelo: body.tipo_modelo, anio_fiscal: Number(body.anio_fiscal), payload: body.payload, payload_json: JSON.stringify(body.payload), created_at: todayIso() });
      saveDB();
      return jsonResp({ ok: true, id });
    }
    if (p.match(/^\/api\/dj\/scenarios\/\d+$/) && method === "DELETE") {
      const id = Number(p.split("/")[4]);
      DB.dj_escenarios = (DB.dj_escenarios || []).filter((x) => Number(x.id) !== id);
      saveDB();
      return jsonResp({ ok: true });
    }

    return errResp(`Ruta offline no implementada: ${method} ${p}`, 404);
  }

  // Interceptar fetch('/api/...') transparentemente
  const _origFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    const urlStr = typeof input === "string" ? input : (input && input.url) || "";
    if (urlStr.startsWith("/api/") || urlStr.includes("/api/")) {
      return handleApi(urlStr, init);
    }
    return _origFetch ? _origFetch(input, init) : Promise.reject(new Error("Offline fetch unavailable"));
  };

  // Helpers de respaldo / restauración / primera apertura
  const BACKUP_META_KEY = "erp_cuba_backup_meta_v1";

  function readBackupMeta() {
    try {
      const raw = localStorage.getItem(BACKUP_META_KEY);
      const m = raw ? JSON.parse(raw) : {};
      return m && typeof m === "object" && !Array.isArray(m) ? m : {};
    } catch (_) { return {}; }
  }
  function writeBackupMeta(m) {
    try { localStorage.setItem(BACKUP_META_KEY, JSON.stringify(m || {})); } catch (_) { /* metadato no crítico */ }
  }
  function initBackupMeta() {
    const m = readBackupMeta();
    if (!m.installedAt) {
      m.installedAt = new Date().toISOString();
      writeBackupMeta(m);
    }
    return m;
  }
  initBackupMeta();

  function clearDrafts() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf("erp_cuba_draft_") === 0) keys.push(k);
      }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
  }

  async function deliverFile(data, filename, title, text) {
    const Cap = window.Capacitor;
    const native = !!(Cap && typeof Cap.isNativePlatform === "function" && Cap.isNativePlatform());
    const P = Cap && Cap.Plugins;
    if (native) {
      if (!P || !P.Filesystem || !P.Share) {
        throw new Error("El respaldo nativo no está disponible en esta instalación (faltan los plugins Filesystem/Share).");
      }
      let uri = null;
      try {
        const res = await P.Filesystem.writeFile({ path: filename, data, directory: "CACHE", encoding: "utf8" });
        uri = res && res.uri;
      } catch (e) {
        throw new Error("No se pudo crear el archivo de respaldo: " + (e && e.message ? e.message : e));
      }
      if (!uri) throw new Error("El archivo de respaldo no devolvió una ruta válida.");
      try {
        await P.Share.share({ title, text, url: uri, dialogTitle: "Guardar o compartir respaldo" });
        return { status: "shared" };
      } catch (e) {
        const msg = String((e && e.message) || e);
        if (/cancel/i.test(msg)) return { status: "cancelled" };
        throw new Error("No se pudo abrir el menú para guardar/compartir el respaldo: " + msg);
      }
    }
    let downloaded = false;
    try {
      const blob = new Blob([data], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      downloaded = true;
    } catch (e) { downloaded = false; }
    if (downloaded) return { status: "downloaded" };
    if (window.UI && UI.backupFallback) {
      UI.backupFallback(data, filename);
      return { status: "manual" };
    }
    throw new Error("No se pudo exportar el respaldo en este navegador.");
  }

  function summarizeBackup(db) {
    const n = (k) => (Array.isArray(db[k]) ? db[k].length : 0);
    const emp = (db.empresa_config && db.empresa_config[0]) || {};
    return [
      `Negocio: ${emp.nombre || "(sin nombre)"}`,
      `Productos: ${n("productos")} · Clientes: ${n("clientes")} · Trabajadores: ${n("trabajadores")}`,
      `Ventas: ${n("ventas")} · Compras: ${n("compras")} · Gastos: ${n("gastos")} · Nóminas: ${n("nominas")}`,
      `Ajustes de inventario: ${n("ajustes_inventario")} · Escenarios DJ: ${n("dj_escenarios")}`,
    ].join("\n");
  }

  function validateBackup(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("El archivo no contiene un respaldo válido.");
    if (!Array.isArray(parsed.empresa_config) || !parsed.empresa_config.length) throw new Error("Al respaldo le falta la configuración del negocio (empresa_config).");
    for (const k of ["productos", "ventas", "compras", "gastos"]) {
      if (!Array.isArray(parsed[k])) throw new Error(`Al respaldo le falta la colección obligatoria: ${k}.`);
    }
    if (parsed.productos.some((p) => !p || typeof p !== "object" || !p.sku || !p.nombre)) throw new Error("El respaldo contiene productos con datos inválidos.");
    if (parsed.ventas.some((v) => !v || typeof v !== "object" || typeof v.fecha !== "string")) throw new Error("El respaldo contiene ventas con datos inválidos.");
    if (parsed.compras.some((c) => !c || typeof c !== "object" || typeof c.fecha !== "string")) throw new Error("El respaldo contiene compras con datos inválidos.");
    if (parsed.gastos.some((g) => !g || typeof g !== "object" || typeof g.fecha !== "string")) throw new Error("El respaldo contiene gastos con datos inválidos.");
    // Copia profunda para no mutar el objeto original durante la normalización
    const copy = JSON.parse(JSON.stringify(parsed));
    return normalizeDB(copy);
  }

  window.ERP_BACKUP = {
    getLastBackupTs: function () {
      const m = readBackupMeta();
      if (!m.lastExportAt) return 0;
      const t = new Date(m.lastExportAt).getTime();
      return isFinite(t) && t > 0 ? t : 0;
    },
    exportJson: async function () {
      const data = JSON.stringify(DB, null, 2);
      const filename = `erp_cuba_menta_respaldo_${todayIso()}.json`;
      const res = await deliverFile(data, filename, "Respaldo ERP Cuba Menta", "Respaldo de datos ERP Cuba Menta");
      if (res.status !== "cancelled") {
        const m = readBackupMeta();
        m.lastExportAt = new Date().toISOString();
        delete m.snoozeUntil;
        writeBackupMeta(m);
      }
      return res;
    },
    importJson: async function (file) {
      const text = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(new Error("No se pudo leer el archivo seleccionado."));
        r.readAsText(file);
      });
      if (!text.trim()) throw new Error("El archivo está vacío.");
      let parsed;
      try { parsed = JSON.parse(text); } catch (e) { throw new Error("El archivo no es un JSON válido."); }
      const normalized = validateBackup(parsed);
      const summaryNew = summarizeBackup(normalized);
      const summaryCur = summarizeBackup(DB);
      const message = `El archivo contiene:\n${summaryNew}\n\nDatos actuales que se reemplazarán:\n${summaryCur}\n\nSi la importación falla, tus datos actuales se conservan.`;
      const ok = window.UI && UI.confirm
        ? await UI.confirm({
            title: "Importar respaldo",
            message,
            confirmText: "Reemplazar datos",
            cancelText: "Cancelar",
            tone: "amber",
            icon: "upload",
          })
        : window.confirm(message);
      if (!ok) return { status: "cancelled" };
      const json = JSON.stringify(normalized);
      try {
        localStorage.setItem(STORE_KEY, json);
      } catch (e) {
        throw new Error("No hay espacio suficiente para importar el respaldo. Tus datos actuales no se modificaron.");
      }
      lastSavedJson = json;
      DB = normalized;
      DB_PROTECTED = false;
      STORAGE_ISSUE = null;
      window.ERP_STORAGE_ISSUE = null;
      clearDrafts();
      if (window.UI && UI.toast) UI.toast("Respaldo importado correctamente.");
      setTimeout(() => { try { location.reload(); } catch (_) {} }, 350);
      return { status: "imported" };
    },
    resetDemo: async function () {
      const message = "¿Restablecer a la base demo saludable (Mercado Central Habana 2026)? Se reemplazarán todos los datos actuales del ERP.";
      const ok = window.UI && UI.confirm
        ? await UI.confirm({ title: "Restablecer datos demo", message, confirmText: "Restablecer demo", cancelText: "Cancelar", tone: "amber", icon: "rotate-ccw" })
        : window.confirm(message);
      if (!ok) return { status: "cancelled" };
      const fresh = normalizeDB(clone(window.ERP_SEED_DATA || {}));
      if (DB_PROTECTED) {
        // El usuario eligió explícitamente reemplazar la base dañada protegida.
        // Escribir primero la base nueva: si falla (sin espacio), el original permanece intacto.
        const json = JSON.stringify(fresh);
        try { localStorage.setItem(STORE_KEY, json); }
        catch (e) { throw new Error("No hay espacio suficiente para restablecer la base demo. Tus datos actuales no se modificaron."); }
        lastSavedJson = json;
        DB = fresh;
        DB_PROTECTED = false;
      } else {
        saveDB(fresh);
      }
      const prevIssue = STORAGE_ISSUE;
      STORAGE_ISSUE = null;
      window.ERP_STORAGE_ISSUE = null;
      if (prevIssue && prevIssue.quarantineKey) {
        try { localStorage.removeItem(prevIssue.quarantineKey); } catch (_) {}
      }
      clearDrafts();
      try { location.reload(); } catch (_) {}
      return { status: "ok" };
    },
    chooseInitial: function (mode) {
      const fresh = mode === "demo" ? normalizeDB(clone(window.ERP_SEED_DATA || {})) : makeEmptyDB();
      const json = JSON.stringify(fresh);
      try { localStorage.setItem(STORE_KEY, json); }
      catch (e) { throw new Error("No se pudo guardar la base inicial: almacenamiento lleno o bloqueado."); }
      lastSavedJson = json;
      DB = fresh;
      DB_PROTECTED = false;
      const prevIssue = STORAGE_ISSUE;
      STORAGE_ISSUE = null;
      window.ERP_STORAGE_ISSUE = null;
      // La base nueva ya quedó guardada: recién ahora la copia dañada en cuarentena es prescindible.
      if (prevIssue && prevIssue.quarantineKey) {
        try { localStorage.removeItem(prevIssue.quarantineKey); } catch (_) {}
      }
      FIRST_RUN = false;
      window.ERP_FIRST_RUN = false;
      const m = readBackupMeta();
      m.installedAt = new Date().toISOString();
      writeBackupMeta(m);
      clearDrafts();
      return { status: "ok", mode };
    },
    corruptInfo: function () {
      return STORAGE_ISSUE ? JSON.parse(JSON.stringify(STORAGE_ISSUE)) : null;
    },
    exportCorruptRaw: async function () {
      if (!STORAGE_ISSUE) throw new Error("No hay una base dañada registrada.");
      let raw = null;
      try {
        if (STORAGE_ISSUE.quarantineKey) raw = localStorage.getItem(STORAGE_ISSUE.quarantineKey);
        if (raw == null) raw = localStorage.getItem(STORE_KEY);
      } catch (_) {}
      if (raw == null) throw new Error("La copia de la base dañada ya no está disponible.");
      return deliverFile(raw, `erp_cuba_menta_base_danada_${todayIso()}.txt`, "Base dañada ERP Cuba Menta", "Copia cruda de la base dañada");
    },
    discardCorrupt: function () {
      try { localStorage.removeItem(STORE_KEY); } catch (_) {}
      if (STORAGE_ISSUE && STORAGE_ISSUE.quarantineKey) {
        try { localStorage.removeItem(STORAGE_ISSUE.quarantineKey); } catch (_) {}
      }
      DB_PROTECTED = false;
      STORAGE_ISSUE = null;
      window.ERP_STORAGE_ISSUE = null;
      return { status: "ok" };
    },
    reminderInfo: function () {
      const m = initBackupMeta();
      const hasData = ["ventas", "compras", "gastos", "nominas", "movimientos_caja"].some((k) => (DB[k] || []).length > 0)
        || (DB.productos || []).length > 0 || (DB.clientes || []).length > 0;
      if (!hasData) return null;
      const now = Date.now();
      if (m.snoozeUntil && new Date(m.snoozeUntil).getTime() > now) return null;
      const lastAt = m.lastExportAt ? new Date(m.lastExportAt).getTime() : null;
      const since = lastAt || new Date(m.installedAt || now).getTime();
      const days = Math.floor((now - since) / 86400000);
      if (days < 7) return null;
      return { days, lastExportAt: m.lastExportAt || null, never: !lastAt };
    },
    snoozeReminder: function (days) {
      const m = readBackupMeta();
      const d = Number(days) > 0 ? Number(days) : 3;
      m.snoozeUntil = new Date(Date.now() + d * 86400000).toISOString();
      writeBackupMeta(m);
      return { status: "ok" };
    },
    lastExportLabel: function () {
      const m = readBackupMeta();
      if (!m.lastExportAt) return "Nunca";
      const d = new Date(m.lastExportAt);
      if (isNaN(d.getTime())) return "Nunca";
      const p = (n) => String(n).padStart(2, "0");
      return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
    },
  };
})();
