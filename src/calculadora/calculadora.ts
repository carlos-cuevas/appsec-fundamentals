import { clasificar, elegirImpacto, promediar, type Nivel } from "./riesgo.ts";

type Medida = "probabilidad" | "impacto-tecnico" | "impacto-negocio";

interface Promedios {
  probabilidad: number | null;
  impactoTecnico: number | null;
  impactoNegocio: number | null;
}

const formato = new Intl.NumberFormat(document.documentElement.lang, {
  maximumFractionDigits: 3,
});

function leerPromedio(formulario: HTMLFormElement, medida: Medida): number | null {
  const campos = formulario.querySelectorAll<HTMLSelectElement>(`[data-medida="${medida}"] select`);
  const puntuaciones: number[] = [];
  for (const campo of campos) {
    const valor = campo.selectedOptions[0]?.dataset.puntuacion?.trim();
    if (!valor) {
      return null;
    }
    puntuaciones.push(Number(valor));
  }
  return promediar(puntuaciones);
}

function buscarCelda(matriz: HTMLTableElement, probabilidad: Nivel, impacto: Nivel) {
  // La tabla del HTML es la única fuente de las etiquetas de severidad.
  const columna = matriz.querySelector<HTMLTableCellElement>(`th[data-probabilidad="${probabilidad}"]`);
  const fila = matriz.querySelector<HTMLTableRowElement>(`tr[data-impacto="${impacto}"]`);
  if (!columna || !fila) {
    throw new Error("Falta un nivel de probabilidad o impacto en la matriz de severidad.");
  }
  const celda = fila.cells.item(columna.cellIndex);
  if (!celda) {
    throw new Error("Falta la celda de severidad correspondiente al cálculo.");
  }
  return celda;
}

function marcarCelda(matriz: HTMLTableElement, celda: HTMLTableCellElement | null) {
  matriz.querySelector('td[aria-current="true"]')?.removeAttribute("aria-current");
  if (!celda) {
    return;
  }
  celda.setAttribute("aria-current", "true");

  // En pantallas estrechas desplazamos solo la tabla, sin cambiar la posición de la página.
  const contenedor = matriz.parentElement;
  if (!contenedor || contenedor.scrollWidth <= contenedor.clientWidth) {
    return;
  }
  const areaVisible = contenedor.getBoundingClientRect();
  const posicion = celda.getBoundingClientRect();
  if (posicion.right > areaVisible.right) {
    contenedor.scrollLeft += posicion.right - areaVisible.right;
  } else if (posicion.left < areaVisible.left) {
    contenedor.scrollLeft -= areaVisible.left - posicion.left;
  }
}

function describirPromedio(promedio: number | null): string {
  if (promedio === null) {
    return "pendiente";
  }
  return `${formato.format(promedio)} (nivel ${clasificar(promedio)})`;
}

function mostrarResultado(resultado: HTMLOutputElement, mensaje: string, promedios: Promedios) {
  const encabezado = document.createElement("strong");
  encabezado.textContent = mensaje;
  resultado.replaceChildren(
    encabezado,
    document.createElement("br"),
    `Probabilidad: ${describirPromedio(promedios.probabilidad)}`,
    document.createElement("br"),
    `Impacto técnico: ${describirPromedio(promedios.impactoTecnico)}`,
    document.createElement("br"),
    `Impacto de negocio: ${describirPromedio(promedios.impactoNegocio)}`,
  );
}

function evaluar(matriz: HTMLTableElement, promedios: Promedios) {
  const { probabilidad, impactoTecnico, impactoNegocio } = promedios;
  if (probabilidad === null) {
    return { celda: null, mensaje: "Completa los ocho factores de probabilidad para calcular la severidad." };
  }

  const impacto = elegirImpacto(impactoTecnico, impactoNegocio);
  if (impacto === null) {
    return { celda: null, mensaje: "Completa los cuatro factores de al menos un bloque de impacto." };
  }

  const celda = buscarCelda(matriz, clasificar(probabilidad), clasificar(impacto.promedio));
  const mensaje = `Severidad: ${celda.textContent.trim()}. Impacto utilizado: ${impacto.tipo}.`;
  return { celda, mensaje };
}

// El resultado no se guarda en la ficha: el riesgo depende de cada escenario.
function prepararCopia(resultado: HTMLOutputElement) {
  const escenario = new URLSearchParams(location.search).get("hallazgo")?.trim();
  const encabezado = document.querySelector<HTMLElement>("#escenario");
  const boton = document.querySelector<HTMLButtonElement>("#copiar-resultado");
  if (!encabezado || !boton) throw new Error("Faltan elementos de la calculadora de riesgo.");
  if (escenario) {
    encabezado.textContent = "Escenario: " + escenario;
    encabezado.hidden = false;
  }
  boton.addEventListener("click", async () => {
    const texto = [escenario && "Escenario: " + escenario, resultado.innerText].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(texto);
      boton.textContent = "Copiado";
    } catch {
      boton.textContent = "Selecciona y copia el resultado";
    }
  });
  // Solo se ofrece copiar cuando hay una severidad calculada.
  return (disponible: boolean) => {
    boton.hidden = !disponible;
    boton.textContent = "Copiar resultado";
  };
}

function iniciarCalculadora() {
  const formulario = document.querySelector<HTMLFormElement>("#formulario-riesgo");
  const resultado = document.querySelector<HTMLOutputElement>("#severidad");
  const matriz = document.querySelector<HTMLTableElement>("#matriz-severidad");
  const boton = formulario?.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!formulario || !resultado || !matriz || !boton) {
    throw new Error("Faltan elementos de la calculadora de riesgo.");
  }

  const ofrecerCopia = prepararCopia(resultado);
  formulario.addEventListener("submit", evento => {
    evento.preventDefault();
    const promedios: Promedios = {
      probabilidad: leerPromedio(formulario, "probabilidad"),
      impactoTecnico: leerPromedio(formulario, "impacto-tecnico"),
      impactoNegocio: leerPromedio(formulario, "impacto-negocio"),
    };
    const { mensaje, celda } = evaluar(matriz, promedios);
    mostrarResultado(resultado, mensaje, promedios);
    marcarCelda(matriz, celda);
    ofrecerCopia(celda !== null);
  });

  formulario.addEventListener("change", () => {
    resultado.textContent = "Selecciona «Calcular severidad» para evaluar las opciones actuales.";
    marcarCelda(matriz, null);
    ofrecerCopia(false);
  });
  boton.disabled = false;
}

iniciarCalculadora();
