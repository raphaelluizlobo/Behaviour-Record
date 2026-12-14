import json
import os
import shutil
import subprocess
import threading
import time
from pathlib import Path


class RemoteLink:
    """A foreground Tailscale Serve process scoped to the lifetime of this app."""

    def __init__(self):
        self.process = None
        self.url = None
        self.lock = threading.Lock()

    def start(self, port, scheme):
        with self.lock:
            if self.process and self.process.poll() is None:
                return self.url
            cli = shutil.which('tailscale') or str(Path(os.environ.get('ProgramFiles', '')) / 'Tailscale/tailscale.exe')
            if not Path(cli).is_file():
                raise ValueError('needTailscale')
            options = dict(creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0), stdin=subprocess.DEVNULL)

            def status(*cmd):
                completed = subprocess.run([cli, *cmd, '--json'], capture_output=True, timeout=8, **options)
                if completed.returncode:
                    raise ValueError('needTailscale')
                return json.loads(completed.stdout or '{}')

            network = status('status')
            dns = network.get('Self', {}).get('DNSName', '').rstrip('.')
            if network.get('BackendState') != 'Running' or not dns:
                raise ValueError('needTailscale')
            existing = json.dumps(status('serve', 'status'))
            external = next((p for p in range(8443, 8454) if str(p) not in existing), None)
            if not external:
                raise ValueError('remoteUnavailable')
            target = f'{scheme}://localhost:{port}'
            self.process = subprocess.Popen([cli, 'serve', f'--https={external}', target],
                                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **options)
            try:
                for _ in range(20):
                    if self.process.poll() is not None:
                        break
                    config = json.dumps(status('serve', 'status'))
                    if f'{dns}:{external}' in config and (target in config or target.replace('localhost','127.0.0.1') in config):
                        self.url = f'https://{dns}:{external}'
                        return self.url
                    time.sleep(.25)
                raise ValueError('remoteUnavailable')
            except BaseException:
                self.close()
                raise

    def close(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
            self.process.wait(timeout=5)
        self.process = self.url = None
