"""Ejecuta sql/consultas.sql y guarda los resultados para compararlos con el motor de JavaScript."""
import json
import re
import sqlite3
from pathlib import Path

R = Path(__file__).resolve().parent.parent
con = sqlite3.connect(R / "datos" / "papeleria.db")
partes = re.split(r"-- nombre: (\w+)\n", (R / "sql" / "consultas.sql").read_text("utf-8"))[1:]
salida = {n: con.execute(q).fetchall() for n, q in zip(partes[::2], partes[1::2])}
(R / "pruebas" / "esperado.json").write_text(json.dumps(salida, ensure_ascii=False, indent=1), "utf-8")
print({n: len(v) for n, v in salida.items()})
