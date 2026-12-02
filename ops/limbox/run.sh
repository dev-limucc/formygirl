#!/usr/bin/env bash
# Keeps the formygirl server alive. Cron: "@reboot" and "* * * * *".
# Only one copy runs (flock); restart = kill the pid in shared/server.pid.
set -u
APP="${APP:-$HOME/projects/formygirl}"
mkdir -p "$APP/shared/logs"
exec 9>"$APP/shared/run.lock"
flock -n 9 || exit 0
while true; do
  cd "$APP/current" || { sleep 10; continue; }   # re-resolve the symlink every start
  node --env-file="$APP/shared/.env" server/server.mjs >>"$APP/shared/logs/server.log" 2>&1 &
  echo $! >"$APP/shared/server.pid"
  wait $!
  echo "$(date -Is) server exited ($?), restarting" >>"$APP/shared/logs/server.log"
  sleep 2
done
