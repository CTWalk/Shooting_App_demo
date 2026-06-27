#!/usr/bin/env bash
# Orchestrator for the CommerceOps test suites. Boots the app + any test
# doubles a suite needs, runs it, and tears everything down.
#
#   bash e2e_test/run-all.sh [api|db|visual|web|webhooks|notify|smoke|all]
#
# Default target is "all". Usually invoked via the Makefile (make api, make all).
# Mobile (Scope 1) is intentionally excluded — it needs an emulator + Appium
# server (see: make mobile RUN_APPIUM=1).
set -u

APP_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_ROOT"
export APP_BASE_URL="http://127.0.0.1:4173"
export DATABASE_URL="${DATABASE_URL:-postgresql://commerceops:commerceops@127.0.0.1:5432/commerceops}"
PY="${PY:-./.venv/bin/python}"
PIDS=()
DB_STARTED=0
rc=0

free_ports() { for p in "$@"; do pid=$(lsof -ti tcp:"$p" 2>/dev/null); [ -n "$pid" ] && kill $pid 2>/dev/null; done; }
wait_http()  { for _ in $(seq 1 50); do curl -s -o /dev/null "$1" && return 0; sleep 0.2; done; return 1; }
cleanup()    { for pid in "${PIDS[@]:-}"; do kill "$pid" 2>/dev/null; done; free_ports 4173 4174 4175 4176; [ "$DB_STARTED" -eq 1 ] && docker compose stop postgres >/dev/null; }
trap cleanup EXIT

start_db() {
  if [ -z "$(docker compose ps --status running -q postgres 2>/dev/null)" ]; then
    docker compose up -d postgres >/dev/null
    DB_STARTED=1
  fi
  for _ in $(seq 1 30); do
    docker compose exec -T postgres pg_isready -U commerceops -d commerceops >/dev/null 2>&1 && return 0
    sleep 0.5
  done
  echo "postgres failed to start"; exit 1
}

start_app() { # start_app "<extra env>"
  free_ports 4173; sleep 0.4
  env PORT=4173 $1 node server.js >/tmp/commerceops-app.log 2>&1 &
  PIDS+=($!); wait_http "$APP_BASE_URL/api/state" || { echo "app failed to start"; exit 1; }
}

run_api()    { start_app ""; $PY -m pytest e2e_test/api e2e_test/shared -q || rc=1; }
run_db()     { start_app "WEBHOOK_IN_SECRET=test-in-secret"; $PY -m pytest e2e_test/db -q || rc=1; }
run_visual() { start_app ""; $PY -m pytest e2e_test/visual_cv -q || rc=1; }
run_web()    { start_app ""; npm run test:e2e --silent || rc=1; }

run_webhooks() {
  free_ports 4174
  node e2e_test/tools/webhook-sink/index.js >/tmp/sink.log 2>&1 & PIDS+=($!)
  wait_http "http://127.0.0.1:4174/__deliveries" || { echo "sink failed"; exit 1; }
  start_app "WEBHOOK_OUT_URL=http://127.0.0.1:4174 WEBHOOK_OUT_SECRET=test-out-secret WEBHOOK_IN_SECRET=test-in-secret"
  $PY -m pytest e2e_test/webhooks -q || rc=1
}

run_notify() {
  free_ports 4175 4176
  node e2e_test/tools/mock-chat/index.js >/tmp/mock.log 2>&1 & PIDS+=($!)
  wait_http "http://127.0.0.1:4176/__captured" || { echo "mock-chat failed"; exit 1; }
  env NOTIFY_PORT=4175 WEBHOOK_OUT_SECRET=test-out-secret \
      NOTIFY_SLACK_WEBHOOK=http://127.0.0.1:4176/slack/webhook \
      NOTIFY_TELEGRAM_TOKEN=test-token NOTIFY_TELEGRAM_CHAT=test-chat \
      NOTIFY_TELEGRAM_BASE_URL=http://127.0.0.1:4176 node notify/index.js >/tmp/notify.log 2>&1 & PIDS+=($!)
  wait_http "http://127.0.0.1:4175/"
  start_app "WEBHOOK_OUT_URL=http://127.0.0.1:4175 WEBHOOK_OUT_SECRET=test-out-secret"
  $PY -m pytest e2e_test/notify -q || rc=1
}

# Fast cross-surface sanity: only suites that need just the plain app.
run_smoke() {
  start_app ""
  echo "-- smoke: pytest -m smoke --"; $PY -m pytest -m smoke e2e_test/api -q || rc=1
  echo "-- smoke: playwright --grep @smoke --"; npm run test:e2e --silent -- --grep @smoke || rc=1
}

target="${1:-all}"
start_db
case "$target" in
  api)      echo "== Scope 2: API ==";      run_api ;;
  db)       echo "== DB validation ==";     run_db ;;
  visual)   echo "== Scope 4: OpenCV ==";   run_visual ;;
  web)      echo "== web: Playwright ==";   run_web ;;
  webhooks) echo "== Scope 3: Webhooks =="; run_webhooks ;;
  notify)   echo "== Scope 5: Notify ==";   run_notify ;;
  smoke)    echo "== smoke ==";             run_smoke ;;
  all)
    echo "== Scope 2: API ==";      run_api
    echo "== DB validation ==";     run_db
    echo "== Scope 4: OpenCV ==";   run_visual
    echo "== web: Playwright ==";   run_web
    echo "== Scope 3: Webhooks =="; run_webhooks
    echo "== Scope 5: Notify ==";   run_notify ;;
  *) echo "unknown target: $target (use api|db|visual|web|webhooks|notify|smoke|all)"; exit 2 ;;
esac

echo ""; [ $rc -eq 0 ] && echo "PASSED ($target)" || echo "FAILED ($target)"
exit $rc
