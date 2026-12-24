import { posix } from "node:path";

interface Informe {
  errors: unknown[];
  skipped_rules?: unknown[];
  paths: { scanned: string[] };
  results: {
    check_id: string;
    path: string;
    start: { line: number };
    extra: { severity: string };
  }[];
}

const equivalencias = new Map([
  ["INFO", "LOW"],
  ["WARNING", "MEDIUM"],
  ["ERROR", "HIGH"],
]);

export function validarSemgrep(informe: Informe, archivos: string[]): void {
  const omitidas = informe.skipped_rules ?? [];
  if (!Array.isArray(informe.errors) || informe.errors.length ||
      !Array.isArray(omitidas) || omitidas.length) {
    throw new Error("Semgrep reportó errores o reglas omitidas.");
  }
  if (!Array.isArray(informe.paths.scanned) || !Array.isArray(informe.results)) {
    throw new Error("Informe de Semgrep incompleto.");
  }
  const analizados = new Set(informe.paths.scanned.map(ruta => posix.normalize(ruta)));
  const faltantes = archivos.filter(ruta => !analizados.has(ruta));
  if (faltantes.length) {
    throw new Error("Archivos omitidos por Semgrep: " + JSON.stringify(faltantes));
  }

  let bloqueantes = 0;
  for (const hallazgo of informe.results) {
    const severidad = hallazgo.extra.severity;
    const nivel = equivalencias.get(severidad) ?? severidad;
    if (!["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(nivel)) {
      throw new Error("Severidad desconocida: " + JSON.stringify(severidad));
    }
    console.log(JSON.stringify({
      severidad: nivel,
      regla: hallazgo.check_id,
      archivo: hallazgo.path,
      linea: hallazgo.start.line,
    }));
    if (nivel === "HIGH" || nivel === "CRITICAL") bloqueantes++;
  }
  if (bloqueantes) {
    throw new Error(`Semgrep bloqueó el flujo por ${bloqueantes} hallazgo(s) alto(s) o crítico(s).`);
  }
  console.log(`Semgrep revisó ${archivos.length} archivos. Hallazgos registrados: ${informe.results.length}.`);
}
