# Manual de instalación

[Guía del proyecto](../README.md) · [Operación y mantenimiento](operacion.md) · [Diagramas de arquitectura](arquitectura.md)

Este manual instala la aplicación completa con Docker en tu equipo. Para modificar el código, usa la [guía de desarrollo](desarrollo.md).

La aplicación permite agregar y editar fichas sin iniciar sesión. Mantén los puertos en `127.0.0.1` y no la expongas mediante proxies o túneles públicos.

## Requisitos

- Git.
- Docker en ejecución, con Compose y BuildKit.
- Una terminal Bash. En Windows, Git Bash con Docker en modo de contenedores Linux.
- Conexión a internet durante la primera construcción.
- Los puertos 3101 y 55432 libres. Puedes [cambiarlos](#configuración).

No necesitas instalar Node.js ni PostgreSQL.

## Instalar

```bash
git clone --branch develop https://github.com/carlos-cuevas/appsec-fundamentals.git
cd appsec-fundamentals
sh scripts/instalar.sh
```

El instalador hace lo siguiente:

1. Crea `.env` con dos contraseñas aleatorias y permisos privados. Si el archivo ya existe, lo conserva y solo agrega la contraseña que falte.
2. Construye las imágenes de la base de datos, el inicializador y la aplicación.
3. Arranca PostgreSQL, prepara el esquema y carga el catálogo.
4. Arranca la aplicación y muestra su dirección.

## Comprobar la instalación

Abre el [catálogo](http://127.0.0.1:3101/hallazgos.html). Una base nueva contiene 142 fichas en 40 categorías.

```bash
docker compose --profile sitio ps -a
docker compose --profile sitio logs --tail=20 inicializar
```

`app` y `postgres` deben aparecer como `healthy`. El inicializador termina con `Exited (0)`, que es lo esperado.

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

## Problemas al instalar

| Síntoma | Qué revisar |
|---|---|
| Docker no responde | Comprueba que Docker está iniciado y que tu usuario puede usarlo. |
| El puerto está ocupado | Cambia `PUERTO_APP` o `PGPORT` en `.env` y repite `sh scripts/instalar.sh`. |
| PostgreSQL rechaza la contraseña | El archivo `.env` no corresponde al volumen. Recupera el `.env` con el que se creó. |
| El inicializador falla | Lee sus registros con `docker compose --profile sitio logs inicializar`. |

## Actualizar

Antes de actualizar, guarda un respaldo. Este comando no requiere Node.js.

```bash
mkdir -p -m 700 respaldos
(umask 077; docker compose exec -T postgres pg_dump -U catalogo -Fc -d catalogo_owasp > respaldos/antes-de-actualizar.dump)
git pull
sh scripts/instalar.sh
```

Cada respaldo con ese nombre reemplaza al anterior. Para conservar la versión anterior de las imágenes y poder volver a ella, sigue la [guía de operación](operacion.md#desplegar-una-actualización-y-volver-a-la-versión-anterior).

## Cambiar desde la imagen anterior de PostgreSQL

La base pasó de Debian a Alpine y usa un volumen nuevo, `capacitacion-owasp_catalogo`, porque ambas ordenan el texto de forma distinta y no deben compartir archivos. Una instalación anterior conserva sus datos en `capacitacion-owasp_datos`. Haz un respaldo antes de actualizar el código, con la aplicación anterior detenida. Después restáuralo en el volumen nuevo, todavía vacío, y ejecuta el instalador.

```bash
docker compose --profile sitio stop app
pnpm db:respaldar
git pull
pnpm db:configurar
docker build --target basedatos -t seguridad-aplicaciones-postgres:local .
docker compose up -d --wait postgres
docker compose exec -T postgres pg_restore -U catalogo -d catalogo_owasp --no-owner --no-acl --single-transaction < respaldos/archivo.dump
sh scripts/instalar.sh
```

`pnpm db:configurar` agrega `PGPASSWORD_APP` al archivo `.env`, que Compose necesita desde esta versión. Sustituye `archivo.dump` por el nombre del respaldo. Comprueba las fichas antes de borrar el volumen anterior.

## Desinstalar

Este comando quita los contenedores y conserva las fichas en su volumen.

```bash
docker compose --profile sitio down
```

Para borrar también **todas las fichas**, sin posibilidad de recuperarlas, agrega `-v`. Haz antes un respaldo y guárdalo fuera del proyecto.
