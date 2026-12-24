import type { Categoria, Ficha } from "../../api/contrato.ts";
import { normalizar } from "./busqueda.ts";
import { nombresDeEstado, nombresDeSeveridad } from "./etiquetas.ts";
import { lenguajes, type Lenguaje } from "./lenguajes.ts";

const lenguajesDeBloque: Record<Lenguaje, string> = {
  Java: "java", "C#": "csharp", PHP: "php", TypeScript: "typescript",
};

// Evita que un texto como "<script>" desaparezca al mostrarse en un ticket.
function prosa(texto: string) {
  return texto.replaceAll("<", "\\<");
}

function lista(elementos: string[]) {
  return elementos.map(elemento => "- " + elemento.replaceAll("\n", " ")).join("\n");
}

function enlaces(urls: string[]) {
  return lista(urls.map(url => `<${url}>`));
}

function bloqueDeCodigo(contenido: string, lenguaje: string) {
  // La cerca debe ser más larga que cualquier serie de comillas invertidas del código.
  const series = contenido.match(/`+/g) ?? [];
  const cerca = "`".repeat(Math.max(3, ...series.map(serie => serie.length + 1)));
  return `${cerca}${lenguaje}\n${contenido}\n${cerca}`;
}

// Las secciones vacías se omiten por completo.
function seccion(titulo: string, contenido: string) {
  return contenido ? ["## " + titulo, contenido] : [];
}

export function fichaAMarkdown(ficha: Ficha, categoria: Categoria) {
  const ejemplos = lenguajes.flatMap(lenguaje => {
    const ejemplo = ficha.ejemplos[lenguaje];
    if (!ejemplo) return [];
    const esCodigo = ejemplo.tipo === "codigo";
    return [
      "### " + (esCodigo ? lenguaje : "Pseudocódigo · " + lenguaje),
      prosa(ejemplo.contexto),
      bloqueDeCodigo(ejemplo.contenido, esCodigo ? lenguajesDeBloque[lenguaje] : "text"),
      enlaces(ejemplo.referencias),
    ];
  });

  const clasificacion = [
    "Estado: " + nombresDeEstado[ficha.estado],
    ficha.severidad && "Severidad orientativa: " + nombresDeSeveridad[ficha.severidad],
    ficha.cwe.length > 0 && "CWE: " + ficha.cwe.map(numero => "CWE-" + numero).join(", "),
    ficha.etiquetas.length > 0 && "Etiquetas: " + prosa(ficha.etiquetas.join(", ")),
    ficha.estandares.length > 0 && "ASVS / WSTG: " + prosa(ficha.estandares.join(", ")),
  ].filter(dato => typeof dato === "string" && dato !== "") as string[];

  return [
    "# " + prosa(ficha.nombre),
    `**Categoría:** ${categoria.codigo} · ${categoria.nombre} (${categoria.nombreLista} ${categoria.anio})`,
    lista(clasificacion),
    "## Descripción",
    prosa(ficha.descripcion),
    "## Impacto técnico",
    prosa(ficha.impactoTecnico),
    "## Recomendaciones",
    lista(ficha.recomendaciones.map(prosa)),
    ...seccion("Cómo identificarlo", prosa(ficha.deteccion)),
    ...seccion("Ejemplo vulnerable", ficha.ejemploVulnerable && bloqueDeCodigo(ficha.ejemploVulnerable, "text")),
    ...seccion("Cómo verificar la corrección", prosa(ficha.verificacion)),
    "## Ejemplos seguros",
    ...ejemplos,
    "## Referencias generales",
    enlaces(ficha.referencias),
  ].filter(Boolean).join("\n\n") + "\n";
}

export function nombreDeArchivo(ficha: Ficha) {
  const nombre = normalizar(ficha.nombre).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return (nombre || "hallazgo-" + ficha.id) + ".md";
}
