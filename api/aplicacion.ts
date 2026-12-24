import Fastify from "fastify";
import archivosEstaticos from "@fastify/static";
import { join } from "node:path";
import { DatabaseError, type Pool } from "pg";
import { ZodError } from "zod";
import { listarCategorias } from "./categorias.ts";
import { exportarCatalogo } from "./exportar.ts";
import { edicionFicha, filtroHallazgos, nuevaFicha, rutaHallazgo } from "./contrato.ts";
import {
  CategoriaInvalida, HallazgoInexistente, VersionDesactualizada,
  crearFicha, editarFicha, listarHallazgos, obtenerFicha,
} from "./hallazgos.ts";
import { protegerAplicacion } from "./proteccion.ts";

export function crearAplicacion(base: Pool, registrar = false) {
  const api = Fastify({ logger: registrar });
  protegerAplicacion(api);
  // Solo se publica el sitio compilado. La configuración y el código del servidor quedan fuera.
  api.register(archivosEstaticos, { root: join(import.meta.dirname, "../dist") });

  api.setErrorHandler((error, solicitud, respuesta) => {
    if (error instanceof ZodError) {
      const campos = error.issues.map(problema => problema.path.join(".") || "solicitud");
      return respuesta.code(400).send({ error: "Revisa los campos indicados.", campos });
    }
    if (error instanceof CategoriaInvalida) {
      return respuesta.code(422).send({ error: "La categoría no existe." });
    }
    if (error instanceof HallazgoInexistente) {
      return respuesta.code(404).send({ error: "El hallazgo no existe." });
    }
    if (error instanceof DatabaseError && error.code === "23505" && error.constraint === "hallazgo_nombre_unico") {
      return respuesta.code(409).send({
        error: "Ya existe un hallazgo con ese nombre. Revisa el título antes de guardar.",
        campos: ["nombre"],
      });
    }
    if (error instanceof VersionDesactualizada) {
      return respuesta.code(409).send({ error: "La ficha cambió. Consulta la versión actual antes de editar." });
    }
    if (error instanceof Error && "statusCode" in error && typeof error.statusCode === "number"
        && error.statusCode >= 400 && error.statusCode < 500) {
      return respuesta.code(error.statusCode).send({ error: "Solicitud no válida." });
    }
    solicitud.log.error(error);
    return respuesta.code(500).send({ error: "No se pudo completar la operación." });
  });

  api.get("/api/categorias", () => listarCategorias(base));

  api.get("/api/catalogo.json", async (_solicitud, respuesta) => {
    const catalogo = await exportarCatalogo(base);
    return respuesta.header("Cache-Control", "no-store")
      .header("Content-Disposition", 'attachment; filename="catalogo-owasp.json"')
      .send(catalogo);
  });

  api.get("/api/hallazgos", solicitud => {
    const filtro = filtroHallazgos.parse(solicitud.query);
    return listarHallazgos(base, filtro.categoriaId);
  });

  api.get("/api/hallazgos/:id", solicitud => {
    const { id } = rutaHallazgo.parse(solicitud.params);
    return obtenerFicha(base, id);
  });

  api.post("/api/hallazgos", async (solicitud, respuesta) => {
    const ficha = await crearFicha(base, nuevaFicha.parse(solicitud.body));
    return respuesta.code(201).header("Location", `/api/hallazgos/${ficha.id}`).send(ficha);
  });

  api.put("/api/hallazgos/:id", solicitud => {
    const { id } = rutaHallazgo.parse(solicitud.params);
    return editarFicha(base, id, edicionFicha.parse(solicitud.body));
  });

  return api;
}
