import { spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";

// Usa los clientes de la misma versión de PostgreSQL que ejecuta Compose.
function ejecutar(argumentos: string[], entrada?: number, salida?: number) {
  const proceso = spawnSync("docker", ["compose", "exec", "-T", "postgres", ...argumentos], {
    stdio: [entrada ?? "ignore", salida ?? "ignore", "inherit"],
  });
  if (proceso.error) throw proceso.error;
  if (proceso.status !== 0) throw new Error(`Falló ${argumentos[0]} en PostgreSQL.`);
}

function validarBase(nombre: string) {
  if (!/^catalogo_[a-z0-9_]{1,54}$/.test(nombre)) {
    throw new Error("Usa un nombre que empiece por catalogo_ y contenga letras minúsculas, números o guiones bajos.");
  }
}

function comprobarArchivo(ruta: string) {
  const entrada = openSync(ruta, "r");
  try {
    ejecutar(["pg_restore", "--list"], entrada);
  } finally {
    closeSync(entrada);
  }
}

function respaldar() {
  const base = process.env.PGDATABASE || "catalogo_owasp";
  validarBase(base);
  mkdirSync("respaldos", { recursive: true, mode: 0o700 });
  const fecha = new Date().toISOString().replaceAll(":", "-");
  const ruta = join("respaldos", `${base}-${fecha}.dump`);
  const temporal = ruta + ".parcial";
  const salida = openSync(temporal, "wx", 0o600);
  try {
    try {
      ejecutar(["pg_dump", "-U", "catalogo", "-Fc", "-d", base], undefined, salida);
    } finally {
      closeSync(salida);
    }
    comprobarArchivo(temporal);
    renameSync(temporal, ruta);
  } catch (error) {
    unlinkSync(temporal);
    throw error;
  }
  console.log(`Respaldo creado en ${ruta}`);
}

function restaurar(ruta: string, destino: string) {
  validarBase(destino);
  if (destino === "catalogo_owasp" || destino === process.env.PGDATABASE) {
    throw new Error("Elige otra base para conservar el catálogo activo.");
  }
  comprobarArchivo(ruta);
  // createdb falla si el destino existe. Nunca se vacía ni se reemplaza una base.
  ejecutar(["createdb", "-U", "catalogo", "--template=template0", destino]);
  const entrada = openSync(ruta, "r");
  try {
    ejecutar(["pg_restore", "-U", "catalogo", "-d", destino,
      "--single-transaction", "--no-owner", "--no-acl"], entrada);
  } finally {
    closeSync(entrada);
  }
  console.log(`Restauración completada en ${destino}. La aplicación conserva su conexión actual.`);
}

const [accion, ruta, destino, extra] = process.argv.slice(2);
if (accion === "crear" && !ruta) respaldar();
else if (accion === "restaurar" && ruta && destino && !extra) restaurar(ruta, destino);
else throw new Error("Usa pnpm db:respaldar o pnpm db:restaurar <archivo.dump> <catalogo_destino>.");
