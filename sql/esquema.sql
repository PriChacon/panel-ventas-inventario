-- Modelo de datos de la papelería (SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE sucursales (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE
);
CREATE TABLE proveedores (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE,
  dias_entrega INTEGER NOT NULL CHECK (dias_entrega > 0)
);
CREATE TABLE productos (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  categoria TEXT NOT NULL,
  proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
  empaque INTEGER NOT NULL CHECK (empaque > 0)      -- unidades por paquete de compra
);
CREATE TABLE precios (                               -- un precio y un costo por año
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  anio INTEGER NOT NULL,
  precio INTEGER NOT NULL CHECK (precio > 0),
  costo INTEGER NOT NULL CHECK (costo > 0),
  PRIMARY KEY (producto_id, anio)
);
CREATE TABLE ventas (
  id INTEGER PRIMARY KEY,
  fecha TEXT NOT NULL,
  sucursal_id INTEGER NOT NULL REFERENCES sucursales(id),
  metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('SINPE Móvil','Tarjeta','Efectivo'))
);
CREATE TABLE detalle_venta (
  venta_id INTEGER NOT NULL REFERENCES ventas(id),
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio INTEGER NOT NULL,                           -- precio y costo del día de la venta
  costo INTEGER NOT NULL,
  PRIMARY KEY (venta_id, producto_id)
);
CREATE TABLE entradas (                              -- mercadería recibida o por recibir
  id INTEGER PRIMARY KEY,
  fecha TEXT NOT NULL,
  sucursal_id INTEGER NOT NULL REFERENCES sucursales(id),
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  estado TEXT NOT NULL CHECK (estado IN ('recibida','en camino'))
);
CREATE TABLE inventario_inicial (
  sucursal_id INTEGER NOT NULL REFERENCES sucursales(id),
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad INTEGER NOT NULL CHECK (cantidad >= 0),
  PRIMARY KEY (sucursal_id, producto_id)
);
CREATE INDEX ix_ventas_fecha ON ventas(fecha);
CREATE INDEX ix_detalle_producto ON detalle_venta(producto_id);

-- Existencias = inventario inicial + entradas recibidas - unidades vendidas
CREATE VIEW existencias AS
SELECT i.sucursal_id, i.producto_id,
       i.cantidad
       + COALESCE((SELECT SUM(e.cantidad) FROM entradas e
                   WHERE e.sucursal_id = i.sucursal_id AND e.producto_id = i.producto_id
                     AND e.estado = 'recibida'), 0)
       - COALESCE((SELECT SUM(d.cantidad) FROM detalle_venta d JOIN ventas v ON v.id = d.venta_id
                   WHERE v.sucursal_id = i.sucursal_id AND d.producto_id = i.producto_id), 0) AS cantidad
FROM inventario_inicial i;
