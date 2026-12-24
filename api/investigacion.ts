import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { enTransaccion } from "./base.ts";
import { nuevaFicha, type NuevaFicha } from "./contrato.ts";
import { actualizarFicha, insertarFicha, obtenerFicha } from "./hallazgos.ts";

// La investigación identifica categorías por edición y código, nunca por un ID local.
const lote = z.object({
  categoria: z.object({
    lista: z.string().min(1),
    anio: z.int().positive(),
    codigo: z.string().min(1),
  }),
  hallazgos: z.array(nuevaFicha.omit({ categoriaId: true })).min(1),
});

const consolidado = z.object({
  resumen: z.object({
    totalCategorias: z.int().positive(),
    totalHallazgos: z.int().positive(),
  }),
  categorias: z.array(lote).min(1),
});

export async function leerInvestigacion() {
  const ruta = new URL("../investigacion/revision-owasp.json", import.meta.url);
  const documento = JSON.parse(await readFile(ruta, "utf8"));
  const { resumen, categorias } = consolidado.parse(documento);
  const cantidad = categorias.reduce((total, grupo) => total + grupo.hallazgos.length, 0);
  if (categorias.length !== resumen.totalCategorias || cantidad !== resumen.totalHallazgos) {
    throw new Error("Las cantidades del resumen no coinciden con el contenido de la investigación.");
  }
  return categorias;
}

async function resolverCategoria(cliente: PoolClient, grupo: z.infer<typeof lote>) {
  const { lista, anio, codigo } = grupo.categoria;
  const resultado = await cliente.query<{ id: number }>(
    `SELECT c.id FROM categoria c JOIN edicion e ON e.id = c.edicion_id
     WHERE e.lista = $1 AND e.anio = $2 AND c.codigo = $3`,
    [lista, anio, codigo],
  );
  if (!resultado.rows.length) throw new Error(`Categoría desconocida: ${lista} / ${anio} / ${codigo}.`);
  return resultado.rows[0].id;
}

type Grupo = z.infer<typeof lote>;

async function recorrerGrupos(cliente: PoolClient, grupos: Grupo[], procesar: (ficha: NuevaFicha) => Promise<void>) {
  const categorias = new Set<number>();
  for (const grupo of grupos) {
    const categoriaId = await resolverCategoria(cliente, grupo);
    if (categorias.has(categoriaId)) throw new Error(`Categoría repetida: ${grupo.categoria.codigo}.`);
    categorias.add(categoriaId);
    const nombres = new Set<string>();
    for (const contenido of grupo.hallazgos) {
      const ficha = nuevaFicha.parse({ ...contenido, categoriaId });
      if (nombres.has(ficha.nombre)) throw new Error(`Hallazgo repetido: ${ficha.nombre}.`);
      nombres.add(ficha.nombre);
      await procesar(ficha);
    }
  }
}

// Las revisiones solo gobiernan estos campos. La clasificación y el estado se
// editan en la aplicación y una actualización nunca los cambia.
export function contenidoDeInvestigacion(ficha: NuevaFicha) {
  const { categoriaId, nombre, descripcion, impactoTecnico, recomendaciones, referencias, ejemplos } = ficha;
  return { categoriaId, nombre, descripcion, impactoTecnico, recomendaciones, referencias, ejemplos };
}

async function buscarOrigen(cliente: PoolClient, ficha: NuevaFicha) {
  const resultado = await cliente.query<{ id: number; contenido: NuevaFicha | null }>(
    `SELECT hallazgo_id AS id, contenido_importado AS contenido
     FROM hallazgo_importado WHERE categoria_original = $1 AND nombre_original = $2`,
    [ficha.categoriaId, ficha.nombre],
  );
  return resultado.rows[0];
}

async function guardarOrigen(cliente: PoolClient, id: number, ficha: NuevaFicha) {
  await cliente.query(
    "UPDATE hallazgo_importado SET contenido_importado = $1 WHERE hallazgo_id = $2",
    [ficha, id],
  );
}

