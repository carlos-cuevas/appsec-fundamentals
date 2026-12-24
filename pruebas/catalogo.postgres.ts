import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { chromium, expect, type Browser, type Page } from "@playwright/test";
import { crearAplicacion } from "../api/aplicacion.ts";
import { abrirBase } from "../api/base.ts";
import { prepararCatalogo, listarCategorias } from "../api/categorias.ts";
import { cargarPilotos } from "../api/pilotos.ts";

const esquema = "catalogo_" + randomUUID().replaceAll("-", "");
const administrador = abrirBase();
const base = abrirBase(esquema);
const api = crearAplicacion(base);
let navegador: Browser;
let origen: string;

before(async () => {
  await administrador.query(`CREATE SCHEMA ${esquema}`);
  await prepararCatalogo(base);
  await cargarPilotos(base);
  origen = await api.listen({ port: 0, host: "127.0.0.1" });
  navegador = await chromium.launch();
});

after(async () => {
  await navegador?.close();
  await api.close();
  await base.end();
  await administrador.query(`DROP SCHEMA IF EXISTS ${esquema} CASCADE`);
  await administrador.end();
});

async function abrir(ruta: string, width = 1280) {
  const pagina = await navegador.newPage({ baseURL: origen, viewport: { width, height: 800 } });
  pagina.setDefaultTimeout(5000);
  await pagina.goto(ruta);
  return pagina;
}

function campo(pagina: Page, nombre: string) {
  return pagina.locator(`[name="${nombre}"]`);
}

test("las 40 categorías enlazan a su listado y el buscador conserva los filtros al recargar", async () => {
  const pagina = await abrir("/");
  const categorias = await listarCategorias(base);
  for (const lista of ["web", "api", "llm", "moviles"]) {
    await pagina.goto("/top10-" + lista + ".html");
    const enlaces = pagina.locator(".contenido-riesgo a.enlace-fuente");
    await expect(enlaces).toHaveCount(10);
    for (const categoria of categorias.filter(c => c.lista === lista)) {
      const parametros = new URLSearchParams({ lista, anio: String(categoria.anio), codigo: categoria.codigo });
      await expect(enlaces.nth(categoria.posicion - 1)).toHaveJSProperty("href", origen + "/hallazgos.html?" + parametros);
    }
  }
  await pagina.goto("/top10-web.html#a09");
  await pagina.locator("#rel-a09 summary").click();
  await pagina.locator("#a09 .enlace-fuente").click();
  await expect(pagina.locator("#resultados li")).toHaveCount(1);
  await pagina.locator("#buscar").fill("regístro");
  await pagina.reload();
  await expect(pagina.locator("#buscar")).toHaveValue("regístro");
  await expect(pagina.locator("#resultados li")).toHaveCount(1);
  await pagina.locator("#buscar").fill("sin coincidencias");
  await expect(pagina.locator("#vacio")).toBeVisible();
  await pagina.locator("#limpiar").click();
  await expect(pagina.locator("#resultados li")).toHaveCount(2);
  await pagina.close();
});

