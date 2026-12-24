"""Run as root on the deployment host. Back up WAL safely and verify the copy."""
import datetime
import os
from pathlib import Path
import sqlite3
import sys

os.umask(0o077)
root = Path('/data/tuxos')
folder = root / 'backups'
source = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'production/database/tuxos.db'
now = datetime.datetime.now(datetime.timezone.utc)
target = folder / now.strftime('tuxos-%Y%m%dT%H%M%S%fZ.db')
temp = target.with_suffix('.partial')
with sqlite3.connect(source.as_uri() + '?mode=ro', uri=True) as live, sqlite3.connect(temp) as copy:
    live.backup(copy)
    if copy.execute('PRAGMA integrity_check').fetchall() != [('ok',)] or copy.execute('PRAGMA foreign_key_check').fetchone():
        raise RuntimeError('Invalid SQLite backup')
    for table in ['users', 'sessions', 'saves']:
        copy.execute(f'SELECT count(*) FROM {table}').fetchone()
    copy.execute('PRAGMA wal_checkpoint(TRUNCATE)')
copy.close()
temp.rename(target)
print(target)
if len(sys.argv) == 1:
    for old in folder.glob('tuxos-????????T????????????Z.db'):
        if now.timestamp() - old.stat().st_mtime > 30 * 86400:
            old.unlink()
