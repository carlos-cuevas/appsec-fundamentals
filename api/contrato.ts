import { z } from "zod";

const texto = z.string().trim().min(1).refine(valor => !valor.includes("\0"));
const identificador = z.int32().positive();
const parametroId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(identificador);

const url = texto.refine(valor => {
  if (!/^https?:\/\//i.test(valor) || /[\s\\]/.test(valor)) return false;
  if (!URL.canParse(valor)) return false;
  const direccion = new URL(valor);
  return !direccion.username && !direccion.password;
}, "Se espera una URL HTTP o HTTPS sin credenciales.");

const referencias = z.array(url).min(1).refine(
  urls => new Set(urls).size === urls.length,
  "Hay referencias repetidas.",
);

const ejemplo = z.strictObject({
  tipo: z.enum(["codigo", "pseudocodigo"]),
  contexto: z.string().trim().refine(valor => !valor.includes("\0")).default(""),
  // Conserva los espacios y saltos de línea del código original.
  contenido: z.string().refine(valor => valor.trim() !== "" && !valor.includes("\0")),
  referencias,
});

export const nuevaFicha = z.strictObject({
  categoriaId: identificador,
  nombre: texto,
  descripcion: texto,
  impactoTecnico: texto,
  recomendaciones: z.array(texto).min(1),
  referencias,
  ejemplos: z.strictObject({
    Java: ejemplo,
    "C#": ejemplo,
    PHP: ejemplo,
    TypeScript: ejemplo,
  }),
});

export const edicionFicha = nuevaFicha.extend({ version: identificador });
export const rutaHallazgo = z.strictObject({ id: parametroId });
export const filtroHallazgos = z.strictObject({ categoriaId: parametroId.optional() });

export type NuevaFicha = z.infer<typeof nuevaFicha>;
export type EdicionFicha = z.infer<typeof edicionFicha>;
export type Ficha = EdicionFicha & { id: number };
export type ResumenHallazgo = Pick<Ficha, "id" | "categoriaId" | "nombre" | "descripcion" | "version">;

export interface Categoria {
  id: number;
  lista: string;
  nombreLista: string;
  anio: number;
  fuente: string;
  posicion: number;
  codigo: string;
  nombre: string;
  descripcion: string;
}
