# Instalación, despliegue y mantenimiento

[Guía del proyecto](../README.md) · [Diagramas de arquitectura](arquitectura.md) · [Flujo de seguridad](../.github/workflows/seguridad.yml)

El despliegue previsto es local. La API permite agregar y editar fichas sin sesión. Mantén los puertos en `127.0.0.1` y evita exponerlos mediante proxies o túneles públicos. Los ejemplos de terminal usan Bash desde la raíz del proyecto.

## Elegir el modo de ejecución

| Necesidad | Requisitos | Dirección predeterminada |
|---|---|---|
| Usar el catálogo completo | Git y Docker con BuildKit y Compose | [Aplicación en Docker](http://127.0.0.1:3101/) |
| Modificar el sitio y la API | Node.js 24, pnpm 11.25.0 y PostgreSQL con Compose | [Servidor de desarrollo](http://127.0.0.1:3100/) |
| Consultar el material estático | Navegador y carpeta `dist/` compilada | Abrir `dist/index.html` |

Para preparar el [entorno de TypeScript](desarrollo.md#preparar-el-entorno-de-typescript) y ejecutar [la API en desarrollo](desarrollo.md#iniciar-el-catálogo-de-hallazgos), sigue la guía de desarrollo. El desarrollo y Docker comparten los datos por defecto. Para trabajar sobre una copia, restaura un respaldo en otra base y selecciona esa base con `PGDATABASE`.

## Primera instalación en Docker

Con Docker activo, ejecuta estos comandos. En Windows, usa Git Bash con Docker en modo de contenedores Linux. La primera construcción descarga las imágenes base y las dependencias.

```bash
git clone --branch develop https://github.com/carlos-cuevas/appsec-fundamentals.git
cd appsec-fundamentals
sh scripts/instalar.sh
```

El instalador utiliza Node.js dentro de Docker para generar una contraseña aleatoria y crear `.env` con permisos privados. Si el archivo ya existe, reutiliza su configuración. Después construye las dos imágenes, inicia Compose y muestra la dirección del sitio.

Abre el [catálogo](http://127.0.0.1:3101/hallazgos.html) o comprueba el arranque con Docker.

```bash
docker compose --profile sitio ps -a
docker compose --profile sitio logs --tail=20 inicializar
```

La aplicación y PostgreSQL deben aparecer como `healthy`. El inicializador finaliza con código 0. Una base vacía recibe 40 categorías y 142 fichas, incluidas las dos piloto. En instalaciones con ediciones o altas propias el total puede variar.

El inicializador agrega los hallazgos nuevos y conserva las fichas existentes. El servidor requiere que el inicializador termine correctamente. Ejecuta los servicios Node sin privilegios y con el sistema de archivos de solo lectura. La comprobación de salud de la aplicación consulta las categorías en PostgreSQL. La imagen del servidor contiene el sitio compilado y la API. Las semillas del catálogo se incluyen en la imagen de inicialización.

## Configuración

| Variable | Valor inicial | Uso |
|---|---|---|
| `PGPASSWORD` | Generado localmente | Contraseña del usuario `catalogo`. Cambiar el archivo no modifica las credenciales de un volumen existente. |
| `PGPASSWORD_APP` | Generado localmente | Contraseña de `catalogo_app`, el usuario del servidor. No puede cambiar el esquema ni borrar fichas. El instalador la agrega a un `.env` anterior. |
| `PGDATABASE` | `catalogo_owasp` | Base existente para la API, el inicializador y las herramientas de mantenimiento. |
| `PGPORT` | `55432` | Puerto de PostgreSQL en el equipo. Los contenedores usan el puerto interno 5432. |
| `PUERTO_APP` | `3101` | Puerto de la aplicación publicado por Compose. |
| `PORT` | `3100` | Puerto de la API cuando se ejecuta con `pnpm api`. |
| `PGHOST` | `127.0.0.1` en desarrollo | El servidor de PostgreSQL se llama `postgres` dentro de Compose. |

Conserva el archivo `.env` junto con su volumen. Quien tenga acceso al motor Docker puede inspeccionar las variables de los contenedores. Los servicios Node admiten `PGPASSWORD_FILE` si montas el archivo del secreto en modo de solo lectura y adaptas [Compose](../compose.yaml). El servicio de PostgreSQL tiene su propia configuración de contraseña.

Compose limita la memoria y los procesos de cada servicio, y reinicia la aplicación si termina con un error. PostgreSQL cancela las consultas que superan 10 segundos.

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

Los comandos `pnpm` requieren el [entorno de desarrollo](desarrollo.md#preparar-el-entorno-de-typescript). Guarda los respaldos fuera del equipo en un lugar protegido y prueba la [restauración en una base independiente](mantenimiento.md#respaldar-y-restaurar-postgresql). La exportación JSON conserva el contenido visible. El respaldo incluye también el esquema, las secuencias y las relaciones de importación. Evita `docker compose down -v` si necesitas conservar los datos.

## Desplegar una actualización y volver a la versión anterior

1. Acuerda una pausa de edición y respalda la base activa antes de aplicar cambios. Conserva la configuración anterior, la revisión del código y las imágenes que funcionan.

```bash
pnpm db:respaldar
docker image tag seguridad-aplicaciones:local seguridad-aplicaciones:anterior
docker image tag seguridad-aplicaciones-inicializar:local seguridad-aplicaciones-inicializar:anterior
```

2. Construye las imágenes nuevas de forma independiente para analizarlas antes del arranque.

   ```bash
   docker build --target inicializar -t seguridad-aplicaciones-inicializar:local .
   docker build --target aplicacion -t seguridad-aplicaciones:local .
   ```

   Antes de arrancarlas, [analízalas con Trivy](seguridad.md#revisar-las-imágenes-docker). Si cambia el esquema, prueba la actualización sobre una copia restaurada. Para renovar los paquetes del sistema, reconstruye ambas etapas con `--no-cache`.
3. Ejecuta el arranque de Compose y repite las comprobaciones de salud y conteo. Abre una ficha, cambia de lenguaje y descarga el JSON. Para revisar cambios de contenido en fichas existentes, usa el [procedimiento de actualización de la investigación](mantenimiento.md#actualizar-la-investigación).
4. Si debes retroceder, recupera la configuración anterior. Si el esquema cambió de forma incompatible, restaura el respaldo en una base nueva y selecciona esa base en `.env`. Conserva la base actual para reconciliar cualquier edición posterior al respaldo. Con un esquema compatible puedes mantener la base activa.

```bash
docker image tag seguridad-aplicaciones:anterior seguridad-aplicaciones:local
docker image tag seguridad-aplicaciones-inicializar:anterior seguridad-aplicaciones-inicializar:local
docker compose --profile sitio up -d --no-build --wait app
```

Verifica de nuevo el estado y los datos antes de reanudar las ediciones. GitHub Actions valida los cambios. El despliegue y el cambio de base se ejecutan de forma local y explícita.

## Cambiar desde la imagen anterior de PostgreSQL

La base pasó de Debian a Alpine y usa un volumen nuevo, `capacitacion-owasp_catalogo`, porque ambas ordenan el texto de forma distinta y no deben compartir archivos. Una instalación anterior conserva sus datos en `capacitacion-owasp_datos`. Haz un respaldo antes de actualizar el código, con la aplicación anterior detenida. Después restáuralo en el volumen nuevo, todavía vacío, y ejecuta el instalador.

```bash
docker compose --profile sitio stop app
pnpm db:respaldar
git pull
docker build --target basedatos -t seguridad-aplicaciones-postgres:local .
docker compose up -d --wait postgres
docker compose exec -T postgres pg_restore -U catalogo -d catalogo_owasp --no-owner --no-acl --single-transaction < respaldos/archivo.dump
sh scripts/instalar.sh
```

El archivo `.env` debe incluir `PGPASSWORD_APP` antes de usar Compose. `pnpm db:configurar` lo agrega. Comprueba las fichas antes de borrar el volumen anterior.

## Diagnóstico

| Síntoma | Qué revisar |
|---|---|
| Compose solicita una contraseña | Comprueba que existe `.env` en la raíz y que corresponde al volumen. Evita imprimir su contenido en los registros. |
| El puerto está ocupado | Cambia `PUERTO_APP` o `PGPORT` y repite el arranque. Ajusta la dirección del navegador si cambiaste el puerto web. |
| El inicializador falla | Lee sus registros, revisa el nombre de la base seleccionada y resuelve conflictos de títulos antes de repetir el arranque. |
| El navegador abre las páginas pero falla el catálogo | Verifica la URL y el estado de `app`. Los enlaces desde el disco usan el puerto 3100. Para Docker abre directamente su dirección HTTP. |
| El editor devuelve 409 | Revisa el nombre duplicado o abre la versión vigente en otra pestaña. Mantén abierto el borrador hasta reconciliarlo. |
| Trivy falla | Distingue una vulnerabilidad de un error de descarga o ejecución. Consulta el paquete, su versión y la corrección disponible. Actualiza la dependencia o la imagen base y repite el análisis. |
