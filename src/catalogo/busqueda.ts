import type { Categoria, Ficha } from "../../api/contrato.ts";

// Ignora mayúsculas y acentos para que "inyeccion" encuentre "Inyección".
export function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function textoDeBusqueda(ficha: Ficha, categoria: Categoria) {
  return normalizar([
    ficha.nombre,
    ficha.descripcion,
    ficha.impactoTecnico,
    ...ficha.recomendaciones,
    categoria.codigo,
    categoria.nombre,
    ...Object.values(ficha.ejemplos).flatMap(ejemplo => ejemplo ? [ejemplo.contexto, ejemplo.contenido] : []),
    ficha.deteccion,
    ficha.ejemploVulnerable,
    ficha.verificacion,
    ...ficha.cwe.map(numero => "CWE-" + numero),
    ...ficha.etiquetas,
    ...ficha.estandares,
  ].join("\n"));
}

// Todas las palabras deben aparecer, en cualquier orden, al inicio de una palabra
// del texto. Así "idor" no coincide con "servidor".
export function coincide(texto: string, consulta: string) {
  return normalizar(consulta).split(/\s+/).filter(Boolean).every(palabra => {
    const literal = palabra.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp("(?<![\\p{L}\\p{N}])" + literal, "u").test(texto);
  });
}
