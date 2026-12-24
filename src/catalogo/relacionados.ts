import type { Categoria, ResumenHallazgo } from "../../api/contrato.ts";
import { elemento, rutaFicha, solicitar } from "./comun.ts";
import { guardarPosicion, restaurarPosicion } from "./recorrido.ts";

async function mostrarRelacionados() {
  if (location.protocol === "file:") return;
  const [categorias, hallazgos] = await Promise.all([
    solicitar<Categoria[]>("categorias"), solicitar<ResumenHallazgo[]>("hallazgos"),
  ]);
  for (const panel of document.querySelectorAll<HTMLDetailsElement>("details.relacionados")) {
    const categoria = categorias.find(c => "top10-" + c.lista === document.body.dataset.pagina
      && c.codigo === panel.dataset.codigo);
    if (!categoria) continue;
    const fichas = hallazgos.filter(h => (h.categoriaId === categoria.id || h.categoriasSecundarias.includes(categoria.id))
      && h.estado === "publicada");
    elemento("summary span", panel).textContent = String(fichas.length);
    const lista = elemento("ul", panel);
    for (const ficha of fichas) {
      const item = document.createElement("li");
      const enlace = document.createElement("a");
      enlace.id = "rel-ficha-" + ficha.id;
      enlace.href = rutaFicha(ficha.id) + "&desde=categoria&origen=" + categoria.id;
      enlace.textContent = ficha.nombre;
      item.append(enlace);
      lista.append(item);
    }
    if (!fichas.length) elemento("p", panel).hidden = false;
    panel.hidden = false;
    const completo = elemento<HTMLAnchorElement>(".enlace-fuente", panel.parentElement!);
    completo.id = "catalogo-" + categoria.id;
    // Dentro del desplegable, el enlace completo queda junto a las fichas.
    panel.append(completo);
    panel.addEventListener("click", evento => {
      const enlace = evento.target instanceof Element && evento.target.closest("a");
      if (!enlace) return;
      const abiertos = [...document.querySelectorAll("details[open]")].map(d => d.id);
      guardarPosicion(panel.id, enlace.id, abiertos);
      history.replaceState({ panel: panel.id }, "");
    });
  }
  const id = location.hash.slice(1);
  const retorno = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const anterior = retorno?.type === "back_forward" ? history.state?.panel : undefined;
  const panel = document.getElementById(anterior ?? id);
  if (panel instanceof HTMLDetailsElement) {
    panel.open = true;
    restaurarPosicion(panel.id, elemento("summary", panel));
  } else if (panel?.matches("article.riesgo")) {
    panel.scrollIntoView();
  }
}

// El enlace HTML al catálogo también está disponible cuando falla la consulta.
mostrarRelacionados().catch(() => {});
