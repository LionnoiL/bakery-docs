#!/usr/bin/env bash
# Демо-екземпляр програми для скріншотів: окрема база bakery_docs, порт 8012.
# Запуск: tools/demo.sh  (потрібні репозиторій програми поряд і її Postgres)
# DEMO_N=1…6 — окремий екземпляр (база bakery_docs_N, порт 802N), щоб знімати етапи паралельно.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="${BAKERY_DIR:-$HERE/../../bakery}"
N="${DEMO_N:-}"; DB="bakery_docs${N:+_$N}"; PORT="${N:+802$N}"; PORT="${PORT:-8012}"
export DEMO_SMTP_PORT="${N:+253$N}"; export DEMO_SMTP_PORT="${DEMO_SMTP_PORT:-2525}"
WORK="$HERE/../.demo${N:+/$N}"
mkdir -p "$WORK"
export DATABASE_URL="postgresql+psycopg://bakery:bakery@localhost:5435/$DB"
export STATIC_DIR="${DEMO_STATIC:-$WORK/static}" UPLOAD_DIR="$WORK/uploads" BACKUP_DIR="$WORK/backups" PYTHONPATH=.
# Каса в демо — лише заглушки: справжній ПРРО, термінал і принтер недосяжні за жодних умов.
export DM_SIMULATION=true DM_DEFAULT_URL="http://127.0.0.1:1"
# Бекап у демо: pg_dump і pg_restore — з контейнера Postgres (на машині їх може не бути).
mkdir -p "$WORK/pgbin"; export PG_BIN_DIR="$WORK/pgbin"; rm -rf "$WORK/backups"
cat >"$WORK/pgbin/pg_dump" <<SH
#!/usr/bin/env bash
while [ \$# -gt 0 ]; do [ "\$1" = -f ] && out="\$2"; shift; done
exec docker exec bakery-db pg_dump -U bakery -Fc $DB >"\$out"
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
# DEMO_STATIC — уже зібраний фронтенд (спільний для паралельних екземплярів).
[ -n "${DEMO_STATIC:-}" ] || (cd "$APP/frontend" && npx vite build --outDir "$WORK/static" --emptyOutDir >/dev/null)
docker exec bakery-db psql -qU bakery -d postgres \
  -c 'DROP DATABASE IF EXISTS '$DB' WITH (FORCE)' -c 'CREATE DATABASE '$DB
cd "$APP/backend"
PY=.venv/bin/python
$PY -m app.server migrate >/dev/null 2>&1
$PY -m app.server seed >/dev/null
$PY "$HERE/demo_data.py" "$WORK/prices.xlsx"
rm -rf "$WORK/mail"; $PY "$HERE/smtp_sink.py" "$DEMO_SMTP_PORT" "$WORK/mail" &
trap 'kill $!' EXIT
$PY -m app.server serve --port "$PORT"