test("alta desde una categoría, validación, edición, enlace directo y ejemplos de texto en móvil", async () => {
  const pagina = await abrir("/top10-web.html#a01", 375);
  await pagina.locator("#rel-a01 summary").click();
  await pagina.locator("#a01 .enlace-fuente").click();
  await expect(pagina.locator("#vacio")).toBeVisible();
  await pagina.locator("#agregar").click();
  await expect(pagina.locator("#formulario option:checked").first()).toContainText("A01:2025");
  await campo(pagina, "nombre").fill("Hallazgo de prueba");
  await campo(pagina, "descripcion").fill("Descripción general");
  await campo(pagina, "impactoTecnico").fill("Impacto general");
  await campo(pagina, "recomendaciones").fill("Primera medida\nSegunda medida");
  await campo(pagina, "referencias").fill("https://example.org/general");
  const lenguajes = ["Java", "C#", "PHP", "TypeScript"];
  for (const lenguaje of lenguajes) {
    await pagina.getByRole("button", { name: lenguaje, exact: true }).click();
    await campo(pagina, "ejemplos." + lenguaje + ".contenido").fill("<b>" + lenguaje + "</b>");
    const url = lenguaje === "PHP" ? "URL inválida" : "https://example.org/" + lenguaje;
    await campo(pagina, "ejemplos." + lenguaje + ".referencias").fill(url);
  }
  await pagina.getByText("Guardar hallazgo", { exact: true }).click();
  const campoPHP = campo(pagina, "ejemplos.PHP.referencias");
  await expect(campoPHP).toBeFocused();
  await expect(campoPHP).toHaveAttribute("aria-invalid", "true");
  await expect(campo(pagina, "nombre")).toHaveValue("Hallazgo de prueba");
  await campoPHP.fill("https://example.org/PHP");
  await campo(pagina, "nombre").fill("REGISTRO  incompleto de eventos de seguridad");
  await pagina.getByText("Guardar hallazgo", { exact: true }).click();
  await expect(pagina.locator("#aviso")).toContainText("Ya existe");
  await expect(campo(pagina, "nombre")).toBeFocused();
  await expect(campoPHP).toHaveValue("https://example.org/PHP");
  await campo(pagina, "nombre").fill("Hallazgo de prueba");
  await pagina.getByText("Guardar hallazgo", { exact: true }).click();
  await expect(pagina.locator("#titulo-ficha")).toHaveText("Hallazgo de prueba");
  const enlace = pagina.url();
  await pagina.locator("#volver").click();
  await pagina.getByRole("link", { name: /Hallazgo de prueba/ }).click();
  await expect(pagina).toHaveURL(enlace);
  for (const lenguaje of lenguajes) {
    await pagina.getByRole("button", { name: lenguaje, exact: true }).click();
    await expect(pagina.locator("#codigo")).toHaveText("<b>" + lenguaje + "</b>");
    await expect(pagina.locator("#codigo b")).toHaveCount(0);
    await expect(pagina.locator("#fuentes-ejemplo")).toHaveText("https://example.org/" + lenguaje);
  }
  await expect(pagina.locator("#fuentes")).toHaveText("https://example.org/general");
  const referencia = pagina.locator("#fuentes a");
  await expect(referencia).toHaveAttribute("href", "https://example.org/general");
  await expect(referencia).toHaveAttribute("target", "_blank");
  await expect(referencia).toHaveAttribute("rel", "noopener noreferrer");
  const descarga = pagina.waitForEvent("download");
  await pagina.locator("#descargar-markdown").click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe("hallazgo-de-prueba.md");
  expect(await readFile(await archivo.path(), "utf8")).toContain("# Hallazgo de prueba");
  await expect(pagina.locator("#recomendaciones li")).toHaveCount(2);
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await pagina.locator("#editar").click();
  await campo(pagina, "nombre").fill("Registro incompleto de eventos de seguridad");
  await pagina.getByText("Guardar cambios", { exact: true }).click();
  await expect(pagina.locator("#error-nombre")).toContainText("nombre distinto");
  await expect(pagina.locator("#aviso a")).toHaveCount(0);
  await campo(pagina, "nombre").fill("Ficha editada");
  await pagina.getByText("Guardar cambios", { exact: true }).click();
  await expect(pagina).toHaveURL(enlace);
  await pagina.reload();
  await expect(pagina.locator("#titulo-ficha")).toHaveText("Ficha editada");
  await pagina.close();
});

