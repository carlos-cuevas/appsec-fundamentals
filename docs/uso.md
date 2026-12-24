# Guía de uso

[Portada](../README.md) · [Instalación y operación](operacion.md) · [Exportar el catálogo](mantenimiento.md#exportar-los-datos-actuales)

## Consultar, agregar y editar

Desde cualquiera de los cuatro Top 10, abre **Hallazgos relacionados** en la categoría y selecciona una ficha. El enlace de regreso vuelve a la categoría y recupera el desplegable y la posición de lectura en la misma pestaña. Para filtrar y buscar, elige **Abrir catálogo de la categoría** o entra por **Hallazgos** en el menú. Al volver de una ficha se recuperan la consulta y el filtro. Las migas de pan permiten saltar a una sección anterior del recorrido.

El buscador revisa el nombre, la descripción, el impacto, las recomendaciones, la categoría, los ejemplos y el número de CWE. Escribe una o varias palabras en cualquier orden. Cada una debe coincidir con el inicio de una palabra de la ficha.

El listado filtra por categoría, estado y severidad orientativa. Las fichas archivadas quedan ocultas hasta que las pides. Las fichas no se borran. En los Top 10 solo aparecen las publicadas.

En una ficha, las referencias se abren en otra pestaña. Usa **Copiar como Markdown** o **Descargar .md** para llevar la ficha a un reporte o un ticket. Si sales del formulario con cambios sin guardar, el navegador pide confirmación.

La portada también tiene un buscador. El listado muestra 25 fichas por página y permite ordenar por nombre, categoría o severidad.

Cada ficha puede describir cómo identificar la vulnerabilidad, un ejemplo vulnerable y cómo verificar la corrección, además de categorías secundarias. **Evaluar riesgo** abre la calculadora con el nombre de la ficha como escenario; el resultado se puede copiar y no se guarda en el catálogo. La ficha recuerda el lenguaje que elegiste.

Copia la dirección del navegador para compartir una consulta o una ficha con alguien que use el mismo entorno.

1. Selecciona **Agregar hallazgo** o abre una ficha y elige **Editar hallazgo**. Al agregar desde una categoría, el formulario la selecciona automáticamente.
2. Escribe las recomendaciones y las URL generales, una por línea. Completa al menos una pestaña de ejemplo, con su código o pseudocódigo y sus propias URL. Lo que escribas se guarda como borrador en el navegador y puedes recuperarlo al volver.
3. Guarda la ficha. Si algún campo requiere corrección, el formulario muestra el primer error y marca los lenguajes pendientes. Si otra persona guardó antes, abre la versión actual en otra pestaña para comparar y trasladar tus cambios. El borrador permanece en la pestaña original mientras no la cierres ni la recargues.

## Contenido

### Top 10 de OWASP

Cada página muestra la edición, la fuente oficial y las diez categorías en una lista. El identificador de cada categoría funciona como enlace directo a su descripción.

| Lista | Edición |
|---|---|
| [Aplicaciones web](../datos/top10/web.json) | 2025 |
| [API](../datos/top10/api.json) | 2023 |
| [Aplicaciones móviles](../datos/top10/moviles.json) | 2024 |
| [Aplicaciones con LLM](../datos/top10/llm.json) | 2026 |

### Metodología de evaluación web

Reconocimiento, Mapeo, Descubrimiento y Explotación se presentan en cuatro tarjetas. Cada una incluye una descripción de la fase y enlaces a la documentación de sus herramientas. [Metodología](../src/paginas/metodologia.html)

### Calculadora de riesgo OWASP

Completa los ocho factores de probabilidad y los cuatro de al menos un bloque de impacto. Usa el bloque de negocio cuando tengas información fiable para sus cuatro factores. Si esa información falta, completa el bloque técnico. Selecciona **Calcular severidad** para ver los promedios, el impacto utilizado y la celda correspondiente en la matriz. [Calculadora](../src/paginas/calculadora.html)
