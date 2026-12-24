import type { Impacto, Nivel } from "../src/calculadora/riesgo.ts";

interface ResultadoEsperado {
  severidad: string;
  probabilidad: Nivel;
  impacto: Nivel;
  tipo: Impacto["tipo"];
}

function comprobar(condicion: unknown, mensaje: string): asserts condicion {
  if (!condicion) {
    throw new Error(mensaje);
  }
}

function seleccionar(campo: HTMLSelectElement, puntuacion: number | undefined) {
  const opcion = Array.from(campo.options).find(opcion => {
    if (puntuacion === undefined) {
      return opcion.value === "";
    }
    return opcion.dataset.puntuacion === String(puntuacion);
  });
  comprobar(opcion, `No existe la puntuación solicitada para ${campo.name}.`);
  campo.value = opcion.value;
  campo.dispatchEvent(new Event("change", { bubbles: true }));
}

function comprobarResultado(matriz: HTMLTableElement, resultado: HTMLOutputElement, esperado: ResultadoEsperado) {
  const { severidad, probabilidad, impacto, tipo } = esperado;
  comprobar(resultado.textContent.includes(`Severidad: ${severidad}.`), `Se esperaba severidad ${severidad}.`);
  comprobar(resultado.textContent.includes(`Impacto utilizado: ${tipo}.`), `Se esperaba impacto ${tipo}.`);

  const celdas = matriz.querySelectorAll<HTMLTableCellElement>('td[aria-current="true"]');
  comprobar(celdas.length === 1, "La matriz debe resaltar exactamente una celda.");
  const celda = celdas[0];
  const columna = matriz.tHead?.rows[0].cells[celda.cellIndex];
  comprobar(celda.textContent.trim() === severidad, "La etiqueta de la celda no coincide con la severidad.");
  comprobar(celda.parentElement?.dataset.impacto === impacto, "La fila de impacto es incorrecta.");
  comprobar(columna?.dataset.probabilidad === probabilidad, "La columna de probabilidad es incorrecta.");
  comprobar(getComputedStyle(celda).outlineStyle === "solid", "Falta el contorno de la celda resaltada.");
}

type Prueba = [nombre: string, ejecutar: () => void];

function prepararPruebas(pagina: Document): Prueba[] {
  const formulario = pagina.querySelector<HTMLFormElement>("#formulario-riesgo");
  const resultado = pagina.querySelector<HTMLOutputElement>("#severidad");
  const matriz = pagina.querySelector<HTMLTableElement>("#matriz-severidad");
  const boton = formulario?.querySelector<HTMLButtonElement>('button[type="submit"]');
  comprobar(formulario && resultado && matriz && boton && !boton.disabled, "La calculadora no se inicializó.");

  const prepararEvaluacion = (probabilidad: number[], tecnico: number[], negocio: number[]) => {
    formulario.reset();
    const medidas = {
      probabilidad,
      "impacto-tecnico": tecnico,
      "impacto-negocio": negocio,
    };
    for (const [medida, puntuaciones] of Object.entries(medidas)) {
      const campos = formulario.querySelectorAll<HTMLSelectElement>(`[data-medida="${medida}"] select`);
      campos.forEach((campo, indice) => seleccionar(campo, puntuaciones[indice]));
    }
    boton.click();
  };

  const probabilidadMedia = [5, 4, 4, 6, 3, 3, 6, 3];
  const impactoTecnicoAlto = [7, 7, 5, 9];
  const impactoNegocioBajo = [1, 1, 2, 3];
  return [
    ["El impacto de negocio completo determina el resultado y la celda", () => {
      prepararEvaluacion(probabilidadMedia, impactoTecnicoAlto, impactoNegocioBajo);
      comprobarResultado(matriz, resultado, {
        severidad: "Baja", probabilidad: "medio", impacto: "bajo", tipo: "de negocio",
      });
    }],
    ["El impacto técnico se usa si el de negocio está incompleto", () => {
      prepararEvaluacion(probabilidadMedia, impactoTecnicoAlto, [1, 1, 2]);
      comprobarResultado(matriz, resultado, {
        severidad: "Alta", probabilidad: "medio", impacto: "alto", tipo: "técnico",
      });
      comprobar(resultado.textContent.includes("Impacto de negocio: pendiente"), "El bloque incompleto debe quedar pendiente.");
    }],
    ["Una probabilidad incompleta deja la matriz sin selección", () => {
      prepararEvaluacion(probabilidadMedia.slice(0, 7), impactoTecnicoAlto, impactoNegocioBajo);
      comprobar(resultado.textContent.includes("Completa los ocho factores"), "Falta el aviso de probabilidad incompleta.");
      comprobar(!matriz.querySelector('[aria-current="true"]'), "La matriz conserva una selección anterior.");
    }],
    ["El cero cuenta y cambiar una respuesta retira el resultado anterior", () => {
      prepararEvaluacion([1, 1, 0, 2, 1, 1, 1, 1], [2, 1, 1, 1], []);
      comprobarResultado(matriz, resultado, {
        severidad: "Nota", probabilidad: "bajo", impacto: "bajo", tipo: "técnico",
      });
      const oportunidad = pagina.querySelector<HTMLSelectElement>("#oportunidad");
      comprobar(oportunidad, "Falta el factor de oportunidad.");
      seleccionar(oportunidad, 4);
      comprobar(resultado.textContent.includes("evaluar las opciones actuales"), "Falta la indicación de que se debe recalcular.");
      comprobar(!matriz.querySelector('[aria-current="true"]'), "El resaltado no se retiró.");
    }],
  ];
}

function ejecutarPruebas(pruebas: Prueba[], resultados: HTMLOListElement) {
  let aprobadas = 0;
  for (const [nombre, ejecutar] of pruebas) {
    const detalle = document.createElement("li");
    try {
      ejecutar();
      detalle.textContent = `Correcta: ${nombre}`;
      aprobadas++;
    } catch (error) {
      const causa = error instanceof Error ? error.message : String(error);
      detalle.textContent = `Fallida: ${nombre}. ${causa}`;
    }
    resultados.append(detalle);
  }
  return { aprobadas, total: pruebas.length };
}

window.addEventListener("load", () => {
  const resumen = document.getElementById("resumen");
  const resultados = document.querySelector<HTMLOListElement>("#resultados");
  const aplicacion = document.querySelector<HTMLIFrameElement>("#aplicacion");
  comprobar(resumen && resultados && aplicacion, "Faltan elementos de la página de pruebas.");
  try {
    comprobar(location.protocol !== "file:", "Abre esta página mediante el servidor estático indicado en el README.");
    comprobar(aplicacion.contentDocument, "No se pudo abrir la calculadora.");
    const pruebas = prepararPruebas(aplicacion.contentDocument);
    const { aprobadas, total } = ejecutarPruebas(pruebas, resultados);
    resumen.textContent = `${aprobadas} de ${total} pruebas correctas.`;
    resumen.dataset.estado = aprobadas === total ? "correcto" : "error";
  } catch (error) {
    resumen.textContent = error instanceof Error ? error.message : String(error);
    resumen.dataset.estado = "error";
  }
}, { once: true });
