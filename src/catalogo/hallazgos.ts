import type { Categoria, Ficha } from "../../api/contrato.ts";
import { coincide, normalizar, textoDeBusqueda } from "./busqueda.ts";
import {
  elemento, ErrorCatalogo, lenguajes, llenarCategorias, rutaFicha, rutaLista, selectorLenguajes, solicitar,
} from "./comun.ts";
import { nombresDeEstado, nombresDeSeveridad } from "./etiquetas.ts";
import { mostrarFormulario } from "./formulario.ts";
import { fichaAMarkdown, nombreDeArchivo } from "./markdown.ts";
import { ordenar, paginar } from "./orden.ts";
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

// Buscar en toda la ficha requiere su contenido completo, así que el listado usa
// la misma respuesta que la exportación. En un equipo local el tamaño no pesa.
async function cargarCatalogo() {
  const catalogo = await solicitar<{ categorias: { categoria: Categoria; hallazgos: Ficha[] }[] }>("catalogo.json");
  return catalogo.categorias
    .flatMap(({ categoria, hallazgos }) => hallazgos.map(hallazgo => (
      { hallazgo, categoria, texto: textoDeBusqueda(hallazgo, categoria) }
    )));
}

function fila(hallazgo: Ficha, categoria: Categoria, consulta: URLSearchParams) {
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
  const marcas = [
    hallazgo.severidad && "Severidad " + nombresDeSeveridad[hallazgo.severidad].toLowerCase(),
    hallazgo.estado !== "publicada" && nombresDeEstado[hallazgo.estado],
  ].filter(Boolean);
  if (marcas.length) {
    const linea = document.createElement("p");
    linea.className = "marcas";
    linea.textContent = marcas.join(" · ");
    resumen.append(linea);
  }
  enlace.append(etiqueta, resumen);
  item.append(enlace);
  return item;
}

function estaEnCategoria(hallazgo: Ficha, categoriaId: number) {
  return !categoriaId || hallazgo.categoriaId === categoriaId || hallazgo.categoriasSecundarias.includes(categoriaId);
}

// Sin elegir un estado, las fichas archivadas quedan ocultas.
function tieneEstado(hallazgo: Ficha, filtro: string) {
  if (filtro === "todas") return true;
  return filtro ? hallazgo.estado === filtro : hallazgo.estado !== "archivada";
}

async function mostrarLista(categorias: Categoria[], seleccion?: Categoria) {
  const entradas = await cargarCatalogo();
  const filtro = elemento<HTMLSelectElement>("#filtro");
  const buscar = elemento<HTMLInputElement>("#buscar");
  const estado = elemento<HTMLSelectElement>("#estado-ficha");
  const severidad = elemento<HTMLSelectElement>("#severidad-ficha");
  llenarCategorias(filtro, categorias, seleccion?.id);
  estado.value = parametros.get("estado") ?? "";
  severidad.value = parametros.get("severidad") ?? "";
  const orden = elemento<HTMLSelectElement>("#orden");
  orden.value = parametros.get("orden") ?? "";
  let paginaPedida = Number(parametros.get("pagina") ?? 1);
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
    if (estado.value) url.searchParams.set("estado", estado.value);
    if (severidad.value) url.searchParams.set("severidad", severidad.value);
    if (orden.value) url.searchParams.set("orden", orden.value);
    mostrarRuta(categorias.find(c => c.id === categoriaId), [{ texto: "Hallazgos" }]);
    const encontradas = entradas.filter(entrada => estaEnCategoria(entrada.hallazgo, categoriaId)
      && tieneEstado(entrada.hallazgo, estado.value)
      && (!severidad.value || entrada.hallazgo.severidad === severidad.value)
      && coincide(entrada.texto, consulta));
    const { pagina, total, visibles } = paginar(ordenar(encontradas, orden.value), paginaPedida);
    paginaPedida = pagina;
    if (pagina > 1) url.searchParams.set("pagina", String(pagina));
    elemento("#paginas").hidden = total === 1;
    elemento("#posicion").textContent = `Página ${pagina} de ${total}`;
    elemento<HTMLButtonElement>("#anterior").disabled = pagina === 1;
    elemento<HTMLButtonElement>("#siguiente").disabled = pagina === total;
    const resultados = elemento("#resultados");
    resultados.replaceChildren();
    for (const { hallazgo, categoria } of visibles) {
      resultados.append(fila(hallazgo, categoria, url.searchParams));
    }
    elemento("#total").textContent = encontradas.length === 1 ? "1 hallazgo" : encontradas.length + " hallazgos";
    const hayFiltros = Boolean(consulta || categoriaId || estado.value || severidad.value);
    elemento("#limpiar").hidden = !hayFiltros;
    const vacio = elemento("#vacio");
    vacio.hidden = encontradas.length > 0;
    vacio.textContent = consulta || estado.value || severidad.value ? "No hay coincidencias. Cambia la búsqueda o los filtros."
      : categoriaId ? "Esta categoría todavía no tiene hallazgos." : "Todavía no hay hallazgos en el catálogo.";
    elemento<HTMLAnchorElement>("#agregar").href = conConsulta("hallazgos.html?nuevo", url.searchParams, "lista");
    history.replaceState(history.state, "", url);
  }

  // Cambiar la búsqueda, un filtro o el orden vuelve a la primera página.
  function desdeElInicio() {
    paginaPedida = 1;
    actualizar();
  }
  buscar.addEventListener("input", desdeElInicio);
  for (const selector of [filtro, estado, severidad, orden]) selector.addEventListener("change", desdeElInicio);
  for (const [boton, salto] of [["#anterior", -1], ["#siguiente", 1]] as const) {
    elemento(boton).addEventListener("click", () => {
      paginaPedida += salto;
      actualizar();
      elemento("#total").scrollIntoView();
    });
  }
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

