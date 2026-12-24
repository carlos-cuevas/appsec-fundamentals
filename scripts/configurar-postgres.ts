import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";

function generarConfiguracion() {
  return `PGPASSWORD=${randomBytes(32).toString("hex")}\nPGPORT=55432\n`;
}

if (process.argv[2] === "--emitir") {
  // El instalador ejecuta este script dentro de Docker y guarda la salida en privado.
  process.stdout.write(generarConfiguracion());
} else if (existsSync(".env")) {
  console.log("Se conserva el archivo .env existente. Comprueba que incluya PGPASSWORD.");
} else {
  writeFileSync(".env", generarConfiguracion(), { flag: "wx", mode: 0o600 });
  console.log("Configuración de PostgreSQL creada en .env.");
}
