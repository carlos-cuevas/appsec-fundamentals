import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { enTransaccion } from "./base.ts";
import { nuevaFicha } from "./contrato.ts";
import { insertarFicha } from "./hallazgos.ts";

export async function cargarPilotos(base: Pool) {
  return enTransaccion(base, async cliente => {
    // Evita que una segunda carga o un alta simultánea dupliquen las fichas.
    await cliente.query("LOCK TABLE hallazgo IN SHARE ROW EXCLUSIVE MODE");
    const existentes = await cliente.query("SELECT id FROM hallazgo LIMIT 1");
    if (existentes.rows.length) return false;

    for (const clave of ["a09", "a10"]) {
      const archivo = new URL(`./pilotos/${clave}.json`, import.meta.url);
      const datos = JSON.parse(await readFile(archivo, "utf8"));
      const resultado = await cliente.query<{ id: number }>(
        `SELECT c.id FROM categoria c JOIN edicion e ON e.id = c.edicion_id
         WHERE e.lista = 'web' AND e.anio = 2025 AND c.codigo = $1`,
        [`${clave.toUpperCase()}:2025`],
      );
      const categoriaId = resultado.rows[0]?.id;
      if (!categoriaId) throw new Error(`No se encontró la categoría ${clave} de Web 2025.`);
      await insertarFicha(cliente, nuevaFicha.parse({ ...datos, categoriaId }));
    }
    return true;
  });
}