// El contrato y la base solo admiten direcciones HTTP y HTTPS. Se abren aparte
// para no perder el lugar de lectura en la ficha.
function mostrarEnlaces(selector: string, urls: string[]) {
  const items = urls.map(url => {
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.textContent = url;
    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    const item = document.createElement("li");
    item.append(enlace);
    return item;
  });
  elemento(selector).replaceChildren(...items);
}

// Cada sección opcional aparece solo si la ficha tiene contenido.
function mostrarOpcional(seccion: string, destino: string, texto: string) {
  elemento(destino).textContent = texto;
  elemento(seccion).hidden = !texto;
}

function mostrarClasificacion(ficha: Ficha, categorias: Categoria[]) {
  const datos: [string, string[]][] = [
    ["Estado", [nombresDeEstado[ficha.estado]]],
    ["Severidad orientativa", [nombresDeSeveridad[ficha.severidad]]],
    ["CWE", ficha.cwe.map(numero => "CWE-" + numero)],
    ["Etiquetas", ficha.etiquetas],
    ["ASVS / WSTG", ficha.estandares],
    ["También en", categorias
      .filter(categoria => ficha.categoriasSecundarias.includes(categoria.id))
      .map(categoria => categoria.codigo + " · " + categoria.nombre)],
  ];
  const elementos = datos.filter(([, valores]) => valores.length).flatMap(([nombre, valores]) => {
    const termino = document.createElement("dt");
    termino.textContent = nombre;
    const definicion = document.createElement("dd");
    definicion.textContent = valores.join(", ");
    return [termino, definicion];
  });
  elemento("#clasificacion").replaceChildren(...elementos);
}

function prepararMarkdown(ficha: Ficha, categoria: Categoria) {
  const texto = fichaAMarkdown(ficha, categoria);
  const copiar = elemento<HTMLButtonElement>("#copiar-markdown");
  copiar.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(texto);
      copiar.textContent = "Copiado";
    } catch {
      copiar.textContent = "No se pudo copiar. Descarga el archivo";
    }
  });
  elemento("#descargar-markdown").addEventListener("click", () => {
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob([texto], { type: "text/markdown" }));
    enlace.download = nombreDeArchivo(ficha);
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  });
}

function mostrarFicha(ficha: Ficha, categorias: Categoria[], categoria: Categoria, origen?: Categoria) {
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
  mostrarEnlaces("#fuentes", ficha.referencias);
  prepararMarkdown(ficha, categoria);
  mostrarClasificacion(ficha, categorias);
  mostrarOpcional("#seccion-deteccion", "#deteccion", ficha.deteccion);
  mostrarOpcional("#seccion-vulnerable", "#vulnerable", ficha.ejemploVulnerable);
  mostrarOpcional("#seccion-verificacion", "#verificacion", ficha.verificacion);
  elemento<HTMLAnchorElement>("#evaluar").href = "calculadora.html?" + new URLSearchParams({ hallazgo: ficha.nombre });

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
    const ejemplo = ficha.ejemplos[lenguaje]!; // Solo hay botones para los lenguajes presentes.
    elemento("#contexto").textContent = ejemplo.contexto;
    elemento("#tipo").textContent = ejemplo.tipo === "codigo" ? lenguaje : "Pseudocódigo · " + lenguaje;
    codigo.textContent = ejemplo.contenido;
    copiar.textContent = "Copiar código";
    elemento("#titulo-referencias").textContent = "Referencias de " + lenguaje;
    mostrarEnlaces("#fuentes-ejemplo", ejemplo.referencias);
  }, lenguajes.filter(lenguaje => ficha.ejemplos[lenguaje]));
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
    else mostrarFicha(ficha, categorias, categoria, origen);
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
