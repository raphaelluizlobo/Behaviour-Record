import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading


class AndroidUSB:
    def __init__(self):
        self.mapping = None
        self.lock = threading.RLock()

    def start(self, port, scheme, token):
        roots = [Path(os.environ['LOCALAPPDATA']) / 'Android/Sdk'] if 'LOCALAPPDATA' in os.environ else []
        roots += [Path(os.environ[k]) for k in ('ANDROID_HOME', 'ANDROID_SDK_ROOT') if os.environ.get(k)]
        app_dir = Path(sys.executable).parent if getattr(sys, 'frozen', False) else Path(__file__).parent
        candidates = [str(root / 'platform-tools/adb.exe') for root in [app_dir, *roots]]
        candidates.append(shutil.which('adb'))
        with self.lock:
            adb = None
            for candidate in candidates:
                if candidate and Path(candidate).is_file():
                    help_text = self.run([candidate, 'help'])
                    if 'reverse' in help_text.stdout + help_text.stderr:
                        adb = candidate
                        break
            if not adb:
                raise ValueError('usbTools')
            listing = self.run([adb, 'devices', '-l'])
            devices = [parts[0] for line in listing.stdout.splitlines()
                       if len(parts := line.split()) > 1 and parts[1] == 'device'
                       and ':' not in parts[0] and not parts[0].startswith('emulator-')]
            if listing.returncode or len(devices) != 1:
                raise ValueError('usbDevice')
            self.close()
            prefix = [adb, '-s', devices[0]]
            for number in range(19840, 19850):
                local = f'tcp:{number}'
                if self.run([*prefix, 'reverse', '--no-rebind', local, f'tcp:{port}']).returncode == 0:
                    self.mapping = (prefix, local)
                    break
            else:
                raise ValueError('usbDevice')
            url = f'{scheme}://localhost:{number}/#{token}'
            result = self.run([*prefix, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url])
            if result.returncode or 'Error:' in result.stdout + result.stderr:
                self.close()
                raise ValueError('usbDevice')

    @staticmethod
    def run(cmd):
        try:
            return subprocess.run(cmd, capture_output=True, text=True, errors='replace', timeout=10,
                                  creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        except (OSError, subprocess.TimeoutExpired) as error:
            raise ValueError('usbDevice') from error

    def close(self):
        with self.lock:
            if self.mapping:
                prefix, local = self.mapping
                self.mapping = None
                try:
                    self.run([*prefix, 'reverse', '--remove', local])
                except ValueError:
                    pass
