import type { Categoria, Ficha } from "../../api/contrato.ts";

// Ignora mayúsculas y acentos para que "inyeccion" encuentre "Inyección".
export function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// Las referencias a MITRE aportan el identificador CWE. El resto de las URL se
// omite porque sus direcciones producen coincidencias que confunden.
function identificadoresCwe(ficha: Ficha) {
  const urls = [...ficha.referencias, ...Object.values(ficha.ejemplos).flatMap(ejemplo => ejemplo.referencias)];
  return urls.flatMap(url => {
    const numero = url.match(/cwe\.mitre\.org\/data\/definitions\/(\d+)/i)?.[1];
    return numero ? ["CWE-" + numero] : [];
  });
}

export function textoDeBusqueda(ficha: Ficha, categoria: Categoria) {
  return normalizar([
    ficha.nombre,
    ficha.descripcion,
    ficha.impactoTecnico,
    ...ficha.recomendaciones,
    categoria.codigo,
    categoria.nombre,
    ...Object.values(ficha.ejemplos).flatMap(ejemplo => [ejemplo.contexto, ejemplo.contenido]),
    ...identificadoresCwe(ficha),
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
