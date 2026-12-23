"""Record verified Debian archive metadata; run only in the repository build stage."""
import hashlib
import json
from pathlib import Path
import subprocess

packages = []
for path in sorted(Path('/opt/tuxos/repo').glob('*.deb')):
    fields = {}
    for line in subprocess.check_output(['dpkg-deb', '--field', str(path)], text=True).splitlines():
        if line and not line[0].isspace() and ': ' in line:
            key, value = line.split(': ', 1)
            fields[key] = value
    packages.append({
        'name': fields['Package'], 'version': fields['Version'],
        'source': fields.get('Source', fields['Package']),
        'url': fields.get('Homepage', ''),
        'installedBytes': int(fields.get('Installed-Size', '0')) * 1024,
        'archiveBytes': path.stat().st_size,
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
    })
print(json.dumps({'roots': ['nano', 'cmatrix', 'tree', 'jq', 'bash', 'git', 'python3', 'cowsay', 'lolcat', 'neofetch'], 'packages': packages}))
