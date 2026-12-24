import assert from "node:assert/strict";
import { test } from "node:test";
import type { Categoria, Ficha } from "../api/contrato.ts";
import { coincide, textoDeBusqueda } from "../src/catalogo/busqueda.ts";
import { fichaAMarkdown, nombreDeArchivo } from "../src/catalogo/markdown.ts";
import { ordenar, paginar, porPagina } from "../src/catalogo/orden.ts";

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
  deteccion: "Probar comillas.", ejemploVulnerable: "", verificacion: "Repetir la prueba.", categoriasSecundarias: [],
};
const texto = textoDeBusqueda(ficha, categoria);

test("encuentra todas las palabras en cualquier orden, sin distinguir acentos", () => {
  for (const consulta of ["inyeccion consultas", "CONSULTAS Inyección", "parametros", "a05", "sqlcommand", "cwe-89", "cwe 89", "sqli", "wstg", "comillas", ""]) {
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
  assert.ok(markdown.includes("## Cómo verificar la corrección\n\nRepetir la prueba."));
  assert.equal(markdown.includes("## Ejemplo vulnerable"), false);
  assert.equal(nombreDeArchivo(ficha), "inyeccion-en-consultas.md");
  assert.equal(nombreDeArchivo({ ...ficha, nombre: "¿?" }), "hallazgo-7.md");
});

test("ordena por severidad y reparte los resultados en páginas", () => {
  const entrada = (nombre: string, severidad: Ficha["severidad"]) =>
    ({ hallazgo: { ...ficha, nombre, severidad }, categoria, texto: "" });
  const ordenadas = ordenar([entrada("b", ""), entrada("c", "critica"), entrada("a", "baja")], "severidad");
  assert.deepEqual(ordenadas.map(e => e.hallazgo.nombre), ["c", "a", "b"]);
  const numeros = Array.from({ length: porPagina + 1 }, (_, indice) => indice);
  assert.deepEqual(paginar(numeros, 2), { pagina: 2, total: 2, visibles: [porPagina] });
  assert.equal(paginar(numeros, 99).pagina, 2);
  assert.equal(paginar([], Number.NaN).pagina, 1);
});
