# TuxOS on Coolify

The shared host Caddy handles TLS. It proxies only Cloudflare requests to the production
web socket. The inner Caddy serves the SPA and proxies the API over a separate socket.
There are no published container ports. Keep AI features off unless explicitly enabled.

## Host setup

- Use ARM64 Docker with the systemd cgroup driver. Install `tuxosapi.slice` under
  `/etc/systemd/system` and reload systemd. Confirm the API is in that slice, private
  traffic is blocked and Docker DNS at 127.0.0.11 works.
- Keep the existing /run/tuxos host mount on edge Caddy. Use tmpfiles.d to create
  /run/tuxos/production (0700, tuxos:tuxos) and /run/tuxos/staging (2750, tuxos:ubuntu).
  The staging group is the SSH operator. Neither socket should be public.
- Under /data/tuxos/{staging,production} create database, ipc, packages and linux-lab
  directories owned by UID 996 and GID 989 with mode 0700. Keep /data/tuxos itself
  and its backups directory root-only. Use a verified backup for the initial database.
- Render compose.yaml separately per Coolify service. Replace ENVIRONMENT with staging
  or production and REVISION with the tested full commit SHA. For automatic deployment
  use the production tag and set pull_policy to always on both services. Give the server
  Docker account read access to the private GHCR package. Keep the web and API images identical.
- Render edge.caddy with the current Cloudflare IPv4 and IPv6 ranges, validate the complete
  Caddyfile, then reload it. Keep this list current as Cloudflare changes its ranges.
- Install backup.py at /data/tuxos/backup.py and the service and timer under
  /etc/systemd/system. Enable tuxos-backup.timer. The timer keeps 30 days of checked
  SQLite snapshots on this server. Keep a separate encrypted off-host copy too.

## Test and release

CI builds the i386 guest on x86, exercises the VM, tests the application, checks the
recovery release, and publishes an ARM64 image tagged with the commit. A clean CI
workspace matters because local Linux Lab directories can contain historical images.
The web entrypoint merges only the new bundle into the persistent store. Never remove
versioned images referenced by saves. Review capacity before the 256 MiB limit.

Use SSH local forwarding to /run/tuxos/staging/web.sock. Point TUXOS_TEST_URL to the
forwarded HTTP endpoint, set PACKAGE_API=1 and run npm run linux-lab:test:browser.
Run node deploy/coolify/verify.mjs with the origin and expected revision. Use
staging-check.mjs only on a disposable copy, passing the staging socket, private
state file and create on the first invocation, then verify after restart or rollback.

The GitHub repository variable TUXOS_AUTODEPLOY enables the final promotion job.
The coolify-production environment holds COOLIFY_SERVICE_UUID and a deploy-only
COOLIFY_DEPLOY_TOKEN. Keep the environment limited to main. Never give CI host SSH
access. The job promotes only the current main image and verifies the public revision.

## Recovery

Turn off TUXOS_AUTODEPLOY and wait for any running promotion to finish. Take a new
SQLite backup. Verify the previous image with node deploy/check-release.mjs inside
the image against /app, then pin both services to that SHA in Coolify and redeploy.
Verify health, version, login, saves and Linux Lab. The previous release must support
schema 2 and account downgrade protection. A code rollback keeps the current database.
Never replace a live SQLite file while a writer is running or leave mismatched WAL files.
If returning to systemd, stop container writes first and transfer a fresh verified
snapshot to the legacy database location before restarting that service. A pre-cutover
snapshot alone will omit later account activity.
