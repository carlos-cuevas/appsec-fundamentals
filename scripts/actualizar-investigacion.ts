import { abrirBase } from "../api/base.ts";
import { actualizarInvestigacion, leerInvestigacion } from "../api/investigacion.ts";

const argumentos = process.argv.slice(2);
if (argumentos.length > 1 || (argumentos.length === 1 && argumentos[0] !== "--aplicar")) {
  throw new Error("Usa pnpm db:actualizar [--aplicar].");
}
const aplicar = argumentos.includes("--aplicar");
const grupos = await leerInvestigacion();
const base = abrirBase();
try {
  const resultado = await actualizarInvestigacion(base, grupos, aplicar);
  console.log(aplicar ? "Actualización completada." : "Vista previa sin escritura.");
  console.log(`Sin cambios que aplicar: ${resultado.sinCambios}.`);
  for (const [titulo, fichas] of [
    [aplicar ? "Actualizadas" : "Por actualizar", resultado.cambios],
    ["Conflictos conservados para revisión manual", resultado.conflictos],
    ["Sin origen registrado, revisar antes de importar", resultado.sinImportar],
  ] as const) {
    console.log(`${titulo}: ${fichas.length}.`);
    for (const nombre of fichas) console.log("  " + nombre);
  }
} finally {
  await base.end();
}
