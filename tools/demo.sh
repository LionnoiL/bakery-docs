#!/usr/bin/env bash
# Демо-екземпляр програми для скріншотів: окрема база bakery_docs, порт 8012.
# Запуск: tools/demo.sh  (потрібні репозиторій програми поряд і її Postgres)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="${BAKERY_DIR:-$HERE/../../bakery}"
WORK="$HERE/../.demo"
mkdir -p "$WORK"
export DATABASE_URL="postgresql+psycopg://bakery:bakery@localhost:5435/bakery_docs"
export STATIC_DIR="$WORK/static" UPLOAD_DIR="$WORK/uploads" BACKUP_DIR="$WORK/backups" PYTHONPATH=.
(cd "$APP/frontend" && npx vite build --outDir "$WORK/static" --emptyOutDir >/dev/null)
docker exec bakery-db psql -qU bakery -d postgres \
  -c 'DROP DATABASE IF EXISTS bakery_docs WITH (FORCE)' -c 'CREATE DATABASE bakery_docs'
cd "$APP/backend"
PY=.venv/bin/python
$PY -m app.server migrate >/dev/null 2>&1
$PY -m app.server seed >/dev/null
$PY "$HERE/demo_data.py" "$WORK/prices.xlsx"
rm -rf "$WORK/mail"; $PY "$HERE/smtp_sink.py" 2525 "$WORK/mail" &
trap 'kill $!' EXIT
$PY -m app.server serve --port 8012
