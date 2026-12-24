import { readFile } from "node:fs/promises";
import type { Pool, PoolClient } from "pg";
import { leerListas, type Lista } from "../datos/listas.ts";
import { enTransaccion } from "./base.ts";
import type { Categoria } from "./contrato.ts";

async function importarLista(cliente: PoolClient, lista: Lista) {
  await cliente.query(
    `INSERT INTO lista_owasp (clave, nombre) VALUES ($1, $2)
     ON CONFLICT (clave) DO UPDATE SET nombre = EXCLUDED.nombre`,
    [lista.clave, lista.nombre],
  );
  const edicion = await cliente.query<{ id: number }>(
    `INSERT INTO edicion (lista, anio, fuente) VALUES ($1, $2, $3)
     ON CONFLICT (lista, anio) DO UPDATE SET fuente = EXCLUDED.fuente
     RETURNING id`,
    [lista.clave, lista.anio, lista.fuente],
  );

  for (const [indice, categoria] of lista.categorias.entries()) {
    await cliente.query(
      `INSERT INTO categoria (edicion_id, posicion, codigo, nombre, descripcion)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (edicion_id, codigo) DO UPDATE
       SET posicion = EXCLUDED.posicion, nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion`,
      [edicion.rows[0].id, indice + 1, categoria.codigo, categoria.nombre, categoria.descripcion],
    );
  }
}

export async function prepararCatalogo(base: Pool) {
  const esquema = await readFile(new URL("./esquema.sql", import.meta.url), "utf8");
  const inventario = await leerListas();
  await enTransaccion(base, async cliente => {
    await cliente.query(esquema);
    for (const lista of inventario) await importarLista(cliente, lista);
  });
}

export async function listarCategorias(base: Pool | PoolClient) {
  const resultado = await base.query<Categoria>(
    `SELECT c.id, e.lista, l.nombre AS "nombreLista", e.anio, e.fuente,
            c.posicion, c.codigo, c.nombre, c.descripcion
     FROM categoria c
     JOIN edicion e ON e.id = c.edicion_id
     JOIN lista_owasp l ON l.clave = e.lista
     ORDER BY e.lista, e.anio DESC, c.posicion`,
  );
  return resultado.rows;
}
