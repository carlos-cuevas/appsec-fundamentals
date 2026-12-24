import assert from "node:assert/strict";
import { test } from "node:test";
import { validarSemgrep } from "./validar-semgrep.ts";

const archivos = ["index.html", "js/calculadora.js", "scripts/evaluar.ts"];
const informe = {
  errors: [],
  paths: { scanned: archivos.map(ruta => "./" + ruta) },
  results: [],
};

test("acepta rutas con ./ y bloquea un archivo TypeScript omitido", () => {
  validarSemgrep(informe, archivos);
  const parcial = { ...informe, paths: { scanned: archivos.slice(0, 2) } };
  assert.throws(() => validarSemgrep(parcial, archivos), /omitidos.*scripts\/evaluar\.ts/);
});

test("bloquea análisis incompletos aunque aparezcan todas las rutas", () => {
  assert.throws(() => validarSemgrep({ ...informe, errors: [{}] }, archivos), /errores/);
  assert.throws(() => validarSemgrep({ ...informe, skipped_rules: [{}] }, archivos), /omitidas/);
});

test("conserva los niveles de bloqueo y sus equivalencias anteriores", t => {
  const mensajes = t.mock.method(console, "log", () => {});
  function revisar(severity: string) {
    const hallazgo = {
      check_id: "prueba", path: "scripts/evaluar.ts", start: { line: 1 }, extra: { severity },
    };
    validarSemgrep({ ...informe, results: [hallazgo] }, archivos);
  }
  for (const nivel of ["LOW", "MEDIUM", "INFO", "WARNING"]) revisar(nivel);
  for (const nivel of ["HIGH", "CRITICAL", "ERROR"]) {
    assert.throws(() => revisar(nivel), /bloqueó/);
  }
  assert.throws(() => revisar("OTRO"), /desconocida/);
  assert.match(mensajes.mock.calls.at(-1)!.arguments[0], /"severidad":"HIGH"/);
});
