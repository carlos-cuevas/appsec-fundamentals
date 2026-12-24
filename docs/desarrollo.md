# Desarrollo en TypeScript

[Portada](../README.md) · [Arquitectura](arquitectura.md) · [Pruebas](pruebas.md)

## Preparar el entorno de TypeScript

Usa Node.js 24 y pnpm 11.25.0. Si necesitas instalar pnpm, ejecuta `npm install --global pnpm@11.25.0`. Desde la raíz del proyecto ejecuta lo siguiente.

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
```

Edita las fuentes de `src/` o los archivos de `datos/` y ejecuta `pnpm build`. El comando comprueba los tipos en modo estricto, genera las páginas con Handlebars y empaqueta los módulos con esbuild. Todo el sitio se genera en `dist/`. Los cambios manuales en esa carpeta se pierden al compilar. El archivo `index.html` de la raíz abre la portada compilada y conserva las anclas. Usa `pnpm typecheck` para comprobar los tipos sin generar archivos.

## Iniciar el catálogo de hallazgos

Con las dependencias instaladas y Docker Compose disponible, ejecuta desde la raíz del proyecto los siguientes comandos.

```bash
pnpm db:iniciar
pnpm db:pilotos
pnpm db:importar
pnpm api
```

- `pnpm db:iniciar` genera una contraseña aleatoria en `.env` si el archivo no existe, inicia PostgreSQL 17 en Docker, espera a que esté listo y prepara el catálogo. Si ya tienes un archivo `.env`, define `PGPASSWORD` en él. Puedes cambiar `PGPORT` antes de iniciar el contenedor.
- `pnpm db:preparar` lee los cuatro archivos de [datos de OWASP](../datos/top10/) y actualiza las categorías por lista, año y código. Conserva los identificadores y las fichas existentes.
- `pnpm db:pilotos` es opcional. Importa las fichas A09 y A10 de Web 2025 solo si la tabla de hallazgos está vacía.
- `pnpm db:importar` carga las 140 fichas de [la investigación consolidada](../investigacion/revision-owasp.json) en una sola transacción. Si se cargaron antes los dos pilotos, el catálogo inicial suma 142 fichas. Las copias de revisión por categoría se conservan aparte y no se importan una segunda vez.
- `pnpm api` sirve la carpeta `dist/` y la API en el mismo origen. Abre [Hallazgos](http://127.0.0.1:3100/hallazgos.html). Puedes cambiar el puerto con `PORT`. La API local permite consultar y modificar datos sin sesión, roles ni autorización.

La base `catalogo_owasp` está en `127.0.0.1:55432`, con el usuario `catalogo`. Conserva `.env` junto al volumen de Docker. PostgreSQL solo aplica la contraseña inicial al crear el volumen. No publiques la raíz del repositorio ni compartas `.env`. Para distribuir la parte estática usa `dist/`.

Detén la API con Ctrl+C y PostgreSQL con `docker compose stop postgres`. El volumen conserva los datos. Para reanudar ejecuta `pnpm db:iniciar` y `pnpm api`.

## Rutas del sitio

| Página | Ruta y anclas |
|---|---|
| Portada | `index.html` y `#top-10` |
| Web | `top10-web.html` con `#a01` a `#a10` |
| API | `top10-api.html` con `#api1` a `#api10` |
| Móviles | `top10-moviles.html` con `#m1` a `#m10` |
| LLM | `top10-llm.html` con `#llm01` a `#llm10` |
| Metodología | `metodologia.html#metodologia-pruebas-web` |
| Calculadora | `calculadora.html#calculadora-riesgo` |
| Hallazgos | `hallazgos.html`, `?id=1`, `?nuevo` o `?id=1&editar` |

Para abrir un desplegable de hallazgos desde un enlace, usa el prefijo `rel-` en el ancla de la categoría, como `top10-web.html#rel-a09`. La navegación contextual se describe en la [guía de uso](uso.md).

