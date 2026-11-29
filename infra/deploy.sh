#!/usr/bin/env bash
# Run as ubuntu from /opt/vynance after pushing the intended revision.
set -euo pipefail
cd /opt/vynance
exec 9>/opt/vynance/.git/deploy.lock
flock -n 9 || { echo 'Another deployment is running.' >&2; exit 1; }
git pull --ff-only origin main
bun install --frozen-lockfile --ignore-scripts
# Validate all workspaces locally before pushing. Avoid parallel TypeScript
# processes on the 2 GB production host; the web build still runs its typecheck.
bun run --cwd apps/web build
# Explicit env path: drizzle-kit runs with packages/db as its cwd.
bun --env-file=/opt/vynance/.env run --cwd packages/db db:migrate
release="/var/www/vynance-releases/$(git rev-parse --short HEAD)-$(date +%s)"
sudo install -d -m 755 "$release"
sudo cp -a apps/web/dist/. "$release/"
sudo chown -R root:root "$release"
sudo chmod -R a+rX "$release"
sudo install -m 644 infra/systemd/vynance-api.service infra/systemd/vynance-worker.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable vynance-api vynance-worker
sudo systemctl restart vynance-api vynance-worker
for attempt in $(seq 1 30); do
    if curl --fail --silent http://127.0.0.1:12081/api/v1/health >/dev/null; then
        sudo ln -s "$release" /var/www/vynance.next
        sudo mv -Tf /var/www/vynance.next /var/www/vynance
        sudo systemctl is-active vynance-api vynance-worker
        git rev-parse HEAD
        exit 0
    fi
    sleep 2
done
echo 'API health check failed; previous frontend release retained.' >&2
exit 1
