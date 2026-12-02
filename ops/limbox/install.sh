#!/usr/bin/env bash
# One-time setup on the server (no root needed): bash install.sh
set -eu
APP="${APP:-$HOME/projects/formygirl}"
REPO="${REPO:-https://github.com/dev-limucc/formygirl.git}"
mkdir -p "$APP"/{bin,releases,shared/data,shared/models,shared/logs}
[ -d "$APP/repo/.git" ] || git clone -q "$REPO" "$APP/repo"
cp "$APP/repo/ops/limbox/run.sh" "$APP/repo/ops/limbox/update.sh" "$APP/bin/"
chmod +x "$APP"/bin/*.sh
if [ ! -f "$APP/shared/.env" ]; then
  umask 077
  cat >"$APP/shared/.env" <<ENV
PORT=5680
HOST=127.0.0.1
PUBLIC_URL=https://formygirl.limucc.dev
DATA_DIR=$APP/shared/data
MODELS_DIR=$APP/shared/models
TG_BOT_TOKEN=
TG_CHAT_ID=
ENV
fi
( crontab -l 2>/dev/null | grep -v "projects/formygirl/bin/" ; \
  echo "@reboot   $APP/bin/run.sh"; echo "* * * * * $APP/bin/run.sh"; echo "*/2 * * * * $APP/bin/update.sh" ) | crontab -
( setsid nohup "$APP/bin/run.sh" >/dev/null 2>&1 & )   # don't wait a minute for cron
"$APP/bin/update.sh" --force || true
echo "links:"; cd "$APP/current" && node --env-file="$APP/shared/.env" server/server.mjs --links
