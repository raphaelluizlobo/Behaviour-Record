"""Stage the verified Windows x64 tunnel connector beside Behaviour Record."""

import hashlib
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path


VERSION = '2026.12.0'
FILES = {
    'cloudflared.exe': (
        f'https://github.com/cloudflare/cloudflared/releases/download/{VERSION}/cloudflared-windows-amd64.exe',
        'd0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba'),
    'cloudflared-LICENSE.txt': (
        f'https://raw.githubusercontent.com/cloudflare/cloudflared/{VERSION}/LICENSE',
        '58d1e17ffe5109a7ae296caafcadfdbe6a7d176f0bc4ab01e12a689b0499d8bd'),
}


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def bundle(destination):
    cache = Path(__file__).resolve().parent / 'work/toolchain'
    cache.mkdir(exist_ok=True, parents=True)
    destination.mkdir(exist_ok=True, parents=True)
    for name, (url, checksum) in FILES.items():
        binary = cache / name
        if not binary.is_file() or digest(binary) != checksum:
            with tempfile.NamedTemporaryFile(dir=cache, delete=False) as temporary:
                staged = Path(temporary.name)
            try:
                with urllib.request.urlopen(url, timeout=45) as response, staged.open('wb') as stream:
                    shutil.copyfileobj(response, stream)
                if digest(staged) != checksum:
                    raise ValueError(f'Unexpected SHA-256 for {name}')
                staged.replace(binary)
            finally:
                staged.unlink(missing_ok=True)
        if destination.resolve() != cache:
            shutil.copy2(binary, destination / name)


if __name__ == '__main__':
    bundle(Path(sys.argv[1]))
