import type { Categoria, Ficha, ResumenHallazgo } from "../../api/contrato.ts";
import {
  elemento, ErrorCatalogo, llenarCategorias, rutaFicha, rutaLista, selectorLenguajes, solicitar,
} from "./comun.ts";
import { mostrarFormulario } from "./formulario.ts";

const parametros = new URLSearchParams(location.search);

function categoriaInicial(categorias: Categoria[]) {
  // Los enlaces de los Top 10 son independientes de los identificadores de PostgreSQL.
  if (parametros.has("codigo")) {
    return categorias.find(c => c.lista === parametros.get("lista")
      && c.anio === Number(parametros.get("anio")) && c.codigo === parametros.get("codigo"));
  }
  return categorias.find(c => c.id === Number(parametros.get("categoriaId")));
}

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function fila(hallazgo: ResumenHallazgo, categoria: Categoria) {
  const item = document.createElement("li");
  const enlace = document.createElement("a");
  enlace.href = rutaFicha(hallazgo.id);
  const etiqueta = document.createElement("span");
  etiqueta.className = "etiqueta";
  etiqueta.textContent = categoria.codigo;
  const resumen = document.createElement("div");
  const nombre = document.createElement("h2");
  nombre.textContent = hallazgo.nombre;
  const descripcion = document.createElement("p");
  descripcion.textContent = hallazgo.descripcion;
  resumen.append(nombre, descripcion);
  enlace.append(etiqueta, resumen);
  item.append(enlace);
  return item;
}

async function mostrarLista(categorias: Categoria[], seleccion?: Categoria) {
  const hallazgos = await solicitar<ResumenHallazgo[]>("hallazgos");
  const filtro = elemento<HTMLSelectElement>("#filtro");
  const buscar = elemento<HTMLInputElement>("#buscar");
  llenarCategorias(filtro, categorias, seleccion?.id);
  buscar.value = parametros.get("q") ?? "";

  function actualizar() {
    const consulta = normalizar(buscar.value.trim());
    const categoriaId = Number(filtro.value);
    const visibles = hallazgos.filter(h => (!categoriaId || h.categoriaId === categoriaId)
      && normalizar(h.nombre + " " + h.descripcion).includes(consulta));
    const resultados = elemento("#resultados");
    resultados.replaceChildren();
    for (const hallazgo of visibles) {
      const categoria = categorias.find(c => c.id === hallazgo.categoriaId);
      if (categoria) resultados.append(fila(hallazgo, categoria));
    }
    elemento("#total").textContent = visibles.length === 1 ? "1 hallazgo" : visibles.length + " hallazgos";
    elemento("#limpiar").hidden = !consulta && !categoriaId;
    const vacio = elemento("#vacio");
    vacio.hidden = visibles.length > 0;
    vacio.textContent = consulta ? "No hay coincidencias. Prueba con otro término."
      : categoriaId ? "Esta categoría todavía no tiene hallazgos." : "Todavía no hay hallazgos en el catálogo.";
    elemento<HTMLAnchorElement>("#agregar").href = "?nuevo" + (categoriaId ? "&categoriaId=" + categoriaId : "");
    const url = new URL(rutaLista(categoriaId), location.href);
    if (consulta) url.searchParams.set("q", buscar.value);
    history.replaceState(null, "", url);
  }

  buscar.addEventListener("input", actualizar);
  filtro.addEventListener("change", actualizar);
  actualizar();
  elemento("#listado").hidden = false;
}

function mostrarTextos(selector: string, valores: string[]) {
  const items = valores.map(valor => {
    const item = document.createElement("li");
    item.textContent = valor;
    return item;
  });
  elemento(selector).replaceChildren(...items);
}

function mostrarFicha(ficha: Ficha, categoria: Categoria) {
  document.title = ficha.nombre + " · Hallazgos";
  elemento<HTMLAnchorElement>("#volver").href = rutaLista(categoria.id);
  const enlace = elemento<HTMLAnchorElement>("#categoria-ficha");
  enlace.textContent = categoria.codigo + " · " + categoria.nombre;
  enlace.href = "top10-" + categoria.lista + ".html#" + categoria.codigo.split(":")[0].toLowerCase();
  elemento("#titulo-ficha").textContent = ficha.nombre;
  elemento<HTMLAnchorElement>("#editar").href = rutaFicha(ficha.id) + "&editar";
  elemento("#descripcion").textContent = ficha.descripcion;
  elemento("#impacto").textContent = ficha.impactoTecnico;
  mostrarTextos("#recomendaciones", ficha.recomendaciones);
  mostrarTextos("#fuentes", ficha.referencias);

  const codigo = elemento("#codigo");
  const copiar = elemento<HTMLButtonElement>("#copiar");
  copiar.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(codigo.textContent ?? "");
      copiar.textContent = "Copiado";
    } catch {
      copiar.textContent = "Selecciona y copia el texto";
    }
  });
  selectorLenguajes(elemento("#ejemplos .lenguajes"), lenguaje => {
    const ejemplo = ficha.ejemplos[lenguaje];
    elemento("#contexto").textContent = ejemplo.contexto;
    elemento("#tipo").textContent = ejemplo.tipo === "codigo" ? lenguaje : "Pseudocódigo · " + lenguaje;
    codigo.textContent = ejemplo.contenido;
    copiar.textContent = "Copiar código";
    elemento("#titulo-referencias").textContent = "Referencias de " + lenguaje;
    mostrarTextos("#fuentes-ejemplo", ejemplo.referencias);
  });
  elemento("#detalle").hidden = false;
}

async function iniciar() {
  const categorias = await solicitar<Categoria[]>("categorias");
  const id = parametros.get("id");
  if (id !== null) {
    if (!/^[1-9]\d*$/.test(id)) throw new ErrorCatalogo("Identificador de hallazgo incorrecto.", 400);
    const ficha = await solicitar<Ficha>("hallazgos/" + id);
    const categoria = categorias.find(c => c.id === ficha.categoriaId);
    if (!categoria) throw new ErrorCatalogo("La categoría no existe.", 404);
    if (parametros.has("editar")) mostrarFormulario(categorias, categoria, ficha);
    else mostrarFicha(ficha, categoria);
  } else {
    const categoria = categoriaInicial(categorias);
    if (!categoria && (parametros.has("codigo") || parametros.has("categoriaId"))) {
      throw new ErrorCatalogo("La categoría no existe.", 404);
    }
    if (parametros.has("nuevo")) mostrarFormulario(categorias, categoria);
    else await mostrarLista(categorias, categoria);
  }
  elemento("#estado").hidden = true;
}

iniciar().catch(error => {
  const estado = elemento("#estado");
  estado.textContent = error instanceof ErrorCatalogo
    ? error.message : "No se pudo conectar al catálogo. Inicia la base de datos y la API local.";
  const enlace = document.createElement("a");
  enlace.href = error instanceof ErrorCatalogo && error.estado < 500 ? rutaLista() : location.href;
  enlace.textContent = enlace.href === location.href ? "Reintentar" : "Ver hallazgos";
  estado.append(" ", enlace);
});
