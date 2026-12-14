"""Windows launcher for Behaviour Record."""

import ctypes
import errno
import os
from pathlib import Path
import shutil
import subprocess
import threading
import time
import urllib.request

import server


def edge_path():
    for variable in ('ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA'):
        directory = os.environ.get(variable)
        if directory:
            candidate = Path(directory) / 'Microsoft' / 'Edge' / 'Application' / 'msedge.exe'
            if candidate.is_file():
                return str(candidate)
    return shutil.which('msedge')


def alert(message):
    ctypes.windll.user32.MessageBoxW(None, str(message), 'Behaviour Record', 0x40)


def app_window():
    find = ctypes.windll.user32.FindWindowW
    find.argtypes = [ctypes.c_wchar_p, ctypes.c_wchar_p]
    find.restype = ctypes.c_void_p
    return find('Chrome_WidgetWin_1', 'Behaviour Record')


def start_local_service(args):
    addresses = args.address
    if addresses and 'localhost' not in addresses:
        addresses = ['localhost', *addresses]
    # Prefer a stable fallback so the browser can reuse language, theme and
    # camera permissions if a previous launcher is listening on the usual port.
    ports = [args.port]
    if args.port:
        if args.port < 65535:
            ports.append(args.port + 1)
        ports.append(0)
    for port in ports:
        try:
            return server.create_server(args.host, port, args.data, args.cert, args.key, addresses)
        except OSError as error:
            address_in_use = (error.errno == errno.EADDRINUSE or
                              getattr(error, 'winerror', None) in (10013, 10048))
            if not port or not address_in_use:
                raise


def main():
    home = Path(os.environ['LOCALAPPDATA']) / 'Behaviour Record'
    args = server.parse_args(home / 'data')
    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    create_mutex = kernel.CreateMutexW
    create_mutex.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_wchar_p]
    create_mutex.restype = ctypes.c_void_p
    kernel.CloseHandle.argtypes = [ctypes.c_void_p]
    mutex = create_mutex(None, False, 'Local\\BehaviourRecordDesktop')
    if not mutex:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        if ctypes.get_last_error() == 183:
            existing = app_window()
            if existing:
                ctypes.windll.user32.ShowWindow(ctypes.c_void_p(existing), 9)
                ctypes.windll.user32.SetForegroundWindow(ctypes.c_void_p(existing))
            else:
                alert('A Behaviour Record session is running. Close the earlier version before opening the new executable.')
            return
        edge = edge_path()
        if not edge:
            raise RuntimeError('Microsoft Edge is required to display the Behaviour Record window.')
        with start_local_service(args) as service:
            server.INTERNET.begin(server.Handler, server.pairing_qr)
            thread = threading.Thread(target=service.serve_forever, daemon=True)
            thread.start()
            try:
                # Verify this executable's own authenticated service before opening Edge.
                base = server.LINKS[0].split('/#')[0]
                probe = urllib.request.Request(base + '/api/state', headers={'Authorization': 'Bearer ' + server.TOKEN})
                with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(probe, timeout=8) as response:
                    response.read()
                window = subprocess.Popen([
                    edge, '--app=' + server.LINKS[0], '--user-data-dir=' + str(home / 'Window'),
                    '--disable-background-mode', '--no-first-run', '--no-default-browser-check', '--no-proxy-server',
                ])
                # Track the actual window. Edge may hand off to a background
                # process or keep one alive after the user closes the window.
                deadline = time.monotonic() + 45
                while not app_window():
                    if time.monotonic() > deadline:
                        raise RuntimeError('The recording service started, but Microsoft Edge did not open its app window.')
                    time.sleep(.2)
                while app_window():
                    time.sleep(.5)
            finally:
                service.shutdown()
    finally:
        kernel.CloseHandle(mutex)


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        alert(error)
