# Seguridad de aplicaciones web

Proyecto didáctico para entender cómo se integran HTML, CSS y JavaScript en una aplicación web estática. La página reúne tres apartados.

- **OWASP Top 10:2025.** Las diez categorías de riesgo, con su identificador y una referencia por categoría. [Edición oficial de OWASP en español](https://top10.owasp.org/2025/es/).
- **Metodología de pruebas de penetración web.** Las cuatro fases documentadas por SANS Institute, presentadas en un diagrama y descritas dentro del alcance de una evaluación autorizada.
- **Calculadora de riesgo OWASP.** Los 16 factores del método repetible, los promedios, la matriz de severidad y el resaltado de la celda que corresponde al resultado. [OWASP Risk Rating Methodology](https://community.owasp.org/OWASP_Risk_Rating_Methodology).

## Abrir la aplicación

Abre [index.html](index.html) en tu navegador. El sitio usa HTML, CSS y JavaScript nativos. El cálculo se realiza en el navegador.

Para calcular una severidad, completa los ocho factores de probabilidad y los cuatro de al menos un bloque de impacto. Usa el bloque de negocio cuando tengas información fiable para sus cuatro factores. Si esa información falta, completa el bloque técnico. Selecciona **Calcular severidad** para ver los promedios, el impacto utilizado y la celda correspondiente en la matriz.

## Archivos principales

| Archivo | Responsabilidad |
|---|---|
| [index.html](index.html) | Contenido, navegación, formulario y matriz de severidad. |
| [css/estilos.css](css/estilos.css) | Presentación, distribución adaptable y resaltado de la matriz. |
| [js/riesgo.js](js/riesgo.js) | Promedios, niveles y elección del impacto que se aplica. |
| [js/calculadora.js](js/calculadora.js) | Validación de selecciones, cálculo y actualización del resultado. |
| [.github/workflows/seguridad.yml](.github/workflows/seguridad.yml) | Revisión de seguridad en GitHub Actions. |
| [.github/security/evaluar.sh](.github/security/evaluar.sh) | Ejecución de los mismos analizadores en local y en GitHub. |
| [.github/security/validar-semgrep.py](.github/security/validar-semgrep.py) | Lectura del informe de Semgrep y bloqueo según la severidad. |

## Ejecutar las pruebas de la calculadora

Para comprobar los promedios, los umbrales y la elección del impacto, ejecuta las pruebas unitarias desde la raíz con Node.js.

```bash
node --test pruebas/calculadora.unitarias.test.js
```

Para la prueba de integración, inicia un servidor estático local desde la raíz.

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Abre `http://127.0.0.1:8000/pruebas/calculadora.integracion.html`. La página carga la calculadora real, ejecuta los casos y muestra el resultado de cada uno.

## Revisar los cambios antes de subirlos

Después de crear el commit, ejecuta:

```bash
bash .github/security/evaluar.sh && git push
```

La revisión local requiere Bash, Git, `jq` y Python 3. Usa Gitleaks y Semgrep si están instalados. En su ausencia, ejecuta las imágenes correspondientes con Docker.

GitHub Actions ejecuta **Validaciones de seguridad** en cada push y pull request.

- **Gitleaks** revisa el historial de Git con sus reglas incorporadas.
- **Semgrep** revisa HTML y JavaScript con reglas publicadas en su catálogo.

La revisión falla cuando Gitleaks detecta una posible credencial, Semgrep reporta un hallazgo alto o crítico, o un analizador devuelve un error. Los hallazgos medios y bajos se registran.
