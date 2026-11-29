#!/usr/bin/env bash
# Daily consistent backup of the SQLite database (safe while the server is running).
# Runs as the file-app user from /etc/cron.d/file-app. Copy the .gz files off this machine too.
set -euo pipefail

ENV_FILE=${ENV_FILE:-/etc/file-app.env}
BIN=${BIN:-/opt/file-app/file-app}
DEST_DIR=${DEST_DIR:-/var/lib/file-app/backups}
KEEP_DAYS=${KEEP_DAYS:-14}

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

mkdir -p "$DEST_DIR"
chmod 700 "$DEST_DIR"
out="$DEST_DIR/app-$(date +%F-%H%M).db"
"$BIN" backup "$out"
gzip -f "$out"
find "$DEST_DIR" -name 'app-*.db.gz' -mtime +"$KEEP_DAYS" -delete
