const assert = require("node:assert/strict");
const { test } = require("node:test");
const { promediar, clasificar, elegirImpacto } = require("../js/riesgo.js");

test("calcula los promedios de probabilidad e impacto", () => {
  assert.equal(promediar([5, 4, 4, 6, 3, 3, 6, 3]), 4.25);
  assert.equal(promediar([7, 7, 5, 9]), 7);
  assert.equal(promediar([1, 1, 2, 3]), 1.75);
});

test("acepta el cero como puntuación válida", () => {
  assert.equal(promediar([0, 4, 4, 4]), 3);
  assert.equal(promediar([0]), 0);
});

test("devuelve un bloque pendiente si falta una puntuación o es inválida", () => {
  assert.equal(promediar([]), null);
  for (const invalida of [null, undefined, "", "texto", -1, 10, 1.5, NaN]) {
    assert.equal(promediar([1, 4, invalida, 9]), null);
  }
});

test("clasifica los límites de 3 y 6 con el promedio exacto", () => {
  assert.equal(clasificar(0), "bajo");
  assert.equal(clasificar(2.875), "bajo");
  assert.equal(clasificar(3), "medio");
  assert.equal(clasificar(5.875), "medio");
  assert.equal(clasificar(6), "alto");
  assert.equal(clasificar(9), "alto");
});

test("prioriza el impacto de negocio cuando está disponible", () => {
  assert.deepEqual(elegirImpacto(7, 1.75), { promedio: 1.75, tipo: "de negocio" });
  assert.deepEqual(elegirImpacto(null, 1.75), { promedio: 1.75, tipo: "de negocio" });
});

test("usa el impacto técnico cuando el de negocio está pendiente", () => {
  assert.deepEqual(elegirImpacto(7, null), { promedio: 7, tipo: "técnico" });
  assert.equal(elegirImpacto(null, null), null);
});
