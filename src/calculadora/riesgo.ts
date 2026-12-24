export type Nivel = "bajo" | "medio" | "alto";

export interface Impacto {
  promedio: number;
  tipo: "técnico" | "de negocio";
}

// Un bloque pendiente se representa con null. El cero es una puntuación válida.
export function promediar(puntuaciones: readonly unknown[]): number | null {
  if (puntuaciones.length === 0) {
    return null;
  }

  let suma = 0;
  for (const puntuacion of puntuaciones) {
    if (typeof puntuacion !== "number" || !Number.isInteger(puntuacion)) {
      return null;
    }
    if (puntuacion < 0 || puntuacion > 9) {
      return null;
    }
    suma += puntuacion;
  }
  return suma / puntuaciones.length;
}

// Los umbrales se aplican antes de redondear el promedio para mostrarlo.
export function clasificar(promedio: number): Nivel {
  if (promedio < 3) {
    return "bajo";
  }
  if (promedio < 6) {
    return "medio";
  }
  return "alto";
}

export function elegirImpacto(tecnico: number | null, negocio: number | null): Impacto | null {
  if (negocio !== null) {
    return { promedio: negocio, tipo: "de negocio" };
  }
  if (tecnico !== null) {
    return { promedio: tecnico, tipo: "técnico" };
  }
  return null;
}
