# API del catálogo

[Portada](../README.md) · [Desarrollo](desarrollo.md) · [Base de datos](base-de-datos.md)

La API sirve JSON y comparte el origen con el sitio. La dirección predeterminada en Docker es `http://127.0.0.1:3101`.

## Rutas y respuestas

| Método y ruta | Resultado |
|---|---|
| `GET /api/categorias` | Categorías con identificador, lista, edición, fuente, posición, código, nombre y descripción. |
| `GET /api/catalogo.json` | Descarga del catálogo completo agrupado por categoría. |
| `GET /api/hallazgos` | Resúmenes ordenados por nombre. Acepta el filtro opcional `?categoriaId=9`. |
| `GET /api/hallazgos/:id` | Ficha completa con su identificador y versión. |
| `POST /api/hallazgos` | Crea la ficha y devuelve el estado 201, la ficha con versión 1 y su ubicación. |
| `PUT /api/hallazgos/:id` | Reemplaza la ficha completa e incrementa su versión. |

Envía JSON con `Content-Type: application/json`. Los archivos [A09](../api/pilotos/a09.json) y [A10](../api/pilotos/a10.json) contienen ejemplos completos. Para el alta agrega a la raíz del objeto el campo numérico `categoriaId` obtenido de la consulta de categorías. Para editar toma la ficha actual, quita `id` del cuerpo, usa ese identificador en la ruta y conserva `version`.

Cada ficha pertenece a una categoría. El nombre, la descripción, el impacto técnico y la lista de recomendaciones deben ser genéricos. Cuando dos hallazgos se relacionen, diferencia su causa y la medida recomendada. Esta distinción requiere revisión editorial.

El objeto `ejemplos` admite las claves `Java`, `C#`, `PHP` y `TypeScript`, con al menos una. Cada ejemplo tiene `tipo` (`codigo` o `pseudocodigo`), `contenido`, `contexto` opcional y sus propias `referencias`. Las referencias generales van en la raíz. Cada lista de referencias debe contener al menos una URL HTTP o HTTPS en texto plano, sin formato Markdown.

El nombre admite 200 caracteres. La descripción, el impacto técnico, el contexto y cada recomendación admiten 5000. El código de cada ejemplo admite 20 000 y cada URL 2048. Cada lista admite 50 elementos.

Cada ficha admite además `cwe` (números), `etiquetas`, `estandares` (referencias ASVS o WSTG), `severidad` (`""`, `baja`, `media`, `alta` o `critica`) y `estado` (`borrador`, `publicada` o `archivada`). Son opcionales. Como `PUT` reemplaza la ficha, omitirlos en una edición restablece sus valores iniciales. Si `cwe` queda vacío, se toma de las referencias a `cwe.mitre.org`.

También admite `deteccion`, `ejemploVulnerable`, `verificacion` y `categoriasSecundarias` (identificadores de categoría). `ejemplos` exige al menos un lenguaje.

La API solo responde a solicitudes dirigidas a `127.0.0.1` o `localhost`. Las escrituras que declaren una cabecera `Origin` distinta de la propia dirección reciben 403. Los comandos de terminal, que no envían `Origin`, siguen funcionando.

La validación devuelve 400 para campos incorrectos, 422 para una categoría inexistente y 404 para un hallazgo inexistente. Una versión desactualizada devuelve 409 y requiere consultar la ficha actual. Un nombre duplicado devuelve 409 con `campos: ["nombre"]`. La comparación es global e ignora mayúsculas, acentos en vocales, diéresis de la u y espacios repetidos. Conserva la ñ y la puntuación. El formulario mantiene el borrador y marca el nombre en conflicto. La ficha, los ejemplos y las referencias se guardan en una única transacción.
