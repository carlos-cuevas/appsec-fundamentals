# Seguridad y validación de cambios

[Portada](../README.md) · [Despliegue local](operacion.md) · [Pruebas](pruebas.md)

## Alcance del despliegue

La aplicación está pensada para uso local. La API permite consultar y editar el catálogo sin autenticación ni autorización. Compose publica la aplicación y PostgreSQL en la interfaz de loopback. Mantén ese alcance al desplegar.

El instalador genera la contraseña de PostgreSQL en un archivo `.env` privado. Conserva el archivo con el volumen y los respaldos fuera del control de versiones. Quien administra Docker puede inspeccionar las variables de los contenedores. Consulta la [configuración de credenciales](instalacion.md#configuración) si necesitas usar un archivo montado para los servicios Node.

Aunque el uso sea local, el navegador también visita otros sitios. Por eso la aplicación rechaza nombres de equipo ajenos y escrituras de otro origen, y envía cabeceras CSP, `nosniff` y de referencia. Las [reglas están en un solo módulo](../api/proteccion.ts). No sustituyen a la autenticación.

## Revisar los cambios antes de subirlos

Después de crear el commit, ejecuta la revisión local antes de subir los cambios.

```bash
pnpm seguridad
```

La revisión requiere Node.js y Git. Usa Gitleaks y Semgrep si están instalados. En su ausencia, ejecuta las imágenes fijadas con Docker. El comando anterior `bash .github/security/evaluar.sh` también ejecuta la revisión. Para ejecutar un solo analizador usa `pnpm seguridad secretos` o `pnpm seguridad codigo`.

GitHub Actions ejecuta **Validaciones de seguridad**, **Compilación y pruebas** y los dos análisis de **Trivy** en cada push, pull request y ejecución manual del flujo. El flujo tiene permisos de lectura sobre el contenido del repositorio. No publica imágenes ni despliega servicios.

- **Gitleaks** revisa el historial de Git con sus reglas incorporadas.
- **Semgrep** revisa HTML, JavaScript y TypeScript (`.ts` y `.tsx`). Incluye archivos versionados y archivos locales nuevos que Git no ignora. Si falta alguna ruta prevista en el informe, la revisión falla.
- **Trivy** analiza los paquetes del sistema y las dependencias de la aplicación en las etapas `aplicacion`, `inicializar` y `basedatos`. Un fallo en una etapa permite que las demás terminen. Para reproducir esta comprobación localmente, sigue los [pasos de revisión de imágenes](#revisar-las-imágenes-docker) además de ejecutar `pnpm seguridad`.

La revisión falla cuando Gitleaks detecta una posible credencial, Semgrep o Trivy reportan un hallazgo alto o crítico, o una herramienta devuelve un error. Semgrep también registra los hallazgos medios y bajos. Trivy filtra por `HIGH,CRITICAL` e incluye las vulnerabilidades sin corrección disponible.

## Revisar las imágenes Docker

Con Trivy instalado, ejecuta estos comandos tras compilar. Para renovar los paquetes del sistema, agrega `--no-cache` a las dos compilaciones.

```bash
docker build --check .
trivy image --image-src docker --scanners vuln --pkg-types os,library --severity HIGH,CRITICAL --exit-code 1 seguridad-aplicaciones:local
trivy image --image-src docker --scanners vuln --pkg-types os,library --severity HIGH,CRITICAL --exit-code 1 seguridad-aplicaciones-inicializar:local
trivy image --image-src docker --scanners vuln --pkg-types os,library --severity HIGH,CRITICAL --exit-code 1 seguridad-aplicaciones-postgres:local
```

El [flujo de GitHub Actions](../.github/workflows/seguridad.yml) comprueba las dos etapas del Dockerfile por separado con Trivy 0.77.0, fijado por digest. Cada ejecución construye la imagen del cambio propuesto y entrega a Trivy un archivo de solo lectura sin acceso al socket de Docker. El informe de cada etapa aparece en su registro. Los resultados se limitan a las imágenes propias del proyecto. La imagen de PostgreSQL se construye en la etapa `basedatos` del Dockerfile y se analiza igual que las otras, bloqueando ante vulnerabilidades altas o críticas. Dependabot propone actualizaciones cada semana desde que su configuración está en la rama principal.

Para renovar Trivy, comprueba el digest de la versión elegida con `docker buildx imagetools inspect ghcr.io/aquasecurity/trivy:0.77.0`, ajustando la etiqueta. Actualiza juntos la versión y el digest del flujo y prueba ambas etapas. Si Trivy avisa que desconoce la fecha de fin de soporte de una versión de Alpine, consulta el [calendario oficial de Alpine](https://alpinelinux.org/releases/). La ausencia de vulnerabilidades altas o críticas no confirma la vigencia del soporte.
