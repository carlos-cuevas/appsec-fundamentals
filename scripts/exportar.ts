import { mkdir, writeFile } from "node:fs/promises";
import { abrirBase } from "../api/base.ts";
import { exportarCatalogo } from "../api/exportar.ts";

const base = abrirBase();
try {
  const catalogo = await exportarCatalogo(base);
  const fecha = catalogo.resumen.fechaExportacion.replaceAll(":", "-");
  const ruta = `exportaciones/catalogo-${fecha}.json`;
  await mkdir("exportaciones", { recursive: true, mode: 0o700 });
  await writeFile(ruta, JSON.stringify(catalogo, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(`Se exportaron ${catalogo.resumen.totalHallazgos} hallazgos a ${ruta}`);
} finally {
  await base.end();
}
