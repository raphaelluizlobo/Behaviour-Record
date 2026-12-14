"""Prepare and verify the session's phone-only HTTPS link in the background."""

import hmac
import os
import queue
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class InternetLink:
    def __init__(self):
        self.lock = threading.Lock()
        self.cancel = threading.Event()
        self.lifecycle = threading.Lock()
        self.worker = None
        self.error = None
        self.process = self.listener = self.link = None

    @property
    def active_link(self):
        process = self.process
        if process and process.poll() is None:
            return self.link
        return None

    def begin(self, handler, prepare_qr):
        with self.lifecycle:
            if self.active_link or (self.worker and self.worker.is_alive()):
                return
            self.cancel.clear()
            self.error = None
            def prepare():
                try:
                    self.start(handler, prepare_qr)
                except Exception as exc:
                    self.error = 'internetHelper' if str(exc) == 'internetHelper' else 'internetUnavailable'
            self.worker = threading.Thread(target=prepare, daemon=True)
            self.worker.start()

    @property
    def status(self):
        if self.active_link:
            return 'ready'
        if self.worker and self.worker.is_alive():
            return 'internetChecking'
        return self.error or ('internetUnavailable' if self.link else '')

    def start(self, handler, prepare_qr=None):
        with self.lock:
            if self.active_link:
                return self.active_link
            self._close()
            directory = Path(sys.executable if getattr(sys, 'frozen', False) else __file__).resolve().parent
            cli = directory / 'cloudflared.exe'
            if not cli.is_file() and not getattr(sys, 'frozen', False):
                cli = directory / 'work/toolchain/cloudflared.exe'
            if os.name != 'nt':
                native = shutil.which('cloudflared')
                if not native:
                    raise ValueError('internetHelper')
                cli = Path(native)
            if not cli.is_file():
                raise ValueError('internetHelper')
            try:
                origin = self.listener = ThreadingHTTPServer(('127.0.0.1', 0), handler)
                origin.phone_token = secrets.token_urlsafe(24)
                origin.probe = secrets.token_hex(20)
                threading.Thread(target=origin.serve_forever, daemon=True).start()
                self.process = subprocess.Popen(
                    [str(cli), 'tunnel', '--config', os.devnull, '--no-autoupdate', '--protocol', 'http2', '--url',
                     f'http://127.0.0.1:{origin.server_port}'],
                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                    env={k: v for k, v in os.environ.items() if not k.upper().startswith('TUNNEL_')},
                    creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
                names = queue.Queue()
                def read_name(pipe):
                    with pipe:
                        for line in pipe:
                            match = re.search(rb'https://[a-z0-9-]+\.trycloudflare\.com(?=[\s|/]|$)', line)
                            if match:
                                name = match[0].decode('ascii')
                                names.put(name)
                                if prepare_qr:
                                    prepare_qr(name + '/#' + origin.phone_token)
                threading.Thread(target=read_name, args=(self.process.stderr,), daemon=True).start()
                deadline = time.monotonic() + 65
                public_url = None
                opener = urllib.request.build_opener(NoRedirect())
                while time.monotonic() < deadline and self.process.poll() is None and not self.cancel.is_set():
                    if not public_url:
                        try:
                            public_url = names.get(timeout=.3)
                        except queue.Empty:
                            continue
                    try:
                        with opener.open(public_url + '/connection-check', timeout=3) as response:
                            if hmac.compare_digest(response.read(64), origin.probe.encode()):
                                self.link = public_url + '/#' + origin.phone_token
                                return self.link
                    except (OSError, ValueError):
                        pass
                    self.cancel.wait(.25)
                raise ValueError('internetUnavailable')
            except OSError as error:
                self._close()
                raise ValueError('internetUnavailable') from error
            except BaseException:
                self._close()
                raise

    def _close(self):
        self.link = None
        if self.process and self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
        self.process = None
        if self.listener:
            self.listener.shutdown()
            self.listener.server_close()
            self.listener = None

    def close(self):
        with self.lifecycle:
            self.cancel.set()
            if self.worker:
                self.worker.join()
            with self.lock:
                self._close()
            self.worker = self.error = None
