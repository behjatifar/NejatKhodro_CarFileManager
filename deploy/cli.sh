#!/usr/bin/env bash
# Runs the server binary with the production settings, for user management and backups:
#   sudo -u file-app /opt/file-app/cli.sh user add ali --name "Ali"
#   sudo -u file-app /opt/file-app/cli.sh user list
set -euo pipefail
ENV_FILE=${ENV_FILE:-/etc/file-app.env}
BIN=${BIN:-/opt/file-app/file-app}
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a
exec "$BIN" "$@"
