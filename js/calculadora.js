(() => {
  "use strict";

  const formulario = document.getElementById("formulario-riesgo");
  const resultado = document.getElementById("severidad");
  const matriz = document.getElementById("matriz-severidad");
  const boton = formulario.querySelector('button[type="submit"]');
  const factoresProbabilidad = formulario.querySelectorAll('[data-medida="probabilidad"] select');
  const factoresTecnicos = formulario.querySelectorAll('[data-medida="impacto-tecnico"] select');
  const factoresNegocio = formulario.querySelectorAll('[data-medida="impacto-negocio"] select');
  const columnas = Array.from(matriz.tHead.rows[0].cells);
  const filas = Array.from(matriz.tBodies[0].rows);
  const formato = new Intl.NumberFormat(document.documentElement.lang, {
    maximumFractionDigits: 3,
  });

  function promediar(factores) {
    let suma = 0;

    for (const factor of factores) {
      const puntuacion = factor.selectedOptions[0]?.dataset.puntuacion?.trim();
      const valor = Number(puntuacion);

      if (!puntuacion || !Number.isInteger(valor) || valor < 0 || valor > 9) {
        return null;
      }

      suma += valor;
    }

    return suma / factores.length;
  }

  function clasificar(promedio) {
    if (promedio < 3) {
      return "bajo";
    }
    if (promedio < 6) {
      return "medio";
    }
    return "alto";
  }

  function obtenerCelda(probabilidad, impacto) {
    const nivelProbabilidad = clasificar(probabilidad);
    const nivelImpacto = clasificar(impacto);
    const columna = columnas.findIndex((celda) => celda.dataset.probabilidad === nivelProbabilidad);
    const fila = filas.find((fila) => fila.dataset.impacto === nivelImpacto);

    return fila.cells[columna];
  }

  function marcarCelda(celda) {
    matriz.querySelector('td[aria-current="true"]')?.removeAttribute("aria-current");
    if (celda === null) {
      return;
    }

    celda.setAttribute("aria-current", "true");

    const contenedor = matriz.parentElement;
    if (contenedor.scrollWidth > contenedor.clientWidth) {
      const areaVisible = contenedor.getBoundingClientRect();
      const posicion = celda.getBoundingClientRect();

      if (posicion.right > areaVisible.right) {
        contenedor.scrollLeft += posicion.right - areaVisible.right;
      } else if (posicion.left < areaVisible.left) {
        contenedor.scrollLeft -= areaVisible.left - posicion.left;
      }
    }
  }

  function describirPromedio(promedio) {
    if (promedio === null) {
      return "pendiente";
    }
    return `${formato.format(promedio)} (nivel ${clasificar(promedio)})`;
  }

  function mostrarResultado(mensaje, probabilidad, impactoTecnico, impactoNegocio) {
    const encabezado = document.createElement("strong");
    encabezado.textContent = mensaje;

    resultado.replaceChildren(
      encabezado,
      document.createElement("br"),
      `Probabilidad: ${describirPromedio(probabilidad)}`,
      document.createElement("br"),
      `Impacto técnico: ${describirPromedio(impactoTecnico)}`,
      document.createElement("br"),
      `Impacto de negocio: ${describirPromedio(impactoNegocio)}`,
    );
  }

  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();

    const probabilidad = promediar(factoresProbabilidad);
    const impactoTecnico = promediar(factoresTecnicos);
    const impactoNegocio = promediar(factoresNegocio);
    const impacto = impactoNegocio ?? impactoTecnico;
    let celda = null;
    let mensaje;

    if (probabilidad === null) {
      mensaje = "Completa los ocho factores de probabilidad para calcular la severidad.";
    } else if (impacto === null) {
      mensaje = "Completa los cuatro factores de al menos un bloque de impacto.";
    } else {
      celda = obtenerCelda(probabilidad, impacto);
      const severidad = celda.textContent.trim();
      const tipoImpacto = impactoNegocio === null ? "técnico" : "de negocio";
      mensaje = `Severidad: ${severidad}. Impacto utilizado: ${tipoImpacto}.`;
    }

    mostrarResultado(mensaje, probabilidad, impactoTecnico, impactoNegocio);
    marcarCelda(celda);
  });

  formulario.addEventListener("change", () => {
    resultado.textContent = "Selecciona «Calcular severidad» para evaluar las opciones actuales.";
    marcarCelda(null);
  });

  boton.disabled = false;
})();
