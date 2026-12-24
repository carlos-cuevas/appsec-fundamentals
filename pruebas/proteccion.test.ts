import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
import { crearAplicacion } from "../api/aplicacion.ts";
import { limites, nuevaFicha } from "../api/contrato.ts";

// Estas solicitudes se resuelven antes de consultar datos, así que no hace falta PostgreSQL.
const api = crearAplicacion({} as Pool);
const local = "127.0.0.1:3101";

function escribir(cabeceras: Record<string, string>) {
  return api.inject({ method: "POST", url: "/api/hallazgos", headers: cabeceras, payload: {} });
}

test("rechaza nombres de equipo ajenos, incluso al leer", async () => {
  for (const host of ["sitio-ajeno.example", "127.0.0.1.sitio-ajeno.example", "localhost@sitio-ajeno.example"]) {
    const respuesta = await api.inject({ url: "/api/categorias", headers: { host } });
    assert.equal(respuesta.statusCode, 403, host);
  }
});

test("rechaza escrituras enviadas desde otro origen", async () => {
  for (const origin of ["http://sitio-ajeno.example", "http://127.0.0.1:9999", "null"]) {
    assert.equal((await escribir({ host: local, origin })).statusCode, 403, origin);
  }
});

test("admite escrituras propias y de terminal, que llegan a la validación", async () => {
  assert.equal((await escribir({ host: local, origin: "http://" + local })).statusCode, 400);
  assert.equal((await escribir({ host: "localhost:3100" })).statusCode, 400);
});

test("todas las respuestas incluyen las cabeceras de seguridad", async () => {
  for (const host of [local, "sitio-ajeno.example"]) {
    const respuesta = await api.inject({ url: "/no-existe", headers: { host } });
    assert.match(String(respuesta.headers["content-security-policy"]), /frame-ancestors 'none'/);
    assert.equal(respuesta.headers["x-content-type-options"], "nosniff");
    assert.equal(respuesta.headers["referrer-policy"], "same-origin");
  }
});

test("la ficha admite textos hasta el máximo y rechaza los que lo superan", () => {
  const ejemplo = { tipo: "codigo", contenido: "x", referencias: ["https://example.org"] };
  const ficha = {
    categoriaId: 1,
    nombre: "n".repeat(limites.nombre),
    descripcion: "d",
    impactoTecnico: "i",
    recomendaciones: ["r"],
    referencias: ["https://example.org"],
    ejemplos: { Java: ejemplo, "C#": ejemplo, PHP: ejemplo, TypeScript: ejemplo },
  };
  assert.equal(nuevaFicha.safeParse(ficha).success, true);

  const excesos = [
    { nombre: "n".repeat(limites.nombre + 1) },
    { descripcion: "d".repeat(limites.texto + 1) },
    { recomendaciones: Array(limites.elementosPorLista + 1).fill("r") },
    { ejemplos: { ...ficha.ejemplos, PHP: { ...ejemplo, contenido: "x".repeat(limites.codigo + 1) } } },
  ];
  for (const exceso of excesos) {
    assert.equal(nuevaFicha.safeParse({ ...ficha, ...exceso }).success, false);
  }
});
