# Linux Lab: real packages with bounded shared storage

Open **Linux Lab** from the desktop. It starts by itself. The lab runs an actual
Debian 12 i386 userspace on a real Linux machine through v86 in a browser worker. The **Programs** menu runs
`sudo apt install NAME`; `sudo apt remove NAME` removes packages. The teaching terminal still uses
its existing apt simulation. Linux Lab has a separate filesystem and terminal.

When the practice Terminal cannot run a command, option or piece of shell syntax that the Lab can, it offers
**Try it in real Linux**. That opens the Lab with the line typed in, waiting for Enter; it is never run automatically.
Programs that ship as Lab packages get an `apt install` in front. Commands the Lab lacks as well (`ps`, `top`, `man`,
anything needing a network) get no offer. The list is in `modules/terminal/src/real-linux.ts`, and
`npm run linux-lab:test` checks it against the machine. Lesson terminals never offer it, because lessons cannot see
what happens in the Lab. **New terminal** at the top of a Terminal window opens either kind.

The first catalog contains **nano, cmatrix, tree, jq, bash, git, python3, cowsay, lolcat and neofetch**,
plus their dependencies. Optional tools require installation before use; Bash is part of the Debian base. These come
with the image and install without any network.

## Online packages

Nearly 10,000 more packages can be installed with the same `sudo apt install NAME`. They are Debian's own files,
fetched through one store that every lab shares:

1. apt in the guest asks for `http://deb.debian.org/...`. The emulated network card hands web requests to
   `apps/web/src/linux-lab/network.ts`; nothing else leaves the guest.
2. The list of packages (`InRelease`, `Packages.gz`) is part of the image. Packages go to `GET /api/packages`
   (`apps/api/src/packages.ts`), which accepts only Debian 12 i386 package paths.
3. The first request for a file fetches it from Debian over HTTPS. Later ones, from anyone, get the stored copy.
   At the size limit (5 GB by default) the files unused for longest are deleted, and fetched again if needed.

The store holds downloads only. Installed programs and files stay in each visitor's own machine, in their browser.
It is off unless `PACKAGE_STORE_PATH` is set, and `.env.example` lists its limits: total size, requests per minute and
megabytes per day for each visitor. While it is off or unreachable, the packages in the image still install.

`scripts/linux-lab/online.py` chooses the list. Debian has over 60,000 packages, and reading them all takes the
emulated processor most of a minute for every apt command. The list keeps terminal programs that fit in the lab, with
their dependencies, and leaves out ones needing a desktop, sound, services or more memory. It is signed with the
image's own key; apt then checks every package against the checksum Debian published.

Known limits: it covers Debian's main archive, not its security updates. Debian removes old versions from its servers
at each point release, so rebuild the image then; until that happens, a replaced package installs only if the store
still has it. There is no other internet access: `git clone`, `curl` and `pip install` cannot reach any site.
Machines saved before this feature have no network card and stay offline.

To try it locally, set `PACKAGE_STORE_PATH=data/packages` for the API and run `npm run linux-lab:build`. With the API
running, `PACKAGE_API=http://localhost:8787 npm run linux-lab:test` includes a real download.

## The ready-made machine

`scripts/linux-lab/prepare.mjs` boots the image once at build time and saves it at the shell prompt,
with neofetch and cmatrix installed. A new workspace resumes that snapshot
(`<image>/ready-<sha>.bin`, about 17 MiB) instead of downloading a kernel and booting, so the prompt
appears within a few seconds rather than about half a minute. The worker checks its SHA-256, sets the clock,
and falls back to a normal boot if the file is missing or damaged.

You are **tux** (UID 1000) in `/home/tux`. In a ready-made machine `sudo` needs no password: every
visitor starts from the same snapshot, so a shared password would protect nothing. Plain `apt install`
and writes under `/root` are still denied without `sudo`. The machine reaches nothing but Debian packages, and
root in it controls only that machine.

