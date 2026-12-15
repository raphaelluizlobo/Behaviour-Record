"""Exercise the phone listener and resumable transfers without a public service."""
import hashlib
import subprocess
import struct
import json
import secrets
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
from internet_link import InternetLink


def request(service, path, token, body=None, headers=None):
    req = urllib.request.Request(f'http://127.0.0.1:{service.server_port}/' + path, data=body,
                                 headers={'Authorization': 'Bearer ' + token, **(headers or {})})
    with urllib.request.urlopen(req, timeout=6) as response:
        return response.read()


def rejected(fn, code):
    try:
        fn()
    except urllib.error.HTTPError as error:
        assert error.code == code
    else:
        raise AssertionError('Request unexpectedly accepted')


def main():
    with tempfile.TemporaryDirectory() as data, server.create_server('127.0.0.1', 0, Path(data)) as desktop:
        with ThreadingHTTPServer(('127.0.0.1', 0), server.Handler) as phone:
            phone.phone_token = secrets.token_urlsafe(24)
            phone.probe = secrets.token_hex(20)
            for service in (desktop, phone):
                threading.Thread(target=service.serve_forever, daemon=True).start()
            def api(path, body=None, headers=None):
                raw = body if isinstance(body, bytes) or body is None else json.dumps(body).encode()
                return json.loads(request(phone, 'api/' + path, phone.phone_token, raw, headers))
            assert request(phone, 'connection-check', '') == phone.probe.encode()
            rejected(lambda: request(phone, 'api/state', server.TOKEN), 401)
            rejected(lambda: request(desktop, 'api/state', phone.phone_token), 401)
            state = api('state')
            assert state['internetPhone'] and state['links'] == [] and 'internetLink' not in state
            assert server.TOKEN not in json.dumps(state)
            for path in ('folder', 'open-folder', 'internet-start', 'internet-stop', 'networks'):
                rejected(lambda: api(path, {}), 400)
            rejected(lambda: api('pair-qr/0'), 404)
            rejected(lambda: api('internet-qr'), 404)
            api('plan', {'rows': [dict(analise='test', id='sample', stage='test', trial=1, dia=1)]})
            api('heartbeat', {'client':'mobile', 'label':'phone', 'ready':True})
            job = api('start', {})['job']['id']
            clip = Path(data) / 'fixture.mp4'
            subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=size=64x64:rate=10',
                            '-t','1','-c:v','libx264',str(clip)],check=True)
            padding = 4 * 1024 * 1024 - clip.stat().st_size
            first = clip.read_bytes() + struct.pack('>I4s', padding+3, b'free') + bytes(padding-8)
            last = b'end'
            headers = {'X-Job':job, 'X-Client':'mobile', 'X-Total':str(len(first) + len(last)),
                       'Content-Type':'video/mp4', 'X-Duration-Ms':'1200'}
            def part(offset, body):
                return api('video-part', body, {**headers, 'X-Offset':str(offset)})['offset']
            assert part(len(first), last) == 0
            assert part(0, first) == part(0, first) == len(first)
            assert part(len(first), last) == len(first) + len(last)
            assert api('video-finish', b'', headers)['processing']
            for _ in range(80):
                if api('video-finish', b'', headers).get('saved'):
                    break
                time.sleep(.05)
            else:
                raise AssertionError('Upload never completed')
            videos = list((Path(data) / 'videos').glob('*.mp4'))
            assert len(videos) == 1
            assert hashlib.sha256(videos[0].read_bytes()).digest() == hashlib.sha256(first+last).digest()
            assert api('video-part', first, {**headers, 'X-Offset':'0'})['saved']
            second = api('start', {})['job']['id']
            api('video-part', b'ab', {**headers, 'X-Job':second, 'X-Offset':'0'})
            api('release', {'id':second, 'client':'mobile'})
            assert not list((Path(data) / 'videos').glob('*.upload'))
            for service in (phone, desktop):
                service.shutdown()
    connector = InternetLink()
    with patch('internet_link.subprocess.Popen', side_effect=OSError('unavailable')):
        try:
            connector.start(server.Handler)
        except (OSError, ValueError):
            pass
        else:
            raise AssertionError('Unexpected tunnel')
        assert connector.active_link is None and connector.listener is None
    print('Phone-only permissions, interrupted/repeated parts, exact bytes, cancellation and failed start passed.')


if __name__ == '__main__':
    main()
