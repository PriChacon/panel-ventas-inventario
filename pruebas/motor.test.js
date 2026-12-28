// node --test pruebas/
const test = require("node:test"), assert = require("node:assert/strict");
const D = require("../js/datos.js"), Motor = require("../js/motor.js"), E = require("./esperado.json");
const M = Motor.crearModelo(D), todo = { suc: -1, cat: "", desde: 0, hasta: M.hoy };
const dia = iso => { for (let d = 0; d <= M.hoy; d++) if (M.iso(d) === iso) return d; };
const op = { suc: -1, cat: "", cobertura: 30, seguridad: 7, temporada: false };

test("las ventas por mes coinciden con SQL", () => {
  assert.deepEqual(Motor.serie(M, todo, "mes").map(x => [x.clave, x.valor]), E.ventas_por_mes.map(r => [r[0], r[2]]));
  const r = Motor.resumen(M, todo);
  assert.equal(r.tickets, E.ventas_por_mes.reduce((a, x) => a + x[1], 0));
  assert.equal(r.utilidad, E.ventas_por_mes.reduce((a, x) => a + x[3], 0));
});
test("el crecimiento por sucursal coincide con SQL", () => {
  for (const [n, antes, ahora] of E.crecimiento_por_sucursal) {
    const f = { suc: D.sucursales.indexOf(n), cat: "", desde: dia("2026-07-01"), hasta: M.hoy };
    assert.equal(Motor.resumen(M, f).ventas, ahora);
    assert.equal(Motor.resumen(M, Motor.anioAntes(M, f)).ventas, antes);
  }
});
test("la clasificación ABC coincide con SQL", () => {
  const a = Motor.abc(M, { ...todo, desde: dia("2026-01-01") });
  assert.deepEqual(a.map(x => [D.productos[x.clave].sku, x.ventas, x.clase]), E.clasificacion_abc.map(r => [r[0], r[2], r[4]]));
});
test("los productos bajo el mínimo coinciden con SQL", () => {
  const mios = Motor.inventario(M, op).filter(x => x.ritmo > 0 && x.hay <= x.ritmo * (D.proveedores[D.productos[x.prod].proveedor].entrega + 7))
    .map(x => D.sucursales[x.suc] + D.productos[x.prod].sku).sort();
  assert.deepEqual(mios, E.existencias_bajo_minimo.map(r => r[0] + r[1]).sort());
});
test("el valor del inventario coincide con SQL", () => {
  const inv = Motor.inventario(M, op);
  E.valor_del_inventario.forEach((r, s) => assert.equal(inv.filter(x => x.suc === s).reduce((a, x) => a + x.valor, 0), r[2]));
});
test("vender, recibir y ajustar cambian existencias y ventas", () => {
  const p = D.existencias[0].findIndex(q => q > 5), hay = D.existencias[0][p];
  const N = Motor.crearModelo(D, [
    { id: 1, tipo: "venta", suc: 0, metodo: 0, items: [[p, 2]] },
    { id: 2, tipo: "entrada", suc: 0, items: [[p, 10]] },
    { id: 3, tipo: "ajuste", suc: 0, items: [[p, -1]], motivo: "Dañado" }]);
  assert.equal(N.stock[0][p], hay + 7);
  assert.equal(M.stock[0][p], hay, "el modelo original no cambia");
  assert.equal(Motor.resumen(N, todo).ventas - Motor.resumen(M, todo).ventas, 2 * M.precioEn(p, M.hoy)[0]);
  assert.equal(Motor.historial(N, 0, p, 30).at(-1).valor, hay + 7);
  assert.equal(Motor.historial(N, 0, p, 30)[28].valor, Motor.historial(M, 0, p, 30)[28].valor);
});
test("recibir un pedido en camino lo quita de la lista", () => {
  const e = M.camino[0], N = Motor.crearModelo(D, [{ id: 1, tipo: "entrada", suc: e.suc, items: [[e.prod, e.cant]], camino: e.id }]);
  assert.equal(N.camino.length, M.camino.length - 1);
});
test("las existencias nunca fueron negativas", () => {
  for (let s = 0; s < M.nS; s++) for (let p = 0; p < M.nP; p++)
    assert.ok(Motor.historial(M, s, p, 9999).every(x => x.valor >= 0));
});
test("el pedido sugerido respeta el empaque y sube con la temporada", () => {
  const a = Motor.inventario(M, op), b = Motor.inventario(M, { ...op, temporada: true });
  assert.ok(b.every(x => x.sugerido % D.productos[x.prod].empaque === 0));
  assert.ok(b.reduce((t, x) => t + x.sugerido, 0) > a.reduce((t, x) => t + x.sugerido, 0));
});
test("importar CSV: comillas, punto y coma, errores claros", () => {
  const N = Motor.crearModelo(Motor.importar('fecha;sucursal;producto;categoría;cantidad;precio;costo;existencias\n2026-01-05;Centro;"Lápiz; rojo";Útiles;3;500;200;9\n2026-01-07;Centro;Regla;Útiles;1;700;300;'));
  assert.equal(Motor.resumen(N, { suc: -1, cat: "", desde: 0, hasta: 2 }).ventas, 2200);
  assert.equal(N.stock[0][0], 9);
  assert.throws(() => Motor.importar("fecha,producto\n2026-01-01,x"), /Faltan columnas: sucursal/);
  assert.throws(() => Motor.importar("fecha,sucursal,producto,categoria,cantidad,precio\n2026-13-01,a,b,c,1,1"), /Fila 2/);
  assert.throws(() => Motor.importar("fecha,sucursal,producto,categoria,cantidad,precio\n2026-01-01,a,b,c,1,abc"), /precio/);
});
test("exportar CSV neutraliza fórmulas", () => assert.equal(Motor.aCSV([["=1+1", 'a"b,c', -5]]), `'=1+1,"a""b,c",-5`));
