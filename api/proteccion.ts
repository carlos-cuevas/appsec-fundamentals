import type { FastifyInstance } from "fastify";

// La aplicación es de uso local y no tiene sesiones. Estas reglas evitan que una
// página abierta en el mismo navegador pueda consultar o modificar el catálogo.

// Solo nombres del propio equipo, con o sin puerto. Rechazar los demás impide que
// un dominio ajeno apunte a 127.0.0.1 y se haga pasar por la aplicación (DNS rebinding).
const anfitrionLocal = /^(127\.0\.0\.1|localhost)(:\d+)?$/i;

const metodosDeLectura = new Set(["GET", "HEAD"]);

const cabeceras = {
  // El sitio solo carga sus propios archivos y no puede mostrarse dentro de otra página.
  "Content-Security-Policy":
    "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

export function protegerAplicacion(api: FastifyInstance) {
  api.addHook("onRequest", async (solicitud, respuesta) => {
    respuesta.headers(cabeceras);

    const anfitrion = solicitud.headers.host ?? "";
    if (!anfitrionLocal.test(anfitrion)) {
      return respuesta.code(403).send({ error: "Abre la aplicación desde 127.0.0.1 o localhost." });
    }

    // El navegador declara en Origin qué página envía una escritura. Las
    // herramientas de terminal no envían la cabecera y siguen funcionando.
    const origen = solicitud.headers.origin;
    const escribe = !metodosDeLectura.has(solicitud.method);
    if (escribe && origen !== undefined && origen !== `http://${anfitrion}`) {
      return respuesta.code(403).send({ error: "La solicitud proviene de otro sitio." });
    }
  });
}
