"""Registra los hallazgos de Semgrep y bloquea los altos y críticos."""

import json
import os
from pathlib import Path, PurePosixPath
import subprocess
import sys


SEVERIDADES_BLOQUEANTES = {"HIGH", "CRITICAL"}
SEVERIDADES_PERMITIDAS = {"LOW", "MEDIUM"}
# Algunas reglas del catálogo todavía usan los nombres anteriores.
EQUIVALENCIAS = {"INFO": "LOW", "WARNING": "MEDIUM", "ERROR": "HIGH"}


def comprobar_cobertura(informe):
    if informe["errors"] != [] or informe.get("skipped_rules"):
        raise ValueError("Semgrep reportó errores o reglas omitidas.")

    resultado = subprocess.check_output([
        "git", "ls-files", "-z", "--", "*.html", "*.htm", "*.js", "*.mjs", "*.cjs",
    ])
    archivos = {os.fsdecode(ruta) for ruta in resultado.split(b"\0") if ruta}
    if not archivos:
        raise ValueError("No hay archivos HTML o JavaScript versionados para analizar.")

    rutas_analizadas = informe["paths"]["scanned"]
    if not isinstance(rutas_analizadas, list):
        raise ValueError("La lista de archivos analizados no tiene un formato válido.")
    faltantes = archivos - {str(PurePosixPath(ruta)) for ruta in rutas_analizadas}
    if faltantes:
        raise ValueError("Archivos omitidos por Semgrep: " + json.dumps(sorted(faltantes)))


def verificar(ruta_informe):
    informe = json.loads(ruta_informe.read_text(encoding="utf-8"))
    comprobar_cobertura(informe)

    hallazgos = informe["results"]
    if not isinstance(hallazgos, list):
        raise ValueError("La lista de hallazgos no tiene un formato válido.")

    cantidad_bloqueante = 0
    for hallazgo in hallazgos:
        severidad = hallazgo["extra"]["severity"]
        nivel = EQUIVALENCIAS.get(severidad, severidad)
        if nivel not in SEVERIDADES_BLOQUEANTES | SEVERIDADES_PERMITIDAS:
            raise ValueError("Severidad desconocida: " + json.dumps(severidad))

        print(json.dumps({
            "severidad": nivel,
            "regla": hallazgo["check_id"],
            "archivo": hallazgo["path"],
            "linea": hallazgo["start"]["line"],
        }))
        if nivel in SEVERIDADES_BLOQUEANTES:
            cantidad_bloqueante += 1

    if cantidad_bloqueante:
        raise SystemExit(f"Semgrep bloqueó el flujo por {cantidad_bloqueante} hallazgo(s) alto(s) o crítico(s).")
    print(f"Semgrep completó la revisión. Hallazgos registrados: {len(hallazgos)}.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Uso: python3 .github/security/validar-semgrep.py <informe.json>")
    try:
        verificar(Path(sys.argv[1]))
    except (OSError, KeyError, TypeError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"No se pudo validar el informe de Semgrep. {error}")