The fallback boot still asks you to choose a separate Linux password with Debian's `passwd`, and `sudo`
then asks for it. Saves made that way, including older ones, keep working. Do not reuse your account
password. Backups contain the full VM memory and any guest password hash, so treat them as private.

## What is shared

The host stores each immutable file once under
`/linux-lab/objects/<full-sha256>.bin`. Each versioned image has a filesystem index
that references those objects. Every browser fetches from the same store; installing
a package does not allocate a server-side copy for that user. Browsers still download
and cache the bytes they use. Bandwidth and client storage are separate costs.

The Debian image has about **127.0 MiB** of immutable filesystem objects, plus
boot assets and its filesystem index. The 70 catalog archives have about
**176.6 MiB** of combined installed size. The locally retained Alpine and Debian
images together occupy about **188.4 MiB** of unique file contents. Files that differ between releases
consume additional shared storage; unchanged objects are reused. The publisher
also hard-links identical boot assets and retained copies, preserving their URLs
and bytes. The 256 MiB budget counts unique shared contents plus the active
manifest. The shared store therefore needs a filesystem supporting hard links;
files must be replaced atomically, never edited in place.

| Limit | Enforcement |
| --- | --- |
| 64 MiB unpacked per package | Image build checks Debian `Installed-Size` metadata |
| 192 MiB unpacked catalog, including dependencies | Image build sums the entire curated catalog |
| 128 MiB immutable filesystem objects per image | Image build rejects larger exports |
| 256 MiB entire hosted Linux store, including retained versions | Build and deploy publisher reject growth before publishing |
| 128 MiB guest RAM | v86 runtime configuration |
| 512 MiB uncompressed session | Save and bounded restore validation |
| 160 MiB compressed save per local profile | Save/import validation |
| 640 MiB all profiles' saves in this browser | Atomic IndexedDB transaction |

The guest RAM setting is not total browser memory usage: emulation, filesystem
caches and snapshot compression need more. Save limits are not a live filesystem
quota; a program can create data that makes its session too large to save.

## Private state and recovery

The machine is kept by itself: a few seconds after a command finishes (at most every 20 seconds, less often for a
big machine), when the page is hidden, and when the window closes. Closing never asks. The window goes at once and
the worker finishes in the background, first ending a program that is still running, as closing a terminal does.
Opening the Lab again waits for that. If the latest changes could not be kept, the Lab says so when it next opens;
a program that cannot be ended or a machine over the limit are the known cases. Reloading or closing the whole tab
can lose the last few seconds. `exit` closes the window.

A save is a compressed v86 snapshot, including CPU/RAM, cached filesystem data and file changes. Linux pauses for
about 0.2 seconds while its memory is copied; compression follows while it runs. A fresh machine takes about 25 MiB, one with git 78, one
with every bundled program 96. No Linux session data is sent to the TuxOS account API or included in its 4 MiB save.

IndexedDB stores sessions by TuxOS profile name on this browser origin. These are
local profiles, not a security boundary between people sharing one browser profile.
Use separate browser profiles for private devices/accounts. Other TuxOS users on
other devices cannot access these local saves through the server.

Web Locks prevent a second tab from running, importing or deleting the same profile
while it is open. Failed writes retain the previous save. Browser storage can be cleared or evicted: **Download a
copy** in the ⋯ menu exports a `.tuxlab` backup, **Use a copy…** restores one and **Start over** deletes the machine.

The terminal follows the window's size: Linux is told at the next prompt with a hidden `stty`, because a serial line
has no resize signal. A full-screen program keeps the size it started with.

Snapshots pin the image and runtime version. Keep referenced image directories and
objects available. A runtime upgrade needs an explicit migration/export strategy;
do not silently restore old snapshots under a new emulator. Browser backups are
version-specific, and ordinary filesystem export to the teaching Files app is not
implemented yet.

## Build and verify locally

Requirements: supported Node/npm, Python 3, Docker capable of running `linux/386`,
and Internet access for the initial build. Browser execution needs HTTPS or
localhost, WebAssembly, module workers, IndexedDB, Web Locks and compression streams.

