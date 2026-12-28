/* Gráfico de líneas en SVG con cursor, globo y teclado. Sin librerías. */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const nodo = (t, a, padre, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; padre.append(e); return e; };
  const paso = max => { const b = 10 ** Math.floor(Math.log10(max / 4 || 1)); return [1, 2, 2.5, 5, 10].map(m => m * b).find(p => p * 4 >= max) || b; };
  let vigias = [];

  /* series: [{nombre, color, valores, relleno}], etiquetas: textos del eje X, op: {alto, formato, eje, marca} */
  function lineas(caja, etiquetas, series, op) {
    const svg = document.createElementNS(NS, "svg"), globo = document.getElementById("globo");
    svg.setAttribute("class", "g"); svg.setAttribute("tabindex", "0"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", op.titulo + ". Usa las flechas para recorrer los valores.");
    caja.replaceChildren(svg);
    const n = etiquetas.length; let W = 0, sel = -1, x, y, grupo;
    const H = op.alto || 300, mi = 58, md = 14, ar = 12, ab = 30;
    function dibujar() {
      const w = Math.round(svg.clientWidth); if (!w || w === W) return; W = w;
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.style.height = H + "px"; svg.replaceChildren();
      const max = Math.max(1, op.marca || 0, ...series.flatMap(s => s.valores.filter(v => v != null))), p = paso(max), tope = Math.ceil(max / p) * p;
      x = i => n < 2 ? (mi + W - md) / 2 : mi + i * (W - mi - md) / (n - 1); y = v => H - ab - v / tope * (H - ab - ar);
      for (let v = 0; v <= tope + p / 2; v += p) { nodo("line", { x1: 0, x2: W, y1: y(v), y2: y(v), stroke: "var(--linea)" }, svg); nodo("text", { x: mi - 10, y: y(v) - 5, "text-anchor": "end" }, svg, op.eje(v)); }
      nodo("line", { x1: mi, x2: mi, y1: 0, y2: H - ab, stroke: "var(--mal)", "stroke-width": 1.5 }, svg);      // el margen del cuaderno
      const cada = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - mi) / 84))));
      for (let i = 0; i < n; i += cada) nodo("text", { x: x(i), y: H - 8, "text-anchor": i === 0 && n > 1 ? "start" : x(i) > W - 34 ? "end" : "middle" }, svg, etiquetas[i].corta);
      for (const s of series) {
        let d = "", abierto = false; s.valores.forEach((v, i) => { if (v == null) { abierto = false; return; } d += `${abierto ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; abierto = true; });
        if (s.relleno && n > 1) nodo("path", { d: d + `L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, fill: s.color, opacity: .1 }, svg);
        nodo("path", { d, fill: "none", stroke: s.color, "stroke-width": s.relleno ? 2.5 : 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
        if (n === 1 && s.valores[0] != null) nodo("circle", { cx: x(0), cy: y(s.valores[0]), r: 5, fill: s.color }, svg);
      }
      if (op.marca) { nodo("line", { x1: mi, x2: W, y1: y(op.marca), y2: y(op.marca), stroke: "var(--ojo)", "stroke-width": 2 }, svg); nodo("text", { x: W - 4, y: y(op.marca) - 7, "text-anchor": "end" }, svg, op.marcaTexto); }
      grupo = nodo("g", {}, svg); sel = -1;
    }
    function elegir(i, cx) {
      if (!x) return; i = Math.max(0, Math.min(n - 1, i)); sel = i; grupo.replaceChildren();
      nodo("line", { x1: x(i), x2: x(i), y1: ar, y2: H - ab, stroke: "var(--antes)" }, grupo);
      series.forEach(s => s.valores[i] != null && nodo("circle", { cx: x(i), cy: y(s.valores[i]), r: 5, fill: s.color, stroke: "var(--bg)", "stroke-width": 2 }, grupo));
      globo.textContent = etiquetas[i].larga + "\n" + series.filter(s => s.valores[i] != null).map(s => `${s.nombre}: ${op.formato(s.valores[i])}`).join("\n"); globo.hidden = false;
      const r = svg.getBoundingClientRect(), px = r.left + x(i) * r.width / W, g = globo.getBoundingClientRect();
      globo.style.left = Math.max(8, px + 14 + g.width > innerWidth - 8 ? px - g.width - 14 : px + 14) + "px"; globo.style.top = Math.max(8, r.top + 16) + "px";
    }
    const salir = () => { globo.hidden = true; grupo?.replaceChildren(); sel = -1; };
    svg.addEventListener("pointermove", e => { const r = svg.getBoundingClientRect(); elegir(n < 2 ? 0 : Math.round((e.clientX - r.left - mi) / ((r.width - mi - md) / (n - 1)))); });
    svg.addEventListener("pointerdown", e => { const r = svg.getBoundingClientRect(); elegir(n < 2 ? 0 : Math.round((e.clientX - r.left - mi) / ((r.width - mi - md) / (n - 1)))); });
    svg.addEventListener("pointerleave", salir); svg.addEventListener("blur", salir);
    svg.addEventListener("keydown", e => { const m = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (m) { e.preventDefault(); elegir(sel < 0 ? (m > 0 ? 0 : n - 1) : sel + m); } });
    const ro = new ResizeObserver(dibujar); ro.observe(svg); vigias.push(ro); dibujar();
  }
  window.Graficos = { lineas, limpiar() { vigias.forEach(v => v.disconnect()); vigias = []; document.getElementById("globo").hidden = true; } };
})();
