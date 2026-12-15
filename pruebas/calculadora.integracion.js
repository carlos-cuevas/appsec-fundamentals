(() => {
  "use strict";

  const resumen = document.getElementById("resumen");
  const resultados = document.getElementById("resultados");
  const aplicacion = document.getElementById("aplicacion");

  function comprobar(condicion, mensaje) {
    if (!condicion) {
      throw new Error(mensaje);
    }
  }

  function seleccionar(campo, puntuacion) {
    const opcion = Array.from(campo.options).find((opcion) => {
      return puntuacion === undefined
        ? opcion.value === ""
        : opcion.dataset.puntuacion === String(puntuacion);
    });
    comprobar(opcion, `No existe la puntuación solicitada para ${campo.name}.`);
    campo.value = opcion.value;
    campo.dispatchEvent(new aplicacion.contentWindow.Event("change", { bubbles: true }));
  }

  function ejecutarPruebas() {
    if (window.location.protocol === "file:") {
      resumen.textContent = "Abre esta página mediante el servidor estático indicado en el README.";
      resumen.dataset.estado = "error";
      return;
    }

    const pagina = aplicacion.contentDocument;
    const formulario = pagina.getElementById("formulario-riesgo");
    const resultado = pagina.getElementById("severidad");
    const matriz = pagina.getElementById("matriz-severidad");
    const boton = formulario?.querySelector('button[type="submit"]');
    const probabilidadMedia = [5, 4, 4, 6, 3, 3, 6, 3];
    const impactoTecnicoAlto = [7, 7, 5, 9];
    const impactoNegocioBajo = [1, 1, 2, 3];

    if (!boton || boton.disabled || !resultado || !matriz) {
      resumen.textContent = "La calculadora no se inicializó.";
      resumen.dataset.estado = "error";
      return;
    }

    function prepararEvaluacion(probabilidad, tecnico, negocio) {
      formulario.reset();

      const medidas = {
        probabilidad,
        "impacto-tecnico": tecnico,
        "impacto-negocio": negocio,
      };
      for (const [medida, puntuaciones] of Object.entries(medidas)) {
        const campos = formulario.querySelectorAll(`[data-medida="${medida}"] select`);
        campos.forEach((campo, indice) => seleccionar(campo, puntuaciones[indice]));
      }
      boton.click();
    }

    function comprobarResultado(severidad, probabilidad, impacto, tipoImpacto) {
      comprobar(resultado.textContent.includes(`Severidad: ${severidad}.`), `Se esperaba severidad ${severidad}.`);
      comprobar(resultado.textContent.includes(`Impacto utilizado: ${tipoImpacto}.`), `Se esperaba impacto ${tipoImpacto}.`);

      const celdas = matriz.querySelectorAll('td[aria-current="true"]');
      comprobar(celdas.length === 1, "La matriz debe resaltar exactamente una celda.");
      const celda = celdas[0];
      const columna = matriz.tHead.rows[0].cells[celda.cellIndex];
      comprobar(celda.textContent.trim() === severidad, "La etiqueta de la celda no coincide con la severidad.");
      comprobar(celda.parentElement.dataset.impacto === impacto, "La fila de impacto es incorrecta.");
      comprobar(columna.dataset.probabilidad === probabilidad, "La columna de probabilidad es incorrecta.");
      comprobar(aplicacion.contentWindow.getComputedStyle(celda).outlineStyle === "solid", "Falta el contorno de la celda resaltada.");
    }

    const pruebas = [
      ["El impacto de negocio completo determina el resultado y la celda", () => {
        prepararEvaluacion(probabilidadMedia, impactoTecnicoAlto, impactoNegocioBajo);
        comprobarResultado("Baja", "medio", "bajo", "de negocio");
      }],
      ["El impacto técnico se usa si el de negocio está incompleto", () => {
        prepararEvaluacion(probabilidadMedia, impactoTecnicoAlto, [1, 1, 2]);
        comprobarResultado("Alta", "medio", "alto", "técnico");
        comprobar(resultado.textContent.includes("Impacto de negocio: pendiente"), "El bloque incompleto debe quedar pendiente.");
      }],
      ["Una probabilidad incompleta deja la matriz sin selección", () => {
        prepararEvaluacion(probabilidadMedia.slice(0, 7), impactoTecnicoAlto, impactoNegocioBajo);
        comprobar(resultado.textContent.includes("Completa los ocho factores"), "Falta el aviso de probabilidad incompleta.");
        comprobar(!matriz.querySelector('[aria-current="true"]'), "La matriz conserva una selección anterior.");
      }],
      ["El cero cuenta y cambiar una respuesta retira el resultado anterior", () => {
        prepararEvaluacion([1, 1, 0, 2, 1, 1, 1, 1], [2, 1, 1, 1], []);
        comprobarResultado("Nota", "bajo", "bajo", "técnico");
        seleccionar(pagina.getElementById("oportunidad"), 4);
        comprobar(resultado.textContent.includes("evaluar las opciones actuales"), "Falta la indicación de que se debe recalcular.");
        comprobar(!matriz.querySelector('[aria-current="true"]'), "El resaltado no se retiró.");
      }],
    ];

    let aprobadas = 0;
    for (const [nombre, ejecutar] of pruebas) {
      const detalle = document.createElement("li");
      try {
        ejecutar();
        detalle.textContent = `Correcta: ${nombre}`;
        aprobadas += 1;
      } catch (error) {
        detalle.textContent = `Fallida: ${nombre}. ${error.message}`;
      }
      resultados.append(detalle);
    }

    resumen.textContent = `${aprobadas} de ${pruebas.length} pruebas correctas.`;
    resumen.dataset.estado = aprobadas === pruebas.length ? "correcto" : "error";
  }

  window.addEventListener("load", ejecutarPruebas, { once: true });
})();
