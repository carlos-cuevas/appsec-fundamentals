import { nuevaFicha, type Categoria, type Ficha } from "../../api/contrato.ts";
import {
  elemento, ErrorCatalogo, lenguajes, llenarCategorias, rutaFicha,
  selectorLenguajes, solicitar, type Lenguaje,
} from "./comun.ts";

import { manejarBorrador } from "./borrador.ts";
import { conConsulta, regresoLista } from "./recorrido.ts";

type Campo = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function campo(formulario: HTMLFormElement, nombre: string) {
  return elemento<Campo>(`[name="${nombre}"]`, formulario);
}

function lineas(texto: string) {
  return texto.split("\n").map(linea => linea.trim()).filter(Boolean);
}

function porComas(texto: string) {
  return texto.split(",").map(parte => parte.trim()).filter(Boolean);
}

function mensajeGeneral(ruta: string) {
  if (ruta.endsWith("referencias")) {
    return "Escribe al menos una URL HTTP o HTTPS válida por línea, sin repetirla ni incluir credenciales.";
  }
  if (ruta === "cwe") return "Escribe solo números de CWE separados por comas.";
  return "Completa este campo.";
}

function leerFormulario(formulario: HTMLFormElement) {
  const valor = (nombre: string) => campo(formulario, nombre).value;
  // Un lenguaje sin nada escrito no forma parte de la ficha.
  const ejemplos = lenguajes.flatMap(lenguaje => {
    const prefijo = `ejemplos.${lenguaje}.`;
    const ejemplo = {
      tipo: valor(prefijo + "tipo"),
      contexto: valor(prefijo + "contexto"),
      contenido: valor(prefijo + "contenido"),
      referencias: lineas(valor(prefijo + "referencias")),
    };
    const vacio = !ejemplo.contexto.trim() && !ejemplo.contenido.trim() && !ejemplo.referencias.length;
    return vacio ? [] : [[lenguaje, ejemplo]];
  });
  const secundarias = elemento<HTMLSelectElement>('[name="categoriasSecundarias"]', formulario);
  return {
    categoriaId: Number(valor("categoriaId")),
    nombre: valor("nombre"),
    descripcion: valor("descripcion"),
    impactoTecnico: valor("impactoTecnico"),
    recomendaciones: lineas(valor("recomendaciones")),
    referencias: lineas(valor("referencias")),
    ejemplos: Object.fromEntries(ejemplos),
    // Admite "79" y "CWE-79". Un texto que no sea número falla en la validación.
    cwe: porComas(valor("cwe")).map(numero => Number(numero.replace(/^cwe-?/i, ""))),
    etiquetas: porComas(valor("etiquetas")),
    estandares: lineas(valor("estandares")),
    severidad: valor("severidad"),
    estado: valor("estado"),
    deteccion: valor("deteccion"),
    ejemploVulnerable: valor("ejemploVulnerable"),
    verificacion: valor("verificacion"),
    categoriasSecundarias: [...secundarias.selectedOptions].map(opcion => Number(opcion.value)),
  };
}

function crearEditores(ficha?: Ficha) {
  const plantilla = elemento<HTMLTemplateElement>("#plantilla-ejemplo");
  const paneles = new Map<Lenguaje, HTMLElement>();
  for (const lenguaje of lenguajes) {
    const panel = elemento(".campos", plantilla.content).cloneNode(true) as HTMLElement;
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "Ejemplo de " + lenguaje);
    const ejemplo = ficha?.ejemplos[lenguaje];
    for (const control of panel.querySelectorAll<Campo>("[name]")) {
      if (ejemplo) {
        const valor = ejemplo[control.name as keyof typeof ejemplo];
        control.value = Array.isArray(valor) ? valor.join("\n") : valor;
      }
      control.name = `ejemplos.${lenguaje}.${control.name}`;
    }
    plantilla.before(panel);
    paneles.set(lenguaje, panel);
  }
  return selectorLenguajes(elemento("#editor-ejemplos .lenguajes"), activo => {
    for (const [lenguaje, panel] of paneles) panel.hidden = lenguaje !== activo;
  });
}

