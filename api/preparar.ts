import { abrirBase } from "./base.ts";
import { listarCategorias, prepararCatalogo } from "./categorias.ts";

const base = abrirBase();
try {
  await prepararCatalogo(base);
  const categorias = await listarCategorias(base);
  console.log(`Catálogo preparado con ${categorias.length} categorías.`);
} finally {
  await base.end();
}
