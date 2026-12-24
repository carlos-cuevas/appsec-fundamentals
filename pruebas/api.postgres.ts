import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { crearAplicacion } from "../api/aplicacion.ts";
import { abrirBase } from "../api/base.ts";
import { prepararCatalogo } from "../api/categorias.ts";
import { cweDeLaFicha } from "../api/cwe.ts";
import { nuevaFicha, type Categoria, type Ficha, type NuevaFicha, type ResumenHallazgo } from "../api/contrato.ts";
import { crearUsuarioAplicacion } from "../api/permisos.ts";
import { cargarPilotos } from "../api/pilotos.ts";

// El esquema temporal no incluye public en su ruta de búsqueda.
const esquema = "prueba_" + randomUUID().replaceAll("-", "");
const administrador = abrirBase();
const base = abrirBase(esquema);
const api = crearAplicacion(base);
const ruta = "/api/hallazgos";
let datos: NuevaFicha;
let otraCategoria: number;

before(async () => {
  await administrador.query(`CREATE SCHEMA ${esquema}`);
  await prepararCatalogo(base);
  const categorias = (await api.inject("/api/categorias")).json<Categoria[]>();
  const archivo = new URL("../api/pilotos/a09.json", import.meta.url);
  const piloto = JSON.parse(await readFile(archivo, "utf8"));
  const categoria = categorias.find(c => c.codigo === "A09:2025");
  assert.ok(categoria);
  datos = nuevaFicha.parse({ ...piloto, categoriaId: categoria.id });
  // Al guardar, los CWE vacíos se completan con los de las referencias.
  datos.cwe = cweDeLaFicha(datos);
  otraCategoria = categorias[0].id;
});

after(async () => {
  await api.close();
  await base.end();
  await administrador.query(`DROP SCHEMA IF EXISTS ${esquema} CASCADE`);
  await administrador.end();
});

async function crear(nombre: string) {
  const respuesta = await api.inject({ method: "POST", url: ruta, payload: { ...datos, nombre } });
  assert.equal(respuesta.statusCode, 201);
  const ficha = respuesta.json<Ficha>();
  assert.equal(respuesta.headers.location, `${ruta}/${ficha.id}`);
  return ficha;
}

