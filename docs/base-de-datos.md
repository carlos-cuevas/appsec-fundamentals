# Base de datos del catálogo

[Portada](../README.md) · [Modelo relacional](arquitectura.md#3-modelo-relacional) · [Mantenimiento](mantenimiento.md)

## Datos y esquema

El [esquema de PostgreSQL](../api/esquema.sql) conserva las listas, categorías, fichas, ejemplos, referencias y claves de origen de importación. El [consolidado de investigación](../investigacion/revision-owasp.json) y las [dos fichas piloto](../api/pilotos/) permiten poblar una instalación nueva. La vista `ficha` reúne el contenido que consulta la API.

## Ampliación de la investigación

Las cinco fichas de la fase 9 ya forman parte del consolidado. El [archivo de propuestas](../investigacion/propuestas-fase-9.json) conserva la cobertura de las 40 categorías antes de la ampliación y los motivos para agregar cada ficha. Las pruebas comprueban que cada una aparezca una sola vez en su categoría. La inicialización de Docker utiliza los pilotos y el consolidado.

## Repetir una importación

Ejecuta `pnpm db:preparar` si vienes de una versión anterior del esquema y después `pnpm db:importar`. La importación identifica cada origen por lista, año, código de categoría y título original. Al repetirla se respetan las ediciones hechas en la aplicación, incluso los cambios de nombre o categoría. Si una ficha manual con el mismo título y categoría difiere del contenido de origen, se interrumpe la carga completa para poder revisar el conflicto.

Conserva las claves y títulos originales del consolidado. Para cambiar el nombre o la categoría de una ficha publicada, usa el formulario. Si modificas la clave de origen en el archivo, el importador puede interpretarla como un alta.
