# Instalación, despliegue y mantenimiento

[Guía del proyecto](../README.md) · [Diagramas de arquitectura](arquitectura.md) · [Flujo de seguridad](../.github/workflows/seguridad.yml)

El despliegue previsto es local. La API permite agregar y editar fichas sin sesión. Mantén los puertos en `127.0.0.1` y evita exponerlos mediante proxies o túneles públicos. Los ejemplos de terminal usan Bash desde la raíz del proyecto.

## Elegir el modo de ejecución

| Necesidad | Requisitos | Dirección predeterminada |
|---|---|---|
| Usar el catálogo completo | Docker con BuildKit y Compose, más un archivo `.env` privado | [Aplicación en Docker](http://127.0.0.1:3101/) |
| Modificar el sitio y la API | Node.js 24, pnpm 11.25.0 y PostgreSQL con Compose | [Servidor de desarrollo](http://127.0.0.1:3100/) |
| Consultar el material estático | Navegador y carpeta `dist/` compilada | Abrir `dist/index.html` |

Para preparar el [entorno de TypeScript](../README.md#preparar-el-entorno-de-typescript) y ejecutar [la API en desarrollo](../README.md#iniciar-el-catálogo-de-hallazgos), sigue los pasos del README. El desarrollo y Docker comparten los datos por defecto. Para trabajar sobre una copia, restaura un respaldo en otra base y selecciona esa base con `PGDATABASE`.

## Primera instalación en Docker

Comprueba que `docker version`, `docker buildx version` y `docker compose version` funcionen. La primera construcción necesita acceso a los registros de imágenes y paquetes.

1. Con Node.js 24, ejecuta `node scripts/configurar-postgres.ts`. El comando genera una contraseña y conserva cualquier `.env` existente. Si solo tienes Docker, crea un archivo `.env` privado con `PGPASSWORD` y una contraseña aleatoria. No lo compartas ni lo agregues a Git.
2. Valida la configuración sin imprimir las credenciales y construye las dos imágenes.

```bash
docker compose --profile sitio config --quiet
docker build --target inicializar -t seguridad-aplicaciones-inicializar:local .
docker build --target aplicacion -t seguridad-aplicaciones:local .
docker compose --profile sitio up -d --no-build --wait app
```

3. Revisa el arranque y abre [Hallazgos](http://127.0.0.1:3101/hallazgos.html).

```bash
docker compose --profile sitio ps -a
docker compose --profile sitio logs --tail=20 inicializar
```

La aplicación y PostgreSQL deben aparecer como `healthy`. El inicializador finaliza con código 0. En una base vacía se crean 40 categorías y 142 fichas, de las cuales dos son pilotos. En instalaciones con ediciones o altas propias el total puede variar. Para comprobar los datos del servicio activo con Node.js 24, ejecuta lo siguiente.

```bash
node --env-file=.env --input-type=module <<'NODE'
const puerto = process.env.PUERTO_APP || 3101;
const respuesta = await fetch(`http://127.0.0.1:${puerto}/api/catalogo.json`);
if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
const { resumen } = await respuesta.json();
console.log(resumen.totalCategorias, "categorías y", resumen.totalHallazgos, "hallazgos");
NODE
```

## Configuración

| Variable | Valor inicial | Uso |
|---|---|---|
| `PGPASSWORD` | Generado localmente | Contraseña del usuario `catalogo`. Cambiar el archivo no modifica las credenciales de un volumen existente. |
| `PGDATABASE` | `catalogo_owasp` | Base existente para la API, el inicializador y las herramientas de mantenimiento. |
| `PGPORT` | `55432` | Puerto de PostgreSQL en el equipo. Los contenedores usan el puerto interno 5432. |
| `PUERTO_APP` | `3101` | Puerto de la aplicación publicado por Compose. |
| `PORT` | `3100` | Puerto de la API cuando se ejecuta con `pnpm api`. |
| `PGHOST` | `127.0.0.1` en desarrollo | El servidor de PostgreSQL se llama `postgres` dentro de Compose. |

Conserva el archivo `.env` junto con su volumen. Quien tenga acceso al motor Docker puede inspeccionar las variables de los contenedores. Los servicios Node admiten `PGPASSWORD_FILE` si montas el archivo del secreto en modo de solo lectura y adaptas [Compose](../compose.yaml). El servicio de PostgreSQL tiene su propia configuración de contraseña.

## Operación habitual

| Tarea | Comando |
|---|---|
| Detener la aplicación y mantener PostgreSQL activo | `docker compose --profile sitio stop app` |
| Detener todos los servicios conservando el volumen | `docker compose --profile sitio stop` |
| Reanudar con las imágenes locales | `docker compose --profile sitio up -d --no-build --wait app` |
| Consultar los últimos mensajes | `docker compose --profile sitio logs --tail=50 app inicializar postgres` |
| Guardar una copia recuperable | `pnpm db:respaldar` |
| Guardar una copia de consulta | `pnpm db:exportar` |
| Revisar cambios de investigación sin escribir | `pnpm db:actualizar` |

Los comandos `pnpm` requieren el [entorno de desarrollo](../README.md#preparar-el-entorno-de-typescript). Guarda los respaldos fuera del equipo en un lugar protegido y prueba la [restauración en una base independiente](../README.md#respaldar-y-restaurar-postgresql). La exportación JSON conserva el contenido visible. El respaldo incluye también el esquema, las secuencias y las relaciones de importación. Evita `docker compose down -v` si necesitas conservar los datos.

## Desplegar una actualización y volver a la versión anterior

1. Acuerda una pausa de edición y respalda la base activa antes de aplicar cambios. Conserva la configuración anterior, la revisión del código y las imágenes que funcionan.

```bash
pnpm db:respaldar
docker image tag seguridad-aplicaciones:local seguridad-aplicaciones:anterior
docker image tag seguridad-aplicaciones-inicializar:local seguridad-aplicaciones-inicializar:anterior
```

2. Construye las imágenes nuevas con los comandos de instalación. Antes de arrancarlas, [analízalas con Trivy](../README.md#revisar-las-imágenes-docker). Si cambia el esquema, prueba la actualización sobre una copia restaurada. Para renovar los paquetes del sistema, reconstruye ambas etapas con `--no-cache`.
3. Ejecuta el arranque de Compose y repite las comprobaciones de salud y conteo. Abre una ficha, cambia de lenguaje y descarga el JSON. Para revisar cambios de contenido en fichas existentes, usa el [procedimiento de actualización de la investigación](../README.md#actualizar-la-investigación).
4. Si debes retroceder, recupera la configuración anterior. Si el esquema cambió de forma incompatible, restaura el respaldo en una base nueva y selecciona esa base en `.env`. Conserva la base actual para reconciliar cualquier edición posterior al respaldo. Con un esquema compatible puedes mantener la base activa.

```bash
docker image tag seguridad-aplicaciones:anterior seguridad-aplicaciones:local
docker image tag seguridad-aplicaciones-inicializar:anterior seguridad-aplicaciones-inicializar:local
docker compose --profile sitio up -d --no-build --wait app
```

Verifica de nuevo el estado y los datos antes de reanudar las ediciones. GitHub Actions valida los cambios. El despliegue y el cambio de base se ejecutan de forma local y explícita.

## Diagnóstico

| Síntoma | Qué revisar |
|---|---|
| Compose solicita una contraseña | Comprueba que existe `.env` en la raíz y que corresponde al volumen. Evita imprimir su contenido en los registros. |
| El puerto está ocupado | Cambia `PUERTO_APP` o `PGPORT` y repite el arranque. Ajusta la dirección del navegador si cambiaste el puerto web. |
| El inicializador falla | Lee sus registros, revisa el nombre de la base seleccionada y resuelve conflictos de títulos antes de repetir el arranque. |
| El navegador abre las páginas pero falla el catálogo | Verifica la URL y el estado de `app`. Los enlaces desde el disco usan el puerto 3100. Para Docker abre directamente su dirección HTTP. |
| El editor devuelve 409 | Revisa el nombre duplicado o abre la versión vigente en otra pestaña. Mantén abierto el borrador hasta reconciliarlo. |
| Trivy falla | Distingue una vulnerabilidad de un error de descarga o ejecución. Consulta el paquete, su versión y la corrección disponible. Actualiza la dependencia o la imagen base y repite el análisis. |
