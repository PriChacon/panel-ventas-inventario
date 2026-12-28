"""Genera dos años de ventas ficticias de una papelería, los guarda en SQLite
y exporta js/datos.js para el panel. Usa solo la biblioteca estándar.

    python3 datos/generar.py
"""
import json
import math
import random
import sqlite3
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
INICIO, FIN = date(2025, 1, 2), date(2026, 12, 26)
random.seed(2026)

SUCURSALES = [("San José", 1.0), ("Heredia", 0.74), ("Cartago", 0.56)]
PROVEEDORES = [("Distribuidora La Resma", 5), ("Papeles del Valle", 9),
               ("Importadora Trazo", 14), ("Mayoreo Escolar Norte", 21)]
# Demanda relativa por mes (enero a diciembre): el regreso a clases manda.
TEMPORADA = {
    "Cuadernos":           [3.0, 2.3, .9, .7, .7, .7, 1.1, .8, .7, .6, .5, .5],
    "Escritura":           [2.2, 1.9, 1.0, .8, .8, .8, 1.1, .9, .8, .8, .7, .8],
    "Papel y carpetas":    [1.9, 1.7, 1.0, .9, .9, .9, 1.0, .9, .9, .9, .9, .8],
    "Arte":                [1.5, 1.4, .9, .8, .9, .9, 1.0, 1.0, 1.2, 1.0, 1.1, 1.6],
    "Mochilas y estuches": [3.4, 2.0, .6, .4, .4, .5, .9, .5, .4, .4, .5, 1.1],
    "Oficina":             [1.2, 1.1, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, .9],
}
# nombre, categoría, proveedor, empaque, precio 2025, costo 2025, popularidad, máximo por compra
P = [
    ("Cuaderno cosido 100 hojas", "Cuadernos", 1, 12, 1450, 870, 10, 6),
    ("Cuaderno resorte universitario", "Cuadernos", 1, 12, 2350, 1390, 8, 5),
    ("Cuaderno de dibujo A4", "Cuadernos", 1, 6, 2800, 1650, 3, 2),
    ("Cuaderno cuadriculado 80 hojas", "Cuadernos", 1, 12, 1300, 790, 6, 5),
    ("Libreta de notas A5", "Cuadernos", 1, 10, 1950, 1050, 4, 2),
    ("Agenda anual", "Cuadernos", 3, 6, 6900, 3900, 1.6, 1),
    ("Bolígrafo azul, caja de 12", "Escritura", 2, 10, 2600, 1480, 5, 3),
    ("Bolígrafo de gel", "Escritura", 2, 24, 950, 460, 8, 5),
    ("Lápiz grafito HB, paquete de 6", "Escritura", 2, 12, 1500, 800, 7, 3),
    ("Portaminas 0,5 mm", "Escritura", 2, 12, 2100, 1080, 3, 2),
    ("Resaltadores, juego de 4", "Escritura", 2, 12, 2900, 1620, 4.5, 2),
    ("Marcador permanente", "Escritura", 2, 12, 1100, 560, 4, 4),
    ("Corrector en cinta", "Escritura", 2, 12, 1350, 690, 3.5, 2),
    ("Resma de papel carta", "Papel y carpetas", 0, 5, 3300, 2580, 9, 4),
    ("Papel de color, 100 hojas", "Papel y carpetas", 0, 10, 2950, 1880, 3, 2),
    ("Carpeta con elástico", "Papel y carpetas", 0, 20, 1200, 610, 5, 5),
    ("Carpeta de argollas", "Papel y carpetas", 0, 10, 3600, 2050, 3, 3),
    ("Fundas plásticas, paquete de 50", "Papel y carpetas", 0, 10, 2700, 1580, 2.5, 2),
    ("Sobres manila, paquete de 25", "Papel y carpetas", 0, 10, 2200, 1290, 2, 3),
    ("Lápices de color, caja de 24", "Arte", 2, 6, 5400, 3150, 4, 2),
    ("Acuarelas, 12 tonos", "Arte", 2, 6, 3800, 2150, 2.4, 2),
    ("Témperas, juego de 6", "Arte", 2, 6, 3200, 1890, 2.6, 2),
    ("Pinceles, juego de 5", "Arte", 2, 6, 2900, 1510, 2, 1),
    ("Plastilina, 10 barras", "Arte", 1, 12, 1700, 940, 2.8, 3),
    ("Pega blanca 250 ml", "Arte", 0, 12, 1550, 900, 4, 3),
    ("Tijeras escolares", "Arte", 3, 12, 1400, 720, 3, 2),
    ("Mochila escolar", "Mochilas y estuches", 3, 4, 18500, 11200, 2.2, 1),
    ("Mochila para portátil", "Mochilas y estuches", 3, 4, 26500, 16400, 1.1, 1),
    ("Estuche de dos cierres", "Mochilas y estuches", 3, 6, 4900, 2600, 2.6, 2),
    ("Lonchera térmica", "Mochilas y estuches", 3, 4, 9800, 5900, 1.4, 1),
    ("Engrapadora de escritorio", "Oficina", 2, 6, 5200, 3050, 1.5, 1),
    ("Grapas, caja de 5.000", "Oficina", 2, 10, 1250, 640, 2.2, 3),
    ("Notas adhesivas, 4 blocs", "Oficina", 0, 12, 2400, 1230, 4, 3),
    ("Cinta adhesiva, 3 rollos", "Oficina", 0, 12, 1900, 1060, 4, 2),
    ("Calculadora científica", "Oficina", 3, 4, 12900, 8300, 1.3, 1),
    ("Memoria USB 64 GB", "Oficina", 3, 6, 7900, 5100, 1.8, 2),
]
PREFIJO = {"Cuadernos": "CUA", "Escritura": "ESC", "Papel y carpetas": "PAP",
           "Arte": "ART", "Mochilas y estuches": "MOC", "Oficina": "OFI"}
