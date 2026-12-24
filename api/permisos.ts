import type { Pool } from "pg";
import { enTransaccion } from "./base.ts";

interface UsuarioAplicacion {
  usuario: string;
  clave: string;
  esquema?: string;
}

// La aplicación solo consulta y guarda fichas. El esquema, las categorías y las
// importaciones quedan reservados al usuario administrador.
export async function crearUsuarioAplicacion(base: Pool, { usuario, clave, esquema = "public" }: UsuarioAplicacion) {
  await enTransaccion(base, async cliente => {
    const existe = await cliente.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [usuario]);
    // PostgreSQL no admite parámetros en estas órdenes. format() escapa los valores.
    const orden = await cliente.query<{ sql: string }>(
      "SELECT format('%s ROLE %I LOGIN PASSWORD %L', $1::text, $2::text, $3::text) AS sql",
      [existe.rows.length ? "ALTER" : "CREATE", usuario, clave],
    );
    await cliente.query(orden.rows[0].sql);

    await cliente.query(`GRANT USAGE ON SCHEMA ${esquema} TO ${usuario}`);
    await cliente.query(`GRANT SELECT ON ALL TABLES IN SCHEMA ${esquema} TO ${usuario}`);
    await cliente.query(`GRANT INSERT, UPDATE ON ${esquema}.hallazgo TO ${usuario}`);
    await cliente.query(`GRANT INSERT, DELETE ON ${esquema}.ejemplo, ${esquema}.referencia TO ${usuario}`);
  });
}
