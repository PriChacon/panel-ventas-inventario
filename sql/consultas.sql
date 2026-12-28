-- Consultas de negocio. Cada una lleva un nombre para que las pruebas puedan leerla.

-- nombre: ventas_por_mes
SELECT substr(v.fecha, 1, 7) AS mes,
       COUNT(DISTINCT v.id) AS tiquetes,
       SUM(d.cantidad * d.precio) AS ventas,
       SUM(d.cantidad * (d.precio - d.costo)) AS utilidad
FROM ventas v JOIN detalle_venta d ON d.venta_id = v.id
GROUP BY mes ORDER BY mes;

-- nombre: crecimiento_por_sucursal
-- Compara julio-diciembre de 2026 con las mismas fechas de 2025.
WITH t AS (
  SELECT v.sucursal_id,
         SUM(CASE WHEN v.fecha BETWEEN '2025-07-01' AND '2025-12-26' THEN d.cantidad * d.precio ELSE 0 END) AS antes,
         SUM(CASE WHEN v.fecha BETWEEN '2026-07-01' AND '2026-12-26' THEN d.cantidad * d.precio ELSE 0 END) AS ahora
  FROM ventas v JOIN detalle_venta d ON d.venta_id = v.id
  GROUP BY v.sucursal_id)
SELECT s.nombre, t.antes, t.ahora, ROUND(100.0 * (t.ahora - t.antes) / t.antes, 1) AS cambio_pct
FROM t JOIN sucursales s ON s.id = t.sucursal_id ORDER BY cambio_pct DESC;

-- nombre: clasificacion_abc
WITH p AS (
  SELECT d.producto_id, SUM(d.cantidad * d.precio) AS ventas
  FROM detalle_venta d JOIN ventas v ON v.id = d.venta_id
  WHERE v.fecha >= '2026-01-01' GROUP BY d.producto_id),
a AS (
  SELECT producto_id, ventas,
         SUM(ventas) OVER (ORDER BY ventas DESC, producto_id) * 1.0 / SUM(ventas) OVER () AS acumulado,
         ventas * 1.0 / SUM(ventas) OVER () AS parte
  FROM p)
SELECT pr.sku, pr.nombre, a.ventas, ROUND(100 * a.acumulado, 1) AS acumulado_pct,
       CASE WHEN a.acumulado - a.parte < 0.80 THEN 'A' WHEN a.acumulado - a.parte < 0.95 THEN 'B' ELSE 'C' END AS clase
FROM a JOIN productos pr ON pr.id = a.producto_id ORDER BY a.ventas DESC;

-- nombre: existencias_bajo_minimo
-- Mínimo = venta diaria de los últimos 60 días x (días de entrega + 7 de seguridad)
WITH r AS (
  SELECT v.sucursal_id, d.producto_id, SUM(d.cantidad) / 60.0 AS ritmo
  FROM ventas v JOIN detalle_venta d ON d.venta_id = v.id
  WHERE v.fecha > date('2026-12-26', '-60 days')
  GROUP BY v.sucursal_id, d.producto_id)
SELECT s.nombre AS sucursal, p.sku, p.nombre, e.cantidad AS existencias,
       ROUND(r.ritmo, 2) AS venta_diaria, ROUND(e.cantidad / r.ritmo, 1) AS dias_cubiertos, pv.dias_entrega
FROM r JOIN existencias e ON e.sucursal_id = r.sucursal_id AND e.producto_id = r.producto_id
JOIN productos p ON p.id = r.producto_id JOIN proveedores pv ON pv.id = p.proveedor_id
JOIN sucursales s ON s.id = r.sucursal_id
WHERE e.cantidad <= r.ritmo * (pv.dias_entrega + 7)
ORDER BY dias_cubiertos, r.ritmo DESC;

-- nombre: valor_del_inventario
SELECT s.nombre, SUM(e.cantidad) AS unidades, SUM(e.cantidad * pr.costo) AS valor_al_costo
FROM existencias e JOIN sucursales s ON s.id = e.sucursal_id
JOIN precios pr ON pr.producto_id = e.producto_id AND pr.anio = 2026
GROUP BY s.id ORDER BY s.id;
