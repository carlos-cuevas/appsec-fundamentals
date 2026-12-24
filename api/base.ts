import { readFileSync } from "node:fs";
import { Pool, type PoolClient } from "pg";

export function abrirBase(esquema = "public"): Pool {
  const archivoClave = process.env.PGPASSWORD_FILE;
  return new Pool({
    host: process.env.PGHOST ?? "127.0.0.1",
    port: Number(process.env.PGPORT ?? 55432),
    database: process.env.PGDATABASE || "catalogo_owasp",
    user: "catalogo",
    password: archivoClave ? readFileSync(archivoClave, "utf8").trimEnd() : process.env.PGPASSWORD,
    options: `-c search_path=${esquema}`,
    connectionTimeoutMillis: 5000,
  });
}

// Toda la operación utiliza la misma conexión, incluso al revertir los cambios.
export async function enTransaccion<T>(
  base: Pool,
  operacion: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await base.connect();
  try {
    await cliente.query("BEGIN");
    const resultado = await operacion(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    await cliente.query("ROLLBACK");
    throw error;
  } finally {
    cliente.release();
  }
}
