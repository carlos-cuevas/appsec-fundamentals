import { randomBytes } from "node:crypto";
import { writeFileSync, existsSync } from "node:fs";

if (existsSync(".env")) {
  console.log("Se conserva el archivo .env existente. Comprueba que incluya PGPASSWORD.");
} else {
  const clave = randomBytes(32).toString("hex");
  writeFileSync(".env", `PGPASSWORD=${clave}\nPGPORT=55432\n`, { flag: "wx", mode: 0o600 });
  console.log("Configuración de PostgreSQL creada en .env.");
}
