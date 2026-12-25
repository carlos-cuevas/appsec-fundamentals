# AppSec Fundamentals

[![Estado del flujo Seguridad en develop](https://github.com/carlos-cuevas/appsec-fundamentals/actions/workflows/seguridad.yml/badge.svg?branch=develop)](https://github.com/carlos-cuevas/appsec-fundamentals/actions/workflows/seguridad.yml)

Una aplicación de capacitación en seguridad para equipos de AppSec. Explora los riesgos de OWASP, consulta cómo prevenirlos con ejemplos de programación segura y estima la severidad de un escenario con una calculadora interactiva.

**142 hallazgos** · **40 categorías** · **568 ejemplos** en Java, C#, PHP y TypeScript.

[Instalación rápida](#instalación-rápida) · [Vista de la aplicación](#vista-de-la-aplicación) · [Documentación](#documentación)

![Portada de AppSec Fundamentals con las cuatro listas OWASP y el menú de herramientas](docs/imagenes/inicio.png)

## Instalación rápida

Necesitas **Git** y **Docker** con Compose y BuildKit. En Windows, usa Git Bash con Docker en modo de contenedores Linux.

```bash
git clone --branch develop https://github.com/carlos-cuevas/appsec-fundamentals.git
cd appsec-fundamentals
sh scripts/instalar.sh
```

El instalador prepara la configuración y carga los 142 hallazgos en el primer arranque. Cuando termine, [abre la aplicación en localhost:3101](http://127.0.0.1:3101/).

## Qué puedes hacer

- **Explorar los Top 10 de OWASP.** Recorre Web 2025, API 2023, Móviles 2024 y LLM 2026. Abre las fichas desde la categoría y vuelve al mismo punto para continuar leyendo.
- **Consultar y ampliar el catálogo.** Busca por nombre o descripción, filtra por categoría y revisa el impacto, las recomendaciones y los ejemplos de cada ficha. Agrega hallazgos propios y descarga el catálogo en JSON.
- **Evaluar riesgos.** Consulta la metodología de evaluación web y usa la calculadora para combinar probabilidad e impacto. El resultado se resalta en la matriz de severidad.

## Vista de la aplicación

<details>
<summary>Hallazgos relacionados dentro de una categoría</summary>

![Categoría A09 de OWASP Web con cinco hallazgos relacionados desplegados](docs/imagenes/categoria.png)

</details>

<details>
<summary>Ficha con recomendaciones y regreso a la categoría</summary>

![Ficha de registro incompleto de eventos con migas de pan, enlace de regreso y recomendaciones](docs/imagenes/hallazgo.png)

</details>

<details>
<summary>Calculadora de riesgo con el resultado en la matriz</summary>

![Calculadora OWASP con impacto técnico alto, probabilidad media y severidad alta resaltada](docs/imagenes/calculadora.png)

</details>

## Documentación

| Guía | Contenido |
|---|---|
| [Uso de la aplicación](docs/uso.md) | Navegación, búsqueda, edición y calculadora. |
| [Manual de instalación](docs/instalacion.md) | Requisitos, instalación, configuración y actualización. |
| [Operación y mantenimiento](docs/operacion.md) | Uso diario, despliegue de cambios y diagnóstico. |
| [Arquitectura](docs/arquitectura.md) · [Desarrollo](docs/desarrollo.md) | Diagramas, estructura, compilación y entorno local. |
| [API](docs/api.md) · [Base de datos](docs/base-de-datos.md) | Rutas, contrato de las fichas e importación de la investigación. |
| [Mantenimiento](docs/mantenimiento.md) | Respaldos, restauración, actualización de fichas y exportación. |
| [Seguridad](docs/seguridad.md) · [Pruebas](docs/pruebas.md) | Alcance del despliegue local, análisis y validaciones. |

## Licencia

Se distribuye bajo la [licencia MIT](LICENSE).
