# Mantenimiento del catálogo

[Portada](../README.md) · [Despliegue y operación](operacion.md) · [Desarrollo](desarrollo.md)

## Respaldar y restaurar PostgreSQL

Con PostgreSQL activo en Docker, ejecuta `pnpm db:respaldar` desde la raíz del proyecto. El comando usa `pg_dump` del contenedor y comprueba el índice del archivo antes de guardarlo en `respaldos/`. El archivo incluye las tablas, las secuencias y la información de importación. Guarda una copia en un lugar privado fuera del equipo. Conserva también la configuración de conexión por separado.

Para ensayar la recuperación, sustituye la ruta del ejemplo por la que imprimió el respaldo y utiliza un nombre nuevo que empiece por `catalogo_`. Restaura únicamente archivos de confianza.

```bash
pnpm db:restaurar respaldos/archivo.dump catalogo_recuperado
PGDATABASE=catalogo_recuperado pnpm db:exportar
```

La restauración utiliza una transacción y rechaza tanto la base activa como cualquier destino existente. Si falla después de crear la base, el destino puede quedar vacío. Revisa el error antes de reintentar con otro nombre. Compara las fichas recuperadas antes de cambiar la conexión. Para utilizar la copia, define `PGDATABASE=catalogo_recuperado` en `.env` y vuelve a ejecutar `docker compose --profile sitio up -d --no-build --wait app`. Reinicia también la API de desarrollo si está activa. Para volver al catálogo original, retira esa variable y repite el arranque.

## Actualizar la investigación

Consulta la [identidad de origen](base-de-datos.md#repetir-una-importación) antes de renombrar fichas en el consolidado.

En una instalación anterior, respalda la base y ejecuta `pnpm db:preparar` y `pnpm db:importar` **antes** de modificar el consolidado. El importador guarda como referencia las fichas que coinciden íntegramente con el origen. Si encuentra una diferencia sin historial, conserva el contenido local para revisión. El inicializador de Docker ejecuta ambos pasos al arrancar.

1. Actualiza la investigación consolidada y sus archivos por categoría. Ejecuta `pnpm test`.
2. Ejecuta `pnpm db:actualizar` para consultar la vista previa sin escribir en la base. Las dos fichas piloto y las altas manuales están fuera de este proceso.
3. Tras revisar los resultados, ejecuta `pnpm db:actualizar --aplicar`. La comparación se repite dentro de la transacción. Solo se actualizan las fichas que continúan iguales al último contenido importado. Cada cambio incrementa la versión de la ficha.
4. Si han cambiado tanto el origen como la ficha local, se conserva la ficha completa y se muestra el identificador del conflicto. Compara ambas versiones en el editor. Si decides igualar la ficha al origen, repite la aplicación para registrar la coincidencia. Si conservas diferencias, quedan protegidas de las actualizaciones automáticas.
5. Revisa los títulos sin origen registrado antes de ejecutar `pnpm db:importar` para las altas nuevas. La actualización no crea ni elimina fichas.

## Exportar los datos actuales

En **Hallazgos**, elige **Exportar catálogo completo (JSON)**. La descarga incluye todas las categorías y fichas, incluso con filtros activos. El comando `pnpm db:exportar` guarda los mismos datos en `exportaciones/`. El JSON incluye identificadores, versiones, ejemplos y referencias. Para recuperar el esquema y el historial de importación utiliza el respaldo de PostgreSQL. Git y las imágenes del proyecto excluyen ambas carpetas.
