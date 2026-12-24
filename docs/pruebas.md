# Pruebas del proyecto

[Portada](../README.md) · [Entorno de desarrollo](desarrollo.md) · [Flujo de seguridad](seguridad.md)

## Pruebas automatizadas

`pnpm test` compara el consolidado con los 40 archivos de categoría y revisa si se repiten títulos, descripciones, impactos o listas de recomendaciones entre las fichas y los pilotos. También verifica la ubicación de CORS (CWE-942, A02:2025) y la asignación masiva (CWE-915, A08:2025). La revisión de diferencias de enfoque entre hallazgos relacionados requiere comparar las causas y las medidas preventivas.

Con PostgreSQL en ejecución, `pnpm test:api` utiliza esquemas temporales aislados. Comprueba la importación completa, la conservación de cambios editoriales al repetirla, los pilotos, la validación, el alta y la edición, el conflicto de versiones y la reversión ante un fallo durante la escritura de referencias. No requiere iniciar el servidor HTTP.

`pnpm test` también comprueba sin base de datos el rechazo de equipos y orígenes ajenos, las cabeceras de seguridad y las longitudes máximas. `pnpm test:api` comprueba además que un corte de conexión con PostgreSQL no detenga el proceso.

Las seis pruebas unitarias de la calculadora cubren los promedios, los límites y la elección de impacto. Playwright ejecuta los cuatro casos de integración en Chromium con tamaños de escritorio y móvil sobre `dist/`. También comprueba las nueve combinaciones de la matriz, el menú móvil con teclado, las 40 anclas de categorías, la navegación desde el disco y las redirecciones. Las pruebas del validador de Semgrep incluyen un informe que omite un archivo TypeScript.

Para la primera ejecución instala Chromium con `pnpm exec playwright install --only-shell chromium`. Playwright inicia un servidor temporal con Python 3 en `127.0.0.1:4173` que solo publica `dist/`.

```bash
pnpm build
pnpm test
pnpm db:iniciar
pnpm test:api
pnpm test:integracion
pnpm test:catalogo
```

La prueba `pnpm test:catalogo` requiere PostgreSQL activo y el sitio compilado. Inicia un servidor en un puerto local disponible y usa Chromium con un esquema temporal aislado. Comprueba los enlaces de las 40 categorías, la búsqueda, el alta y edición desde móvil, la presentación de código como texto y la conservación del formulario ante errores de red o conflictos. También verifica el regreso desde una ficha, la reapertura del desplegable y la restauración de filtros, desplazamiento y foco en escritorio y móvil.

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
