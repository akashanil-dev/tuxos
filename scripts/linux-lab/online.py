"""Choose which of Debian's packages Linux Lab offers online, and write their index.

Debian 12 lists over 60,000 packages. The lab's emulated processor needs most of a minute to read them all for
every apt command, and most could not run there: they need a graphical desktop, background services or more memory
than the lab has. This keeps terminal programs that fit, with everything they depend on. Entries are copied from
Debian unchanged, so each package's checksum is still Debian's own.
"""
import re
import sys

MIB = 1024 * 1024
MAX_PACKAGE = 64 * MIB      # Unpacked, as for the bundled packages.
MAX_INSTALL = 128 * MIB     # Unpacked, with everything it needs that a fresh lab lacks.
MAX_DOWNLOAD = 40 * MIB
SECTIONS = {'admin', 'comm', 'editors', 'education', 'games', 'graphics', 'interpreters', 'net', 'shells', 'sound', 'text', 'utils', 'vcs', 'video'}
# From sections that are otherwise mostly libraries or specialist tools.
EXTRA = {'make', 'cmake', 'gcc', 'g++', 'gdb', 'strace', 'ltrace', 'build-essential', 'shellcheck', 'sqlite3', 'redis-tools', 'mariadb-client',
         'postgresql-client', 'nginx-light', 'nginx', 'apache2', 'lynx', 'w3m', 'links', 'elinks', 'mutt', 'neomutt', 'bc', 'dc', 'units',
         'octave', 'gnuplot-nox', 'nodejs', 'php-cli', 'golang-go', 'rustc', 'python3-pip', 'python3-venv', 'python3-requests',
         'cloc', 'ctags', 'universal-ctags', 'fortune-mod', 'fortunes', 'cowsay', 'bsdgames', 'hollywood', 'sl', 'lolcat', 'neofetch'}
# A package that needs one of these wants a desktop, a running service manager, or hardware the lab lacks.
IMPOSSIBLE = re.compile(r'^(libx11-6|libwayland-client0|libgtk.*|libqt[456].*|libsdl.*|libgl1.*|libegl1|tk\d?.*|libtk.*|python3-tk|'
                        r'xserver-.*|x11-.*|xterm|systemd|init|libpam-systemd|dbus|.*-dkms|linux-(image|headers|source|modules).*|'
                        r'default-jre.*|openjdk-.*|mono-runtime.*|grub.*|initramfs-tools|udev|kmod|libasound2|libpulse0)$')
SUFFIX = re.compile(r'(-dev|-dbg|-dbgsym|-doc|-docs|-data-extra|-examples|-source|-udeb|-l10n.*|-i18n)$')


def parse(text):
    for block in text.split('\n\n'):
        if not block.strip():
            continue
        fields, key = {}, None
        for line in block.split('\n'):
            if line[:1] in ' \t':
                continue
            key, _, value = line.partition(':')
            fields[key] = value.strip()
        fields['raw'] = block.strip('\n')
        yield fields


def groups(package):
    """Dependencies as lists of alternatives, by name only: a stable release is consistent with itself."""
    for field in ('Pre-Depends', 'Depends'):
        for clause in filter(None, package.get(field, '').split(',')):
            yield [re.split(r'[\s(:\[]', option.strip(), maxsplit=1)[0] for option in clause.split('|')]


def choose(packages, installed):
    """Every offered package name. `installed` holds what a fresh lab already has."""
    by_name = {}
    for package in packages:
        by_name.setdefault(package['Package'], package)
    providers = {}
    for package in by_name.values():
        for name in re.findall(r'(?:^|,)\s*([^\s(,]+)', package.get('Provides', '')):
            providers.setdefault(name, []).append(package['Package'])
    size = lambda p: int(p.get('Installed-Size', 0)) * 1024

    def usable(name):
        package = by_name.get(name)
        return package and not IMPOSSIBLE.match(name) and size(package) <= MAX_PACKAGE and int(package['Size']) <= MAX_DOWNLOAD

    def closure(name):
        """What installing `name` adds, or None when it cannot be installed here."""
        found, queue, total = set(), [name], 0
        while queue:
            current = queue.pop()
            if current in found or current in installed:
                continue
            if not usable(current):
                return None
            found.add(current)
            total += size(by_name[current])
            if total > MAX_INSTALL:
                return None
            for options in groups(by_name[current]):
                candidates = [c for option in options for c in ([option] if option in by_name else []) + sorted(providers.get(option, []))]
                if any(c in found or c in installed for c in candidates):
                    continue
                pick = next((c for c in candidates if usable(c)), None)
                if pick is None:
                    return None
                queue.append(pick)
        return found

    offered = set()
    for name, package in by_name.items():
        if (name not in EXTRA and package.get('Section', '').split('/')[-1] not in SECTIONS) or SUFFIX.search(name) or name in offered:
            continue
        offered |= closure(name) or set()
    return by_name, offered


def main(index, status, output):
    installed = {p['Package'] for p in parse(open(status, encoding='utf-8').read()) if ' installed' in p.get('Status', '')}
    by_name, offered = choose(parse(open(index, encoding='utf-8').read()), installed)
    names = sorted(offered)
    with open(output, 'w', encoding='utf-8') as file:
        file.write(''.join(by_name[name]['raw'] + '\n\n' for name in names))
    print(f'Online catalogue: {len(names)} of {len(by_name)} Debian packages')
    missing = [name for name in ('sl', 'htop', 'figlet', 'vim', 'git', 'fortune-mod', 'curl', 'wget', 'tmux', 'ripgrep') if name not in offered]
    if missing:
        raise SystemExit(f'The online catalogue lost packages people expect: {missing}')


if __name__ == '__main__':
    main(*sys.argv[1:])
