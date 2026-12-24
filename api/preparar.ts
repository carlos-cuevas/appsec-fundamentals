import { abrirBase } from "./base.ts";
import { listarCategorias, prepararCatalogo } from "./categorias.ts";
import { crearUsuarioAplicacion } from "./permisos.ts";

const base = abrirBase();
try {
  await prepararCatalogo(base);
  const categorias = await listarCategorias(base);
  console.log(`Catálogo preparado con ${categorias.length} categorías.`);
  const clave = process.env.PGPASSWORD_APP;
  if (clave) {
    await crearUsuarioAplicacion(base, { usuario: "catalogo_app", clave });
    console.log("Permisos del usuario de la aplicación actualizados.");
  }
} finally {
  await base.end();
}