METODOS = ["SINPE Móvil", "Tarjeta", "Efectivo"]


def redondear(x, base=50):
    return int(round(x / base) * base)


def poisson(media):
    limite, k, p = math.exp(-media), 0, 1.0
    while True:
        p *= random.random()
        if p <= limite:
            return k
        k += 1


def temporada(cat, dia):
    """Interpola entre meses para que la demanda no cambie de golpe."""
    t = TEMPORADA[cat]
    f = dia.month - 1 + (dia.day - 15) / 30
    a = math.floor(f)
    return t[a % 12] * (1 - (f - a)) + t[(a + 1) % 12] * (f - a)


def simular():
    n = len(P)
    precio = {2025: [(p[4], p[5]) for p in P],
              2026: [(redondear(p[4] * 1.04), redondear(p[5] * 1.03, 10)) for p in P]}
    peso_total = sum(p[6] for p in P)
    inicial, stock, camino, vendidas = {}, {}, defaultdict(list), defaultdict(lambda: defaultdict(int))
    for s, (_, peso) in enumerate(SUCURSALES):
        for i, p in enumerate(P):
            inicial[s, i] = stock[s, i] = p[3] * max(1, math.ceil(p[6] * peso * p[7] ** .5 * 14 / p[3]))
    ventas, detalle, entradas = [], [], []
    dia = INICIO
    while dia <= FIN:
        d = (dia - INICIO).days
        for e in camino.pop(d, []):
            stock[e[0], e[1]] += e[2]
            entradas.append((dia.isoformat(), e[0], e[1], e[2], "recibida"))
        cerrado = dia.weekday() == 6 or (dia.month, dia.day) in {(1, 1), (4, 11), (5, 1), (7, 25), (9, 15), (12, 25)}
        crecimiento = 1 + .11 * d / 365
        pesos = [p[6] * temporada(p[1], dia) for p in P]
        animo = sum(pesos) / peso_total
        for s, (_, peso) in enumerate(SUCURSALES):
            if cerrado:
                continue
            ajuste = {0: .95, 1: .9, 2: .95, 3: 1, 4: 1.15, 5: 1.3}[dia.weekday()]
            if s == 2 and dia >= date(2026, 8, 1):
                ajuste *= .72           # Cartago pierde ventas en el segundo semestre de 2026
            for _ in range(poisson(13 * peso * ajuste * animo * crecimiento)):
                lineas = {}
                for _ in range(min(6, 1 + poisson(1.1))):
                    i = random.choices(range(n), pesos)[0]
                    q = min(P[i][7], 1 + poisson(.55), stock[s, i] - lineas.get(i, 0))
                    if q > 0:
                        lineas[i] = lineas.get(i, 0) + q
                if not lineas:
                    continue            # venta perdida por falta de producto
                ventas.append((len(ventas) + 1, dia.isoformat(), s, random.choices([0, 1, 2], [46, 34, 20])[0]))
                for i, q in lineas.items():
                    stock[s, i] -= q
                    vendidas[s, i][d] += q
                    detalle.append((len(ventas), i, q, *precio[dia.year][i]))
        # Cada lunes la tienda repone con el promedio de los últimos 28 días (sin ver la temporada).
        if dia.weekday() == 0 and dia <= date(2026, 12, 14):
            for (s, i), hay in stock.items():
                ritmo = sum(q for x, q in vendidas[s, i].items() if x > d - 28) / 28
                entrega = PROVEEDORES[P[i][2]][1]
                pedido = sum(e[2] for lote in camino.values() for e in lote if e[0] == s and e[1] == i)
                if hay + pedido <= ritmo * (entrega + 16):
                    exceso = 3.2 if P[i][0] in ("Agenda anual", "Papel de color, 100 hojas") and dia.month > 5 else 1
                    falta = ritmo * (entrega + 42) * exceso - hay - pedido
                    q = P[i][3] * max(1, math.ceil(falta / P[i][3]))
                    camino[d + entrega + random.randint(-1, 2)].append((s, i, q))
        dia += timedelta(1)
    for d, lote in sorted(camino.items()):
        for s, i, q in lote:
            entradas.append(((INICIO + timedelta(d)).isoformat(), s, i, q, "en camino"))
    return precio, inicial, ventas, detalle, entradas


