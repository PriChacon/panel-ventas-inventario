/* Motor de cálculo: sin DOM, para poder probarlo con Node.
   Un "modelo" guarda cada línea de venta en arreglos paralelos y las existencias por sucursal y producto. */
(function (raiz) {
  "use strict";
  const DIA = 86400000;
  const aUTC = iso => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a, m - 1, d); };
  const isoDe = ms => new Date(ms).toISOString().slice(0, 10);
  const suma = a => a.reduce((x, y) => x + y, 0);

  /* Convierte DATOS (o una importación) y los movimientos del usuario en un modelo consultable. */
  function crearModelo(D, movs = []) {
    const base = aUTC(D.inicio), hoy = Math.round((aUTC(D.fin) - base) / DIA);
    const iso = d => isoDe(base + d * DIA), nS = D.sucursales.length, nP = D.productos.length;
    const L = { dia: [], suc: [], prod: [], cant: [], precio: [], costo: [], tic: [] };
    const tickets = [];
    const anioDe = []; for (let d = 0; d <= hoy; d++) anioDe.push(iso(d).slice(0, 4));
    const precioEn = (p, d) => {
      const t = D.productos[p].precios, a = anioDe[d];
      return t[a] || t[Object.keys(t).sort().pop()];
    };
    const vender = (d, s, m, items, extra) => {
      const id = tickets.length, t = { id, dia: d, suc: s, metodo: m, items: [], total: 0, ...extra };
      for (let i = 0; i < items.length; i += 2) {
        const p = items[i], q = items[i + 1], [pr, co] = extra?.precios?.[i / 2] || precioEn(p, d);
        L.dia.push(d); L.suc.push(s); L.prod.push(p); L.cant.push(q); L.precio.push(pr); L.costo.push(co); L.tic.push(id);
        t.items.push([p, q, pr]); t.total += q * pr;
      }
      tickets.push(t);
    };
    D.ventas.forEach(v => vender(v[0], v[1], v[2], v[3], v[4] ? { precios: v[4] } : undefined));
    const stock = D.existencias.map(f => f.slice());
    const entradas = D.entradas.map(e => ({ dia: e[0], suc: e[1], prod: e[2], cant: e[3] }));
    const ajustes = [], recibidos = new Set();
    for (const m of movs) {
      if (m.tipo === "venta") {
        vender(hoy, m.suc, m.metodo, m.items.flat(), { mov: m.id });
        m.items.forEach(([p, q]) => stock[m.suc][p] -= q);
      } else if (m.tipo === "entrada") {
        m.items.forEach(([p, q]) => { stock[m.suc][p] += q; entradas.push({ dia: hoy, suc: m.suc, prod: p, cant: q, mov: m.id }); });
        if (m.camino != null) recibidos.add(m.camino);
      } else if (m.tipo === "ajuste") {
        m.items.forEach(([p, q]) => { stock[m.suc][p] += q; ajustes.push({ dia: hoy, suc: m.suc, prod: p, cant: q, motivo: m.motivo }); });
      }
    }
    const camino = D.camino.map((e, i) => ({ id: i, dia: e[0], suc: e[1], prod: e[2], cant: e[3] })).filter(e => !recibidos.has(e.id));
    return { D, L, tickets, stock, entradas, ajustes, camino, hoy, base, iso, nS, nP, precioEn };
  }

  /* filtro = {suc: -1 | n, cat: "" | texto, desde, hasta} */
  function filas(M, f) {
    const { L, D } = M, out = [];
    for (let i = 0; i < L.dia.length; i++)
      if (L.dia[i] >= f.desde && L.dia[i] <= f.hasta && (f.suc < 0 || L.suc[i] === f.suc) &&
          (!f.cat || D.productos[L.prod[i]].categoria === f.cat)) out.push(i);
    return out;
  }
  function resumen(M, f) {
    const { L } = M, tic = new Set(); let ventas = 0, costo = 0, unidades = 0;
    for (const i of filas(M, f)) { ventas += L.cant[i] * L.precio[i]; costo += L.cant[i] * L.costo[i]; unidades += L.cant[i]; tic.add(L.tic[i]); }
    return { ventas, costo, unidades, utilidad: ventas - costo, margen: ventas ? (ventas - costo) / ventas : 0,
             tickets: tic.size, promedio: tic.size ? ventas / tic.size : 0 };
  }
  /* Las mismas fechas, un año antes. Devuelve null si no hay datos completos para comparar. */
  function anioAntes(M, f) {
    const mover = d => { const x = M.iso(d); const a = +x.slice(0, 4) - 1; let r = x.slice(4); if (r === "-02-29") r = "-02-28"; return Math.round((aUTC(a + r) - M.base) / DIA); };
    const g = { ...f, desde: mover(f.desde), hasta: mover(f.hasta) };
    return g.desde < -1 ? null : { ...g, desde: Math.max(0, g.desde) };
  }
  /* Agrupa por una clave: "producto", "categoria", "sucursal" o "metodo". */
  function agrupar(M, f, por) {
    const { L, D } = M, m = new Map();
    const clave = { producto: i => L.prod[i], categoria: i => D.productos[L.prod[i]].categoria, sucursal: i => L.suc[i], metodo: i => M.tickets[L.tic[i]].metodo }[por];
    for (const i of filas(M, f)) {
      const k = clave(i), g = m.get(k) || { clave: k, ventas: 0, costo: 0, unidades: 0 };
      g.ventas += L.cant[i] * L.precio[i]; g.costo += L.cant[i] * L.costo[i]; g.unidades += L.cant[i]; m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.ventas - a.ventas);
  }
  /* Serie por "dia", "semana" (empieza lunes) o "mes". Incluye los períodos sin ventas. */
  function serie(M, f, paso) {
    const { L } = M, ini = d => {
      if (paso === "dia") return M.iso(d);
      if (paso === "mes") return M.iso(d).slice(0, 7);
      const ms = M.base + d * DIA; return isoDe(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DIA);
    };
    const m = new Map(), clave = [];
    for (let d = f.desde; d <= f.hasta; d++) { clave[d] = ini(d); if (!m.has(clave[d])) m.set(clave[d], 0); }
    for (const i of filas(M, f)) { const k = clave[L.dia[i]]; m.set(k, m.get(k) + L.cant[i] * L.precio[i]); }
    return [...m].map(([k, v]) => ({ clave: k, valor: v }));
  }
  /* Clases ABC: A acumula el 80 % de las ventas, B llega al 95 %, C es el resto. */
  function abc(M, f) {
    const g = agrupar(M, f, "producto"), total = suma(g.map(x => x.ventas)); let ac = 0;
    return g.map(x => { const antes = total ? ac / total : 0; ac += x.ventas; return { ...x, acumulado: total ? ac / total : 0, clase: antes < .8 ? "A" : antes < .95 ? "B" : "C" }; });
  }

  /* Cuánto cambió la demanda de cada categoría el año pasado entre los 60 días previos y el horizonte siguiente. */
  function factoresTemporada(M, horizonte) {
    const { L, D, hoy } = M, z = hoy - 364, antes = {}, luego = {}, out = {};
    if (z < 0) return out;
    const desde = Math.max(0, z - 59);
    for (let i = 0; i < L.dia.length; i++) {
      const d = L.dia[i], c = D.productos[L.prod[i]].categoria;
      if (d >= desde && d <= z) antes[c] = (antes[c] || 0) + L.cant[i];
      else if (d > z && d <= z + horizonte) luego[c] = (luego[c] || 0) + L.cant[i];
    }
    for (const c in antes) out[c] = Math.min(4, Math.max(.4, ((luego[c] || 0) / horizonte) / (antes[c] / (z - desde + 1))));
    return out;
  }
  /* Una fila por sucursal y producto con existencias, ritmo, estado y pedido sugerido.
     op = {suc, cat, cobertura, seguridad, temporada} */
  function inventario(M, op) {
    const { L, D, hoy } = M, vent = 60, vend = M.stock.map(f => f.map(() => 0));
    for (let i = 0; i < L.dia.length; i++) if (L.dia[i] > hoy - vent) vend[L.suc[i]][L.prod[i]] += L.cant[i];
    const via = M.stock.map(f => f.map(() => 0)); M.camino.forEach(e => via[e.suc][e.prod] += e.cant);
    const cache = {}, out = [], dias = Math.min(vent, hoy + 1);
    for (let s = 0; s < M.nS; s++) for (let p = 0; p < M.nP; p++) {
      const pr = D.productos[p]; if ((op.suc >= 0 && s !== op.suc) || (op.cat && pr.categoria !== op.cat)) continue;
      const prov = D.proveedores[pr.proveedor], hor = prov.entrega + op.cobertura;
      const fac = op.temporada ? ((cache[hor] ||= factoresTemporada(M, hor))[pr.categoria] || 1) : 1;
      const ritmo = vend[s][p] / dias, demanda = ritmo * fac, hay = M.stock[s][p], pos = hay + via[s][p];
      const minimo = Math.ceil(demanda * (prov.entrega + op.seguridad));
      const cubre = demanda > 0 ? hay / demanda : Infinity;
      const falta = demanda * (hor + op.seguridad) - pos;
      const sugerido = demanda > 0 && pos <= minimo && falta > 0 ? Math.ceil(falta / pr.empaque) * pr.empaque : 0;
      const estado = hay <= 0 ? "agotado" : cubre < prov.entrega ? "critico" : hay <= minimo ? "reponer" : cubre > 120 ? "exceso" : "bien";
      const [precio, costo] = M.precioEn(p, hoy);
      out.push({ suc: s, prod: p, hay, via: via[s][p], ritmo, demanda, factor: fac, minimo, cubre, estado, sugerido, precio, costo, valor: Math.max(0, hay) * costo });
    }
    return out;
  }
  /* Existencias al cierre de cada día, calculadas hacia atrás desde hoy. */
  function historial(M, s, p, dias) {
    const n = Math.min(dias, M.hoy + 1), cambio = new Array(n).fill(0), z = M.hoy - n + 1, { L } = M;
    for (let i = 0; i < L.dia.length; i++) if (L.prod[i] === p && L.suc[i] === s && L.dia[i] >= z) cambio[L.dia[i] - z] -= L.cant[i];
    for (const e of [...M.entradas, ...M.ajustes]) if (e.prod === p && e.suc === s && e.dia >= z) cambio[e.dia - z] += e.cant;
    const out = new Array(n); let q = M.stock[s][p];
    for (let i = n - 1; i >= 0; i--) { out[i] = { clave: M.iso(z + i), valor: q }; q -= cambio[i]; }
    return out;
  }

  /* CSV: acepta coma o punto y coma, y comillas dobles. */
  function leerCSV(txt) {
    const cab = txt.split(/\r?\n/, 1)[0], sep = (cab.match(/;/g) || []).length > (cab.match(/,/g) || []).length ? ";" : cab.includes("\t") ? "\t" : ",";
    const filas = []; let f = [], c = "", q = false;
    for (let i = 0; i < txt.length; i++) {
      const x = txt[i];
      if (q) { if (x === '"') { if (txt[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
      else if (x === '"') q = true;
      else if (x === sep) { f.push(c); c = ""; }
      else if (x === "\n") { f.push(c); filas.push(f); f = []; c = ""; }
      else if (x !== "\r") c += x;
    }
    if (c || f.length) { f.push(c); filas.push(f); }
    return filas.filter(r => r.some(v => v.trim()));
  }
  const COLUMNAS = ["fecha", "sucursal", "producto", "categoria", "cantidad", "precio", "costo", "existencias"];
  function importar(txt) {
    const F = leerCSV(txt), limpio = s => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (F.length < 2) throw new Error("Pega la fila de encabezados y al menos una venta.");
    const cab = F[0].map(limpio), pos = Object.fromEntries(COLUMNAS.map(c => [c, cab.indexOf(c)]));
    const faltan = COLUMNAS.slice(0, 6).filter(c => pos[c] < 0);
    if (faltan.length) throw new Error("Faltan columnas: " + faltan.join(", ") + ".");
    const num = (v, n, col, vacio) => {
      if (v == null || v.trim() === "") { if (vacio !== undefined) return vacio; }
      const x = Number(String(v).replace(/[₡$\s]/g, "").replace(",", "."));
      if (!isFinite(x) || x < 0 || v == null || v.trim() === "") throw new Error(`Fila ${n}: "${v ?? ""}" no es un número válido en ${col}.`);
      return x;
    };
    const suc = [], cats = new Map(), prod = [], exist = {}, reg = [];
    F.slice(1).forEach((r, k) => {
      const n = k + 2, v = c => pos[c] < 0 ? undefined : (r[pos[c]] ?? "").trim(), fecha = v("fecha");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || isNaN(aUTC(fecha)) || isoDe(aUTC(fecha)) !== fecha) throw new Error(`Fila ${n}: la fecha "${fecha}" debe ser AAAA-MM-DD.`);
      if (!v("producto") || !v("sucursal")) throw new Error(`Fila ${n}: falta el producto o la sucursal.`);
      let s = suc.indexOf(v("sucursal")); if (s < 0) s = suc.push(v("sucursal")) - 1;
      let p = cats.get(v("producto"));
      if (p === undefined) { p = prod.length; cats.set(v("producto"), p); prod.push({ sku: "P-" + String(p + 1).padStart(3, "0"), nombre: v("producto"), categoria: v("categoria") || "Sin categoría", proveedor: 0, empaque: 1, precios: {} }); }
      const cant = num(v("cantidad"), n, "cantidad"), pr = num(v("precio"), n, "precio"), co = num(v("costo"), n, "costo", 0);
      if (!Number.isInteger(cant) || cant < 1) throw new Error(`Fila ${n}: la cantidad debe ser un entero mayor que cero.`);
      if (v("existencias")) exist[s + "," + p] = num(v("existencias"), n, "existencias");
      reg.push({ fecha, s, p, cant, pr, co });
    });
    reg.sort((a, b) => a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0);
    const inicio = reg[0].fecha, fin = reg[reg.length - 1].fecha, b = aUTC(inicio);
    if ((aUTC(fin) - b) / DIA > 3700) throw new Error("Las fechas abarcan más de diez años. Revisa que no haya un año mal escrito.");
    reg.forEach(r => prod[r.p].precios = { [fin.slice(0, 4)]: [r.pr, r.co] });
    return { inicio, fin, metodos: ["Sin indicar"], sucursales: suc, proveedores: [{ nombre: "Proveedor general", entrega: 7 }], productos: prod,
      existencias: suc.map((_, s) => prod.map((_, p) => exist[s + "," + p] ?? 0)), entradas: [], camino: [],
      ventas: reg.map(r => [Math.round((aUTC(r.fecha) - b) / DIA), r.s, 0, [r.p, r.cant], [[r.pr, r.co]]]) };
  }
  /* El apóstrofo inicial evita que Excel ejecute un texto importado como fórmula. */
  const celda = v => { let s = String(v ?? ""); if (typeof v !== "number" && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const aCSV = filas => filas.map(f => f.map(celda).join(",")).join("\n");

  const Motor = { crearModelo, filas, resumen, anioAntes, agrupar, serie, abc, factoresTemporada, inventario, historial, importar, leerCSV, aCSV, COLUMNAS };
  if (typeof module !== "undefined") module.exports = Motor; else raiz.Motor = Motor;
})(typeof window !== "undefined" ? window : globalThis);
