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
# Каса в демо — лише заглушки: справжній ПРРО, термінал і принтер недосяжні за жодних умов.
export DM_SIMULATION=true DM_DEFAULT_URL="http://127.0.0.1:1"
# Бекап у демо: pg_dump і pg_restore — з контейнера Postgres (на машині їх може не бути).
mkdir -p "$WORK/pgbin"; export PG_BIN_DIR="$WORK/pgbin"; rm -rf "$WORK/backups"
cat >"$WORK/pgbin/pg_dump" <<'SH'
#!/usr/bin/env bash
while [ $# -gt 0 ]; do [ "$1" = -f ] && out="$2"; shift; done
exec docker exec bakery-db pg_dump -U bakery -Fc bakery_docs >"$out"
SH
cat >"$WORK/pgbin/pg_restore" <<'SH'
#!/usr/bin/env bash
file="${!#}"; args=(); skip=
for a in "${@:1:$#-1}"; do # адресу сервера пропускаємо: у контейнері — локальне підключення
  case "$a" in -h|-p) skip=1;; *) [ -n "$skip" ] && skip= || args+=("$a");; esac
done
exec docker exec -i bakery-db pg_restore "${args[@]}" <"$file"
SH
chmod +x "$WORK/pgbin/"*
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