```sh
npm ci
npm run linux-lab:build
npm run linux-lab:test
npm run check
npm run test:release
npm run build
npx playwright install chromium
npm run linux-lab:test:browser
npm run dev
```

For a focused permissions, sudo, core-package and snapshot check, run
`npm run linux-lab:test -- --core`. The default test also installs and runs the
larger language runtimes and full catalog, which can take many minutes in v86.

To use an already installed Chromium for the browser test:
`TUXOS_CHROMIUM_PATH=/usr/bin/chromium npm run linux-lab:test:browser`.

The image builder pins the Debian base digest, the Alpine boot-kernel builder,
v86 version and BIOS checksum. The kernel/initramfs remain the tested v86-compatible
Alpine build; all guest package management uses real Debian APT/dpkg. APT verifies
upstream signed indexes and archive hashes. A temporary signing key signs the
curated repository Release file; only its public half ships in the guest. Guest
sources use `signed-by`, with no unsigned-repository bypass. Debian package versions
resolve when Docker builds the layer, and `catalog.json` records the actual versions,
hashes and source package names. Copyright notices ship inside the packages. A clean rebuild can resolve newer packages;
this is not a fully reproducible, package-version-locked toolchain.

Generated images live in ignored `apps/web/public/linux-lab/`. A normal frontend
build copies them into `dist`; it does not itself build Linux. Without image assets,
the app says it is unavailable and logs the build command in the console. Dependency/runtime changes require rebuilding
the image too. See `scripts/linux-lab/THIRD-PARTY.txt` for distribution provenance.

## Deployment and retention

CI caches the generated image, runs the real-machine test, builds the frontend, and
runs the Chromium test. It packages Linux assets separately from `release/web`.
Deployment merges the assets into `/opt/tuxos/shared/linux-lab`, then links each
release's `web/linux-lab` to that shared directory. The current Caddy static-file
root follows this link; the supplied Caddyfile adds immutable caching for objects
and versioned images. Its existing `/opt/tuxos` read-only container mount covers
the shared store. No per-user server storage or new API is required.

The publisher verifies content hashes, rejects altered immutable files, checks the
aggregate budget, and switches `manifest.json` atomically only after files exist.
A failed frontend rollout can leave a valid new image retained in the shared store;
old snapshots still use their own pinned image. Release rollback does not delete
the shared store or browser saves.

Saves pin the image but never refer to a ready-made machine, so the publisher keeps only the current
one and does not count old ones against the budget. For everything else there is deliberately no automatic eviction: the server cannot know which old
images are referenced by offline users' saves. When the store reaches its cap,
publication stops. Review versions, announce any retirement and provide an export
path before deleting image metadata or unreferenced objects. Do not run a blanket
cleanup of `/opt/tuxos/shared`. A stale `.publish-lock` after an interrupted publish
requires checking that no publisher is running before removing the lock directory.

To refresh Debian package versions, invalidate the image cache and rebuild the Docker layer
with `--no-cache`, then repeat the real-machine and browser tests before publishing.
Adding a package means changing the Docker catalog, catalog roots, UI buttons and
smoke test, then checking the dependency-inclusive budget again.

Existing Alpine saves remain pinned to their original image. The UI identifies
them and hides Debian install buttons. Export a backup, stop the lab, delete that
local save, and start fresh to use Debian; this does not convert an Alpine filesystem.
Imported Alpine backups can still resume against their retained image.
Earlier Debian saves likewise keep their root-only image and plain APT buttons.
The UI identifies these saves; export, stop, delete the local save, and start a
new workspace to get tux and sudo. Importing an old backup resumes its original
identity model rather than silently modifying the saved machine.
No existing saved VM is rewritten automatically.

The pinned v86 runtime reports zero-length newly created symlinks. Debian's
`update-alternatives` uses that length for `readlink`, so package removal can fail
with `EINVAL`. `apps/web/src/linux-lab/filesystem.ts` corrects symlink sizes to the
UTF-8 target length on creation, initial load and snapshot restore. Tests exercise
the actual v86 filesystem and Nano removal after restoring a saved machine.
