#!/bin/sh
mount -t proc proc /proc 2>/dev/null || true
mount -t sysfs sysfs /sys 2>/dev/null || true
mount -t devtmpfs devtmpfs /dev 2>/dev/null || true
mkdir -p /dev/pts /run
mount -t devpts devpts /dev/pts 2>/dev/null || true
hostname linux-lab
printf '127.0.0.1 localhost linux-lab\n::1 localhost\n' > /etc/hosts
if [ -d /sys/class/net/eth0 ]; then
    /sbin/tuxos-network && echo 'nameserver 192.168.86.1' > /etc/resolv.conf
fi
export TERM=xterm-256color
chown tux:tty /dev/ttyS0
stty cols 80 rows 24 < /dev/ttyS0
printf '\033[2J\033[HWelcome to TuxOS Linux Lab\n\n'
printf 'Real Debian Linux / i386. Packages come from Debian.\n'
printf 'Use your local Linux password for sudo. Typed passwords are hidden.\n'
printf 'Try: sudo apt install nano cmatrix tree jq git python3 cowsay lolcat neofetch\n'
printf 'Your files and installations belong to this browser. They are kept by themselves.\n\n'
while true; do
    setsid -c /sbin/tuxos-session < /dev/ttyS0 > /dev/ttyS0 2>&1
done
