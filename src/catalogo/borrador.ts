// Guarda en el navegador lo escrito en el formulario para retomarlo después.

type Valores = Record<string, string | string[]>;

interface Borrador {
  version?: number;
  valores: Valores;
}

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function controles(formulario: HTMLFormElement) {
  return [...formulario.querySelectorAll<Control>("input[name], textarea[name], select[name]")];
}

function leerValores(formulario: HTMLFormElement): Valores {
  return Object.fromEntries(controles(formulario).map(control => [
    control.name,
    control instanceof HTMLSelectElement && control.multiple
      ? [...control.selectedOptions].map(opcion => opcion.value)
      : control.value,
  ]));
}

function escribirValores(formulario: HTMLFormElement, valores: Valores) {
  for (const control of controles(formulario)) {
    const valor = valores[control.name];
    if (valor === undefined) continue;
    if (control instanceof HTMLSelectElement && Array.isArray(valor)) {
      for (const opcion of control.options) opcion.selected = valor.includes(opcion.value);
    } else {
      control.value = String(valor);
    }
  }
}

// El almacenamiento puede estar desactivado. En ese caso el formulario funciona sin borrador.
function leer(clave: string): Borrador | null {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? "null");
  } catch {
    return null;
  }
}

function escribir(clave: string, borrador: Borrador | null) {
  try {
    if (borrador) localStorage.setItem(clave, JSON.stringify(borrador));
    else localStorage.removeItem(clave);
  } catch { /* Sin almacenamiento no hay borrador. */ }
}

interface Aviso {
  contenedor: HTMLElement;
  mensaje: HTMLElement;
  recuperar: HTMLElement;
  descartar: HTMLElement;
}

export function manejarBorrador(formulario: HTMLFormElement, aviso: Aviso, ficha?: { id: number; version: number }) {
  const clave = "borrador:" + (ficha?.id ?? "nuevo");
  const inicial = JSON.stringify(leerValores(formulario));
  const pendiente = leer(clave);

  function guardar() {
    // Mientras no se decida qué hacer con el borrador anterior, no se reemplaza.
    if (!aviso.contenedor.hidden) return;
    const valores = leerValores(formulario);
    const sinCambios = JSON.stringify(valores) === inicial;
    escribir(clave, sinCambios ? null : { version: ficha?.version, valores });
  }

  if (pendiente) {
    aviso.mensaje.textContent = pendiente.version === ficha?.version
      ? "Hay un borrador sin guardar."
      : "Hay un borrador escrito sobre una versión anterior de la ficha. Revisa los cambios antes de guardar.";
    aviso.contenedor.hidden = false;
  }
  aviso.recuperar.addEventListener("click", () => {
    if (pendiente) escribirValores(formulario, pendiente.valores);
    aviso.contenedor.hidden = true;
  });
  aviso.descartar.addEventListener("click", () => {
    aviso.contenedor.hidden = true;
    escribir(clave, null);
  });
  formulario.addEventListener("input", guardar);
  formulario.addEventListener("change", guardar);

  return { borrar: () => escribir(clave, null) };
}
