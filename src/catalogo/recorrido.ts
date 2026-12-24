import type { Categoria } from "../../api/contrato.ts";
import { elemento, rutaLista } from "./comun.ts";

export function rutaCategoria(categoria: Categoria) {
  const ancla = categoria.codigo.split(":")[0].toLowerCase();
  return `top10-${categoria.lista}.html#rel-${ancla}`;
}

// Solo se transmiten datos de la consulta. Todos los destinos se construyen localmente.
export function conConsulta(ruta: string, consulta: URLSearchParams, desde?: string) {
  const url = new URL(ruta, location.href);
  for (const campo of ["categoriaId", "q", "estado", "severidad", "orden", "pagina", "origen", "desde"]) {
    const valor = consulta.get(campo);
    if (valor) url.searchParams.set(campo, valor);
  }
  if (desde) url.searchParams.set("desde", desde);
  return url.pathname + url.search;
}

export function regresoLista(consulta: URLSearchParams, categoria?: Categoria) {
  if (!consulta.has("desde")) return rutaLista(categoria?.id);
  const filtros = new URLSearchParams(consulta);
  filtros.delete("desde");
  return conConsulta("hallazgos.html", filtros) + "#resultados";
}

type Paso = { texto: string; ruta?: string };

export function mostrarRuta(categoria: Categoria | undefined, pasos: Paso[]) {
  const ruta: Paso[] = [{ texto: "Inicio", ruta: "index.html" }];
  if (categoria) ruta.push(
    { texto: categoria.nombreLista, ruta: `top10-${categoria.lista}.html` },
    { texto: categoria.codigo, ruta: rutaCategoria(categoria) },
  );
  const elementos = [...ruta, ...pasos].map(paso => {
    const item = document.createElement("li");
    if (paso.ruta) {
      const enlace = document.createElement("a");
      enlace.href = paso.ruta;
      enlace.textContent = paso.texto;
      item.append(enlace);
    } else {
      item.textContent = paso.texto;
      item.setAttribute("aria-current", "page");
    }
    return item;
  });
  elemento("#ruta-catalogo ol").replaceChildren(...elementos);
  elemento("#ruta-catalogo").hidden = false;
}

// La posición y el foco pertenecen a la pestaña. El enlace sigue funcionando
// en otra pestaña o si el navegador restringe el almacenamiento local.
export function guardarPosicion(clave: string, foco: string, abiertos: string[] = []) {
  try {
    sessionStorage.setItem("recorrido:" + clave, JSON.stringify({ y: scrollY, foco, abiertos }));
  } catch { /* El ancla de la URL sigue disponible. */ }
}

export function restaurarPosicion(clave: string, destino: HTMLElement) {
  try {
    const valor = sessionStorage.getItem("recorrido:" + clave);
    if (valor) {
      const { y, foco, abiertos } = JSON.parse(valor);
      for (const id of abiertos) {
        const panel = document.getElementById(id);
        if (panel instanceof HTMLDetailsElement) panel.open = true;
      }
      (document.getElementById(foco) ?? destino).focus({ preventScroll: true });
      window.scrollTo(0, y);
      return;
    }
  } catch { /* Al compartir una URL basta con situarse en su destino. */ }
  destino.focus({ preventScroll: true });
  destino.scrollIntoView();
}
