import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

function claveNueva(variable: string) {
  return `${variable}=${randomBytes(32).toString("hex")}\n`;
}

function generarConfiguracion() {
  return claveNueva("PGPASSWORD") + claveNueva("PGPASSWORD_APP") + "PGPORT=55432\n";
}

// El instalador ejecuta este script dentro de Docker y guarda la salida en privado.
if (process.argv[2] === "--emitir") {
  process.stdout.write(generarConfiguracion());
} else if (process.argv[2] === "--emitir-clave-aplicacion") {
  process.stdout.write(claveNueva("PGPASSWORD_APP"));
} else if (!existsSync(".env")) {
  writeFileSync(".env", generarConfiguracion(), { flag: "wx", mode: 0o600 });
  console.log("Configuración de PostgreSQL creada en .env.");
} else if (!/^PGPASSWORD_APP=/m.test(readFileSync(".env", "utf8"))) {
  // Instalaciones anteriores: se agrega la clave sin tocar el resto del archivo.
  appendFileSync(".env", "\n" + claveNueva("PGPASSWORD_APP"));
  console.log("Se agregó PGPASSWORD_APP al archivo .env existente.");
} else {
  console.log("Se conserva el archivo .env existente.");
}
