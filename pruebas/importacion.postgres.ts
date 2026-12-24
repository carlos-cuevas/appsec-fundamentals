import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { abrirBase } from "../api/base.ts";
import { prepararCatalogo } from "../api/categorias.ts";
import { editarFicha, listarHallazgos, obtenerFicha } from "../api/hallazgos.ts";
import {
  actualizarInvestigacion, contenidoDeInvestigacion, importarInvestigacion, leerInvestigacion,
} from "../api/investigacion.ts";
import { cargarPilotos } from "../api/pilotos.ts";

test("el lote es atómico, no duplica los pilotos y respeta los cambios del editor", async () => {
  const esquema = "importacion_" + randomUUID().replaceAll("-", "");
  const administrador = abrirBase();
  const base = abrirBase(esquema);
  const grupos = await leerInvestigacion();
  try {
    await administrador.query(`CREATE SCHEMA ${esquema}`);
    await prepararCatalogo(base);
    await cargarPilotos(base);

    const incompleto = structuredClone(grupos.slice(0, 2));
    incompleto[1].categoria.codigo = "FALTA";
    await assert.rejects(importarInvestigacion(base, incompleto), /Categoría desconocida/);
    assert.equal((await listarHallazgos(base)).length, 2);

    const total = grupos.reduce((suma, grupo) => suma + grupo.hallazgos.length, 0);
    const primera = await importarInvestigacion(base, grupos);
    assert.deepEqual(primera, { categorias: 40, agregados: total, conservados: 0 });
    const nombre = grupos[0].hallazgos[0].nombre;
    const registro = (await listarHallazgos(base)).find(h => h.nombre === nombre);
    assert.ok(registro);
    const ficha = await obtenerFicha(base, registro.id);
    const editada = await editarFicha(base, ficha.id, { ...ficha, nombre: "Título revisado" });

    const segunda = await importarInvestigacion(base, grupos);
    assert.deepEqual(segunda, { categorias: 40, agregados: 0, conservados: total });
    assert.equal((await listarHallazgos(base)).length, total + 2);
    assert.deepEqual(await obtenerFicha(base, ficha.id), editada);
  } finally {
    await base.end();
    await administrador.query(`DROP SCHEMA IF EXISTS ${esquema} CASCADE`);
    await administrador.end();
  }
});

test("la actualización compara el origen, mantiene las ediciones y revierte lotes inválidos", async () => {
  const esquema = "revision_" + randomUUID().replaceAll("-", "");
  const administrador = abrirBase();
  const base = abrirBase(esquema);
  const [grupo] = await leerInvestigacion();
  grupo.hallazgos = grupo.hallazgos.slice(0, 3);
  try {
    await administrador.query(`CREATE SCHEMA ${esquema}`);
    await prepararCatalogo(base);
    await importarInvestigacion(base, [grupo]);
    // La clasificación y el estado son locales: una revisión no debe perderlos ni verlos como conflicto.
    const sinClasificar = await obtenerFicha(base, 1);
    const primera = await editarFicha(base, 1, { ...sinClasificar, etiquetas: ["local"], estado: "archivada" });
    const segunda = await obtenerFicha(base, 2);
    const tercera = await obtenerFicha(base, 3);
    const revision = structuredClone(grupo);
    revision.hallazgos[0].ejemplos.Java!.contenido = "ejemplo actualizado";
    revision.hallazgos[1].descripcion = "Nueva descripción";
    revision.hallazgos[2].impactoTecnico = "Impacto revisado";
    const previa = await actualizarInvestigacion(base, [revision]);
    assert.equal(previa.cambios.length, 3);
    assert.deepEqual(await obtenerFicha(base, 1), primera);

    // Una ficha se edita tras la vista previa y otra viene de la versión sin copia de origen.
    const manual = await editarFicha(base, 2, { ...segunda, nombre: "Edición manual", categoriaId: 2 });
    await base.query("UPDATE hallazgo_importado SET contenido_importado = NULL WHERE hallazgo_id = 3");
    await importarInvestigacion(base, [revision]);
    const invalido = { ...revision, categoria: { ...grupo.categoria, codigo: "FALTA" } };
    await assert.rejects(actualizarInvestigacion(base, [revision, invalido], true), /Categoría desconocida/);
    assert.deepEqual(await obtenerFicha(base, 1), primera);
    const resultado = await actualizarInvestigacion(base, [revision], true);
    assert.equal(resultado.cambios.length, 1);
    assert.equal(resultado.conflictos.length, 2);
    const esperado = contenidoDeInvestigacion({ ...revision.hallazgos[0], categoriaId: primera.categoriaId });
    assert.deepEqual(await obtenerFicha(base, 1), { ...primera, ...esperado, version: 3 });
    assert.deepEqual(await obtenerFicha(base, 2), manual);
    assert.deepEqual(await obtenerFicha(base, 3), tercera);
    assert.equal((await actualizarInvestigacion(base, [revision], true)).cambios.length, 0);
    assert.equal((await obtenerFicha(base, 1)).version, 3);
    assert.equal((await listarHallazgos(base)).length, 3);
  } finally {
    await base.end();
    await administrador.query(`DROP SCHEMA IF EXISTS ${esquema} CASCADE`);
    await administrador.end();
  }
});
