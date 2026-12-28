/* Interfaz: lee el estado, pide cálculos a Motor y dibuja la sección activa. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), vista = $("vista");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (n, d = 0) => n.toLocaleString("es-CR", { maximumFractionDigits: d, minimumFractionDigits: d });
  const col = n => (n < 0 ? "−" : "") + "₡" + num(Math.abs(Math.round(n)));
  const corto = (n, entero) => Math.abs(n) >= 1e6 ? `₡${num(n / 1e6, Math.abs(n) < 1e8 && !entero ? 1 : 0)}\u00a0M` : Math.abs(n) >= 1e4 ? `₡${num(n / 1e3)}\u00a0mil` : col(n);
  const pct = (n, d = 0) => num(Math.abs(n) * 100, d) + "\u00a0%";
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const fecha = (iso, largo) => { const [a, m, d] = iso.split("-"); return d ? `${+d} ${MES[m - 1]}${largo ? " " + a : ""}` : `${MES[m - 1]} ${largo ? a : a.slice(2)}`; };

  /* ---------- estado guardado en este navegador ---------- */
  const CLAVE = "panel-renglon-v1";
  const inicial = () => ({ periodo: "90", suc: -1, cat: "", movs: [], sig: 1, cobertura: 30, seguridad: 7, temporada: true, borrador: { tipo: "venta", suc: 0, metodo: 0, motivo: "Producto dañado", items: [] }, csv: "" });
  let E = inicial(), sinGuardar = false;
  try { E = Object.assign(inicial(), JSON.parse(localStorage.getItem(CLAVE) || "{}")); } catch (e) { sinGuardar = true; }
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(E)); sinGuardar = false; } catch (e) { sinGuardar = true; } };
  let D = DATOS, M;
  const armar = () => {
    if (E.csv) try { D = Motor.importar(E.csv); } catch (e) { E.csv = ""; E.movs = []; D = DATOS; }
    else D = DATOS;
    M = Motor.crearModelo(D, E.movs);
    if (E.suc >= M.nS) E.suc = -1;
    if (E.cat && !categorias().includes(E.cat)) E.cat = "";
    if (E.borrador.suc >= M.nS) E.borrador.suc = 0;
  };
  const categorias = () => [...new Set(D.productos.map(p => p.categoria))];
  const U = { orden: "cubre", asc: true, estado: "", buscar: "", buscarT: "", pag: 0, paso: "", pedido: {}, soltar: null };
  let descargas = null;
  if (window.claude?.use) window.claude.use("downloads").then(d => { descargas = d; }).catch(() => {});

  const avisar = t => { $("aviso").textContent = t; clearTimeout(avisar.t); avisar.t = setTimeout(() => $("aviso").textContent = "", 4500); };
  async function descargar(nombre, filas) {
    const texto = "\ufeff" + Motor.aCSV(filas);
    try {
      if (window.claude?.use) {
        if (!descargas) return copiar(Motor.aCSV(filas), "La descarga no está disponible aquí. Copié el CSV al portapapeles.");
        await descargas.save({ filename: nombre, data: new Blob([texto], { type: "text/csv" }) });
      } else {
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto], { type: "text/csv" })); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } catch (e) { avisar("No se guardó el archivo."); }
  }
  async function copiar(t, ok) { try { await navigator.clipboard.writeText(t); avisar(ok); } catch (e) { avisar("El navegador no permitió copiar."); } }

  const rango = () => {
    const hasta = M.hoy; let desde = 0;
    if (E.periodo === "anio") { const a = M.iso(hasta).slice(0, 4); desde = hasta; while (desde > 0 && M.iso(desde - 1).slice(0, 4) === a) desde--; }
    else if (E.periodo !== "todo") desde = Math.max(0, hasta - E.periodo + 1);
    return { suc: E.suc, cat: E.cat, desde, hasta };
  };
  const opInv = () => ({ suc: E.suc, cat: E.cat, cobertura: E.cobertura, seguridad: E.seguridad, temporada: E.temporada });
  const cambio = (a, b) => b ? (a - b) / b : null;
  const flecha = c => c == null ? "" : `<span class="${c >= 0 ? "sube" : "baja"}">${c >= 0 ? "▲" : "▼"} ${pct(c, 1)}</span>`;
  const ICONO = { agotado: "M3 3l10 10M13 3L3 13", critico: "M8 2v7M8 12.5v1", reponer: "M8 13V3M4 7l4-4 4 4", bien: "M2.5 8.5l3.5 3.5 7.5-8", exceso: "M2 5h12M2 8h12M2 11h12" };
  const NOMBRE = { agotado: "Agotado", critico: "Crítico", reponer: "Por reponer", bien: "Bien", exceso: "Exceso" };
  const estado = e => `<span class="est ${e}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ICONO[e]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>${NOMBRE[e]}</span>`;
  const cubre = x => x.hay <= 0 ? "0 días" : !isFinite(x.cubre) ? "Sin ventas" : x.cubre > 365 ? "Más de un año" : num(Math.floor(x.cubre)) + (Math.floor(x.cubre) === 1 ? " día" : " días");
  const barras = (l, max) => `<ul class="barras">${l.map(x => `<li><span><b>${esc(x.nombre)}</b> ${x.extra || ""}</span><span>${x.valor}</span><div class="b"><i style="width:${max ? Math.max(0, x.n) / max * 100 : 0}%"></i></div></li>`).join("")}</ul>`;
  const vacio = t => `<p class="vacio">${t}</p>`;

  function grafico(caja, f, g, paso, alto) {
    const a = Motor.serie(M, f, paso), b = g ? Motor.serie(M, g, paso) : [];
    const anio = M.iso(f.hasta).slice(0, 4), larga = k => paso === "semana" ? "Semana del " + fecha(k, 1) : fecha(k, 1);
    const series = [{ nombre: g ? anio : "Ventas", color: "var(--serie)", valores: a.map(x => x.valor), relleno: true }];
    if (g) series.unshift({ nombre: String(anio - 1), color: "var(--antes)", valores: a.map((_, i) => b[i]?.valor ?? null) });
    Graficos.lineas(caja, a.map(x => ({ corta: fecha(x.clave), larga: larga(x.clave) })), series, { titulo: "Ventas por " + (paso === "dia" ? "día" : paso), formato: col, eje: v => v ? corto(v, v % 1e6 === 0) : "0", alto });
    return { a, b, series };
  }
  const leyenda = g => g ? `<div class="ley"><span><i style="background:var(--serie)"></i>${M.iso(M.hoy).slice(0, 4)}</span><span><i style="background:var(--antes)"></i>Mismas fechas de ${M.iso(M.hoy).slice(0, 4) - 1}</span></div>` : "";

  /* ---------- secciones ---------- */
  const V = {
    resumen() {
      const f = rango(), g = E.periodo === "todo" ? null : Motor.anioAntes(M, f), r = Motor.resumen(M, f), q = g && Motor.resumen(M, g), c = q ? cambio(r.ventas, q.ventas) : null;
      const inv = Motor.inventario(M, opInv()), urg = inv.filter(x => x.estado === "agotado" || x.estado === "critico").sort((a, b) => b.demanda * b.precio - a.demanda * a.precio), ago = inv.filter(x => x.estado === "agotado").length;
      const grupo = (por, nombre) => { const antes = g ? new Map(Motor.agrupar(M, g, por).map(x => [x.clave, x.ventas])) : null; return Motor.agrupar(M, f, por).map(x => ({ nombre: nombre(x.clave), n: x.ventas, valor: corto(x.ventas), c: antes ? cambio(x.ventas, antes.get(x.clave) || 0) : null })).map(x => ({ ...x, extra: flecha(x.c) })); };
      const S = grupo("sucursal", k => D.sucursales[k]), C = grupo("categoria", k => k), peor = S.filter(x => x.c != null).sort((a, b) => a.c - b.c)[0];
      const titulo = !r.ventas ? "No hay ventas con estos filtros" : c == null ? `${corto(r.ventas)} en ventas` : Math.abs(c) < .005 ? "Las ventas se mantienen igual que hace un año" : `Las ventas ${c > 0 ? "suben" : "bajan"} ${pct(c, 1)} frente a hace un año`;
      const frase = [E.suc < 0 && peor && peor.c < 0 && c > 0 ? `${peor.nombre} va en contra: baja ${pct(peor.c, 1)}.` : "", ago ? `${ago === 1 ? "Hay 1 producto agotado" : `Hay ${ago} productos agotados`}${E.suc < 0 && M.nS > 1 ? ", contando cada sucursal por separado" : ""}.` : "No hay productos agotados."].join(" ");
      const m0 = Math.max(0, M.hoy - 364), cats = categorias().filter(x => !E.cat || x === E.cat);
      const calor = M.hoy >= 364 ? cats.map(k => ({ k, s: Motor.serie(M, { suc: E.suc, cat: k, desde: m0, hasta: M.hoy }, "mes").slice(-12) })) : [];
      const d = q ? { v: flecha(c), u: flecha(cambio(r.utilidad, q.utilidad)), p: flecha(cambio(r.promedio, q.promedio)) } : {};
      vista.innerHTML = `<div class="cab"><h1>${esc(titulo)}</h1><p>${esc(frase)}</p></div>
        <section><dl class="cifras"><div><dt>Ventas</dt><dd>${corto(r.ventas)}</dd><dd>${d.v || num(r.tickets) + " tiquetes"}</dd></div><div><dt>Utilidad bruta</dt><dd>${corto(r.utilidad)}</dd><dd>${d.u || ""} Margen ${pct(r.margen, 1)}</dd></div><div><dt>Compra promedio</dt><dd>${col(r.promedio)}</dd><dd>${d.p || num(r.unidades) + " unidades"}</dd></div><div><dt>Inventario al costo</dt><dd>${corto(inv.reduce((a, x) => a + x.valor, 0))}</dd><dd>${urg.length} por atender ya</dd></div></dl>
        <div style="margin-top:20px">${leyenda(g)}<div id="g1"></div></div></section>
        <div class="dos"><section><h2>Por sucursal</h2>${barras(S, Math.max(0, ...S.map(x => x.n)))}</section><section><h2>Por categoría</h2>${barras(C, Math.max(0, ...C.map(x => x.n)))}</section></div>
        <section><h2>Lo más urgente en inventario</h2><p class="nota">Primero lo que más ventas pone en riesgo.</p>${urg.length ? `<table class="pila"><thead><tr><th>Producto<th>Sucursal<th>Estado<th class="n">Existencias<th class="n">Venta diaria en riesgo</tr></thead><tbody>${urg.slice(0, 6).map(x => `<tr><td>${boton(x)}<td data-l="Sucursal">${esc(D.sucursales[x.suc])}<td data-l="Estado">${estado(x.estado)}<td class="n" data-l="Existencias">${num(x.hay)}<td class="n" data-l="Venta diaria en riesgo">${col(x.demanda * x.precio)}</tr>`).join("")}</tbody></table><p style="margin-top:12px"><a href="#reposicion">Ver el pedido sugerido</a></p>` : vacio("Nada urgente por ahora.")}</section>
        ${calor.length ? `<section><h2>Cuándo se vende cada categoría</h2><p class="nota">1,0 es el mes promedio de la categoría en los últimos 12 meses. Más oscuro, más ventas.</p><div class="scroll"><table class="calor"><thead><tr><th>Categoría</th>${calor[0].s.map(x => `<th>${fecha(x.clave)}</th>`).join("")}</tr></thead><tbody>${calor.map(({ k, s }) => { const p = s.reduce((a, x) => a + x.valor, 0) / s.length || 1; return `<tr><td>${esc(k)}</td>${s.map(x => { const v = x.valor / p, t = Math.min(1, v / 3); return `<td style="background:color-mix(in srgb,var(--tinta) ${Math.round(t * 100)}%,var(--sup));color:${t > .65 ? "#fff" : "var(--ink)"}">${num(v, 1)}</td>`; }).join("")}</tr>`; }).join("")}</tbody></table></div></section>` : ""}`;
      grafico($("g1"), f, g, E.periodo === "30" ? "dia" : E.periodo === "90" ? "semana" : f.hasta - f.desde > 120 ? "mes" : "dia", 320);
    },
    ventas() {
      const f = rango(), g = E.periodo === "todo" ? null : Motor.anioAntes(M, f), largo = f.hasta - f.desde, paso = U.paso || (largo > 200 ? "mes" : largo > 60 ? "semana" : "dia");
      const A = Motor.abc(M, f), cl = ["A", "B", "C"].map(k => { const l = A.filter(x => x.clase === k); return { k, n: l.length, v: l.reduce((a, x) => a + x.ventas, 0) }; }), tot = cl.reduce((a, x) => a + x.v, 0);
      const met = Motor.agrupar(M, f, "metodo"), r = Motor.resumen(M, f);
      vista.innerHTML = `<div class="cab"><h1>${tot ? `${cl[0].n} de ${A.length} productos ${cl[0].n === 1 ? "hace" : "hacen"} el ${pct(cl[0].v / tot)} de las ventas` : "No hay ventas con estos filtros"}</h1></div>
        <section><div class="chips" role="group" aria-label="Agrupar por">${[["dia", "Por día"], ["semana", "Por semana"], ["mes", "Por mes"]].map(([k, t]) => `<button type="button" data-paso="${k}" aria-pressed="${k === paso}">${t}</button>`).join("")}</div><div style="margin-top:12px">${leyenda(g)}<div id="g1"></div></div><details><summary>Ver los valores en tabla</summary><div id="tabla-serie"></div></details></section>
        <div class="dos"><section><h2>Productos por ventas</h2><p class="nota">Clase A: el primer 80 % de las ventas. B: hasta el 95 %. C: el resto.</p>${A.length ? `<table class="pila"><thead><tr><th>Producto<th>Clase<th class="n">Ventas<th class="n">Margen</tr></thead><tbody>${A.slice(0, U.todos ? 999 : 12).map(x => `<tr><td>${esc(D.productos[x.clave].nombre)}<small>${num(x.unidades)} unidades</small><td data-l="Clase">${x.clase}<td class="n" data-l="Ventas">${corto(x.ventas)}<td class="n" data-l="Margen">${x.ventas ? pct((x.ventas - x.costo) / x.ventas) : "0 %"}</tr>`).join("")}</tbody></table>${A.length > 12 ? `<p style="margin-top:12px"><button type="button" id="todos">${U.todos ? "Ver solo los primeros 12" : `Ver los ${A.length} productos`}</button></p>` : ""}` : vacio("Cambia los filtros para ver productos.")}</section>
        <section><h2>Cómo pagan</h2>${barras(met.map(x => ({ nombre: D.metodos[x.clave], n: x.ventas, valor: r.ventas ? pct(x.ventas / r.ventas) : "0 %", extra: "" })), met[0]?.ventas)}</section></div>
        <section><h2>Tiquetes</h2><div class="fila" style="margin:10px 0"><label style="flex:1 1 220px">Buscar por número o producto<input id="buscarT" type="search" value="${esc(U.buscarT)}"></label><button type="button" id="csvV">Descargar CSV</button></div><div id="tiq"></div></section>`;
      const s = grafico($("g1"), f, g, paso, 320);
      $("tabla-serie").innerHTML = `<table><thead><tr><th>Período<th class="n">Ventas${g ? '<th class="n">Un año antes' : ""}</tr></thead><tbody>${s.a.map((x, i) => `<tr><td>${fecha(x.clave, 1)}<td class="n">${col(x.valor)}${g ? `<td class="n">${s.b[i] ? col(s.b[i].valor) : "—"}` : ""}</tr>`).join("")}</tbody></table>`;
      const vis = new Set(Motor.filas(M, f).map(i => M.L.tic[i])), base = M.tickets.filter(t => vis.has(t.id)).reverse();
      const pinta = () => {
        const b = U.buscarT.trim().toLowerCase(), l = !b ? base : base.filter(t => String(t.id + 1) === b.replace("#", "") || t.items.some(i => D.productos[i[0]].nombre.toLowerCase().includes(b))), n = Math.max(1, Math.ceil(l.length / 12)); U.pag = Math.min(U.pag, n - 1);
        $("tiq").innerHTML = l.length ? `<table class="pila"><thead><tr><th>Productos<th>Tiquete<th>Fecha<th>Sucursal<th>Pago<th class="n">Total</tr></thead><tbody>${l.slice(U.pag * 12, U.pag * 12 + 12).map(t => `<tr><td>${t.items.map(i => `${i[1]} × ${esc(D.productos[i[0]].nombre)}`).join(", ")}<td data-l="Tiquete">#${t.id + 1}<td data-l="Fecha">${fecha(M.iso(t.dia), 1)}<td data-l="Sucursal">${esc(D.sucursales[t.suc])}<td data-l="Pago">${esc(D.metodos[t.metodo])}<td class="n" data-l="Total">${col(t.total)}</tr>`).join("")}</tbody></table><div class="pag"><span>${num(l.length)} tiquetes. Página ${U.pag + 1} de ${num(n)}</span><button type="button" data-pag="-1" ${U.pag ? "" : "disabled"}>Anterior</button><button type="button" data-pag="1" ${U.pag < n - 1 ? "" : "disabled"}>Siguiente</button></div>` : vacio("Ningún tiquete coincide con la búsqueda.");
      };
      pinta(); $("buscarT").oninput = e => { U.buscarT = e.target.value; U.pag = 0; pinta(); };
      $("tiq").onclick = e => { const b = e.target.closest("[data-pag]"); if (b) { U.pag += +b.dataset.pag; pinta(); } };
      if ($("todos")) $("todos").onclick = () => { U.todos = !U.todos; render(); };
      vista.querySelectorAll("[data-paso]").forEach(b => b.onclick = () => { U.paso = b.dataset.paso; render(); vista.querySelector(`[data-paso=${U.paso}]`).focus(); });
      $("csvV").onclick = () => descargar("ventas.csv", [["tiquete", "fecha", "sucursal", "metodo", "sku", "producto", "categoria", "cantidad", "precio", "costo"], ...Motor.filas(M, f).map(i => { const L = M.L, p = D.productos[L.prod[i]]; return [L.tic[i] + 1, M.iso(L.dia[i]), D.sucursales[L.suc[i]], D.metodos[M.tickets[L.tic[i]].metodo], p.sku, p.nombre, p.categoria, L.cant[i], L.precio[i], L.costo[i]]; })]);
    },
    inventario() {
      const I = Motor.inventario(M, opInv()), cu = k => I.filter(x => x.estado === k).length, mal = cu("agotado") + cu("critico");
      vista.innerHTML = `<div class="cab"><h1>${mal ? `${mal} de ${I.length} existencias necesitan atención ya` : "Ninguna existencia está en nivel crítico"}</h1><p>Hay ${corto(I.reduce((a, x) => a + x.valor, 0))} en mercadería, valorada al costo. Cada fila es un producto en una sucursal.</p></div>
        <section><div class="chips" role="group" aria-label="Estado"><button type="button" data-e="" aria-pressed="${!U.estado}">Todas ${I.length}</button>${Object.keys(NOMBRE).map(k => `<button type="button" data-e="${k}" aria-pressed="${U.estado === k}">${NOMBRE[k]} ${cu(k)}</button>`).join("")}</div>
        <div class="fila" style="margin:14px 0"><label style="flex:1 1 220px">Buscar producto o código<input id="buscarI" type="search" value="${esc(U.buscar)}"></label><button type="button" id="csvI">Descargar CSV</button></div><div id="tab"></div></section>`;
      const valor = { nombre: x => D.productos[x.prod].nombre, suc: x => D.sucursales[x.suc], hay: x => x.hay, cubre: x => x.hay <= 0 ? -1 : x.cubre, valor: x => x.valor, estado: x => Object.keys(NOMBRE).indexOf(x.estado) };
      const lista = () => { const b = U.buscar.trim().toLowerCase(), v = valor[U.orden]; return I.filter(x => (!U.estado || x.estado === U.estado) && (!b || (D.productos[x.prod].nombre + " " + D.productos[x.prod].sku).toLowerCase().includes(b))).sort((a, z) => { const p = v(a), q = v(z), r = typeof p === "string" ? p.localeCompare(q, "es") : p === q ? 0 : p < q ? -1 : 1; return (U.asc ? r : -r) || z.demanda - a.demanda; }); };
      const pinta = () => { const l = lista(); $("tab").innerHTML = l.length ? `<table class="pila"><thead><tr>${[["nombre", "Producto"], ["suc", "Sucursal"], ["estado", "Estado"], ["hay", "Existencias", 1], ["cubre", "Alcanza para", 1], ["valor", "Valor al costo", 1]].map(([k, t, n]) => `<th class="${n ? "n" : ""}" ${U.orden === k ? `aria-sort="${U.asc ? "ascending" : "descending"}"` : ""}><button type="button" data-o="${k}">${t}</button></th>`).join("")}</tr></thead><tbody>${l.map(x => `<tr><td>${boton(x)}<small>${esc(D.productos[x.prod].sku)}${x.via ? `. ${num(x.via)} en camino` : ""}</small><td data-l="Sucursal">${esc(D.sucursales[x.suc])}<td data-l="Estado">${estado(x.estado)}<td class="n" data-l="Existencias">${num(x.hay)}<td class="n" data-l="Alcanza para">${cubre(x)}<td class="n" data-l="Valor al costo">${col(x.valor)}</tr>`).join("")}</tbody></table>` : vacio("Ningún producto coincide."); };
      pinta(); $("buscarI").oninput = e => { U.buscar = e.target.value; pinta(); };
      vista.querySelectorAll("[data-e]").forEach(b => b.onclick = () => { U.estado = b.dataset.e; vista.querySelectorAll("[data-e]").forEach(x => x.setAttribute("aria-pressed", x === b)); pinta(); });
      $("tab").onclick = e => { const o = e.target.closest("[data-o]")?.dataset.o; if (o) { U.asc = U.orden === o ? !U.asc : true; U.orden = o; pinta(); $("tab").querySelector(`[data-o=${o}]`).focus(); } };
      $("csvI").onclick = () => descargar("inventario.csv", [["sku", "producto", "categoria", "sucursal", "existencias", "en_camino", "estado", "venta_diaria_esperada", "minimo", "valor_costo"], ...lista().map(x => { const p = D.productos[x.prod]; return [p.sku, p.nombre, p.categoria, D.sucursales[x.suc], x.hay, x.via, NOMBRE[x.estado], +x.demanda.toFixed(2), x.minimo, x.valor]; })]);
    },
    reposicion() {
      const I = Motor.inventario(M, opInv()).filter(x => x.sugerido > 0), clave = x => x.suc + "-" + x.prod, cant = x => U.pedido[clave(x)] ?? x.sugerido;
      const sin = E.temporada ? Motor.inventario(M, { ...opInv(), temporada: false }).reduce((a, x) => a + x.sugerido * x.costo, 0) : 0, total = I.reduce((a, x) => a + x.sugerido * x.costo, 0);
      const via = M.camino.filter(e => (E.suc < 0 || e.suc === E.suc) && (!E.cat || D.productos[e.prod].categoria === E.cat));
      vista.innerHTML = `<div class="cab"><h1>${I.length ? `Conviene pedir ${corto(total)} en mercadería` : "No hace falta pedir nada por ahora"}</h1>${E.temporada && sin && total > sin * 1.1 ? `<p>Sin considerar la temporada, el pedido sería de ${corto(sin)} y quedaría corto para la demanda que viene.</p>` : ""}</div>
        <section class="fila"><label>Días que debe cubrir<input id="cob" type="number" min="7" max="120" value="${E.cobertura}"></label><label>Días de seguridad<input id="seg" type="number" min="0" max="60" value="${E.seguridad}"></label><label class="check"><input id="tem" type="checkbox" ${E.temporada ? "checked" : ""}>Ajustar según la temporada del año pasado</label></section>
        <section id="ped">${I.length ? D.proveedores.map((pv, k) => { const l = I.filter(x => D.productos[x.prod].proveedor === k).sort((a, b) => a.suc - b.suc || b.sugerido * b.costo - a.sugerido * a.costo); return l.length ? `<div class="prov" data-prov="${k}"><div class="t"><h2>${esc(pv.nombre)}</h2><span class="nota">Entrega en ${pv.entrega} días. <b class="suma"></b></span></div><table class="pila"><thead><tr><th>Producto<th>Sucursal<th class="n">Existencias<th class="n">Mínimo<th class="n">Pedir<th class="n">Costo</tr></thead><tbody>${l.map(x => `<tr><td>${boton(x)}<small>Paquete de ${D.productos[x.prod].empaque}${x.via ? `. ${num(x.via)} en camino` : ""}</small><td data-l="Sucursal">${esc(D.sucursales[x.suc])}<td class="n" data-l="Existencias">${num(x.hay)}<td class="n" data-l="Mínimo">${num(x.minimo)}<td class="n" data-l="Pedir"><input class="q" type="number" min="0" step="${D.productos[x.prod].empaque}" value="${cant(x)}" data-k="${clave(x)}" data-c="${x.costo}" aria-label="Unidades de ${esc(D.productos[x.prod].nombre)} para ${esc(D.sucursales[x.suc])}"><td class="n costo" data-l="Costo"></tr>`).join("")}</tbody></table><div class="fila"><button type="button" data-copiar="${k}">Copiar pedido</button><button type="button" data-bajar="${k}">Descargar CSV</button></div></div>` : ""; }).join("") : ""}</section>
        <section><h2>En camino</h2>${via.length ? `<table class="pila"><thead><tr><th>Producto<th>Sucursal<th class="n">Unidades<th>Llega<th></tr></thead><tbody>${via.map(e => `<tr><td>${esc(D.productos[e.prod].nombre)}<td data-l="Sucursal">${esc(D.sucursales[e.suc])}<td class="n" data-l="Unidades">${num(e.cant)}<td data-l="Llega">${fecha(M.iso(e.dia), 1)}<td><button type="button" data-rec="${e.id}">Recibir</button></tr>`).join("")}</tbody></table>` : vacio("No hay pedidos por recibir.")}</section>`;
      const sumas = () => vista.querySelectorAll("[data-prov]").forEach(d => { let t = 0; d.querySelectorAll("input.q").forEach(i => { const c = Math.max(0, +i.value || 0) * i.dataset.c; t += c; i.closest("tr").querySelector(".costo").textContent = col(c); }); d.querySelector(".suma").textContent = "Total " + col(t); });
      const filasDe = k => I.filter(x => D.productos[x.prod].proveedor === k && cant(x) > 0).map(x => [D.productos[x.prod].sku, D.productos[x.prod].nombre, D.sucursales[x.suc], cant(x), x.costo, cant(x) * x.costo]);
      sumas();
      $("ped").oninput = e => { if (e.target.matches("input.q")) { U.pedido[e.target.dataset.k] = Math.max(0, Math.floor(+e.target.value || 0)); sumas(); } };
      $("ped").addEventListener("click", e => { const b = e.target.closest("[data-copiar],[data-bajar]"); if (!b) return; const k = +(b.dataset.copiar ?? b.dataset.bajar), F = filasDe(k); if (!F.length) return avisar("El pedido está en cero."); if (b.dataset.bajar) descargar(`pedido-${k + 1}.csv`, [["sku", "producto", "sucursal", "unidades", "costo_unitario", "costo_total"], ...F]); else copiar(`Pedido para ${D.proveedores[k].nombre}\n` + F.map(x => `${x[0]}  ${x[1]}: ${x[3]} unidades para ${x[2]}`).join("\n") + `\nTotal: ${col(F.reduce((a, x) => a + x[5], 0))}`, "Pedido copiado."); });
      const par = (id, k, min, max) => $(id).onchange = e => { E[k] = Math.min(max, Math.max(min, Math.round(+e.target.value) || min)); U.pedido = {}; guardar(); render(); $(id).focus(); };
      par("cob", "cobertura", 7, 120); par("seg", "seguridad", 0, 60);
      $("tem").onchange = e => { E.temporada = e.target.checked; U.pedido = {}; guardar(); render(); $("tem").focus(); };
      vista.querySelectorAll("[data-rec]").forEach(b => b.onclick = () => { const e = M.camino.find(x => x.id === +b.dataset.rec); registrar({ tipo: "entrada", suc: e.suc, items: [[e.prod, e.cant]], camino: e.id }); avisar(`Entraron ${e.cant} unidades a ${D.sucursales[e.suc]}. Puedes deshacerlo en Registrar.`); render(); });
    },
    registrar() {
      const B = E.borrador, venta = B.tipo === "venta", ajuste = B.tipo === "ajuste", stock = p => M.stock[B.suc][p], usado = p => B.items.filter(i => i[0] === p).reduce((a, i) => a + i[1], 0);
      const total = B.items.reduce((a, [p, q]) => a + q * M.precioEn(p, M.hoy)[venta ? 0 : 1], 0), TIT = { venta: "Venta", entrada: "Entrada", ajuste: "Ajuste" };
      vista.innerHTML = `<div class="cab"><h1>Registrar un movimiento</h1><p>Queda con la fecha del corte, ${fecha(M.iso(M.hoy), 1)}, y actualiza todo el panel.</p></div>
        <div class="dos"><form class="hoja" id="mov" novalidate><div class="chips" role="group" aria-label="Tipo">${Object.entries(TIT).map(([k, t]) => `<button type="button" data-t="${k}" aria-pressed="${B.tipo === k}">${t}</button>`).join("")}</div>
          <div class="fila"><label>Sucursal<select id="m-suc">${D.sucursales.map((s, i) => `<option value="${i}" ${i === B.suc ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
          ${venta ? `<label>Forma de pago<select id="m-met">${D.metodos.map((s, i) => `<option value="${i}" ${i === B.metodo ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>` : ajuste ? `<label>Motivo<select id="m-mot">${["Producto dañado", "Pérdida o robo", "Devolución de cliente", "Conteo físico"].map(s => `<option ${s === B.motivo ? "selected" : ""}>${s}</option>`).join("")}</select></label>` : ""}</div>
          <div class="agrega"><label>Producto<select id="m-prod">${categorias().map(c => `<optgroup label="${esc(c)}">${D.productos.map((p, i) => p.categoria === c ? `<option value="${i}" ${i === B.prod ? "selected" : ""}>${esc(p.nombre)} (hay ${num(stock(i))})</option>` : "").join("")}</optgroup>`).join("")}</select></label><label>Cantidad<input id="m-cant" type="number" step="1" ${ajuste ? "" : 'min="1"'} value="${ajuste ? -1 : 1}"></label><button type="button" id="m-add">Agregar</button></div>
          ${ajuste ? '<p class="nota">Usa un número negativo para restar y uno positivo para sumar.</p>' : ""}<p class="error" id="m-err" role="alert"></p>
          <ul class="lista">${B.items.map(([p, q], i) => `<li><span>${q} × ${esc(D.productos[p].nombre)}</span><button type="button" data-quitar="${i}" aria-label="Quitar ${esc(D.productos[p].nombre)}">Quitar</button></li>`).join("") || '<li class="nota">Agrega al menos un producto.</li>'}</ul>
          ${ajuste ? "" : `<div class="total"><span>${venta ? "Total" : "Costo"}</span><span>${col(total)}</span></div>`}<button class="pri" ${B.items.length ? "" : "disabled"}>Guardar ${TIT[B.tipo].toLowerCase()}</button></form>
        <section><h2>Movimientos registrados</h2>${sinGuardar ? '<p class="nota">Este navegador no permite guardar: se perderán al cerrar.</p>' : '<p class="nota">Se guardan solo en este navegador.</p>'}${E.movs.length ? `<ul class="lista">${[...E.movs].reverse().map(m => `<li><span>${TIT[m.tipo]} en ${esc(D.sucursales[m.suc])}<small style="display:block">${m.items.map(([p, q]) => `${q} × ${esc(D.productos[p].nombre)}`).join(", ")}${m.motivo ? ". " + esc(m.motivo) : ""}</small></span><button type="button" data-des="${m.id}">Deshacer</button></li>`).join("")}</ul>` : vacio("Aún no has registrado movimientos. Prueba con una venta y mira cómo cambian las existencias.")}</section></div>`;
      const pon = (id, k, n) => { if ($(id)) $(id).onchange = e => { B[k] = n ? +e.target.value : e.target.value; if (k === "suc") B.items = []; guardar(); if (k === "suc") { render(); $(id).focus(); } }; };
      pon("m-suc", "suc", 1); pon("m-met", "metodo", 1); pon("m-mot", "motivo"); pon("m-prod", "prod", 1);
      vista.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { B.tipo = b.dataset.t; B.items = []; guardar(); render(); vista.querySelector(`[data-t=${B.tipo}]`).focus(); });
      const agregar = () => {
        const p = +$("m-prod").value, q = Number($("m-cant").value), err = t => { $("m-err").textContent = t; $("m-cant").focus(); };
        if (!Number.isInteger(q) || q === 0 || (!ajuste && q < 0)) return err(ajuste ? "Escribe un número entero distinto de cero." : "Escribe un número entero mayor que cero.");
        if (Math.abs(q) > 100000) return err("La cantidad es demasiado grande.");
        const queda = stock(p) + (venta ? -1 : 1) * (usado(p) + q);
        if (queda < 0) return err(`Solo hay ${num(Math.max(0, stock(p) - (venta ? usado(p) : -usado(p))))} disponibles en ${D.sucursales[B.suc]}.`);
        const ya = B.items.find(i => i[0] === p); if (ya) ya[1] += q; else B.items.push([p, q]); B.items = B.items.filter(i => i[1]); B.prod = p; guardar(); render(); $("m-prod").focus();
      };
      $("m-add").onclick = agregar; $("m-cant").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); agregar(); } };
      vista.querySelectorAll("[data-quitar]").forEach(b => b.onclick = () => { B.items.splice(+b.dataset.quitar, 1); guardar(); render(); $("m-prod").focus(); });
      $("mov").onsubmit = e => { e.preventDefault(); if (!B.items.length) return; registrar({ tipo: B.tipo, suc: B.suc, items: B.items, ...(venta ? { metodo: B.metodo } : {}), ...(ajuste ? { motivo: B.motivo } : {}) }); B.items = []; guardar(); render(); avisar(`${TIT[B.tipo]} guardad${ajuste ? "o" : "a"}.`); $("m-prod").focus(); };
      vista.querySelectorAll("[data-des]").forEach(b => b.onclick = () => { const resto = E.movs.filter(m => m.id !== +b.dataset.des), N = Motor.crearModelo(D, resto); if (N.stock.some((f, s) => f.some((q, p) => q < 0 && q < M.stock[s][p]))) return avisar("No se puede deshacer: ya se vendieron esas unidades. Deshaz primero la venta."); E.movs = resto; guardar(); armar(); render(); avisar("Movimiento deshecho."); });
    },
    datos() {
      vista.innerHTML = `<div class="cab"><h1>De dónde sale cada número</h1><p>${E.csv ? "Estás viendo los datos que importaste. Se quedan en este navegador." : `Son datos ficticios: ${num(M.tickets.length)} tiquetes de ${M.nS} sucursales y ${M.nP} productos, del ${fecha(D.inicio, 1)} al ${fecha(D.fin, 1)}.`}</p></div>
        <section><h2>Cómo se calcula</h2><dl class="def">${[["Ventas", "Unidades vendidas por el precio del día de la venta."], ["Utilidad bruta", "Ventas menos el costo de lo vendido. No incluye salarios, alquiler ni impuestos."], ["Un año antes", "Las mismas fechas del año anterior, para comparar temporadas iguales."], ["Alcanza para", "Existencias entre la venta diaria esperada. La venta diaria sale de los últimos 60 días."], ["Temporada", "Compara, por categoría, lo que se vendió el año pasado en los días que vienen contra los 60 días previos."], ["Mínimo", "Venta diaria esperada por los días de entrega del proveedor más los días de seguridad."], ["Pedido sugerido", "Aparece cuando las existencias más lo que viene en camino no superan el mínimo. Se redondea al paquete del proveedor."], ["Crítico", "Se acabaría antes de que llegue un pedido hecho hoy."], ["Exceso", "Alcanza para más de 120 días."]].map(([a, b]) => `<dt>${a}<dd>${b}`).join("")}</dl></section>
        <section><h2>Cómo está hecho</h2><dl class="def"><dt>Datos<dd>Python genera la demanda y simula las compras. SQLite guarda ventas, productos, precios y entradas.<dt>Análisis<dd>Las consultas SQL y el motor en JavaScript calculan lo mismo por separado, y las pruebas comparan sus resultados.<dt>Interfaz<dd>HTML, CSS y JavaScript sin librerías. Los gráficos son SVG.</dl></section>
        <section><details ${U.importar ? "open" : ""}><summary>Usar mis propios datos</summary><div class="hoja" style="margin-top:8px"><p>Pega un CSV con una fila por producto vendido. Columnas: <code>${Motor.COLUMNAS.join(", ")}</code>. Las dos últimas son opcionales y la fecha va como AAAA-MM-DD.</p><label>Datos en CSV<textarea id="csv" spellcheck="false">${esc(U.csv ?? "fecha,sucursal,producto,categoria,cantidad,precio,costo,existencias\n2026-11-03,Centro,Café molido 500 g,Café,2,4200,2600,18\n2026-11-04,Centro,Taza de cerámica,Accesorios,1,3900,1800,6\n2026-11-05,Norte,Café molido 500 g,Café,3,4200,2600,9")}</textarea></label><label>O elige un archivo<input id="arch" type="file" accept=".csv,text/csv"></label><p class="error" id="i-err" role="alert"></p><div class="fila"><button type="button" class="pri" id="imp">Ver mis datos</button></div><p class="nota">Reemplaza los datos en pantalla y borra los movimientos que registraste.</p></div></details>
        <p style="margin-top:12px"><button type="button" id="rei">Volver a los datos de ejemplo</button></p></section>`;
      $("csv").oninput = e => { U.csv = e.target.value; U.importar = true; };
      $("arch").onchange = async e => { const a = e.target.files[0]; if (!a) return; if (a.size > 4e6) return $("i-err").textContent = "El archivo pesa más de 4 MB."; U.csv = $("csv").value = (await a.text()).replace(/^\ufeff/, ""); };
      $("imp").onclick = () => { try { Motor.importar($("csv").value.trim()); } catch (e) { $("i-err").textContent = e.message; return; } E = Object.assign(inicial(), { csv: $("csv").value.trim(), periodo: "todo", temporada: false }); U.pedido = {}; guardar(); armar(); filtros(); location.hash = "resumen"; avisar(sinGuardar ? "Datos cargados, pero no caben en este navegador: se perderán al cerrar." : "Datos cargados."); };
      $("rei").onclick = e => { const b = e.target; if (!b.dataset.si) { b.dataset.si = 1; b.textContent = "Toca otra vez para borrar tus cambios"; setTimeout(() => { if (b.isConnected) { delete b.dataset.si; b.textContent = "Volver a los datos de ejemplo"; } }, 4000); return; } E = inicial(); U.pedido = {}; U.csv = undefined; guardar(); armar(); filtros(); render(); avisar("Listo: datos de ejemplo restaurados."); };
    }
  };
  const boton = x => `<button type="button" class="enlace" data-det="${x.suc}-${x.prod}">${esc(D.productos[x.prod].nombre)}</button>`;
  function registrar(m) { E.movs.push({ id: E.sig++, ...m }); U.pedido = {}; guardar(); armar(); }

  function detalle(s, p) {
    const x = Motor.inventario(M, { ...opInv(), suc: s, cat: "" }).find(i => i.prod === p), pr = D.productos[p], pv = D.proveedores[pr.proveedor], d = $("detalle"), h = Motor.historial(M, s, p, 120);
    d.innerHTML = `<div><div><h2 id="d-titulo">${esc(pr.nombre)}</h2><p class="nota">${esc(pr.sku)}. ${esc(pr.categoria)}. ${esc(D.sucursales[s])}</p></div><dl class="cifras"><div><dt>Existencias</dt><dd>${num(x.hay)}</dd><dd>${estado(x.estado)}</dd></div><div><dt>Alcanza para</dt><dd>${cubre(x)}</dd><dd>Mínimo ${num(x.minimo)}</dd></div><div><dt>Venta diaria</dt><dd>${num(x.ritmo, 1)}</dd><dd>${E.temporada ? "Esperada " + num(x.demanda, 1) : "Últimos 60 días"}</dd></div><div><dt>Precio</dt><dd>${col(x.precio)}</dd><dd>Costo ${col(x.costo)}</dd></div></dl>
      <div><h3>Existencias, últimos ${h.length} días</h3><div id="g2"></div></div><p>${esc(pv.nombre)} entrega en ${pv.entrega} días${x.via ? ` y hay ${num(x.via)} unidades en camino` : ""}. ${x.sugerido ? `Pedido sugerido: ${num(x.sugerido)} unidades, ${col(x.sugerido * x.costo)}.` : "No hace falta pedir ahora."}</p>
      <div class="fila"><button type="button" class="pri" id="d-reg">Registrar movimiento</button><button type="button" id="d-x">Cerrar</button></div></div>`;
    d.showModal();
    Graficos.lineas($("g2"), h.map(a => ({ corta: fecha(a.clave), larga: fecha(a.clave, 1) })), [{ nombre: "Existencias", color: "var(--serie)", valores: h.map(a => a.valor), relleno: true }], { titulo: "Existencias por día", formato: v => num(v), eje: v => num(v, v % 1 ? 1 : 0), alto: 220, marca: x.minimo, marcaTexto: "Mínimo actual" });
    $("d-x").onclick = () => d.close();
    $("d-reg").onclick = () => { d.close(); if (E.borrador.suc !== s) E.borrador.items = []; Object.assign(E.borrador, { suc: s, prod: p }); guardar(); if (location.hash === "#registrar") render(); else location.hash = "registrar"; };
  }
  vista.addEventListener("click", e => { const b = e.target.closest("[data-det]"); if (b) detalle(...b.dataset.det.split("-").map(Number)); });
  $("detalle").addEventListener("click", e => { if (e.target === $("detalle")) $("detalle").close(); });
  $("detalle").addEventListener("close", () => { $("globo").hidden = true; });

  /* ---------- navegación y filtros ---------- */
  function filtros() {
    $("f-suc").innerHTML = '<option value="-1">Todas</option>' + D.sucursales.map((s, i) => `<option value="${i}">${esc(s)}</option>`).join("");
    $("f-cat").innerHTML = '<option value="">Todas</option>' + categorias().map(c => `<option>${esc(c)}</option>`).join("");
    $("f-suc").value = E.suc; $("f-cat").value = E.cat; $("f-periodo").value = E.periodo;
    $("corte").textContent = (E.csv ? "Datos importados" : "Datos ficticios") + " al " + fecha(D.fin, 1);
    document.querySelector(".marca").textContent = E.csv ? "Mi negocio" : "Papelería Renglón";
  }
  const activa = () => V[location.hash.slice(1)] ? location.hash.slice(1) : "resumen";
  function render() {
    const v = activa(); Graficos.limpiar();
    document.querySelectorAll("#nav a").forEach(a => { if (a.hash === "#" + v) { a.setAttribute("aria-current", "page"); a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.offsetLeft - 40; } else a.removeAttribute("aria-current"); });
    $("filtros").hidden = v === "registrar" || v === "datos"; $("filtros").style.display = $("filtros").hidden ? "none" : "";
    $("l-periodo").style.display = v === "resumen" || v === "ventas" ? "" : "none";
    V[v]();
  }
  $("filtros").onsubmit = e => e.preventDefault();
  $("filtros").onchange = () => { E.periodo = $("f-periodo").value; E.suc = +$("f-suc").value; E.cat = $("f-cat").value; U.pag = 0; U.paso = ""; guardar(); render(); };
  addEventListener("hashchange", () => { if ($("detalle").open) $("detalle").close(); render(); scrollTo(0, 0); });
  armar(); filtros(); render();
})();
