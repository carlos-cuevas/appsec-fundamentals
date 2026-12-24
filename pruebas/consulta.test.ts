import assert from "node:assert/strict";
import { test } from "node:test";
import type { Categoria, Ficha } from "../api/contrato.ts";
import { coincide, textoDeBusqueda } from "../src/catalogo/busqueda.ts";
import { fichaAMarkdown, nombreDeArchivo } from "../src/catalogo/markdown.ts";

const categoria: Categoria = {
  id: 1, lista: "web", nombreLista: "Top 10 web", anio: 2025, fuente: "https://example.org",
  posicion: 5, codigo: "A05:2025", nombre: "Inyección", descripcion: "d",
};
const ejemplo = {
  tipo: "codigo" as const, contexto: "", contenido: "new SqlCommand(consulta);",
  referencias: ["https://docs.example.org/api/java.sql"],
};
const ficha: Ficha = {
  id: 7, version: 1, categoriaId: 1,
  nombre: "Inyección en consultas",
  descripcion: "El servidor interpreta <script> como parte de la orden.",
  impactoTecnico: "Lectura de datos.",
  recomendaciones: ["Usar parámetros."],
  referencias: ["https://cwe.mitre.org/data/definitions/89.html"],
  ejemplos: {
    Java: ejemplo, "C#": ejemplo, TypeScript: ejemplo,
    PHP: { ...ejemplo, tipo: "pseudocodigo", contenido: "```\nanidado\n```" },
  },
  cwe: [89], etiquetas: ["SQLi"], estandares: ["WSTG-INPV-05"], severidad: "alta", estado: "publicada",
};
const texto = textoDeBusqueda(ficha, categoria);

test("encuentra todas las palabras en cualquier orden, sin distinguir acentos", () => {
  for (const consulta of ["inyeccion consultas", "CONSULTAS Inyección", "parametros", "a05", "sqlcommand", "cwe-89", "cwe 89", "sqli", "wstg", ""]) {
    assert.equal(coincide(texto, consulta), true, consulta);
  }
});

test("solo coincide al inicio de una palabra y omite las direcciones", () => {
  for (const consulta of ["idor", "java.sql", "inyeccion inexistente", "(sin cerrar"]) {
    assert.equal(coincide(texto, consulta), false, consulta);
  }
});

test("el Markdown conserva el contenido, incluso con marcas dentro del texto y del código", () => {
  const markdown = fichaAMarkdown(ficha, categoria);
  assert.match(markdown, /^# Inyección en consultas\n/);
  assert.ok(markdown.includes("\\<script>"));
  assert.ok(markdown.includes("- Severidad orientativa: Alta\n- CWE: CWE-89"));
  assert.ok(markdown.includes("```java\nnew SqlCommand(consulta);\n```"));
  assert.ok(markdown.includes("````text\n```\nanidado\n```\n````"));
  assert.ok(markdown.includes("- <https://cwe.mitre.org/data/definitions/89.html>"));
  assert.equal(nombreDeArchivo(ficha), "inyeccion-en-consultas.md");
  assert.equal(nombreDeArchivo({ ...ficha, nombre: "¿?" }), "hallazgo-7.md");
});