La portada también redirige los enlaces antiguos `#owasp-top-10`, `#metodologia-pruebas-web` y `#calculadora-riesgo`.

## Copia de referencia

Si tienes el directorio local `referencia-v2/`, abre `referencia-v2/index.html` en el navegador para consultar la v2 anterior al rediseño de los Top 10. La copia tiene sus propias páginas, estilos y scripts.

## Organización del proyecto

| Archivo | Responsabilidad |
|---|---|
| [src/plantillas/](../src/plantillas/) | Estructura HTML y menú compartidos por las ocho páginas. |
| [src/paginas/](../src/paginas/) | Portada, metodología, calculadora, catálogo y plantilla común de las cuatro listas Top 10. |
| [src/paginas/hallazgos/](../src/paginas/hallazgos/) | HTML del listado, la ficha de detalle y el formulario de alta y edición. |
| [src/estilos/](../src/estilos/) | Estilos generales y específicos del catálogo. |
| [datos/top10/](../datos/top10/) | Contenido de las cuatro listas. La compilación y PostgreSQL leen la misma fuente. |
| [datos/factores.json](../datos/factores.json) | Grupos, factores, opciones y puntuaciones de la calculadora. |
| [src/navegacion.ts](../src/navegacion.ts) | Menú en pantallas pequeñas y redirección de enlaces anteriores de la portada. |
| [src/calculadora/riesgo.ts](../src/calculadora/riesgo.ts) | Promedios, niveles y elección del impacto que se aplica. |
| [src/calculadora/calculadora.ts](../src/calculadora/calculadora.ts) | Lectura del formulario, presentación del resultado y resaltado de la matriz. |
| [src/catalogo/hallazgos.ts](../src/catalogo/hallazgos.ts) | Listado, filtros, enlaces directos y presentación de la ficha. |
| [src/catalogo/relacionados.ts](../src/catalogo/relacionados.ts) y [src/catalogo/recorrido.ts](../src/catalogo/recorrido.ts) | Hallazgos por categoría, ruta de navegación, regreso, posición y foco. |
| [src/catalogo/formulario.ts](../src/catalogo/formulario.ts) | Alta, edición, mensajes de validación y conflictos de versión. |
| [api/contrato.ts](../api/contrato.ts) | Tipos y validación compartidos por la interfaz y la API. |
| [api/esquema.sql](../api/esquema.sql) | Tablas, restricciones, índices y vista de fichas completas. |
| [api/aplicacion.ts](../api/aplicacion.ts) | Rutas HTTP, errores del catálogo y publicación del sitio compilado. |
| [api/investigacion.ts](../api/investigacion.ts) | Importación, comparación y actualización de la investigación. |
| [api/exportar.ts](../api/exportar.ts) y [scripts/respaldo.ts](../scripts/respaldo.ts) | Exportación JSON y recuperación de PostgreSQL. |
| [Dockerfile](../Dockerfile) y [compose.yaml](../compose.yaml) | Construcción de imágenes, servicios locales y volumen de datos. |
| [scripts/paginas.ts](../scripts/paginas.ts) | Composición de las páginas a partir de datos y plantillas locales. |
| [scripts/compilar.ts](../scripts/compilar.ts) | Generación del sitio distribuible en `dist/`. |
| [tsconfig.json](../tsconfig.json) y [tsconfig.sitio.json](../tsconfig.sitio.json) | Configuración para Node.js y el navegador. |
| [.github/workflows/seguridad.yml](../.github/workflows/seguridad.yml) | Compilación, pruebas y análisis de seguridad en GitHub Actions. |
| [scripts/evaluar.ts](../scripts/evaluar.ts) | Ejecución de Gitleaks y Semgrep en local y en GitHub. |
| [scripts/validar-semgrep.ts](../scripts/validar-semgrep.ts) | Comprobación de cobertura y bloqueo según la severidad. |
