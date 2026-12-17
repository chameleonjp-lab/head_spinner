"""Exercise the verification body against a tiny Git-style tree without network or credentials."""
import hashlib
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
import textwrap
from unittest import TestCase, main
from unittest.mock import patch
import urllib.request

SITE = 'https://chameleonjp.com/head_spinner/'
REV = 'a' * 40
workflow = Path('.github/workflows/publish.yml').read_text()
body = workflow.split("<<'PY'\n", 1)[1].split('\n          PY\n', 1)[0]
script = compile(textwrap.dedent(body), 'publish.yml', 'exec')
digest = lambda b: hashlib.sha256(b).hexdigest()


class Response(BytesIO):
    def __init__(self, url, data):
        super().__init__(data)
        self.url = url


class PublishedFiles(TestCase):
    def setUp(self):
        self.files = {'src/app.js': b'code', 'style.css': b'style', 'assets/head-spinner-share.jpg': b'image'}
        self.keys = [p + '?v=' + digest(data) for p, data in self.files.items() if p.endswith(('.js','.css'))]
        self.files['index.html'] = ' '.join(self.keys).encode()
        self.calls = set()

    def git(self, args, cwd):
        assert args[0] == 'git'
        if args[1] in ('init', 'fetch'):
            return b''
        if args[1] == 'ls-tree':
            return b''.join(f'100644 blob {n}\t{path}\0'.encode() for n, path in enumerate(self.files))
        assert args[1:3] == ['cat-file','blob']
        return list(self.files.values())[int(args[3])]

    def verify(self, stale=None):
        manifest = json.dumps({'commit': REV, 'files': {p: digest(d) for p,d in self.files.items()}}).encode()
        def serve(url, timeout):
            assert url.startswith(SITE)
            key = url[len(SITE):]
            self.calls.add(key)
            path = key.split('?')[0] or 'index.html'
            data = manifest if path == 'release.json' else self.files[path]
            if key == stale:
                data = b'{"commit":"old"}' if path == 'release.json' else b'old'
            return Response(url, data)
        with patch.object(sys, 'argv', ['-',REV]), patch.object(subprocess, 'check_output', self.git), \
             patch.object(urllib.request, 'urlopen', serve), patch('time.time_ns', return_value=42):
            exec(script, {})

    def test_both_cache_views_and_exact_import_urls(self):
        self.verify()
        for key in ['', 'release.json', *self.files, *self.keys]:
            refreshed = key + ('&' if '?' in key else '?') + 'verify=42'
            self.assertIn(key, self.calls)
            self.assertIn(refreshed, self.calls)
            for bad in (key, refreshed):
                with self.subTest(stale=bad):
                    self.assertRaises(SystemExit, self.verify, bad)

    def test_missing_image_or_mapping(self):
        self.files['index.html'] = self.keys[0].encode()
        self.assertRaises(SystemExit, self.verify)
        self.files['index.html'] = ' '.join(self.keys).encode()
        del self.files['assets/head-spinner-share.jpg']
        self.assertRaises(SystemExit, self.verify)


if __name__ == '__main__':
    main()
