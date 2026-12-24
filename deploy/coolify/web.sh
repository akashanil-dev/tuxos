#!/bin/sh
set -eu
node deploy/check-release.mjs .
node deploy/publish-linux-lab.mjs linux-lab /store/linux-lab
exec caddy run --config /app/Caddyfile --adapter caddyfile
