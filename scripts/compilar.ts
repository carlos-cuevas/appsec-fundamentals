import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { generarPaginas } from "./paginas.ts";

process.chdir(join(import.meta.dirname, ".."));
rmSync("dist", { recursive: true, force: true });

// Los scripts clásicos permiten abrir el sitio directamente desde el disco.
await build({
  entryPoints: [
    "src/entrada.ts",
    "src/navegacion.ts",
    "src/catalogo/hallazgos.ts",
    "src/catalogo/relacionados.ts",
    "src/calculadora/calculadora.ts",
    "pruebas/calculadora.integracion.ts",
  ],
  entryNames: "[name]",
  bundle: true,
  format: "iife",
  target: "es2022",
  outdir: "dist/compilado",
  tsconfig: "tsconfig.sitio.json",
});

await generarPaginas();
cpSync("src/estilos", "dist/css", { recursive: true });
cpSync("pruebas/calculadora.integracion.html", "dist/pruebas/calculadora.integracion.html");
