# v86's tested 32-bit boot kernel; the userspace and package manager below are Debian.
FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS kernel
RUN apk add --no-cache linux-virt && mkinitfs -F 'base virtio 9p' "$(cat /usr/share/kernel/virt/kernel.release)"

FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS repository
# Resolve against the pristine runtime, before installing repository-build tools.
RUN apt-get update && mkdir -p /opt/tuxos/repo \
    && apt-get install --download-only --no-install-recommends -y sudo nano cmatrix tree jq git python3 cowsay lolcat neofetch \
    && cp /var/cache/apt/archives/*.deb /opt/tuxos/repo/ \
    && cd /opt/tuxos/repo && apt-get download bash
RUN apt-get install --no-install-recommends -y apt-utils gnupg python3
COPY catalog.py /tmp/catalog.py
RUN cd /opt/tuxos/repo \
    && apt-ftparchive packages . > Packages \
    && apt-ftparchive release . > Release \
    && export GNUPGHOME="$(mktemp -d)" \
    && gpg --batch --passphrase '' --quick-generate-key 'TuxOS offline package repository' rsa2048 sign 0 \
    && gpg --batch --yes --clearsign -o InRelease Release \
    && gpg --batch --export > /opt/tuxos/repository.gpg \
    && rm -rf "$GNUPGHOME" \
    && python3 /tmp/catalog.py > /opt/tuxos/catalog.json

FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e
COPY --from=kernel /boot/vmlinuz-virt /boot/vmlinuz-virt
COPY --from=kernel /boot/initramfs-virt /boot/initramfs-virt
COPY --from=repository /opt/tuxos /opt/tuxos
COPY init.sh /sbin/tuxos-init
COPY start-session.sh /sbin/tuxos-session
COPY profile.sh /etc/tuxos-profile
RUN chmod 755 /sbin/tuxos-init /sbin/tuxos-session \
    && rm -f /etc/apt/sources.list.d/* \
    && printf 'deb [signed-by=/opt/tuxos/repository.gpg] file:/opt/tuxos/repo ./\n' > /etc/apt/sources.list \
    && printf 'APT::Install-Recommends "false";\nAPT::Install-Suggests "false";\n' > /etc/apt/apt.conf.d/90tuxos \
    && printf 'path-exclude=/usr/share/locale/*\npath-exclude=/usr/share/man/*\n' > /etc/dpkg/dpkg.cfg.d/90tuxos \
    && rm -rf /usr/share/locale/* /usr/share/man/* /var/lib/apt/lists/* \
    && apt-get update && apt-get install --no-install-recommends -y sudo \
    && useradd --create-home --uid 1000 --shell /bin/bash --groups sudo tux \
    && printf 'Defaults:tux timestamp_timeout=5\ntux ALL=(ALL:ALL) ALL\n' > /etc/sudoers.d/90-tuxos \
    && chmod 0440 /etc/sudoers.d/90-tuxos && visudo -cf /etc/sudoers \
    && mkdir -m 0700 /var/lib/tuxos \
    && printf '. /etc/tuxos-profile\n' > /home/tux/.bash_profile \
    && cp /home/tux/.bash_profile /root/.bash_profile \
    && chown tux:tux /home/tux/.bash_profile
