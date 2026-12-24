# v86's tested 32-bit boot kernel; the userspace and package manager below are Debian.
FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS kernel
RUN apk add --no-cache linux-virt && mkinitfs -F 'base virtio 9p' "$(cat /usr/share/kernel/virt/kernel.release)"

# What a fresh lab has before any package is installed.
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS pristine

# Use native networking and tools, but resolve against the untouched i386 guest.
FROM --platform=$BUILDPLATFORM debian:bookworm-slim AS repository
COPY --from=pristine /var/lib/dpkg/status /tmp/status
RUN apt-get update && apt-get install --no-install-recommends -y apt-utils gnupg python3
RUN printf 'APT::Architecture "i386";\n#clear APT::Architectures;\nAPT::Architectures { "i386"; };\nDir::State::status "/tmp/status";\n' > /etc/apt/apt.conf.d/99guest \
    && apt-get -o APT::Update::Error-Mode=any update && mkdir -p /opt/tuxos/repo \
    && apt-get install --download-only --no-install-recommends -y sudo nano cmatrix tree jq git python3 cowsay lolcat neofetch \
    && cp /var/cache/apt/archives/*.deb /opt/tuxos/repo/ \
    && cd /opt/tuxos/repo && apt-get download bash:i386
COPY catalog.py online.py /tmp/
RUN cd /opt/tuxos/repo \
    && apt-ftparchive packages . > Packages \
    && apt-ftparchive release . > Release \
    && export GNUPGHOME="$(mktemp -d)" \
    && gpg --batch --passphrase '' --quick-generate-key 'TuxOS offline package repository' rsa2048 sign 0 \
    && gpg --batch --yes --clearsign -o InRelease Release \
    && gpg --batch --export > /opt/tuxos/repository.gpg \
    && mkdir /opt/tuxos-online && cd /opt/tuxos-online \
    && /usr/lib/apt/apt-helper cat-file /var/lib/apt/lists/*_debian_dists_bookworm_main_binary-i386_Packages* > /tmp/Packages \
    && python3 /tmp/online.py /tmp/Packages /tmp/status Packages && gzip -9nk Packages \
    && apt-ftparchive -o APT::FTPArchive::Release::Origin=Debian -o APT::FTPArchive::Release::Codename=tuxos/ release . > /tmp/Release \
    && rm Packages \
    && gpg --batch --yes --clearsign -o InRelease /tmp/Release \
    && cd /opt/tuxos/repo \
    && rm -rf "$GNUPGHOME" \
    && python3 /tmp/catalog.py > /opt/tuxos/catalog.json

# The runner blocks the 32-bit audit socket used by useradd. Prepare the
# guest's account files with native shadow-utils, keeping its password locked.
FROM --platform=$BUILDPLATFORM debian:bookworm-slim AS account
COPY --from=pristine /etc/ /guest/etc/
RUN useradd --prefix /guest --no-create-home --uid 1000 --shell /bin/bash --groups sudo tux

FROM pristine
COPY --from=account /guest/etc/passwd /guest/etc/shadow /guest/etc/group /guest/etc/gshadow /etc/
COPY --from=kernel /boot/vmlinuz-virt /boot/vmlinuz-virt
COPY --from=kernel /boot/initramfs-virt /boot/initramfs-virt
COPY --from=repository /opt/tuxos /opt/tuxos
COPY init.sh /sbin/tuxos-init
COPY network.pl /sbin/tuxos-network
COPY start-session.sh /sbin/tuxos-session
COPY profile.sh /etc/tuxos-profile
RUN chmod 755 /sbin/tuxos-init /sbin/tuxos-network /sbin/tuxos-session \
    && rm -f /etc/apt/sources.list.d/* /etc/apt/apt.conf.d/docker-clean \
    && printf 'deb [signed-by=/opt/tuxos/repository.gpg] file:/opt/tuxos/repo ./\n' > /etc/apt/sources.list \
    && printf 'APT::Install-Recommends "false";\nAPT::Install-Suggests "false";\nAPT::Keep-Downloaded-Packages "false";\nAcquire::http::Pipeline-Depth "0";\n' > /etc/apt/apt.conf.d/90tuxos \
    && printf 'path-exclude=/usr/share/locale/*\npath-exclude=/usr/share/man/*\n' > /etc/dpkg/dpkg.cfg.d/90tuxos \
    && rm -rf /usr/share/locale/* /usr/share/man/* /var/lib/apt/lists/* \
    && apt-get update && apt-get install --no-install-recommends -y sudo \
    && cp -a /etc/skel /home/tux && chown -R tux:tux /home/tux \
    && printf 'Defaults:tux timestamp_timeout=5\ntux ALL=(ALL:ALL) ALL\n' > /etc/sudoers.d/90-tuxos \
    && chmod 0440 /etc/sudoers.d/90-tuxos && visudo -cf /etc/sudoers \
    && mkdir -m 0700 /var/lib/tuxos \
    && rm -f /var/cache/apt/*.bin /var/cache/apt/archives/*.deb \
    && printf '# Many more packages, downloaded from Debian when you install them.\ndeb [signed-by=/opt/tuxos/repository.gpg] http://deb.debian.org/debian tuxos/\n' >> /etc/apt/sources.list \
    && printf '. /etc/tuxos-profile\n' > /home/tux/.bash_profile \
    && cp /home/tux/.bash_profile /root/.bash_profile \
    && chown tux:tux /home/tux/.bash_profile
