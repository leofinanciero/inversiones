import fs from "node:fs";
const p = "../pulso/index.html";
const page = fs.readFileSync(p, "utf8");
fs.writeFileSync(
  p,
  page
    .replace('simulador.html">Abrir simulador', 'terminal.html">Abrir terminal')
    .replace("simulador.html?monitor", "terminal.html?monitor")
    .replace(
      "El simulador usa precios ficticios y funciona por separado.",
      'La terminal consulta precios y noticias del servidor. Las operaciones son simuladas. <a href="./simulador.html">Práctica con precios ficticios</a>.',
    ),
);
