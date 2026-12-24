import { readFile } from "node:fs/promises";
import { z } from "zod";

const claves = ["web", "api", "moviles", "llm"];

const categoria = z.strictObject({
  codigo: z.string().regex(/^[A-Z]+\d+(?::\d{4})?$/),
  nombre: z.string().trim().min(1),
  descripcion: z.string().trim().min(1),
});

const edicion = z.strictObject({
  nombre: z.string().min(1),
  tituloCorto: z.string().min(1),
  resumen: z.string().min(1),
  anio: z.int().positive(),
  descripcion: z.string().min(1),
  fuente: z.url({ protocol: /^https$/ }),
  categorias: z.array(categoria).length(10),
});

export type Lista = z.infer<typeof edicion> & { clave: string };

async function leerLista(clave: string): Promise<Lista> {
  const archivo = new URL(`./top10/${clave}.json`, import.meta.url);
  const lista = edicion.parse(JSON.parse(await readFile(archivo, "utf8")));
  const codigos = new Set(lista.categorias.map(c => c.codigo));
  if (codigos.size !== lista.categorias.length) {
    throw new Error(`Hay códigos de categoría repetidos en ${archivo.pathname}.`);
  }
  return { clave, ...lista };
}

// El orden de cada archivo determina la posición en la página y en PostgreSQL.
export function leerListas() {
  return Promise.all(claves.map(leerLista));
}
