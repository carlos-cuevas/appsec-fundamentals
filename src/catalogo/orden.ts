import type { Categoria, Ficha } from "../../api/contrato.ts";

export interface Entrada {
  hallazgo: Ficha;
  categoria: Categoria;
  texto: string;
}

export const porPagina = 25;

const pesoDeSeveridad = { critica: 4, alta: 3, media: 2, baja: 1, "": 0 };

function porNombre(a: Entrada, b: Entrada) {
  return a.hallazgo.nombre.localeCompare(b.hallazgo.nombre, "es");
}

// Los empates de categoría y severidad se resuelven por nombre.
export function ordenar(entradas: Entrada[], orden: string) {
  return [...entradas].sort((a, b) => {
    if (orden === "categoria") {
      return a.categoria.lista.localeCompare(b.categoria.lista)
        || a.categoria.posicion - b.categoria.posicion || porNombre(a, b);
    }
    if (orden === "severidad") {
      return pesoDeSeveridad[b.hallazgo.severidad] - pesoDeSeveridad[a.hallazgo.severidad] || porNombre(a, b);
    }
    return porNombre(a, b);
  });
}

// Una página fuera de rango muestra la más cercana que existe.
export function paginar<T>(elementos: T[], pedida: number) {
  const total = Math.max(1, Math.ceil(elementos.length / porPagina));
  const pagina = Math.min(Math.max(1, Math.trunc(pedida) || 1), total);
  return { pagina, total, visibles: elementos.slice((pagina - 1) * porPagina, pagina * porPagina) };
}
