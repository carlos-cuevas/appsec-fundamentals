#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

if [ ! -e .env ]; then
  imagen_node=$(awk '$1 == "FROM" && $3 == "AS" && $4 == "base" { print $2; exit }' Dockerfile)
  if [ -z "$imagen_node" ]; then
    echo "No se encontró la etapa base en el Dockerfile." >&2
    exit 1
  fi

  umask 077
  temporal=$(mktemp .env.XXXXXX)
  trap 'rm -f "$temporal"' EXIT
  trap 'exit 1' HUP INT TERM

  docker run --rm -i --network none --entrypoint node "$imagen_node" \
    --input-type=module - --emitir < scripts/configurar-postgres.ts > "$temporal"

  # Publica el archivo completo sin reemplazar otra configuración creada en paralelo.
  ln "$temporal" .env
  rm -f "$temporal"
  trap - EXIT HUP INT TERM
fi

docker compose --profile sitio config --quiet
# Las compilaciones directas admiten rutas del proyecto con tildes.
docker build --target inicializar -t seguridad-aplicaciones-inicializar:local .
docker build --target aplicacion -t seguridad-aplicaciones:local .
docker compose --profile sitio up -d --no-build --wait --wait-timeout 120 app
direccion=$(docker compose --profile sitio port app 3100)
printf 'Aplicación lista en http://%s/\n' "$direccion"
