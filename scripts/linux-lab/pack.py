#!/usr/bin/env python3
"""Convert a Docker export into v86's documented JSON/HTTP 9p format.

Files are addressed by full SHA-256; identical bytes are stored only once.
Never extracts container paths onto the host filesystem.
"""
import hashlib
import json
from pathlib import Path, PurePosixPath
import sys
import tarfile

archive, output = map(Path, sys.argv[1:3])
output.mkdir(parents=True, exist_ok=True)
objects = output / 'objects'
objects.mkdir(exist_ok=True)
roots = []
files = []
size = 0
packages = []
with tarfile.open(archive) as source:
    directories = {'': files}
    members = sorted(source.getmembers(), key=lambda item: (len(PurePosixPath(item.name).parts), item.name))
    for item in members:
        path = PurePosixPath(item.name)
        if not path.parts:
            continue
        if path.is_absolute() or '..' in path.parts:
            raise ValueError(f'Unsafe archive path: {path}')
        if path.parts[0] in ('dev', 'proc', 'sys') and len(path.parts) > 1:
            continue
        if not (item.isdir() or item.isfile() or item.issym() or item.islnk()):
            continue
        parent = str(path.parent)
        parent = '' if parent == '.' else parent
        entry = [path.name, item.size, 0, item.mode, item.uid, item.gid]
        if item.isdir():
            entry[3] |= 0o040000
            entry.append([])
            directories[str(path)] = entry[6]
        elif item.issym():
            entry[3] |= 0o120000
            entry.append(item.linkname)
        else:
            data = source.extractfile(item).read()
            digest = hashlib.sha256(data).hexdigest()
            entry[1] = len(data)
            entry[3] |= 0o100000
            entry.append(digest + '.bin')
            target = objects / entry[6]
            if not target.exists():
                target.write_bytes(data)
                size += len(data)
            if str(path) in ('boot/vmlinuz-virt', 'boot/initramfs-virt'):
                (output / path.name).write_bytes(data)
            if str(path) == 'opt/tuxos/catalog.json':
                catalog = json.loads(data)
                roots, packages = catalog['roots'], catalog['packages']
        directories[parent].append(entry)
    # Bound the whole repository closure, stronger than a per-package archive cap.
    installed_bytes = sum(pkg['installedBytes'] for pkg in packages)
    if any(pkg['installedBytes'] > 64 * 1024 * 1024 for pkg in packages):
        raise ValueError('Package exceeds the 64 MiB installed-size budget')
    if installed_bytes > 192 * 1024 * 1024:
        raise ValueError(f'Package closure exceeds the 192 MiB installed-size budget: {installed_bytes}')
    if size > 128 * 1024 * 1024:
        raise ValueError(f'Shared store exceeds the 128 MiB budget: {size}')

tree = {'version': 3, 'size': size, 'fsroot': files}
raw = json.dumps(tree, separators=(',', ':')).encode()
(output / 'fs.json').write_bytes(raw)
(output / 'catalog.json').write_text(json.dumps({'roots': roots, 'packages': packages, 'installedBytes': installed_bytes, 'sharedBytes': size}, indent=2) + '\n')
print(json.dumps({'objectsBytes': size, 'packageInstalledBytes': installed_bytes, 'packages': len(packages)}))