async function importarFicha(cliente: PoolClient, ficha: NuevaFicha) {
  const origen = await buscarOrigen(cliente, ficha);
  if (origen) {
    // Solo podemos reconstruir la referencia histórica si coincide la ficha completa.
    if (!origen.contenido) {
      const actual = await obtenerFicha(cliente, origen.id);
      if (isDeepStrictEqual(contenidoDeInvestigacion(actual), contenidoDeInvestigacion(ficha))) {
        await guardarOrigen(cliente, actual.id, ficha);
      }
    }
    return false;
  }

  const clave = [ficha.categoriaId, ficha.nombre];
  const existentes = await cliente.query<{ id: number }>(
    "SELECT id FROM hallazgo WHERE categoria_id = $1 AND nombre = $2",
    clave,
  );
  let id: number;
  if (existentes.rows.length) {
    id = existentes.rows[0].id;
    const actual = await obtenerFicha(cliente, id);
    if (!isDeepStrictEqual(contenidoDeInvestigacion(actual), contenidoDeInvestigacion(ficha))) {
      throw new Error(`Ya existe otra ficha con el nombre «${ficha.nombre}». Revisa el conflicto.`);
    }
  } else {
    id = (await insertarFicha(cliente, ficha)).id;
  }
  await cliente.query(
    `INSERT INTO hallazgo_importado (categoria_original, nombre_original, hallazgo_id, contenido_importado)
     VALUES ($1, $2, $3, $4)`,
    [...clave, id, ficha],
  );
  return existentes.rows.length === 0;
}

export async function importarInvestigacion(base: Pool, grupos: Grupo[]) {
  return enTransaccion(base, async cliente => {
    await cliente.query("LOCK TABLE hallazgo IN SHARE ROW EXCLUSIVE MODE");
    let agregados = 0;
    let conservados = 0;
    await recorrerGrupos(cliente, grupos, async ficha => {
      if (await importarFicha(cliente, ficha)) agregados++;
      else conservados++;
    });
    return { categorias: grupos.length, agregados, conservados };
  });
}

// Una revisión nunca crea ni borra fichas. La aplicación de cambios repite la
// comparación bajo bloqueo para respetar ediciones posteriores a la vista previa.
export async function actualizarInvestigacion(base: Pool, grupos: Grupo[], aplicar = false) {
  return enTransaccion(base, async cliente => {
    if (aplicar) await cliente.query("LOCK TABLE hallazgo IN SHARE ROW EXCLUSIVE MODE");
    else await cliente.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");

    const cambios: string[] = [];
    const conflictos: string[] = [];
    const sinImportar: string[] = [];
    let sinCambios = 0;
    await recorrerGrupos(cliente, grupos, async ficha => {
      const origen = await buscarOrigen(cliente, ficha);
      if (!origen) {
        sinImportar.push(ficha.nombre);
        return;
      }
      const completa = await obtenerFicha(cliente, origen.id);
      const actual = contenidoDeInvestigacion(completa);
      const nueva = contenidoDeInvestigacion(ficha);
      // Las copias anteriores pueden tener otros campos, así que se comparan solo los de investigación.
      const anterior = origen.contenido && contenidoDeInvestigacion(origen.contenido);
      const etiqueta = `#${completa.id} · ${ficha.nombre}`;
      if (isDeepStrictEqual(actual, nueva)) {
        // También permite retomar las actualizaciones tras resolver un conflicto en el editor.
        if (aplicar && !isDeepStrictEqual(anterior, nueva)) await guardarOrigen(cliente, completa.id, ficha);
        sinCambios++;
      } else if (isDeepStrictEqual(anterior, nueva)) {
        // Solo cambió la copia local.
        sinCambios++;
      } else if (!isDeepStrictEqual(anterior, actual)) {
        conflictos.push(etiqueta);
      } else {
        cambios.push(etiqueta);
        if (aplicar) {
          await actualizarFicha(cliente, completa.id, { ...completa, ...nueva });
          await guardarOrigen(cliente, completa.id, ficha);
        }
      }
    });
    return { cambios, conflictos, sinImportar, sinCambios };
  });
}