def guardar(precio, inicial, ventas, detalle, entradas):
    ruta = RAIZ / "datos" / "papeleria.db"
    ruta.unlink(missing_ok=True)
    con = sqlite3.connect(ruta)
    con.executescript((RAIZ / "sql" / "esquema.sql").read_text("utf-8"))
    con.executemany("INSERT INTO sucursales VALUES (?,?)", [(i + 1, s[0]) for i, s in enumerate(SUCURSALES)])
    con.executemany("INSERT INTO proveedores VALUES (?,?,?)", [(i + 1, *p) for i, p in enumerate(PROVEEDORES)])
    cuenta, skus = defaultdict(int), []
    for p in P:
        cuenta[p[1]] += 1
        skus.append(f"{PREFIJO[p[1]]}-{cuenta[p[1]]:02d}")
    con.executemany("INSERT INTO productos VALUES (?,?,?,?,?,?)",
                    [(i + 1, skus[i], p[0], p[1], p[2] + 1, p[3]) for i, p in enumerate(P)])
    con.executemany("INSERT INTO precios VALUES (?,?,?,?)",
                    [(i + 1, a, *pc) for a, l in precio.items() for i, pc in enumerate(l)])
    con.executemany("INSERT INTO inventario_inicial VALUES (?,?,?)", [(s + 1, i + 1, q) for (s, i), q in inicial.items()])
    con.executemany("INSERT INTO ventas VALUES (?,?,?,?)", [(v, f, s + 1, METODOS[m]) for v, f, s, m in ventas])
    con.executemany("INSERT INTO detalle_venta VALUES (?,?,?,?,?)", [(v, i + 1, q, pr, c) for v, i, q, pr, c in detalle])
    con.executemany("INSERT INTO entradas (fecha,sucursal_id,producto_id,cantidad,estado) VALUES (?,?,?,?,?)",
                    [(f, s + 1, i + 1, q, e) for f, s, i, q, e in entradas])
    con.commit()
    return con


def exportar(con):
    """Pasa la base a un formato compacto: los días son números contados desde `inicio`."""
    dia = lambda f: (date.fromisoformat(f) - INICIO).days
    todo = lambda q: con.execute(q).fetchall()
    lineas = defaultdict(list)
    for v, p, q in todo("SELECT venta_id, producto_id, cantidad FROM detalle_venta ORDER BY venta_id, producto_id"):
        lineas[v] += [p - 1, q]
    productos = []
    for i, sku, nom, cat, prov, emp in todo("SELECT * FROM productos ORDER BY id"):
        pr = {str(a): [x, c] for a, x, c in todo(f"SELECT anio, precio, costo FROM precios WHERE producto_id={i}")}
        productos.append({"sku": sku, "nombre": nom, "categoria": cat, "proveedor": prov - 1, "empaque": emp, "precios": pr})
    cab = {
        "inicio": INICIO.isoformat(), "fin": FIN.isoformat(), "metodos": METODOS,
        "sucursales": [s[0] for s in todo("SELECT nombre FROM sucursales ORDER BY id")],
        "proveedores": [{"nombre": a, "entrega": b} for a, b in todo("SELECT nombre, dias_entrega FROM proveedores ORDER BY id")],
        "productos": productos,
        "existencias": [[r[0] for r in todo(f"SELECT cantidad FROM existencias WHERE sucursal_id={s+1} ORDER BY producto_id")]
                        for s in range(len(SUCURSALES))],
    }
    j = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
    filas = lambda xs: "[\n" + ",\n".join(j(x) for x in xs) + "\n]"
    ventas = [[dia(f), s - 1, METODOS.index(m), lineas[v]]
              for v, f, s, m in todo("SELECT * FROM ventas ORDER BY id")]
    ent = lambda e: [[dia(f), s - 1, p - 1, q] for f, s, p, q in
                     todo(f"SELECT fecha,sucursal_id,producto_id,cantidad FROM entradas WHERE estado='{e}' ORDER BY fecha,id")]
    texto = ("// Generado por datos/generar.py. Datos ficticios.\n"
             "// ventas: [día, sucursal, método, [producto, cantidad, ...]] · entradas y camino: [día, sucursal, producto, cantidad]\n"
             f"var DATOS = {j(cab)};\nDATOS.entradas = {filas(ent('recibida'))};\n"
             f"DATOS.camino = {filas(ent('en camino'))};\nDATOS.ventas = {filas(ventas)};\n"
             "if (typeof module !== 'undefined') module.exports = DATOS;\n")
    (RAIZ / "js" / "datos.js").write_text(texto, "utf-8")


if __name__ == "__main__":
    con = guardar(*simular())
    exportar(con)
    for t in ("ventas", "detalle_venta", "entradas"):
        print(t, con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0])
    print("existencias mínimas:", con.execute("SELECT MIN(cantidad) FROM existencias").fetchone()[0])
