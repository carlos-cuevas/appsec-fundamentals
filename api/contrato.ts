import { z } from "zod";

// Zod intenta generar código en tiempo de ejecución para validar más rápido. La
// política de seguridad del sitio lo bloquea, así que se desactiva ese modo.
z.config({ jitless: true });

// Los máximos dejan margen amplio y evitan fichas que la pantalla no puede manejar.
export const limites = {
  nombre: 200,
  texto: 5_000,
  codigo: 20_000,
  url: 2_048,
  etiqueta: 80,
  elementosPorLista: 50,
};

const excedeTexto = (maximo: number) => `Usa como máximo ${maximo} caracteres.`;
const excedeLista = `Usa como máximo ${limites.elementosPorLista} líneas.`;

function textoLimitado(maximo: number) {
  return z.string().trim().max(maximo, excedeTexto(maximo)).refine(valor => !valor.includes("\0"));
}

function textoObligatorio(maximo: number) {
  return textoLimitado(maximo).pipe(z.string().min(1));
}

const identificador = z.int32().positive();
const parametroId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(identificador);

const url = textoObligatorio(limites.url).refine(valor => {
  if (!/^https?:\/\//i.test(valor) || /[\s\\]/.test(valor)) return false;
  if (!URL.canParse(valor)) return false;
  const direccion = new URL(valor);
  return !direccion.username && !direccion.password;
}, "Se espera una URL HTTP o HTTPS sin credenciales.");

const referencias = z.array(url).min(1).max(limites.elementosPorLista, excedeLista).refine(
  urls => new Set(urls).size === urls.length,
  "Hay referencias repetidas.",
);

const ejemplo = z.strictObject({
  tipo: z.enum(["codigo", "pseudocodigo"]),
  contexto: textoLimitado(limites.texto).default(""),
  // Conserva los espacios y saltos de línea del código original.
  contenido: z.string().max(limites.codigo, excedeTexto(limites.codigo))
    .refine(valor => valor.trim() !== "" && !valor.includes("\0")),
  referencias,
});

export const severidades = ["baja", "media", "alta", "critica"] as const;
export const estados = ["borrador", "publicada", "archivada"] as const;

// Conserva los espacios y saltos de línea, y admite el campo vacío.
const codigoOpcional = z.string().max(limites.codigo, excedeTexto(limites.codigo))
  .refine(valor => !valor.includes("\0")).default("");

function listaOpcional<T extends z.ZodType>(elemento: T) {
  return z.array(elemento).max(limites.elementosPorLista, excedeLista).default([]);
}

export const nuevaFicha = z.strictObject({
  categoriaId: identificador,
  nombre: textoObligatorio(limites.nombre),
  descripcion: textoObligatorio(limites.texto),
  impactoTecnico: textoObligatorio(limites.texto),
  recomendaciones: z.array(textoObligatorio(limites.texto)).min(1)
    .max(limites.elementosPorLista, excedeLista),
  referencias,
  // Basta un lenguaje. Los demás se agregan cuando se tengan.
  ejemplos: z.strictObject({
    Java: ejemplo.optional(),
    "C#": ejemplo.optional(),
    PHP: ejemplo.optional(),
    TypeScript: ejemplo.optional(),
  }).refine(ejemplos => Object.values(ejemplos).some(Boolean), "Completa al menos un ejemplo."),
  // Datos para clasificar. Todos son opcionales.
  cwe: listaOpcional(identificador),
  etiquetas: listaOpcional(textoObligatorio(limites.etiqueta)),
  estandares: listaOpcional(textoObligatorio(limites.nombre)),
  severidad: z.enum(["", ...severidades]).default(""),
  estado: z.enum(estados).default("publicada"),
  // Cómo reconocer la vulnerabilidad y comprobar que se corrigió.
  deteccion: textoLimitado(limites.texto).default(""),
  ejemploVulnerable: codigoOpcional,
  verificacion: textoLimitado(limites.texto).default(""),
  categoriasSecundarias: listaOpcional(identificador),
});

export const edicionFicha = nuevaFicha.extend({ version: identificador });
export const rutaHallazgo = z.strictObject({ id: parametroId });
export const filtroHallazgos = z.strictObject({ categoriaId: parametroId.optional() });

export type NuevaFicha = z.infer<typeof nuevaFicha>;
export type EdicionFicha = z.infer<typeof edicionFicha>;
export type Ficha = EdicionFicha & { id: number };
export type ResumenHallazgo = Pick<Ficha, 
  "id" | "categoriaId" | "nombre" | "descripcion" | "version" | "estado" | "categoriasSecundarias">;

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
