import type { Categoria, Ficha } from "../../api/contrato.ts";
import { lenguajes, type Lenguaje } from "./lenguajes.ts";
import { lenguajePreferido, recordarLenguaje } from "./preferencias.ts";

export { lenguajes, type Lenguaje };

export function elemento<T extends HTMLElement = HTMLElement>(selector: string, raiz: ParentNode = document): T {
  const encontrado = raiz.querySelector<T>(selector);
  if (!encontrado) throw new Error("Falta el elemento " + selector);
  return encontrado;
}

export class ErrorCatalogo extends Error {
  estado: number;
  campos: string[];

  constructor(mensaje: string, estado: number, campos: string[] = []) {
    super(mensaje);
    this.estado = estado;
    this.campos = campos;
  }
}

export async function solicitar<T>(ruta: string, opciones?: RequestInit): Promise<T> {
  const respuesta = await fetch("/api/" + ruta, opciones);
  if (!respuesta.headers.get("content-type")?.includes("application/json")) {
    throw new Error("El servidor no ofrece la API del catálogo.");
  }
  const datos = await respuesta.json();
  if (!respuesta.ok) throw new ErrorCatalogo(datos.error, respuesta.status, datos.campos);
  return datos;
}

export function llenarCategorias(selector: HTMLSelectElement, categorias: Categoria[], seleccion?: number) {
  const grupos = new Map<string, HTMLOptGroupElement>();
  for (const categoria of categorias) {
    const titulo = categoria.nombreLista + " · " + categoria.anio;
    let grupo = grupos.get(titulo);
    if (!grupo) {
      grupo = document.createElement("optgroup");
      grupo.label = titulo;
      selector.append(grupo);
      grupos.set(titulo, grupo);
    }
    const opcion = new Option(categoria.codigo + " · " + categoria.nombre, String(categoria.id));
    opcion.selected = categoria.id === seleccion;
    grupo.append(opcion);
  }
}

export function selectorLenguajes(
  contenedor: HTMLElement,
  mostrar: (lenguaje: Lenguaje) => void,
  disponibles: readonly Lenguaje[] = lenguajes,
) {
  const botones = new Map<Lenguaje, HTMLButtonElement>();

  function seleccionar(lenguaje: Lenguaje) {
    for (const [nombre, boton] of botones) {
      boton.setAttribute("aria-pressed", String(nombre === lenguaje));
    }
    mostrar(lenguaje);
  }

  for (const lenguaje of disponibles) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.textContent = lenguaje;
    boton.addEventListener("click", () => {
      recordarLenguaje(lenguaje);
      seleccionar(lenguaje);
    });
    contenedor.append(boton);
    botones.set(lenguaje, boton);
  }
  const preferido = lenguajePreferido();
  seleccionar(preferido && disponibles.includes(preferido) ? preferido : disponibles[0]);
  return { botones, seleccionar };
}

export function rutaFicha(id: Ficha["id"]) {
  return "hallazgos.html?id=" + id;
}

export function rutaLista(categoriaId?: number) {
  return categoriaId ? "hallazgos.html?categoriaId=" + categoriaId : "hallazgos.html";
}
