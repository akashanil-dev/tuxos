import hashlib
import io
import json
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest


class PackTest(unittest.TestCase):
    def pack(self, entries):
        work = tempfile.TemporaryDirectory(prefix='tuxos-pack-test-')
        self.addCleanup(work.cleanup)
        root = Path(work.name)
        with tarfile.open(root / 'root.tar', 'w') as archive:
            for name, data in entries:
                item = tarfile.TarInfo(name)
                if data is None:
                    item.type = tarfile.DIRTYPE
                    item.mode = 0o755
                    archive.addfile(item)
                else:
                    item.size = len(data)
                    item.mode = 0o644
                    archive.addfile(item, io.BytesIO(data))
        result = subprocess.run(['python3', str(Path(__file__).with_name('pack.py')), str(root / 'root.tar'), str(root / 'image')], capture_output=True, text=True)
        return result, root / 'image'

    def test_deduplicates_contents_and_accepts_archive_root(self):
        result, image = self.pack([('.', None), ('usr', None), ('usr/one', b'hello'), ('usr/two', b'hello')])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual([p.name for p in (image / 'objects').iterdir()], [hashlib.sha256(b'hello').hexdigest() + '.bin'])
        tree = json.loads((image / 'fs.json').read_text())
        self.assertEqual(tree['fsroot'][0][6][0][6], tree['fsroot'][0][6][1][6])

    def test_rejects_host_path_traversal(self):
        for name in ('../escape', '/tmp/escape'):
            result, _ = self.pack([(name, b'hello')])
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Unsafe archive path', result.stderr)

    def test_counts_dependency_installed_size_not_compressed_archive_size(self):
        metadata = json.dumps({'roots': ['large'], 'packages': [{'name': 'large', 'installedBytes': 67108865}]}).encode()
        result, _ = self.pack([('opt', None), ('opt/tuxos', None), ('opt/tuxos/catalog.json', metadata)])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('64 MiB installed-size budget', result.stderr)

    def test_bounds_the_entire_dependency_catalog(self):
        metadata = json.dumps({'roots': ['tool'], 'packages': [{'name': str(i), 'installedBytes': 64 * 1024 * 1024} for i in range(4)]}).encode()
        result, _ = self.pack([('opt', None), ('opt/tuxos', None), ('opt/tuxos/catalog.json', metadata)])
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('192 MiB installed-size budget', result.stderr)


if __name__ == '__main__':
    unittest.main()
