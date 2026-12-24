#!/usr/bin/env bash
set -euo pipefail

# Conserva el comando de revisión usado antes de la migración.
cd -- "$(git rev-parse --show-toplevel)"
exec node scripts/evaluar.ts "$@"
