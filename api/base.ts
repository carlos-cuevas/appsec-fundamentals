import { readFileSync } from "node:fs";
import { Pool, type PoolClient } from "pg";

// Ninguna consulta de la aplicación debería tardar tanto. PostgreSQL la cancela al superar el límite.
const MILISEGUNDOS_POR_CONSULTA = 10_000;

function registrarCorte(error: Error) {
  console.error("Se perdió una conexión con PostgreSQL:", error.message);
}

// Sin credenciales explícitas se usan las del entorno.
export function abrirBase(esquema = "public", credenciales?: { user: string; password: string }): Pool {
  const archivoClave = process.env.PGPASSWORD_FILE;
  const base = new Pool({
    host: process.env.PGHOST ?? "127.0.0.1",
    port: Number(process.env.PGPORT ?? 55432),
    database: process.env.PGDATABASE || "catalogo_owasp",
    user: process.env.PGUSER || "catalogo",
    password: archivoClave ? readFileSync(archivoClave, "utf8").trimEnd() : process.env.PGPASSWORD,
    ...credenciales,
    options: `-c search_path=${esquema}`,
    connectionTimeoutMillis: 5000,
    statement_timeout: MILISEGUNDOS_POR_CONSULTA,
  });

  // Node detiene el proceso si nadie escucha el evento "error" de una conexión.
  // Este oyente cubre cada conexión, esté libre o en medio de una transacción.
  base.on("connect", cliente => cliente.on("error", registrarCorte));
  // El grupo repite el error de las conexiones libres. Ya quedó registrado arriba
  // y el grupo descarta la conexión, así que solo hay que evitar que sea fatal.
  base.on("error", () => {});
  return base;
}

// Toda la operación utiliza la misma conexión, incluso al revertir los cambios.
export async function enTransaccion<T>(
  base: Pool,
  operacion: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await base.connect();
  let descartar = false;
  try {
    await cliente.query("BEGIN");
    const resultado = await operacion(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    // Si tampoco se puede revertir, la conexión no se reutiliza y se conserva el error original.
    await cliente.query("ROLLBACK").catch(() => { descartar = true; });
    throw error;
  } finally {
    cliente.release(descartar);
  }
}
