#!/usr/bin/env bash
set -euo pipefail

cd -- "$(git rev-parse --show-toplevel)"

# En CI se usan las imágenes fijadas. En local también sirven los binarios instalados.
imagen_gitleaks='ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f'
imagen_semgrep='semgrep/semgrep:1.189.0@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40'
en_github_actions="${GITHUB_ACTIONS:-false}"

buscar_secretos() {
  local -a comando=(gitleaks)
  if [[ "$en_github_actions" == true ]] || ! command -v gitleaks >/dev/null; then
    comando=(docker run --rm --network none --user "$(id -u):$(id -g)"
      --volume "$PWD:/proyecto:ro" --workdir /proyecto
      --env GITLEAKS_CONFIG_TOML --entrypoint gitleaks "$imagen_gitleaks")
  fi

  printf '%s\n' 'Gitleaks · Revisando el historial de Git'
  GITLEAKS_CONFIG_TOML=$'[extend]\nuseDefault = true' \
    "${comando[@]}" git --redact=100 --no-banner --log-opts='--all --full-history -m' \
    --gitleaks-ignore-path /dev/null --ignore-gitleaks-allow \
    --report-format json --report-path - . \
    | jq -c '(. // [])[] | {regla: .RuleID, archivo: .File, linea: .StartLine, commit: .Commit}'
}

analizar_codigo() (
  directorio_temporal="$(mktemp -d)"
  trap 'rm -rf -- "$directorio_temporal"' EXIT
  informe="$directorio_temporal/semgrep.json"

  # Incluye los archivos versionados y los que ya se agregaron con git add.
  git ls-files -z -- '*.html' '*.htm' '*.js' '*.mjs' '*.cjs' > "$directorio_temporal/archivos"
  mapfile -d '' -t archivos < "$directorio_temporal/archivos"
  if (( ${#archivos[@]} == 0 )); then
    printf '%s\n' 'No hay archivos HTML o JavaScript versionados para analizar.' >&2
    return 1
  fi

  comando=(semgrep)
  if [[ "$en_github_actions" == true ]] || ! command -v semgrep >/dev/null; then
    comando=(docker run --rm --user "$(id -u):$(id -g)"
      --volume "$PWD:/proyecto:ro" --workdir /proyecto
      --env SEMGREP_SETTINGS_FILE=/tmp/semgrep-settings.yml
      --env SEMGREP_LOG_FILE=/tmp/semgrep.log
      --entrypoint semgrep "$imagen_semgrep")
  else
    export SEMGREP_SETTINGS_FILE="$directorio_temporal/semgrep-settings.yml"
    export SEMGREP_LOG_FILE="$directorio_temporal/semgrep.log"
  fi

  printf '%s\n' 'Semgrep · Revisando HTML y JavaScript con las reglas del catálogo'
  "${comando[@]}" scan \
    --config p/javascript \
    --config r/html.security.plaintext-http-link.plaintext-http-link \
    --oss-only --strict --metrics=off --disable-version-check --disable-nosem \
    --json -- "${archivos[@]/#/./}" > "$informe"

  python3 .github/security/validar-semgrep.py "$informe"
)

case "${1:-todo}" in
  secretos) buscar_secretos ;;
  codigo) analizar_codigo ;;
  todo) buscar_secretos; analizar_codigo ;;
  *)
    printf '%s\n' 'Uso: bash .github/security/evaluar.sh [todo|secretos|codigo]' >&2
    exit 2
    ;;
esac
