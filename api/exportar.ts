import type { Pool } from "pg";
import { enTransaccion } from "./base.ts";
import { listarCategorias } from "./categorias.ts";
import type { Ficha } from "./contrato.ts";

export function exportarCatalogo(base: Pool) {
  return enTransaccion(base, async cliente => {
    // Las categorías y las fichas deben corresponder al mismo instante.
    await cliente.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    const categorias = await listarCategorias(cliente);
    const fichas = await cliente.query<Ficha>("SELECT * FROM ficha ORDER BY id");
    return {
      resumen: {
        fechaExportacion: new Date().toISOString(),
        totalCategorias: categorias.length,
        totalHallazgos: fichas.rows.length,
      },
      categorias: categorias.map(categoria => ({
        categoria,
        hallazgos: fichas.rows.filter(ficha => ficha.categoriaId === categoria.id),
      })),
    };
  });
}
