import { readFileSync, writeFileSync } from "node:fs";
import Handlebars from "handlebars";
import grupos from "../datos/factores.json" with { type: "json" };
import { leerListas, type Lista } from "../datos/listas.ts";

function plantilla(nombre: string) {
  return readFileSync(new URL(`../src/${nombre}.html`, import.meta.url), "utf8");
}

// La primera línea ya tiene la sangría del lugar donde se inserta el fragmento.
function fragmento(html: string, espacios: number) {
  return html.trim().replaceAll("\n", "\n" + " ".repeat(espacios));
}

interface Pagina {
  nombre: string;
  titulo: string;
  descripcion: string;
  script?: string;
  lista?: Lista;
  grupos?: typeof grupos;
}

function prepararCategorias(lista: Lista) {
  return lista.categorias.map(categoria => {
    const parametros = new URLSearchParams({
      lista: lista.clave,
      anio: String(lista.anio),
      codigo: categoria.codigo,
    });
    return {
      ...categoria,
      ancla: categoria.codigo.split(":")[0].toLowerCase(),
      enlace: "hallazgos.html?" + parametros,
    };
  });
}

export async function generarPaginas() {
  const listas = await leerListas();
  const paginas: Pagina[] = [
    {
      nombre: "index",
      titulo: "",
      descripcion: "Seguridad de aplicaciones, listas de OWASP, hallazgos y evaluación del riesgo.",
    },
    {
      nombre: "metodologia",
      titulo: "Metodología",
      descripcion: "Metodología de pruebas de penetración web, fases y herramientas de evaluación.",
    },
    {
      nombre: "calculadora",
      titulo: "Calculadora de riesgo OWASP",
      descripcion: "Calculadora de riesgo con factores de probabilidad, impacto técnico y de negocio.",
      script: "calculadora",
      grupos,
    },
    {
      nombre: "hallazgos",
      titulo: "Hallazgos",
      descripcion: "Consulta, agrega y edita hallazgos de seguridad por categoría.",
      script: "hallazgos",
    },
  ];
  for (const lista of listas) {
    paginas.push({
      nombre: "top10-" + lista.clave,
      titulo: `${lista.nombre} ${lista.anio}`,
      descripcion: lista.descripcion,
      script: "relacionados",
      lista,
    });
  }

  // Solo se inserta como HTML el marcado de las plantillas locales.
  // Los datos de las listas y los factores se escapan al renderizar cada página.
  const base = Handlebars.compile(plantilla("plantillas/base"));
  const menu = Handlebars.compile(plantilla("plantillas/menu"));
  const catalogo = {
    listado: fragmento(plantilla("paginas/hallazgos/listado"), 2),
    detalle: fragmento(plantilla("paginas/hallazgos/detalle"), 2),
    formulario: fragmento(plantilla("paginas/hallazgos/formulario"), 2),
  };

  for (const pagina of paginas) {
    const nombre = pagina.lista ? "top10" : pagina.nombre;
    const cuerpo = Handlebars.compile(plantilla("paginas/" + nombre));
    const datos = {
      ...pagina,
      activa: { [pagina.nombre]: true },
      listas: listas.map(lista => ({ ...lista, actual: lista.clave === pagina.lista?.clave })),
      lista: pagina.lista && { ...pagina.lista, categorias: prepararCategorias(pagina.lista) },
    };
    const contenido = cuerpo(pagina.nombre === "hallazgos" ? catalogo : datos);
    const html = base({
      ...datos,
      menu: fragmento(menu(datos), 4),
      contenido: fragmento(contenido, 4),
    });
    writeFileSync(`dist/${pagina.nombre}.html`, html.replace(/ +$/gm, ""));
  }
}
