const riesgoOWASP = (() => {
  "use strict";

  function promediar(puntuaciones) {
    if (puntuaciones.length === 0) {
      return null;
    }

    let suma = 0;
    for (const puntuacion of puntuaciones) {
      if (!Number.isInteger(puntuacion) || puntuacion < 0 || puntuacion > 9) {
        return null;
      }
      suma += puntuacion;
    }

    return suma / puntuaciones.length;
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

  function elegirImpacto(tecnico, negocio) {
    if (negocio !== null) {
      return { promedio: negocio, tipo: "de negocio" };
    }
    if (tecnico !== null) {
      return { promedio: tecnico, tipo: "técnico" };
    }
    return null;
  }

  return { promediar, clasificar, elegirImpacto };
})();

// Node.js carga las mismas funciones para las pruebas unitarias.
if (typeof module !== "undefined" && module.exports) {
  module.exports = riesgoOWASP;
}
