import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { transformSync } from "esbuild";
import propuestas from "../investigacion/propuestas-fase-9.json" with { type: "json" };
import { nuevaFicha } from "../api/contrato.ts";
import { leerInvestigacion } from "../api/investigacion.ts";
import { leerListas, type Lista } from "../datos/listas.ts";

async function leerArchivo(ruta: string) {
  return JSON.parse(await readFile(new URL("../" + ruta, import.meta.url), "utf8"));
}

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

test("el consolidado coincide con las categorías publicadas y sus archivos individuales", async () => {
  const listas = await leerListas();
  const { resumen, categorias } = await leerArchivo("investigacion/revision-owasp.json");
  const pendientes = new Set(listas.flatMap(lista => lista.categorias.map(c => c.codigo)));
  for (const inventario of resumen.inventario) {
    const lista = listas.find(l => l.clave === inventario.lista && l.anio === inventario.anio);
    assert.ok(lista);
    let total = 0;
    for (const { archivo, codigo, propuestos } of inventario.archivos) {
      assert.ok(pendientes.delete(codigo), "Código repetido o desconocido: " + codigo);
      const grupo = await leerArchivo(archivo);
      const categoria: Lista["categorias"][number] | undefined = lista.categorias.find(c => c.codigo === codigo);
      assert.ok(categoria);
      assert.deepEqual(grupo.categoria, { lista: lista.clave, anio: lista.anio, codigo, nombre: categoria.nombre });
      assert.deepEqual(grupo, categorias.find((g: typeof grupo) => g.categoria.codigo === codigo));
      assert.equal(grupo.hallazgos.length, propuestos);
      total += propuestos;
    }
    assert.equal(total, inventario.hallazgos);
  }
  assert.equal(pendientes.size, 0);
});

async function leerFichasParaRevision() {
  const grupos = await leerInvestigacion();
  const fichas = grupos.flatMap(g => g.hallazgos);
  const contenido = nuevaFicha.omit({ categoriaId: true });
  for (const codigo of ["a09", "a10"]) {
    fichas.push(contenido.parse(await leerArchivo(`api/pilotos/${codigo}.json`)));
  }
  return fichas;
}

test("las cinco fichas de la fase 9 se publicaron una sola vez en sus categorías", async () => {
  const grupos = await leerInvestigacion();
  const { cobertura, categorias, resumen } = propuestas;
  assert.equal(cobertura.length, grupos.length);
  assert.equal(categorias.length, resumen.totalCategorias);
  assert.equal(resumen.totalHallazgos, 5);
  assert.equal(categorias.flatMap(c => c.hallazgos).length, resumen.totalHallazgos);
  for (const grupo of grupos) {
    const { codigo } = grupo.categoria;
    const revision = cobertura.find(fila => fila.codigo === codigo);
    assert.ok(revision, codigo);
    const piloto = codigo === "A09:2025" || codigo === "A10:2025";
    const incorporadas = categorias.filter(c => c.categoria.codigo === codigo).flatMap(c => c.hallazgos);
    assert.deepEqual(incorporadas.map(h => h.nombre), revision.propuesta ? [revision.propuesta] : []);
    assert.equal(revision.publicados + incorporadas.length, grupo.hallazgos.length + Number(piloto));
    for (const ficha of incorporadas) {
      // La investigación leída incluye los valores iniciales de los campos opcionales.
      const esperada = nuevaFicha.omit({ categoriaId: true }).parse(ficha);
      assert.deepEqual(grupo.hallazgos.filter(h => h.nombre === ficha.nombre), [esperada]);
    }
  }
  for (const { categoria } of categorias) {
    assert.ok(grupos.some(g => g.categoria.codigo === categoria.codigo &&
      g.categoria.lista === categoria.lista && g.categoria.anio === categoria.anio));
  }
});

test("las fichas publicadas tienen textos diferenciados", async () => {
  const fichas = await leerFichasParaRevision();
  for (const campo of ["nombre", "descripcion", "impactoTecnico", "recomendaciones"] as const) {
    const vistos = new Map<string, string>();
    for (const ficha of fichas) {
      const valor = ficha[campo];
      const clave = normalizar(Array.isArray(valor) ? [...valor].sort().join(" ") : valor);
      assert.ok(!vistos.has(clave), `${campo} repetido entre «${vistos.get(clave)}» y «${ficha.nombre}»`);
      vistos.set(clave, ficha.nombre);
    }
  }
});

test("las referencias de los ejemplos están separadas por lenguaje y por ficha", async () => {
  for (const ficha of await leerFichasParaRevision()) {
    const usos = new Map(ficha.referencias.map(url => [url, "general"]));
    for (const [lenguaje, ejemplo] of Object.entries(ficha.ejemplos).map(([clave, valor]) => [clave, valor!] as const)) {
      for (const url of ejemplo.referencias) {
        assert.ok(!usos.has(url), `${ficha.nombre}: ${url} se repite en ${usos.get(url)} y ${lenguaje}`);
        usos.set(url, lenguaje);
      }
    }
  }
});

test("los fragmentos TypeScript tienen sintaxis válida sin ejecutar el contenido del catálogo", async () => {
  for (const ficha of await leerFichasParaRevision()) {
    const ejemplo = ficha.ejemplos.TypeScript!;
    // Los pasos de pseudocódigo pueden devolver un valor al proceso que los invoca.
    const texto = ejemplo.tipo === "codigo"
      ? ejemplo.contenido
      : `async function ejemplo() {\n${ejemplo.contenido}\n}`;
    transformSync(texto, { loader: "ts", sourcefile: ficha.nombre });
  }
});

test("CORS y asignación masiva siguen la categoría de sus respectivas debilidades CWE", async () => {
  const grupos = await leerInvestigacion();
  for (const [cwe, codigo] of [[942, "A02:2025"], [915, "A08:2025"]] as const) {
    const referencia = `https://cwe.mitre.org/data/definitions/${cwe}.html`;
    const coincidencias = grupos.filter(g => g.categoria.lista === "web"
      && g.hallazgos.some(h => h.referencias.includes(referencia)));
    assert.deepEqual(coincidencias.map(g => g.categoria.codigo), [codigo]);
  }
});
