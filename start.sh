#!/usr/bin/env bash
set -e
PORT="${1:-8080}"
DIR="$(cd "$(dirname "$0")" && pwd)"
echo "🚀 Iniciando SQLPractica en http://localhost:${PORT}"
echo "   Pulsa Ctrl+C para detener el servidor."
cd "$DIR"
exec python3 -m http.server "$PORT"
