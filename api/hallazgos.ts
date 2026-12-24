import type { Pool, PoolClient } from "pg";
import { enTransaccion } from "./base.ts";
import type { EdicionFicha, Ficha, NuevaFicha, ResumenHallazgo } from "./contrato.ts";
import { cweDeLaFicha } from "./cwe.ts";

export class CategoriaInvalida extends Error {}
export class HallazgoInexistente extends Error {}
export class VersionDesactualizada extends Error {}

export async function listarHallazgos(base: Pool, categoriaId?: number) {
  const resultado = await base.query<ResumenHallazgo>(
    `SELECT id, categoria_id AS "categoriaId", nombre, descripcion, version, estado,
            categorias_secundarias AS "categoriasSecundarias"
     FROM hallazgo
     WHERE ($1::integer IS NULL OR categoria_id = $1 OR $1 = ANY(categorias_secundarias))
     ORDER BY nombre, id`,
    [categoriaId ?? null],
  );
  return resultado.rows;
}

export async function obtenerFicha(base: Pool | PoolClient, id: number): Promise<Ficha> {
  const resultado = await base.query<Ficha>("SELECT * FROM ficha WHERE id = $1", [id]);
  if (!resultado.rows.length) throw new HallazgoInexistente();
  return resultado.rows[0];
}

async function validarCategoria(cliente: PoolClient, id: number) {
  // La clave foránea impide que la categoría desaparezca durante la escritura.
  const categoria = await cliente.query("SELECT id FROM categoria WHERE id = $1", [id]);
  if (!categoria.rows.length) throw new CategoriaInvalida();
}

// Sin repetidos ni la categoría principal. Todas deben existir.
async function categoriasSecundarias(cliente: PoolClient, ficha: NuevaFicha) {
  const unicas = [...new Set(ficha.categoriasSecundarias)].filter(id => id !== ficha.categoriaId);
  for (const id of unicas) await validarCategoria(cliente, id);
  return unicas;
}

async function guardarReferencias(
  cliente: PoolClient,
  id: number,
  lenguaje: string | null,
  urls: string[],
) {
  for (const [indice, url] of urls.entries()) {
    await cliente.query(
      "INSERT INTO referencia (hallazgo_id, lenguaje, posicion, url) VALUES ($1, $2, $3, $4)",
      [id, lenguaje, indice + 1, url],
    );
  }
}

async function guardarEjemplosYReferencias(cliente: PoolClient, id: number, ficha: NuevaFicha) {
  await guardarReferencias(cliente, id, null, ficha.referencias);
  for (const [lenguaje, ejemplo] of Object.entries(ficha.ejemplos)) {
    if (!ejemplo) continue;
    await cliente.query(
      `INSERT INTO ejemplo (hallazgo_id, lenguaje, tipo, contexto, contenido)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, lenguaje, ejemplo.tipo, ejemplo.contexto, ejemplo.contenido],
    );
    await guardarReferencias(cliente, id, lenguaje, ejemplo.referencias);
  }
}

export async function insertarFicha(cliente: PoolClient, ficha: NuevaFicha) {
  await validarCategoria(cliente, ficha.categoriaId);
  const resultado = await cliente.query<{ id: number }>(
    `INSERT INTO hallazgo (categoria_id, nombre, descripcion, impacto_tecnico, recomendaciones,
                           cwe, etiquetas, estandares, severidad, estado,
                           deteccion, ejemplo_vulnerable, verificacion, categorias_secundarias)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
    [ficha.categoriaId, ficha.nombre, ficha.descripcion, ficha.impactoTecnico, ficha.recomendaciones,
     cweDeLaFicha(ficha), ficha.etiquetas, ficha.estandares, ficha.severidad, ficha.estado,
     ficha.deteccion, ficha.ejemploVulnerable, ficha.verificacion, await categoriasSecundarias(cliente, ficha)],
  );
  const id = resultado.rows[0].id;
  await guardarEjemplosYReferencias(cliente, id, ficha);
  return obtenerFicha(cliente, id);
}

export function crearFicha(base: Pool, ficha: NuevaFicha) {
  return enTransaccion(base, cliente => insertarFicha(cliente, ficha));
}

export function editarFicha(base: Pool, id: number, ficha: EdicionFicha) {
  return enTransaccion(base, cliente => actualizarFicha(cliente, id, ficha));
}

export async function actualizarFicha(cliente: PoolClient, id: number, ficha: EdicionFicha) {
  await validarCategoria(cliente, ficha.categoriaId);
  const resultado = await cliente.query(
    `UPDATE hallazgo
     SET categoria_id = $1, nombre = $2, descripcion = $3, impacto_tecnico = $4,
         recomendaciones = $5, cwe = $6, etiquetas = $7, estandares = $8,
         severidad = $9, estado = $10, deteccion = $11, ejemplo_vulnerable = $12,
         verificacion = $13, categorias_secundarias = $14, version = version + 1
     WHERE id = $15 AND version = $16`,
    [ficha.categoriaId, ficha.nombre, ficha.descripcion, ficha.impactoTecnico, ficha.recomendaciones,
     cweDeLaFicha(ficha), ficha.etiquetas, ficha.estandares, ficha.severidad, ficha.estado,
     ficha.deteccion, ficha.ejemploVulnerable, ficha.verificacion, await categoriasSecundarias(cliente, ficha),
     id, ficha.version],
  );
  if (!resultado.rowCount) {
    // Si el registro ya no existe, obtenerFicha lanza HallazgoInexistente.
    await obtenerFicha(cliente, id);
    throw new VersionDesactualizada();
  }
  await cliente.query("DELETE FROM referencia WHERE hallazgo_id = $1", [id]);
  await cliente.query("DELETE FROM ejemplo WHERE hallazgo_id = $1", [id]);
  await guardarEjemplosYReferencias(cliente, id, ficha);
  return obtenerFicha(cliente, id);
}
