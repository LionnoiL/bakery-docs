#!/usr/bin/env bash
# Знімки «ярлик на головному екрані» зі справжнього Chrome в Android-емуляторі.
# Спершу: emulator -avd <AVD> -read-only -no-snapshot (образ google_apis — потрібен adb root)
# і DEMO_N=7 tools/demo.sh. Запуск: tools/android.sh <тека для знімків>
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; S="$1"; mkdir -p "$S"
PORT="${DEMO_PORT:-8027}"; ADDR=192.168.1.10
dump(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb exec-out cat /sdcard/u.xml | python3 -c "
import sys,re,html
for n in re.findall(r'<node [^>]*>',sys.stdin.read()):
    g=lambda k:html.unescape((re.search(k+r'=\"([^\"]*)\"',n) or [0,''])[1])
    print(g('bounds'),g('class').split('.')[-1],g('text') or g('content-desc'))"; }
tap(){ local b; b=$(dump | grep -E "$1" | head -1 | grep -oE '[0-9]+' | head -4 | xargs) || true
  # shellcheck disable=SC2086
  set -- "$1" $b; [ -n "${5:-}" ] || { echo "Немає на екрані: $1" >&2; return 1; }
  adb shell input tap $((($2+$4)/2)) $((($3+$5)/2)); sleep 3; }
shot(){ adb exec-out screencap -p >"$S/$1.png"; echo "✓ $1"; }

adb root >/dev/null; sleep 2; adb wait-for-device
adb shell "iptables -t nat -C OUTPUT -p tcp -d $ADDR --dport 8010 -j DNAT --to-destination 10.0.2.2:$PORT 2>/dev/null ||
  iptables -t nat -A OUTPUT -p tcp -d $ADDR --dport 8010 -j DNAT --to-destination 10.0.2.2:$PORT"
if [ "$(adb shell getprop persist.sys.locale | tr -d '\r')" != uk-UA ]; then
  adb shell "setprop persist.sys.locale uk-UA; echo 'chrome --disable-fre --no-first-run' >/data/local/tmp/chrome-command-line
    chmod 644 /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome; stop; start"
  sleep 25
fi
adb shell "pm clear com.google.android.apps.nexuslauncher; pm clear com.android.chrome
  pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
  settings put global sysui_demo_allowed 1
  for c in 'enter' 'clock -e hhmm 0900' 'battery -e level 100 -e plugged false' 'network -e wifi show -e level 4' 'notifications -e visible false'; do
    am broadcast -a com.android.systemui.demo -e command \$c; done
  am start -a android.intent.action.VIEW -d http://$ADDR:8010 com.android.chrome" >/dev/null
sleep 10; dump >/dev/null; sleep 1
tap 'Ні, дякую' 2>/dev/null || true
adb shell "input tap 540 1280; sleep 1; input text tsekh; sleep 1; input keyevent 61; sleep 1; input text demo-docs; sleep 1; input keyevent 66"
sleep 4
# Пропозицію зберегти пароль змахуємо, сторінку повертаємо вгору.
adb shell "input swipe 400 330 400 60 150; sleep 1; input swipe 540 700 540 1800 200; sleep 1; input swipe 540 700 540 1500 200; sleep 1"
shot s0
tap 'Інші опції'; shot s1
tap 'Додати на головний екран'
# Довга назва під значком обрізається — лишаємо «Bakery».
tap 'EditText Bakery'
adb shell "input keyevent 123; for i in \$(seq 16); do input keyevent 67; done; input keyevent 111"; sleep 2
shot s2
tap 'Button Додати$'; shot s3
tap 'Button Додати на головний екран'
adb shell input keyevent 3; sleep 3; shot s4
tap 'TextView Bakery'; dump | grep -q 'TextView Цех' && echo "ярлик відкриває програму"