export function mostrarFormulario(categorias: Categoria[], categoria?: Categoria, ficha?: Ficha) {
  const formulario = elemento<HTMLFormElement>("#formulario");
  const titulo = ficha ? "Editar hallazgo" : "Agregar hallazgo";
  document.title = titulo + " · Seguridad de aplicaciones";
  elemento("#titulo-formulario").textContent = titulo;
  const consulta = new URLSearchParams(location.search);
  const destino = ficha ? conConsulta(rutaFicha(ficha.id), consulta) : regresoLista(consulta, categoria);
  const volver = elemento<HTMLAnchorElement>("#regresar");
  volver.href = destino;
  if (ficha) volver.textContent = "← Volver a la ficha";
  elemento<HTMLAnchorElement>("#cancelar").href = destino;
  llenarCategorias(elemento<HTMLSelectElement>('[name="categoriaId"]'), categorias, categoria?.id);
  const secundarias = elemento<HTMLSelectElement>('[name="categoriasSecundarias"]');
  llenarCategorias(secundarias, categorias);
  for (const opcion of secundarias.options) {
    opcion.selected = ficha?.categoriasSecundarias.includes(Number(opcion.value)) ?? false;
  }
  if (ficha) {
    for (const nombre of [
      "nombre", "descripcion", "impactoTecnico", "recomendaciones", "referencias",
      "estandares", "severidad", "estado", "deteccion", "ejemploVulnerable", "verificacion",
    ] as const) {
      const valor = ficha[nombre];
      campo(formulario, nombre).value = Array.isArray(valor) ? valor.join("\n") : valor;
    }
    campo(formulario, "cwe").value = ficha.cwe.join(", ");
    campo(formulario, "etiquetas").value = ficha.etiquetas.join(", ");
  }
  const editor = crearEditores(ficha);

  const borrador = manejarBorrador(formulario, {
    contenedor: elemento("#aviso-borrador"),
    mensaje: elemento("#aviso-borrador p"),
    recuperar: elemento("#recuperar-borrador"),
    descartar: elemento("#descartar-borrador"),
  }, ficha);

  // Se compara con el contenido inicial para avisar solo si hay algo que perder.
  const contenidoActual = () => JSON.stringify(leerFormulario(formulario));
  const contenidoInicial = contenidoActual();
  let guardado = false;
  window.addEventListener("beforeunload", evento => {
    if (!guardado && contenidoActual() !== contenidoInicial) evento.preventDefault();
  });
  const aviso = elemento("#aviso");
  const guardar = elemento<HTMLButtonElement>('[type="submit"]', formulario);
  guardar.textContent = ficha ? "Guardar cambios" : "Guardar hallazgo";

  function limpiarErrores() {
    aviso.hidden = true;
    aviso.replaceChildren();
    for (const error of formulario.querySelectorAll(".error-campo")) error.remove();
    for (const control of formulario.querySelectorAll("[aria-invalid]")) {
      control.removeAttribute("aria-invalid");
      control.removeAttribute("aria-describedby");
    }
    for (const boton of editor.botones.values()) boton.classList.remove("con-error");
  }

  // "mensajes" reemplaza el aviso genérico de los campos indicados.
  function marcarErrores(nombres: string[], mensajes = new Map<string, string>()) {
    let primero: Campo | undefined;
    for (const nombre of nombres) {
      // Una URL inválida se asocia al área de texto que contiene esa lista.
      const ruta = nombre.replace(/\.\d+$/, "");
      const control = formulario.elements.namedItem(ruta);
      if (!(control instanceof HTMLElement) || control.hasAttribute("aria-invalid")) continue;
      const lenguaje = lenguajes.find(l => ruta.startsWith(`ejemplos.${l}.`));
      if (lenguaje) {
        editor.botones.get(lenguaje)?.classList.add("con-error");
        if (!primero) editor.seleccionar(lenguaje);
      }
      const campoActual = campo(formulario, ruta);
      const error = document.createElement("span");
      error.id = "error-" + ruta;
      error.className = "error-campo";
      error.textContent = mensajes.get(nombre) ?? mensajeGeneral(ruta);
      campoActual.after(error);
      campoActual.setAttribute("aria-invalid", "true");
      campoActual.setAttribute("aria-describedby", error.id);
      primero ??= campoActual;
    }
    primero?.focus();
  }

  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (guardar.disabled) return;
    limpiarErrores();
    const resultado = nuevaFicha.safeParse(leerFormulario(formulario));
    if (!resultado.success) {
      aviso.hidden = false;
      // Este error no pertenece a un campo concreto, así que se explica en el aviso.
      const sinEjemplos = resultado.error.issues.some(problema => problema.path.join(".") === "ejemplos");
      aviso.textContent = sinEjemplos
        ? "Completa al menos un ejemplo y revisa los campos marcados."
        : "Revisa los campos marcados en la ficha y en los ejemplos.";
      const problemas = resultado.error.issues.map(problema => ({ ...problema, campo: problema.path.join(".") }));
      // Los excesos de longitud ya traen un mensaje que explica el límite.
      const excesos = problemas.filter(problema => problema.code === "too_big");
      marcarErrores(
        problemas.map(problema => problema.campo),
        new Map(excesos.map(problema => [problema.campo, problema.message])),
      );
      return;
    }

    guardar.disabled = true;
    try {
      const datos = ficha ? { ...resultado.data, version: ficha.version } : resultado.data;
      const guardada = await solicitar<Ficha>(ficha ? "hallazgos/" + ficha.id : "hallazgos", {
        method: ficha ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datos),
      });
      guardado = true;
      borrador.borrar();
      location.replace(conConsulta(rutaFicha(guardada.id), consulta));
    } catch (error) {
      guardar.disabled = false;
      aviso.hidden = false;
      aviso.textContent = error instanceof ErrorCatalogo ? error.message : "No se pudo contactar al servidor. Inténtalo de nuevo.";
      if (error instanceof ErrorCatalogo && error.estado === 409 && error.campos.includes("nombre")) {
        marcarErrores(["nombre"], new Map([["nombre", "Elige un nombre distinto o edita la ficha existente."]]));
        return;
      }
      if (error instanceof ErrorCatalogo && error.estado === 409 && ficha) {
        const actual = document.createElement("a");
        actual.href = conConsulta(rutaFicha(ficha.id) + "&editar", consulta);
        actual.target = "_blank";
        actual.rel = "noopener";
        actual.textContent = "Abrir la versión actual en otra pestaña";
        aviso.append(" Tus cambios siguen en este formulario. ", actual);
      }
      aviso.focus();
      if (error instanceof ErrorCatalogo) marcarErrores(error.estado === 422 ? ["categoriaId"] : error.campos);
    }
  });
  formulario.hidden = false;
}