test("dos cargas conservan las 40 categorías con sus identificadores y diez por edición", async () => {
  const inicial = (await api.inject("/api/categorias")).json();
  await prepararCatalogo(base);
  const categorias = (await api.inject("/api/categorias")).json<Categoria[]>();
  assert.deepEqual(categorias, inicial);
  assert.equal(categorias.length, 40);
  for (const [lista, anio] of Object.entries({ web: 2025, api: 2023, moviles: 2024, llm: 2026 })) {
    const grupo = categorias.filter(c => c.lista === lista && c.anio === anio);
    assert.deepEqual(grupo.map(c => c.posicion), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  }
});

test("los pilotos se cargan una vez y las referencias conservan su lenguaje", async () => {
  assert.equal(await cargarPilotos(base), true);
  assert.equal(await cargarPilotos(base), false);
  const lista = (await api.inject(ruta)).json<ResumenHallazgo[]>();
  assert.equal(lista.length, 2);
  const registro = lista.find(h => h.nombre === datos.nombre);
  assert.ok(registro);
  const respuesta = await api.inject(`${ruta}/${registro.id}`);
  assert.deepEqual(respuesta.json(), { ...datos, id: registro.id, version: 1 });
});

test("rechaza entradas incompletas, categorías inválidas y enlaces con formato o credenciales", async () => {
  const anteriores = (await api.inject(ruta)).json();
  const java = datos.ejemplos.Java!;
  for (const cambio of [
    { categoriaId: undefined }, { categoriaId: [1, 2] }, { nombre: " " }, { impactoTecnico: "" },
    { recomendaciones: [] }, { referencias: [] }, { referencias: ["[texto](https://example.org)"] },
    { referencias: ["https://usuario:clave@example.org"] }, { referencias: ["javascript:alert(1)"] },
    { ejemplos: {} },
    { ejemplos: { ...datos.ejemplos, Python: java } },
    { ejemplos: { ...datos.ejemplos, Java: { ...java, referencias: [] } } },
    { ejemplos: { ...datos.ejemplos, Java: { ...java, contenido: " " } } },
  ]) {
    const respuesta = await api.inject({ method: "POST", url: ruta, payload: { ...datos, ...cambio } });
    assert.equal(respuesta.statusCode, 400, JSON.stringify(cambio));
  }
  const invalida = await api.inject({ method: "POST", url: ruta, payload: { ...datos, categoriaId: 99999 } });
  assert.equal(invalida.statusCode, 422);
  assert.deepEqual((await api.inject(ruta)).json(), anteriores);
  assert.equal((await api.inject(ruta + "/99999")).statusCode, 404);
  assert.equal((await api.inject(ruta + "?categoriaId=xyz")).statusCode, 400);
});

test("alta, cambio de categoría, edición completa y rechazo de una versión obsoleta", async () => {
  const ficha = await crear("Ficha para edición");
  assert.deepEqual(ficha, { ...datos, nombre: "Ficha para edición", id: ficha.id, version: 1 });
  const url = `${ruta}/${ficha.id}`;
  const cambios = structuredClone(datos);
  cambios.categoriaId = otraCategoria;
  cambios.nombre = "Nombre actualizado";
  cambios.referencias = ["https://example.org/general"];
  cambios.ejemplos.Java = {
    tipo: "pseudocodigo", contexto: "", contenido: "  registrar(evento)\n",
    referencias: ["https://example.org/java", "https://example.org/java2"],
  };
  const payload = { ...cambios, version: 1 };
  const respuesta = await api.inject({ method: "PUT", url, payload });
  assert.equal(respuesta.statusCode, 200);
  assert.deepEqual(respuesta.json(), { ...cambios, version: 2, id: ficha.id });
  const conflicto = await api.inject({ method: "PUT", url, payload: { ...datos, version: 1 } });
  assert.equal(conflicto.statusCode, 409);
  assert.deepEqual((await api.inject(url)).json(), respuesta.json());
  const filtrados = (await api.inject(ruta + "?categoriaId=" + otraCategoria)).json<ResumenHallazgo[]>();
  assert.deepEqual(filtrados.map(h => h.id), [ficha.id]);
});

test("dos ediciones simultáneas de una versión solo permiten un guardado", async () => {
  const ficha = await crear("Edición simultánea");
  const url = `${ruta}/${ficha.id}`;
  const respuestas = await Promise.all(["Primera", "Segunda"].map(nombre =>
    api.inject({ method: "PUT", url, payload: { ...datos, nombre, version: 1 } }),
  ));
  assert.deepEqual(respuestas.map(r => r.statusCode).sort(), [200, 409]);
  const guardada = respuestas.find(r => r.statusCode === 200);
  assert.ok(guardada);
  assert.deepEqual((await api.inject(url)).json(), guardada.json());
});

test("un fallo al guardar la última referencia revierte toda la edición", async () => {
  const ficha = await crear("Prueba de reversión");
  const url = `${ruta}/${ficha.id}`;
  const cambios = structuredClone(datos);
  cambios.nombre = "Cambio que debe revertirse";
  cambios.ejemplos.TypeScript!.referencias = ["https://example.org/fallo"];
  await base.query(`ALTER TABLE referencia ADD CONSTRAINT simular_fallo
                    CHECK (url <> 'https://example.org/fallo')`);
  try {
    const respuesta = await api.inject({ method: "PUT", url, payload: { ...cambios, version: 1 } });
    assert.equal(respuesta.statusCode, 500);
    assert.deepEqual((await api.inject(url)).json(), ficha);
  } finally {
    await base.query("ALTER TABLE referencia DROP CONSTRAINT simular_fallo");
  }
});

test("dos altas equivalentes en categorías distintas y una edición duplicada devuelven conflicto", async () => {
  const respuestas = await Promise.all([
    { ...datos, nombre: "Sesión vencida" },
    { ...datos, nombre: "  SESION   VENCIDA ", categoriaId: otraCategoria },
  ].map(payload => api.inject({ method: "POST", url: ruta, payload })));
  assert.deepEqual(respuestas.map(r => r.statusCode).sort(), [201, 409]);
  assert.deepEqual(respuestas.find(r => r.statusCode === 409)?.json().campos, ["nombre"]);
  const ficha = await crear("Nombre disponible");
  const url = ruta + "/" + ficha.id;
  const repetida = await api.inject({
    method: "PUT", url, payload: { ...datos, nombre: "sesio\u0301n vencida", version: ficha.version },
  });
  assert.equal(repetida.statusCode, 409);
  assert.deepEqual(repetida.json().campos, ["nombre"]);
  assert.deepEqual((await api.inject(url)).json(), ficha);
  const propia = await api.inject({
    method: "PUT", url, payload: { ...datos, nombre: ficha.nombre, version: ficha.version },
  });
  assert.equal(propia.statusCode, 200);
});

test("un corte de conexión no detiene el proceso, con la conexión libre u ocupada", async () => {
  async function cortar(pid: number) {
    await administrador.query("SELECT pg_terminate_backend($1)", [pid]);
    await setTimeout(200);
  }
  const consultaPid = "SELECT pg_backend_pid() AS pid";

  await cortar((await base.query<{ pid: number }>(consultaPid)).rows[0].pid);

  const ocupada = await base.connect();
  await cortar((await ocupada.query<{ pid: number }>(consultaPid)).rows[0].pid);
  ocupada.release();

  assert.equal((await api.inject("/api/categorias")).statusCode, 200);
});

test("la clasificación se guarda y los CWE vacíos se toman de las referencias", async () => {
  const referencias = ["https://cwe.mitre.org/data/definitions/778.html"];
  const clasificacion = { etiquetas: ["registro"], estandares: ["ASVS 16"], severidad: "media", estado: "borrador" };
  const payload = { ...datos, ...clasificacion, nombre: "Ficha clasificada", referencias, cwe: [] };
  const respuesta = await api.inject({ method: "POST", url: ruta, payload });
  assert.equal(respuesta.statusCode, 201);
  assert.deepEqual(respuesta.json(), { ...payload, cwe: [778], id: respuesta.json().id, version: 1 });
  const invalida = await api.inject({ method: "POST", url: ruta, payload: { ...payload, severidad: "enorme" } });
  assert.equal(invalida.statusCode, 400);
});

test("el usuario de la aplicación guarda fichas y no puede cambiar el esquema ni borrarlas", async () => {
  const usuario = "prueba_app_" + randomUUID().replaceAll("-", "");
  await crearUsuarioAplicacion(administrador, { usuario, clave: "solo-para-la-prueba", esquema });
  const limitada = abrirBase(esquema, { user: usuario, password: "solo-para-la-prueba" });
  const limitadaApi = crearAplicacion(limitada);
  try {
    const alta = await limitadaApi.inject({ method: "POST", url: ruta, payload: { ...datos, nombre: "Alta limitada" } });
    assert.equal(alta.statusCode, 201);
    const ficha = alta.json<Ficha>();
    const edicion = await limitadaApi.inject({
      method: "PUT", url: `${ruta}/${ficha.id}`, payload: { ...datos, nombre: "Edición limitada", version: 1 },
    });
    assert.equal(edicion.statusCode, 200);
    assert.equal((await limitadaApi.inject("/api/catalogo.json")).statusCode, 200);
    await assert.rejects(limitada.query("DELETE FROM hallazgo"), /permission denied/);
    await assert.rejects(limitada.query("ALTER TABLE hallazgo ADD COLUMN otra text"), /must be owner/);
  } finally {
    await limitadaApi.close();
    await limitada.end();
    await administrador.query(`DROP OWNED BY ${usuario}`);
    await administrador.query(`DROP ROLE ${usuario}`);
  }
});

test("admite un solo lenguaje y categorías secundarias sin repetir la principal", async () => {
  const payload = {
    ...datos,
    nombre: "Ficha mínima",
    ejemplos: { PHP: datos.ejemplos.PHP },
    categoriasSecundarias: [otraCategoria, datos.categoriaId, otraCategoria],
    deteccion: "Revisar los registros.",
    ejemploVulnerable: "  sin_sangria_perdida()\n",
  };
  const respuesta = await api.inject({ method: "POST", url: ruta, payload });
  assert.equal(respuesta.statusCode, 201);
  const ficha = respuesta.json<Ficha>();
  assert.deepEqual(Object.keys(ficha.ejemplos), ["PHP"]);
  assert.deepEqual(ficha.categoriasSecundarias, [otraCategoria]);
  assert.equal(ficha.ejemploVulnerable, payload.ejemploVulnerable);
  const filtradas = (await api.inject(ruta + "?categoriaId=" + otraCategoria)).json<ResumenHallazgo[]>();
  assert.ok(filtradas.some(h => h.id === ficha.id));
  const invalida = await api.inject({
    method: "POST", url: ruta, payload: { ...payload, nombre: "Otra", categoriasSecundarias: [99999] },
  });
  assert.equal(invalida.statusCode, 422);
});
