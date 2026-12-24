import { crearAplicacion } from "./aplicacion.ts";
import { abrirBase } from "./base.ts";

const base = abrirBase();
const api = crearAplicacion(base, true);
api.addHook("onClose", () => base.end());

try {
  await base.query("SELECT id FROM ficha LIMIT 0");
  await api.listen({
    host: process.env.API_HOST ?? "127.0.0.1",
    port: Number(process.env.PORT ?? 3100),
  });
} catch (error) {
  api.log.error(error);
  await api.close();
  process.exitCode = 1;
}

for (const senal of ["SIGINT", "SIGTERM"]) {
  process.once(senal, () => api.close());
}
