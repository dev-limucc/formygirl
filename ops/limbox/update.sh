#!/usr/bin/env bash
# Pull-deploy from the public GitHub repo. Cron: "*/2 * * * *".
# New commit on master -> build in releases/<sha> -> swap `current` -> restart -> health check -> roll back if sick.
set -eu
APP="${APP:-$HOME/projects/formygirl}"
PORT="$(grep -E '^PORT=' "$APP/shared/.env" | cut -d= -f2 || true)"; PORT="${PORT:-5680}"
LOG="$APP/shared/logs/deploy.log"
mkdir -p "$APP/shared/logs" "$APP/releases"
exec 8>"$APP/shared/update.lock"
flock -n 8 || exit 0
log() { echo "$(date -Is) $*" >>"$LOG"; }

cd "$APP/repo"
git fetch -q origin master
NEW="$(git rev-parse origin/master)"
CUR="$(cat "$APP/shared/deployed" 2>/dev/null || echo none)"
[ "${1:-}" = "--force" ] || [ "$NEW" != "$CUR" ] || exit 0

log "deploying $NEW (was $CUR)"
REL="$APP/releases/$NEW"
rm -rf "$REL"; mkdir -p "$REL"
git archive "$NEW" | tar -x -C "$REL"
cd "$REL"
if ! { npm ci --no-audit --no-fund --loglevel=error && node build.mjs; } >>"$LOG" 2>&1; then
  log "build failed, staying on $CUR"; rm -rf "$REL"; exit 1
fi
rm -rf node_modules                       # the server itself has no dependencies
cp ops/limbox/run.sh ops/limbox/update.sh "$APP/bin/" 2>/dev/null || true

PREV="$(readlink "$APP/current" || true)"
ln -sfn "$REL" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
restart() { kill "$(cat "$APP/shared/server.pid" 2>/dev/null)" 2>/dev/null || true; }
healthy() { for _ in $(seq 1 15); do sleep 1; curl -fsS --max-time 3 "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1 && return 0; done; return 1; }
restart
if healthy; then
  echo "$NEW" >"$APP/shared/deployed"
  log "ok $NEW"
  ls -1dt "$APP"/releases/*/ | tail -n +4 | xargs -r rm -rf   # keep 3
else
  log "unhealthy, rolling back to $PREV"
  [ -n "$PREV" ] && ln -sfn "$PREV" "$APP/current.new" && mv -Tf "$APP/current.new" "$APP/current"
  restart
  exit 1
fi
