import { expect, test, type Locator } from "@playwright/test";
import { pathToFileURL } from "node:url";

test("la entrada local abre la portada y conserva los enlaces del catálogo", async ({ page }) => {
  await page.goto(pathToFileURL("index.html").href + "#top-10");
  await expect(page).toHaveURL(pathToFileURL("dist/index.html").href + "#top-10");
  await page.locator('main a[href="top10-web.html"]').click();
  await expect(page.locator("#a01 .enlace-fuente")).toHaveAttribute(
    "href", "http://127.0.0.1:3100/hallazgos.html?lista=web&anio=2025&codigo=A01%3A2025",
  );
});

test("la calculadora supera las cuatro pruebas de integración", async ({ page }) => {
  await page.goto("pruebas/calculadora.integracion.html");
  await expect(page.locator("#resumen")).toHaveText("4 de 4 pruebas correctas.");
  await expect(page.locator("#resultados li").filter({ hasText: /^Correcta:/ })).toHaveCount(4);
});

test("el menú móvil se controla con el teclado y devuelve el foco al cerrar", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("index.html");
  const boton = page.getByRole("button", { name: "Menú" });
  const menu = page.locator("#navegacion-principal");
  await expect(menu).toBeHidden();

  await boton.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link", { name: "Inicio" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(boton).toBeFocused();

  await boton.press("Space");
  await menu.getByRole("link", { name: "Top 10 de OWASP" }).click();
  await expect(page).toHaveURL("index.html#top-10");
  await expect(menu).toBeHidden();
});

async function seleccionarPuntuaciones(campos: Locator, puntuaciones: readonly number[]) {
  await expect(campos).toHaveCount(puntuaciones.length);
  for (const [indice, puntuacion] of puntuaciones.entries()) {
    const campo = campos.nth(indice);
    const opcion = campo.locator(`option[data-puntuacion="${puntuacion}"]`).first();
    const valor = await opcion.getAttribute("value");
    if (valor === null) {
      throw new Error(`Falta el valor de la opción con puntuación ${puntuacion}.`);
    }
    await campo.selectOption(valor);
  }
}

test("la matriz mantiene visible la severidad de las nueve combinaciones en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 740 });
  await page.goto("calculadora.html");
  const probabilidad = page.locator('[data-medida="probabilidad"] select');
  const negocio = page.locator('[data-medida="impacto-negocio"] select');
  const calcular = page.getByRole("button", { name: "Calcular severidad" });
  const seleccion = page.locator('#matriz-severidad td[aria-current="true"]');

  const columnas = [
    { nivel: "bajo", valores: [1, 1, 0, 2, 1, 1, 1, 1] },
    { nivel: "medio", valores: [5, 4, 4, 6, 3, 3, 6, 3] },
    { nivel: "alto", valores: [9, 9, 9, 9, 9, 9, 9, 9] },
  ] as const;
  const filas = [
    { valores: [9, 9, 7, 9], bajo: "Media", medio: "Alta", alto: "Crítica" },
    { valores: [3, 4, 5, 5], bajo: "Baja", medio: "Media", alto: "Alta" },
    { valores: [1, 1, 2, 3], bajo: "Nota", medio: "Baja", alto: "Media" },
  ];

  await seleccionarPuntuaciones(probabilidad, columnas[0].valores);
  await calcular.click();
  await expect(page.locator("#severidad")).toContainText("Completa los cuatro factores");
  await expect(seleccion).toHaveCount(0);

  for (const fila of filas) {
    await seleccionarPuntuaciones(negocio, fila.valores);
    for (const columna of columnas) {
      await seleccionarPuntuaciones(probabilidad, columna.valores);
      await calcular.click();
      await expect(seleccion).toHaveText(fila[columna.nivel]);
      const visible = await seleccion.evaluate(celda => {
        const tabla = celda.closest(".matriz-desplazable")?.getBoundingClientRect();
        if (!tabla) return false;
        const posicion = celda.getBoundingClientRect();
        return posicion.left >= tabla.left - 1 && posicion.right <= tabla.right + 1;
      });
      expect(visible).toBe(true);
    }
  }
});

test("las ocho páginas y las 40 categorías conservan sus enlaces", async ({ page }) => {
  const listas = [
    { ruta: "top10-web.html", prefijo: "a", digitos: 2 },
    { ruta: "top10-api.html", prefijo: "api", digitos: 1 },
    { ruta: "top10-moviles.html", prefijo: "m", digitos: 1 },
    { ruta: "top10-llm.html", prefijo: "llm", digitos: 2 },
  ];

  await page.goto("index.html");
  await expect(page.locator("#top-10")).toBeVisible();
  const rutas = await page.locator("main a.tarjeta-enlace").evaluateAll(
    enlaces => enlaces.map(enlace => enlace.getAttribute("href")),
  );
  expect(rutas).toEqual(expect.arrayContaining([
    ...listas.map(lista => lista.ruta), "metodologia.html", "calculadora.html",
  ]));

  for (const { ruta, prefijo, digitos } of listas) {
    await page.goto(ruta);
    await expect(page.locator('nav [aria-current="page"]')).toHaveAttribute("href", ruta);
    await expect(page.locator(".riesgo .enlace-fuente")).toHaveCount(10);
    const destinos = await page.locator(".identificador-riesgo").evaluateAll(
      enlaces => enlaces.map(enlace => {
        const id = enlace.getAttribute("href")?.match(/^#(.+)$/)?.[1];
        return id && document.getElementById(id)?.contains(enlace) ? id : null;
      }),
    );
    const esperados = Array.from({ length: 10 }, (_, indice) =>
      prefijo + String(indice + 1).padStart(digitos, "0"),
    );
    expect(destinos, ruta).toEqual(esperados);
  }

  for (const ruta of ["index.html", "hallazgos.html", "calculadora.html", "metodologia.html"]) {
    await page.goto(ruta);
    await expect(page.locator('nav [aria-current="page"]')).toHaveAttribute("href", ruta);
  }
});

test("los enlaces anteriores de la portada redirigen a su destino", async ({ page }) => {
  const destinos = {
    "owasp-top-10": "top10-web.html",
    "metodologia-pruebas-web": "metodologia.html#metodologia-pruebas-web",
    "calculadora-riesgo": "calculadora.html#calculadora-riesgo",
  };
  for (const [ancla, destino] of Object.entries(destinos)) {
    await page.goto(`index.html#${ancla}`);
    await expect(page).toHaveURL(destino);
    await expect(page.locator("main h1")).toBeVisible();
  }
});
