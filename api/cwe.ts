import type { NuevaFicha } from "./contrato.ts";

// Si la ficha no declara ningún CWE, se toman los de sus referencias a MITRE.
export function cweDeLaFicha(ficha: NuevaFicha) {
  if (ficha.cwe.length) return ficha.cwe;
  const urls = [...ficha.referencias, ...Object.values(ficha.ejemplos).flatMap(ejemplo => ejemplo?.referencias ?? [])];
  const numeros = urls.flatMap(url => {
    const numero = url.match(/cwe\.mitre\.org\/data\/definitions\/(\d+)/i)?.[1];
    return numero ? [Number(numero)] : [];
  });
  return [...new Set(numeros)].sort((a, b) => a - b);
}
