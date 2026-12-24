# Seguridad de aplicaciones

El sitio reúne los Top 10 de OWASP, la metodología de evaluación web, una calculadora interactiva de riesgo y un catálogo de hallazgos. El catálogo utiliza una API local en TypeScript y PostgreSQL en Docker. Las páginas de referencia y la calculadora también funcionan sin servidor.

[Diagramas de arquitectura](docs/arquitectura.md) · [Instalación, despliegue y recuperación](docs/operacion.md) · [Contrato de la API](#contrato-de-la-api) · [Pruebas](#pruebas-automatizadas) · [Seguridad](#revisar-los-cambios-antes-de-subirlos)

## Abrir el sitio

Para usar el sitio completo, abre [la portada en Docker](http://127.0.0.1:3101/) o [el servidor de desarrollo](http://127.0.0.1:3100/) según el modo de arranque. El menú lateral resalta la página activa y se abre con el botón **Menú** en pantallas pequeñas.

Si solo necesitas el contenido estático, después de compilar abre [index.html](index.html) en el navegador o copia `dist/` a otro equipo. Al abrir los archivos desde el disco, los enlaces de hallazgos apuntan al servidor local del puerto 3100.

## Ejecutar el sitio completo en Docker

Con Docker, BuildKit y Compose disponibles, conserva el archivo `.env` vinculado al volumen de PostgreSQL. En una instalación nueva puedes crearlo con `node scripts/configurar-postgres.ts` usando Node.js 24 o definir `PGPASSWORD` con una contraseña aleatoria en un archivo `.env` privado.

Ejecuta estos comandos en la raíz. La compilación directa con Docker también funciona en rutas con tildes.

```bash
docker build --target inicializar -t seguridad-aplicaciones-inicializar:local .
docker build --target aplicacion -t seguridad-aplicaciones:local .
docker compose --profile sitio up -d --no-build --wait app
```

Abre [el catálogo en Docker](http://127.0.0.1:3101/hallazgos.html). El puerto local se cambia mediante `PUERTO_APP`. El servicio comparte la base de datos con la API de desarrollo. Los cambios realizados en cualquiera de las dos se ven en ambas. La aplicación permite editar sin autenticación, por lo que los puertos se publican solo en la interfaz local.

La etapa `inicializar` espera a PostgreSQL, prepara las tablas y carga las fichas en una base vacía. En arranques posteriores agrega las fichas nuevas del consolidado y conserva las existentes. Termina con código cero al completar la carga. El servidor se inicia después, con usuario sin privilegios y sistema de archivos de solo lectura. Su comprobación de salud consulta las categorías en PostgreSQL. Los archivos de investigación, las pruebas y las herramientas de desarrollo quedan fuera de la imagen del servidor.

La configuración local entrega `PGPASSWORD` al iniciar los contenedores. Quien tenga acceso al motor Docker puede inspeccionar esa variable. Para utilizar un gestor de secretos, monta un archivo de solo lectura accesible por el usuario `node` y sustituye la variable por `PGPASSWORD_FILE` con su ruta en ambos servicios Node. La contraseña se mantiene fuera del contexto de compilación.

Usa `docker compose --profile sitio ps -a` para revisar el estado y `docker compose --profile sitio stop app` para detener solo la aplicación. Para aplicar cambios de código o actualizar la imagen base, vuelve a construir las imágenes y repite el arranque. Revisa periódicamente el digest de la imagen oficial de Node.js fijado en el [Dockerfile](Dockerfile).

### Revisar las imágenes Docker

Con Trivy instalado, ejecuta estos comandos tras compilar. Para renovar los paquetes del sistema, agrega `--no-cache` a las dos compilaciones.

```bash
docker build --check .
trivy image --image-src docker --scanners vuln --pkg-types os,library --severity HIGH,CRITICAL --exit-code 1 seguridad-aplicaciones:local
trivy image --image-src docker --scanners vuln --pkg-types os,library --severity HIGH,CRITICAL --exit-code 1 seguridad-aplicaciones-inicializar:local
```

El [flujo de GitHub Actions](.github/workflows/seguridad.yml) comprueba las dos etapas del Dockerfile por separado con Trivy 0.77.0, fijado por digest. Cada ejecución construye la imagen del cambio propuesto y entrega a Trivy un archivo de solo lectura sin acceso al socket de Docker. El informe de cada etapa aparece en su registro. Los resultados se limitan a las imágenes propias del proyecto. La imagen externa de PostgreSQL queda fuera de esta comprobación.

Para renovar Trivy, comprueba el digest de la versión elegida con `docker buildx imagetools inspect ghcr.io/aquasecurity/trivy:0.77.0`, ajustando la etiqueta. Actualiza juntos la versión y el digest del flujo y prueba ambas etapas. Si Trivy avisa que desconoce la fecha de fin de soporte de una versión de Alpine, consulta el [calendario oficial de Alpine](https://alpinelinux.org/releases/). La ausencia de vulnerabilidades altas o críticas no confirma la vigencia del soporte.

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
- `pnpm db:preparar` lee los cuatro archivos de [datos de OWASP](datos/top10/) y actualiza las categorías por lista, año y código. Conserva los identificadores y las fichas existentes.
- `pnpm db:pilotos` es opcional. Importa las fichas A09 y A10 de Web 2025 solo si la tabla de hallazgos está vacía.
- `pnpm db:importar` carga las 140 fichas de [la investigación consolidada](investigacion/revision-owasp.json) en una sola transacción. Si se cargaron antes los dos pilotos, el catálogo inicial suma 142 fichas. Las copias de revisión por categoría se conservan aparte y no se importan una segunda vez.
- `pnpm api` sirve la carpeta `dist/` y la API en el mismo origen. Abre [Hallazgos](http://127.0.0.1:3100/hallazgos.html). Puedes cambiar el puerto con `PORT`. La API local permite consultar y modificar datos sin sesión, roles ni autorización.

La base `catalogo_owasp` está en `127.0.0.1:55432`, con el usuario `catalogo`. Conserva `.env` junto al volumen de Docker. PostgreSQL solo aplica la contraseña inicial al crear el volumen. No publiques la raíz del repositorio ni compartas `.env`. Para distribuir la parte estática usa `dist/`.

Detén la API con Ctrl+C y PostgreSQL con `docker compose stop postgres`. El volumen conserva los datos. Para reanudar ejecuta `pnpm db:iniciar` y `pnpm api`.

### Revisión de la fase 9

Las cinco fichas de la fase 9 ya forman parte del consolidado. El [archivo de propuestas](investigacion/propuestas-fase-9.json) conserva la cobertura de las 40 categorías antes de la ampliación y los motivos para agregar cada ficha. Las pruebas comprueban que cada una aparezca una sola vez en su categoría. La inicialización de Docker utiliza los pilotos y el consolidado.

### Repetir una importación

Ejecuta `pnpm db:preparar` si vienes de una versión anterior del esquema y después `pnpm db:importar`. La importación identifica cada origen por lista, año, código de categoría y título original. Al repetirla se respetan las ediciones hechas en la aplicación, incluso los cambios de nombre o categoría. Si una ficha manual con el mismo título y categoría difiere del contenido de origen, se interrumpe la carga completa para poder revisar el conflicto.

Conserva las claves y títulos originales del consolidado. Para cambiar el nombre o la categoría de una ficha publicada, usa el formulario. Si modificas la clave de origen en el archivo, el importador puede interpretarla como un alta.

### Fase 10 · Mantenimiento del catálogo

#### Respaldar y restaurar PostgreSQL

Con PostgreSQL activo en Docker, ejecuta `pnpm db:respaldar` desde la raíz del proyecto. El comando usa `pg_dump` del contenedor y comprueba el índice del archivo antes de guardarlo en `respaldos/`. El archivo incluye las tablas, las secuencias y la información de importación. Guarda una copia en un lugar privado fuera del equipo. Conserva también la configuración de conexión por separado.

Para ensayar la recuperación, sustituye la ruta del ejemplo por la que imprimió el respaldo y utiliza un nombre nuevo que empiece por `catalogo_`. Restaura únicamente archivos de confianza.

```bash
pnpm db:restaurar respaldos/archivo.dump catalogo_recuperado
PGDATABASE=catalogo_recuperado pnpm db:exportar
```

La restauración utiliza una transacción y rechaza tanto la base activa como cualquier destino existente. Si falla después de crear la base, el destino puede quedar vacío. Revisa el error antes de reintentar con otro nombre. Compara las fichas recuperadas antes de cambiar la conexión. Para utilizar la copia, define `PGDATABASE=catalogo_recuperado` en `.env` y vuelve a ejecutar `docker compose --profile sitio up -d --no-build --wait app`. Reinicia también la API de desarrollo si está activa. Para volver al catálogo original, retira esa variable y repite el arranque.

#### Actualizar la investigación

En una instalación anterior, respalda la base y ejecuta `pnpm db:preparar` y `pnpm db:importar` **antes** de modificar el consolidado. El importador guarda como referencia las fichas que coinciden íntegramente con el origen. Si encuentra una diferencia sin historial, conserva el contenido local para revisión. El inicializador de Docker ejecuta ambos pasos al arrancar.

1. Actualiza la investigación consolidada y sus archivos por categoría. Ejecuta `pnpm test`.
2. Ejecuta `pnpm db:actualizar` para consultar la vista previa sin escribir en la base. Las dos fichas piloto y las altas manuales están fuera de este proceso.
3. Tras revisar los resultados, ejecuta `pnpm db:actualizar --aplicar`. La comparación se repite dentro de la transacción. Solo se actualizan las fichas que continúan iguales al último contenido importado. Cada cambio incrementa la versión de la ficha.
4. Si han cambiado tanto el origen como la ficha local, se conserva la ficha completa y se muestra el identificador del conflicto. Compara ambas versiones en el editor. Si decides igualar la ficha al origen, repite la aplicación para registrar la coincidencia. Si conservas diferencias, quedan protegidas de las actualizaciones automáticas.
5. Revisa los títulos sin origen registrado antes de ejecutar `pnpm db:importar` para las altas nuevas. La actualización no crea ni elimina fichas.

#### Exportar los datos actuales

En **Hallazgos**, elige **Exportar catálogo completo (JSON)**. La descarga incluye todas las categorías y fichas, incluso con filtros activos. El comando `pnpm db:exportar` guarda los mismos datos en `exportaciones/`. El JSON incluye identificadores, versiones, ejemplos y referencias. Para recuperar el esquema y el historial de importación utiliza el respaldo de PostgreSQL. Git y las imágenes del proyecto excluyen ambas carpetas.

### Consultar, agregar y editar

Desde cualquiera de los cuatro Top 10, elige **Ver hallazgos** en una categoría. El menú **Hallazgos** abre el catálogo completo. Puedes filtrar por categoría y buscar palabras del nombre o la descripción. Copia la dirección del navegador para compartir una consulta o una ficha en el mismo entorno.

1. Selecciona **Agregar hallazgo** o abre una ficha y elige **Editar hallazgo**. Al agregar desde una categoría, el formulario la selecciona automáticamente.
2. Escribe las recomendaciones y las URL generales, una por línea. Completa las cuatro pestañas de ejemplos, cada una con su código o pseudocódigo y sus propias URL.
3. Guarda la ficha. Si algún campo requiere corrección, el formulario muestra el primer error y marca los lenguajes pendientes. Si otra persona guardó antes, abre la versión actual en otra pestaña para comparar y trasladar tus cambios. El borrador permanece en la pestaña original mientras no la cierres ni la recargues.

### Contrato de la API

| Método y ruta | Resultado |
|---|---|
| `GET /api/categorias` | Categorías con identificador, lista, edición, fuente, posición, código, nombre y descripción. |
| `GET /api/catalogo.json` | Descarga del catálogo completo agrupado por categoría. |
| `GET /api/hallazgos` | Resúmenes ordenados por nombre. Acepta el filtro opcional `?categoriaId=9`. |
| `GET /api/hallazgos/:id` | Ficha completa con su identificador y versión. |
| `POST /api/hallazgos` | Crea la ficha y devuelve el estado 201, la ficha con versión 1 y su ubicación. |
| `PUT /api/hallazgos/:id` | Reemplaza la ficha completa e incrementa su versión. |

Envía JSON con `Content-Type: application/json`. Los archivos [A09](api/pilotos/a09.json) y [A10](api/pilotos/a10.json) contienen ejemplos completos. Para el alta agrega a la raíz del objeto el campo numérico `categoriaId` obtenido de la consulta de categorías. Para editar toma la ficha actual, quita `id` del cuerpo, usa ese identificador en la ruta y conserva `version`.

Cada ficha pertenece a una categoría. El nombre, la descripción, el impacto técnico y la lista de recomendaciones deben ser genéricos. Cuando dos hallazgos se relacionen, diferencia su causa y la medida recomendada. Esta distinción requiere revisión editorial.

El objeto `ejemplos` exige las claves `Java`, `C#`, `PHP` y `TypeScript`. Cada ejemplo tiene `tipo` (`codigo` o `pseudocodigo`), `contenido`, `contexto` opcional y sus propias `referencias`. Las referencias generales van en la raíz. Cada lista de referencias debe contener al menos una URL HTTP o HTTPS en texto plano, sin formato Markdown.

La validación devuelve 400 para campos incorrectos, 422 para una categoría inexistente y 404 para un hallazgo inexistente. Una versión desactualizada devuelve 409 y requiere consultar la ficha actual. Un nombre duplicado devuelve 409 con `campos: ["nombre"]`. La comparación es global e ignora mayúsculas, acentos en vocales, diéresis de la u y espacios repetidos. Conserva la ñ y la puntuación. El formulario mantiene el borrador y marca el nombre en conflicto. La ficha, los ejemplos y las referencias se guardan en una única transacción.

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

La portada también redirige los enlaces antiguos `#owasp-top-10`, `#metodologia-pruebas-web` y `#calculadora-riesgo`.

## Contenido

### Top 10 de OWASP

Cada página muestra la edición, la fuente oficial y las diez categorías en una lista. El identificador de cada categoría funciona como enlace directo a su descripción.

| Lista | Edición |
|---|---|
| [Aplicaciones web](datos/top10/web.json) | 2025 |
| [API](datos/top10/api.json) | 2023 |
| [Aplicaciones móviles](datos/top10/moviles.json) | 2024 |
| [Aplicaciones con LLM](datos/top10/llm.json) | 2026 |

### Metodología de evaluación web

Reconocimiento, Mapeo, Descubrimiento y Explotación se presentan en cuatro tarjetas. Cada una incluye una descripción de la fase y enlaces a la documentación de sus herramientas. [Metodología](src/paginas/metodologia.html)

### Calculadora de riesgo OWASP

Completa los ocho factores de probabilidad y los cuatro de al menos un bloque de impacto. Usa el bloque de negocio cuando tengas información fiable para sus cuatro factores. Si esa información falta, completa el bloque técnico. Selecciona **Calcular severidad** para ver los promedios, el impacto utilizado y la celda correspondiente en la matriz. [Calculadora](src/paginas/calculadora.html)

## Copia de referencia

Si tienes el directorio local `referencia-v2/`, abre `referencia-v2/index.html` en el navegador para consultar la v2 anterior al rediseño de los Top 10. La copia tiene sus propias páginas, estilos y scripts.

## Organización del proyecto

| Archivo | Responsabilidad |
|---|---|
| [src/plantillas/](src/plantillas/) | Estructura HTML y menú compartidos por las ocho páginas. |
| [src/paginas/](src/paginas/) | Portada, metodología, calculadora, catálogo y plantilla común de las cuatro listas Top 10. |
| [src/paginas/hallazgos/](src/paginas/hallazgos/) | HTML del listado, la ficha de detalle y el formulario de alta y edición. |
| [src/estilos/](src/estilos/) | Estilos generales y específicos del catálogo. |
| [datos/top10/](datos/top10/) | Contenido de las cuatro listas. La compilación y PostgreSQL leen la misma fuente. |
| [datos/factores.json](datos/factores.json) | Grupos, factores, opciones y puntuaciones de la calculadora. |
| [src/navegacion.ts](src/navegacion.ts) | Menú en pantallas pequeñas y redirección de enlaces anteriores de la portada. |
| [src/calculadora/riesgo.ts](src/calculadora/riesgo.ts) | Promedios, niveles y elección del impacto que se aplica. |
| [src/calculadora/calculadora.ts](src/calculadora/calculadora.ts) | Lectura del formulario, presentación del resultado y resaltado de la matriz. |
| [src/catalogo/hallazgos.ts](src/catalogo/hallazgos.ts) | Listado, filtros, enlaces directos y presentación de la ficha. |
| [src/catalogo/formulario.ts](src/catalogo/formulario.ts) | Alta, edición, mensajes de validación y conflictos de versión. |
| [api/contrato.ts](api/contrato.ts) | Tipos y validación compartidos por la interfaz y la API. |
| [api/esquema.sql](api/esquema.sql) | Tablas, restricciones, índices y vista de fichas completas. |
| [api/aplicacion.ts](api/aplicacion.ts) | Rutas HTTP, errores del catálogo y publicación del sitio compilado. |
| [api/investigacion.ts](api/investigacion.ts) | Importación, comparación y actualización de la investigación. |
| [api/exportar.ts](api/exportar.ts) y [scripts/respaldo.ts](scripts/respaldo.ts) | Exportación JSON y recuperación de PostgreSQL. |
| [Dockerfile](Dockerfile) y [compose.yaml](compose.yaml) | Construcción de imágenes, servicios locales y volumen de datos. |
| [scripts/paginas.ts](scripts/paginas.ts) | Composición de las páginas a partir de datos y plantillas locales. |
| [scripts/compilar.ts](scripts/compilar.ts) | Generación del sitio distribuible en `dist/`. |
| [tsconfig.json](tsconfig.json) y [tsconfig.sitio.json](tsconfig.sitio.json) | Configuración para Node.js y el navegador. |
| [.github/workflows/seguridad.yml](.github/workflows/seguridad.yml) | Compilación, pruebas y análisis de seguridad en GitHub Actions. |
| [scripts/evaluar.ts](scripts/evaluar.ts) | Ejecución de Gitleaks y Semgrep en local y en GitHub. |
| [scripts/validar-semgrep.ts](scripts/validar-semgrep.ts) | Comprobación de cobertura y bloqueo según la severidad. |

## Pruebas automatizadas

`pnpm test` compara el consolidado con los 40 archivos de categoría y revisa si se repiten títulos, descripciones, impactos o listas de recomendaciones entre las fichas y los pilotos. También verifica la ubicación de CORS (CWE-942, A02:2025) y la asignación masiva (CWE-915, A08:2025). La revisión de diferencias de enfoque entre hallazgos relacionados requiere comparar las causas y las medidas preventivas.

Con PostgreSQL en ejecución, `pnpm test:api` utiliza esquemas temporales aislados. Comprueba la importación completa, la conservación de cambios editoriales al repetirla, los pilotos, la validación, el alta y la edición, el conflicto de versiones y la reversión ante un fallo durante la escritura de referencias. No requiere iniciar el servidor HTTP.

Las seis pruebas unitarias de la calculadora cubren los promedios, los límites y la elección de impacto. Playwright ejecuta los cuatro casos de integración en Chromium con tamaños de escritorio y móvil sobre `dist/`. También comprueba las nueve combinaciones de la matriz, el menú móvil con teclado, las 40 anclas de categorías, la navegación desde el disco y las redirecciones. Las pruebas del validador de Semgrep incluyen un informe que omite un archivo TypeScript.

Para la primera ejecución instala Chromium con `pnpm exec playwright install --only-shell chromium`. Playwright inicia un servidor temporal con Python 3 en `127.0.0.1:4173` que solo publica `dist/`.

```bash
pnpm build
pnpm test
pnpm test:api
pnpm test:integracion
pnpm test:catalogo
```

La prueba `pnpm test:catalogo` requiere PostgreSQL activo y el sitio compilado. Inicia un servidor en un puerto local disponible y usa Chromium con un esquema temporal aislado. Comprueba los enlaces de las 40 categorías, la búsqueda, el alta y edición desde móvil, la presentación de código como texto y la conservación del formulario ante errores de red o conflictos.

## Ejecutar las pruebas de la calculadora

Para comprobar los promedios, los umbrales y la elección del impacto, ejecuta las pruebas unitarias desde la raíz con Node.js.

```bash
node --test pruebas/calculadora.unitarias.test.ts
```

Para la prueba de integración, inicia un servidor estático local desde la raíz con Python 3.

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Abre [la página de integración](http://127.0.0.1:8000/pruebas/calculadora.integracion.html) en el navegador. Carga la calculadora real y muestra el resultado de los casos de validación y resaltado de la matriz.

## Revisar los cambios antes de subirlos

Después de crear el commit, ejecuta la revisión local antes de subir los cambios.

```bash
pnpm seguridad
```

La revisión requiere Node.js y Git. Usa Gitleaks y Semgrep si están instalados. En su ausencia, ejecuta las imágenes fijadas con Docker. El comando anterior `bash .github/security/evaluar.sh` también ejecuta la revisión. Para ejecutar un solo analizador usa `pnpm seguridad secretos` o `pnpm seguridad codigo`.

GitHub Actions ejecuta **Validaciones de seguridad**, **Compilación y pruebas** y los dos análisis de **Trivy** en cada push, pull request y ejecución manual del flujo. El flujo tiene permisos de lectura sobre el contenido del repositorio. No publica imágenes ni despliega servicios.

- **Gitleaks** revisa el historial de Git con sus reglas incorporadas.
- **Semgrep** revisa HTML, JavaScript y TypeScript (`.ts` y `.tsx`). Incluye archivos versionados y archivos locales nuevos que Git no ignora. Si falta alguna ruta prevista en el informe, la revisión falla.
- **Trivy** analiza los paquetes del sistema y las dependencias de la aplicación en las etapas `aplicacion` e `inicializar`. Un fallo en una etapa permite que la otra termine. Para reproducir esta comprobación localmente, sigue los [pasos de revisión de imágenes](#revisar-las-imágenes-docker) además de ejecutar `pnpm seguridad`.

La revisión falla cuando Gitleaks detecta una posible credencial, Semgrep o Trivy reportan un hallazgo alto o crítico, o una herramienta devuelve un error. Semgrep también registra los hallazgos medios y bajos. Trivy filtra por `HIGH,CRITICAL` e incluye las vulnerabilidades sin corrección disponible.
