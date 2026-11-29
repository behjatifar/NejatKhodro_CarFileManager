#!/usr/bin/env bash
# Build the frontend and the Go binary on your machine and upload both.
# Usage: deploy/deploy.sh user@server      (needs pnpm, go, rsync, ssh; user may use sudo)
set -euo pipefail

HOST=${1:?usage: deploy/deploy.sh user@server}
cd "$(dirname "$0")/.."

pnpm install --frozen-lockfile
pnpm build

# Pure Go (no CGO), so it cross-compiles from Windows/macOS/Linux to a Linux server.
(cd server && GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o ../file-app.bin ./cmd/server)

rsync -az --delete dist/ "$HOST:/opt/file-app/dist/"
rsync -az file-app.bin "$HOST:/opt/file-app/file-app.new"
rsync -az deploy/backup.sh deploy/cli.sh "$HOST:/opt/file-app/"
# -t: sudo may ask for the server password, which needs a terminal
ssh -t "$HOST" 'chmod +x /opt/file-app/backup.sh /opt/file-app/cli.sh && sudo mv /opt/file-app/file-app.new /opt/file-app/file-app && sudo systemctl restart file-app && sleep 1 && curl -fsS http://127.0.0.1:8080/api/health && echo'
rm -f file-app.bin