test("la descarga conserva todas las fichas y ediciones aunque el listado tenga filtros", async () => {
  const pagina = await abrir("/hallazgos.html?q=sin-resultados", 375);
  await expect(pagina.locator("#total")).toHaveText("0 hallazgos");
  const descarga = pagina.waitForEvent("download");
  await pagina.getByRole("link", { name: "Exportar catálogo completo (JSON)" }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe("catalogo-owasp.json");
  const datos = JSON.parse(await readFile(await archivo.path(), "utf8"));
  const categorias = await listarCategorias(base);
  const fichas = (await base.query("SELECT * FROM ficha ORDER BY id")).rows;
  expect(datos.resumen.totalHallazgos).toBe(fichas.length);
  expect(datos.resumen.totalCategorias).toBe(40);
  expect(datos.categorias).toEqual(categorias.map(categoria => ({
    categoria, hallazgos: fichas.filter(ficha => ficha.categoriaId === categoria.id),
  })));
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await pagina.close();
});

test("un error de red y un conflicto de versión conservan lo escrito", async () => {
  const primera = await abrir("/hallazgos.html?id=1&editar");
  const segunda = await abrir("/hallazgos.html?id=1&editar");
  await campo(primera, "nombre").fill("Actualización guardada");
  await campo(segunda, "nombre").fill("Edición pendiente");
  await segunda.route("**/api/hallazgos/1", ruta => ruta.abort(), { times: 1 });
  await segunda.locator("button[type=submit]").click();
  await expect(segunda.locator("#aviso")).toContainText("contactar");
  await expect(campo(segunda, "nombre")).toHaveValue("Edición pendiente");
  await primera.locator("button[type=submit]").click();
  await expect(primera.locator("#titulo-ficha")).toHaveText("Actualización guardada");
  await segunda.locator("button[type=submit]").click();
  await expect(segunda.locator("#aviso")).toContainText("La ficha cambió");
  await expect(campo(segunda, "nombre")).toHaveValue("Edición pendiente");
  await primera.reload();
  await expect(primera.locator("#titulo-ficha")).toHaveText("Actualización guardada");
  await primera.close();
  await segunda.close();
});

test("salir del formulario pide confirmación solo si hay cambios", async () => {
  const pagina = await abrir("/hallazgos.html?nuevo");
  let avisos = 0;
  pagina.on("dialog", dialogo => {
    avisos++;
    void dialogo.dismiss();
  });
  await pagina.locator("#cancelar").click();
  await expect(pagina.locator("#listado")).toBeVisible();
  expect(avisos).toBe(0);

  await pagina.locator("#agregar").click();
  await campo(pagina, "nombre").fill("Borrador");
  await pagina.locator("#cancelar").click();
  await expect.poll(() => avisos).toBe(1);
  await expect(campo(pagina, "nombre")).toHaveValue("Borrador");
  await pagina.close();
});

test("un borrador se puede recuperar y un solo lenguaje basta para guardar", async () => {
  const pagina = await abrir("/top10-web.html");
  await pagina.goto("/hallazgos.html?nuevo");
  pagina.on("dialog", dialogo => void dialogo.accept());
  await campo(pagina, "nombre").fill("Ficha recuperada");
  await pagina.reload();
  await expect(campo(pagina, "nombre")).toHaveValue("");
  await pagina.getByRole("button", { name: "Recuperar borrador" }).click();
  await expect(campo(pagina, "nombre")).toHaveValue("Ficha recuperada");
  await campo(pagina, "categoriaId").selectOption({ index: 1 });
  for (const nombre of ["descripcion", "impactoTecnico", "recomendaciones"]) {
    await campo(pagina, nombre).fill("Texto de " + nombre);
  }
  await campo(pagina, "referencias").fill("https://example.org/general");
  await pagina.getByRole("button", { name: "PHP", exact: true }).click();
  await campo(pagina, "ejemplos.PHP.contenido").fill("validar();");
  await campo(pagina, "ejemplos.PHP.referencias").fill("https://example.org/php");
  await pagina.getByText("Guardar hallazgo", { exact: true }).click();
  await expect(pagina.locator("#titulo-ficha")).toHaveText("Ficha recuperada");
  await expect(pagina.locator("#ejemplos .lenguajes button")).toHaveText(["PHP"]);
  await expect(pagina.locator("#seccion-deteccion")).toBeHidden();

  await pagina.locator("#evaluar").click();
  await expect(pagina.locator("#escenario")).toHaveText("Escenario: Ficha recuperada");
  await pagina.goto("/hallazgos.html?nuevo");
  await expect(pagina.locator("#aviso-borrador")).toBeHidden();
  await pagina.close();
});

test("la portada busca y el listado reparte los resultados en páginas", async () => {
  const piloto = (await base.query("SELECT * FROM ficha ORDER BY id LIMIT 1")).rows[0];
  const { id, version, ...datos } = piloto;
  for (let numero = 1; numero <= 30; numero++) {
    const payload = { ...datos, nombre: `Paginada ${String(numero).padStart(2, "0")}` };
    assert.equal((await api.inject({ method: "POST", url: "/api/hallazgos", payload })).statusCode, 201);
  }
  const pagina = await abrir("/");
  await pagina.locator("#buscar-portada").fill("paginada");
  await pagina.locator("#buscar-portada").press("Enter");
  await expect(pagina.locator("#total")).toHaveText("30 hallazgos");
  await expect(pagina.locator("#resultados li")).toHaveCount(25);
  await pagina.locator("#siguiente").click();
  await expect(pagina.locator("#resultados li")).toHaveCount(5);
  await pagina.locator("#resultados a").first().click();
  await pagina.locator("#volver").click();
  await expect(pagina.locator("#posicion")).toHaveText("Página 2 de 2");
  await pagina.close();
});

for (const ancho of [375, 1280]) {
  test(`regreso a la categoría y a la búsqueda en ${ancho} px`, async () => {
    const pagina = await abrir("/top10-web.html#a09", ancho);
    const panel = pagina.locator("#rel-a09");
    await panel.locator("summary").press("Enter");
    const ficha = panel.locator("li a").first();
    await expect(ficha).toBeVisible();
    const nombre = await ficha.innerText();
    await ficha.focus();
    const posicion = await pagina.evaluate(() => scrollY);
    await ficha.press("Enter");
    await expect(pagina.locator("#ruta-catalogo [aria-current]")).toHaveText(nombre);
    await pagina.locator("#editar").click();
    await pagina.locator("#cancelar").click();
    await expect(pagina.locator("#volver")).toHaveText("← Volver a A09:2025");
    await pagina.locator("#volver").click();
    await expect(ficha).toBeFocused();
    expect(Math.abs(await pagina.evaluate(() => scrollY) - posicion)).toBeLessThan(3);
    await panel.locator(".enlace-fuente").click();
    const termino = nombre.slice(0, 8);
    await pagina.locator("#buscar").fill(termino);
    await expect(pagina).toHaveURL(url => url.searchParams.get("q") === termino);
    const consulta = pagina.url();
    await pagina.locator("#resultados a").first().click();
    await pagina.locator("#volver").click();
    await expect(pagina).toHaveURL(consulta);
    await expect(pagina.locator("#resultados a").first()).toBeFocused();
    await expect(pagina.locator("#buscar")).toHaveValue(termino);
    await pagina.locator("#volver-listado").click();
    await expect(panel.locator(".enlace-fuente")).toBeFocused();
    expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBe(ancho);
    await pagina.close();
  });
}
