# Panel de ventas e inventario

Panel web para una papelería ficticia con tres sucursales. Responde tres preguntas: cómo van las ventas, qué se está agotando y cuánto conviene pedir.

**Demo:** https://prichacon.github.io/panel-ventas-inventario/

## El problema

La papelería vende mucho más en enero y febrero, por el regreso a clases. Si calcula sus pedidos con el promedio de los últimos meses, llega a la temporada con poca mercadería.

## La solución

El panel compara lo que se vendió el año anterior en los días que vienen contra los 60 días previos, y ajusta el pedido de cada categoría. También toma en cuenta los días de entrega del proveedor, lo que viene en camino y el tamaño del paquete.

Con los datos de ejemplo, al 26 de diciembre de 2026, el pedido sugerido pasa de unos ₡868 mil a unos ₡7,0 millones al considerar la temporada.

## Qué incluye

- Ventas, utilidad bruta y compra promedio, comparadas con las mismas fechas del año anterior
- Filtros por período, sucursal y categoría
- Clasificación ABC de productos y buscador de tiquetes
- Existencias con días de cobertura, estado e historial por producto
- Pedido sugerido por proveedor, editable y exportable a CSV
- Registro de ventas, entradas y ajustes, con opción de deshacer
- Importación de datos propios desde CSV
- Modo claro y oscuro, uso con teclado y diseño para celular

## Tecnologías

| Parte | Herramienta |
|---|---|
| Datos ficticios | Python, solo biblioteca estándar |
| Base de datos | SQLite |
| Análisis | SQL y JavaScript |
| Interfaz | HTML, CSS y JavaScript sin librerías; gráficos SVG |
| Pruebas | Node.js |

## Cómo ejecutarlo

Abre `index.html` en el navegador. No hace falta instalar nada.

Para regenerar los datos y correr las pruebas (Python 3.8+ con SQLite 3.25+ y Node.js 18+):

```bash
python3 datos/generar.py
python3 pruebas/exportar_esperado.py
node --test pruebas/motor.test.js
```

Las pruebas calculan ventas, crecimiento, clases ABC, mínimos y valor del inventario con SQL, y comprueban que el motor de JavaScript obtenga lo mismo.

## Estructura

```
index.html            página
css/estilos.css       diseño
js/motor.js           cálculos, sin interfaz
js/graficos.js        gráfico de líneas en SVG
js/app.js             secciones, filtros y formularios
js/datos.js           datos exportados desde SQLite
datos/generar.py      simula ventas y compras
sql/esquema.sql       tablas y vista de existencias
sql/consultas.sql     consultas de negocio
pruebas/              comparación entre SQL y JavaScript
```

## Límites

- Los movimientos se guardan en el navegador de cada persona. Para varios usuarios haría falta un servidor con inicio de sesión.
- La temporada se estima con un solo año de historial.
- Las ventas perdidas por falta de producto no se registran, así que la demanda real pudo ser mayor.

La empresa, los proveedores y las ventas son ficticios.
