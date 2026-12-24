import type { Categoria, Ficha, ResumenHallazgo } from "../../api/contrato.ts";
import {
  elemento, ErrorCatalogo, llenarCategorias, rutaFicha, rutaLista, selectorLenguajes, solicitar,
} from "./comun.ts";
import { mostrarFormulario } from "./formulario.ts";
import { conConsulta, guardarPosicion, mostrarRuta, regresoLista, restaurarPosicion, rutaCategoria } from "./recorrido.ts";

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

function fila(hallazgo: ResumenHallazgo, categoria: Categoria, consulta: URLSearchParams) {
  const item = document.createElement("li");
  const enlace = document.createElement("a");
  enlace.id = "resultado-" + hallazgo.id;
  enlace.href = conConsulta(rutaFicha(hallazgo.id), consulta, "lista");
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

  const origen = parametros.has("codigo") ? seleccion : categorias.find(c => c.id === Number(parametros.get("origen")));
  const volver = elemento<HTMLAnchorElement>("#volver-listado");
  if (origen) {
    volver.href = rutaCategoria(origen);
    volver.textContent = "← Volver a " + origen.codigo;
    elemento<HTMLAnchorElement>("#limpiar").href = "hallazgos.html?origen=" + origen.id;
  }
  function actualizar() {
    const consulta = normalizar(buscar.value.trim());
    const categoriaId = Number(filtro.value);
    const url = new URL(rutaLista(categoriaId), location.href);
    if (consulta) url.searchParams.set("q", buscar.value);
    if (origen) url.searchParams.set("origen", String(origen.id));
    mostrarRuta(categorias.find(c => c.id === categoriaId), [{ texto: "Hallazgos" }]);
    const visibles = hallazgos.filter(h => (!categoriaId || h.categoriaId === categoriaId)
      && normalizar(h.nombre + " " + h.descripcion).includes(consulta));
    const resultados = elemento("#resultados");
    resultados.replaceChildren();
    for (const hallazgo of visibles) {
      const categoria = categorias.find(c => c.id === hallazgo.categoriaId);
      if (categoria) resultados.append(fila(hallazgo, categoria, url.searchParams));
    }
    elemento("#total").textContent = visibles.length === 1 ? "1 hallazgo" : visibles.length + " hallazgos";
    elemento("#limpiar").hidden = !consulta && !categoriaId;
    const vacio = elemento("#vacio");
    vacio.hidden = visibles.length > 0;
    vacio.textContent = consulta ? "No hay coincidencias. Prueba con otro término."
      : categoriaId ? "Esta categoría todavía no tiene hallazgos." : "Todavía no hay hallazgos en el catálogo.";
    elemento<HTMLAnchorElement>("#agregar").href = conConsulta("hallazgos.html?nuevo", url.searchParams, "lista");
    history.replaceState(history.state, "", url);
  }

  buscar.addEventListener("input", actualizar);
  filtro.addEventListener("change", actualizar);
  const alRegresar = location.hash === "#resultados" || history.state?.restaurarLista;
  actualizar();
  elemento("#estado").hidden = true;
  elemento("#listado").hidden = false;
  const clave = () => location.pathname + location.search;
  if (alRegresar) restaurarPosicion(clave(), buscar);
  elemento("#listado").addEventListener("click", evento => {
    const enlace = evento.target instanceof Element && evento.target.closest<HTMLAnchorElement>("#resultados a, #agregar");
    if (enlace) {
      guardarPosicion(clave(), enlace.id);
      history.replaceState({ restaurarLista: true }, "");
    }
  });
}

function mostrarTextos(selector: string, valores: string[]) {
  const items = valores.map(valor => {
    const item = document.createElement("li");
    item.textContent = valor;
    return item;
  });
  elemento(selector).replaceChildren(...items);
}

function mostrarFicha(ficha: Ficha, categoria: Categoria, origen?: Categoria) {
  document.title = ficha.nombre + " · Hallazgos";
  const volver = elemento<HTMLAnchorElement>("#volver");
  volver.href = regresoLista(parametros, categoria);
  if (parametros.get("desde") === "categoria" && origen) {
    volver.href = rutaCategoria(origen);
    volver.textContent = "← Volver a " + origen.codigo;
  }
  const enlace = elemento<HTMLAnchorElement>("#categoria-ficha");
  enlace.textContent = categoria.codigo + " · " + categoria.nombre;
  enlace.href = rutaCategoria(categoria);
  elemento("#titulo-ficha").textContent = ficha.nombre;
  elemento<HTMLAnchorElement>("#editar").href = conConsulta(rutaFicha(ficha.id) + "&editar", parametros);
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
    const origen = categorias.find(c => c.id === Number(parametros.get("origen")));
    const lista = parametros.get("desde") === "categoria"
      ? rutaLista(categoria.id) + "&origen=" + (origen?.id ?? categoria.id)
      : regresoLista(parametros, categoria);
    const editar = parametros.has("editar");
    mostrarRuta(categoria, [
      { texto: "Hallazgos", ruta: lista },
      { texto: ficha.nombre, ruta: editar ? conConsulta(rutaFicha(ficha.id), parametros) : undefined },
      ...(editar ? [{ texto: "Editar" }] : []),
    ]);
    if (editar) mostrarFormulario(categorias, categoria, ficha);
    else mostrarFicha(ficha, categoria, origen);
  } else {
    const categoria = categoriaInicial(categorias);
    if (!categoria && (parametros.has("codigo") || parametros.has("categoriaId"))) {
      throw new ErrorCatalogo("La categoría no existe.", 404);
    }
    if (parametros.has("nuevo")) {
      mostrarRuta(categoria, [
        { texto: "Hallazgos", ruta: regresoLista(parametros, categoria) }, { texto: "Agregar hallazgo" },
      ]);
      mostrarFormulario(categorias, categoria);
    }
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
