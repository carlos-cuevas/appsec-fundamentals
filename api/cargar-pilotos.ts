import { abrirBase } from "./base.ts";
import { cargarPilotos } from "./pilotos.ts";

const base = abrirBase();
try {
  const importadas = await cargarPilotos(base);
  console.log(importadas ? "Se cargaron las dos fichas piloto." : "Ya hay hallazgos. Se conservan sin cambios.");
} finally {
  await base.end();
}
