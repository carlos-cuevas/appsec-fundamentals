import { lenguajes, type Lenguaje } from "./lenguajes.ts";

const clave = "lenguaje-preferido";

export function lenguajePreferido(): Lenguaje | undefined {
  try {
    return lenguajes.find(lenguaje => lenguaje === localStorage.getItem(clave));
  } catch {
    return undefined;
  }
}

export function recordarLenguaje(lenguaje: Lenguaje) {
  try {
    localStorage.setItem(clave, lenguaje);
  } catch { /* La preferencia es opcional. */ }
}
