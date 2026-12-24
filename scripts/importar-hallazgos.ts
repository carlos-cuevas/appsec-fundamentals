import { abrirBase } from "../api/base.ts";
import { importarInvestigacion, leerInvestigacion } from "../api/investigacion.ts";

const grupos = await leerInvestigacion();
const base = abrirBase();
try {
  const { categorias, agregados, conservados } = await importarInvestigacion(base, grupos);
  console.log(`Se revisaron ${categorias} categorías. Hallazgos agregados: ${agregados}. Conservados: ${conservados}.`);
} finally {
  await base.end();
}
