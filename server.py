import argparse
import csv
import hmac
import io
import ipaddress
import itertools
import mimetypes
import json
import os
import re
import secrets
import socket
import subprocess
import ssl
import sys
import threading
import time
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from openpyxl import Workbook, load_workbook
import media_output
import analysis_export
import provenance
import arrive_study
import bluetooth_pan
from pan_camera import PanCamera, ios_profile
from remote_link import RemoteLink
from internet_link import InternetLink
from usb_link import AndroidUSB
from qrencoder import QRCode, QR8bitByte, QRErrorCorrectLevel

ROOT = Path(__file__).resolve().parent
COLUMNS = ('analise', 'id', 'stage', 'trial', 'dia')
EXPORT_COLUMNS = ('analysis', 'id', 'stage', 'trial', 'day', 'video', 'video_folder', 'duration_seconds')
LOCALES = ('en', 'pt-BR', 'pt-PT', 'es', 'fr', 'de', 'it', 'nl', 'zh-Hans', 'ja', 'ko', 'hi', 'ar', 'ru', 'bn', 'vi')
LIMIT = 10000
TOKEN = secrets.token_urlsafe(24)
LOCK = threading.RLock()
CLIENTS = {}
JOB = None
DATA = ROOT / 'dados'
STATE = {'rows': [], 'selected': 0, 'fields': list(COLUMNS[1:]), 'source': '', 'planRevision': 0}
LINKS = []
REMOTE = RemoteLink()
INTERNET = InternetLink()
TRANSFER = None
USB = AndroidUSB()
SEQUENCES = itertools.count(1)
PREVIEW = {'source': '', 'image': b'', 'requested': 0, 'at': 0}
FRAMING = dict(PREVIEW)
PAN_CAMERA = PanCamera()
STATE['capture'] = dict(media_output.DEFAULTS)


def video_folder():
    return Path(STATE.get('videoFolder') or DATA / 'videos')


def clean_rows(records):
    result = []
    for record in records:
        if len(result) >= LIMIT:
            raise ValueError('limit')
        row = {key: str(record.get(key) if record.get(key) is not None else '').strip()
               for key in COLUMNS}
        if any(not value or len(value) > 100 or '\n' in value or '\r' in value
               for value in row.values()):
            raise ValueError('invalidPlan')
        result.append(row)
    if not result:
        raise ValueError('planRequired')
    if len({tuple(row[key] for key in COLUMNS) for row in result}) != len(result):
        raise ValueError('duplicateTrial')
    return result


def import_rows(extension, raw):
    if extension == 'xlsx':
        with io.BytesIO(raw) as buffer:
            book = load_workbook(buffer, read_only=True, data_only=True)
            try:
                sheet = book.active
                if (sheet.max_column or 0) > 100 or (sheet.max_row or 0) > LIMIT + 1:
                    raise ValueError('fileError')
                return parse_table(sheet.values)
            finally:
                book.close()
    content = raw.decode('utf-8-sig')
    first_line = content.splitlines()[0] if content else ''
    separator = max(('\t', ';', ','), key=first_line.count)
    return parse_table(csv.reader(io.StringIO(content), delimiter=separator, strict=True))


def parse_table(table):
    table = iter(table)
    aliases = {'analysis': 'analise', 'day': 'dia'}
    normalized = (str(value).strip().lower() for value in next(table, ()))
    headers = [aliases.get(value, value) for value in normalized]
    if any(headers.count(key) != 1 for key in COLUMNS):
        raise ValueError('headers')
    rows = clean_rows(dict(zip(headers, values)) for values in table
                      if any(value is not None and value != '' for value in values))
    return rows


def export_rows(extension):
    fields = (*COLUMNS, 'video', 'videoFolder', 'duration')
    with LOCK:
        rows = [dict(row) for row in STATE['rows']]
    table = [EXPORT_COLUMNS, *(tuple(row.get(key, '') for key in fields) for row in rows)]
    if extension == 'xlsx':
        book = Workbook()
        sheet = book.active
        sheet.title = 'Trials'
        for line in table:
            sheet.append(line)
            for cell in sheet[sheet.max_row]:
                if isinstance(cell.value, str):
                    cell.data_type = 's'
        sheet.freeze_panes = 'A2'
        buffer = io.BytesIO()
        book.save(buffer)
        return buffer.getvalue()
    buffer = io.StringIO(newline='')
    writer = csv.writer(buffer, delimiter='\t' if extension == 'txt' else ',')
    for line in table:
        writer.writerow([("'" + value) if isinstance(value, str) and value.startswith(('=', '+', '-', '@')) else value for value in line])
    return buffer.getvalue().encode('utf-8-sig')


def change_state(**changes):
    updated = {**STATE, **changes}
    temporary = DATA / ('sessao-' + secrets.token_hex(12) + '.tmp')
    output = temporary.open('x', encoding='utf-8')
    try:
        with output:
            json.dump(updated, output, ensure_ascii=False)
            output.flush()
            os.fsync(output.fileno())
        temporary.replace(DATA / 'sessao.json')
    except Exception:
        temporary.unlink(missing_ok=True)
        raise
    STATE.update(changes)


def snapshot():
    devices = CLIENTS.get(STATE['source'], {})
    study = STATE.get('arriveStudy')
    public = {k: v for k, v in STATE.items() if k not in ('arriveStudy', 'records')}
    return {**public, 'studyId': study['id'] if study else '', 'studyVersion': study['version'] if study else 0,
            'sequence': next(SEQUENCES), 'job': JOB, 'links': list(LINKS), 'panCamera': PAN_CAMERA.info,
            'videoFolder': str(video_folder()), 'now': time.time(),
            'framingRequested': time.monotonic() - FRAMING['requested'] < 3,
            'previewRequested': time.monotonic() - PREVIEW['requested'] < 3,
            'sourceDevice': {key: devices.get(key) for key in ('device','devices','actual','lensRequest','native','warming')},
            'clients': {key: value['label'] for key, value in CLIENTS.items()
                        if time.monotonic() - value['seen'] < 8}}


@lru_cache(maxsize=len(LOCALES))
def language_table(locale):
    text = (ROOT / 'translations.js').read_text(encoding='utf-8')
    return json.loads(text.removeprefix('const translations = ').rstrip().removesuffix(';'))[locale]


@lru_cache(maxsize=len(LOCALES))
def overlay_labels(locale):
    table = language_table(locale)
    return {key: table[{'analise': 'analysis', 'dia': 'day'}.get(key, key)] for key in COLUMNS}


def filename(job):
    row = job['row']
    label = f"{row['analise']}_{row['id']}_{row['stage']}_D{row['dia']}_T{row['trial']}"
    label = re.sub(r'[^\w.-]+', '_', label).strip('._')[:110]
    return label


def publish_take(ready, folder, stem, fmt):
    """Publish on the destination volume without replacing an existing take."""
    for take in itertools.count(1):
        suffix = '' if take == 1 else f' ({take})'
        target = folder / f'{stem}{suffix}.{fmt}'
        # Keep a moved video's metadata and retained source associated with its name.
        if any(target.with_name(target.name + ext).exists() for ext in ('.json', '.source')):
            continue
        try:
            if os.name == 'nt':
                ready.rename(target)
            else:
                os.link(ready, target)
            return target
        except FileExistsError:
            continue


def preserve_take(row):
    result = dict(row)
    video = result.pop('video', None)
    folder = result.pop('videoFolder', None)
    result.pop('duration', None)
    result.pop('takeId', None)
    if video:
        previous = str(Path(folder) / video) if folder and Path(folder) != DATA / 'videos' else video
        result['previousVideos'] = [*result.get('previousVideos', []), previous]
    return result


@lru_cache(maxsize=32)
def pairing_qr(link):
    code = QRCode(None, QRErrorCorrectLevel.M)
    code.addData(QR8bitByte(link))
    code.make()
    # Four clear modules on each edge are part of the scanning area.
    side = code.getModuleCount() + 8
    path = ''.join(f'M{x+4} {y+4}h1v1h-1z' for y, row in enumerate(code.modules)
                   for x, dark in enumerate(row) if dark)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {side} {side}" '
            f'shape-rendering="crispEdges"><rect width="{side}" height="{side}" fill="white"/>'
            f'<path d="{path}" fill="black"/></svg>').encode('ascii')


class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # The Windows executable has no console. A missing stderr must never
        # interrupt send_response, which calls log_message before sending headers.
        pass

    def desktop_request(self):
        host = urlsplit('//' + self.headers.get('Host', ''))
        return (not hasattr(self.server, 'phone_token') and ipaddress.ip_address(self.client_address[0]).is_loopback
                and host.hostname in ('localhost', '127.0.0.1', '::1') and host.port == self.server.server_port
                and not self.headers.get('X-Forwarded-For'))

    def send(self, status, content, kind='application/json; charset=utf-8', disposition=None):
        if isinstance(content, dict) and 'sequence' in content:
            if hasattr(self.server, 'phone_token'):
                content = {**content, 'links': [], 'panCamera': None, 'internetPhone': True}
            elif self.desktop_request():
                content = {**content, 'internetLink': INTERNET.active_link, 'internetStatus': INTERNET.status}
        raw = content if isinstance(content, bytes) else json.dumps(content, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(raw)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if disposition:
            self.send_header('Content-Disposition', f'attachment; filename="{disposition}"')
        self.end_headers()
        self.wfile.write(raw)

    def authorized(self):
        token = getattr(self.server, 'phone_token', TOKEN)
        if hmac.compare_digest(self.headers.get('Authorization', '').encode(), f'Bearer {token}'.encode()):
            return True
        self.send(401, {'error': 'pair'})
        return False

    def read(self, limit):
        length = int(self.headers.get('Content-Length', '0'))
        if not 0 < length <= limit:
            raise ValueError('fileError')
        raw = self.rfile.read(length)
        if len(raw) != length:
            raise ValueError('fileError')
        return raw

    def do_GET(self):
        path = urlsplit(self.path).path
        assets = {'/': ('index.html', 'text/html'), '/app.js': ('app.js', 'text/javascript'),
                  '/translations.js': ('translations.js', 'text/javascript'),
                  '/tutorial.js': ('tutorial.js', 'text/javascript'),
                  '/arrive.js': ('arrive.js', 'text/javascript'),
                  '/catalog.js': ('catalog.js', 'text/javascript'), '/brand.svg': ('brand.svg', 'image/svg+xml'),
                  '/framing.js': ('framing.js', 'text/javascript'), '/capture.js': ('capture.js', 'text/javascript'), '/style.css': ('style.css', 'text/css')}
        if path == '/connection-check' and hasattr(self.server, 'phone_token'):
            self.send(200, self.server.probe.encode(), 'text/plain')
        elif re.fullmatch(r'/flags/[a-z]{2}\.svg', path) and (ROOT / path[1:]).is_file():
            self.send(200, (ROOT / path[1:]).read_bytes(), 'image/svg+xml')
        elif path in assets:
            name, mime = assets[path]
            self.send(200, (ROOT / name).read_bytes(), mime + '; charset=utf-8')
        elif path.startswith('/pairing/') and not hasattr(self.server, 'phone_token'):
            with PAN_CAMERA.lock:
                if PAN_CAMERA.info and path == PAN_CAMERA.info['path']:
                    self.send(200, PAN_CAMERA.certificate, 'application/x-x509-ca-cert', 'Behaviour-Record-PAN.cer')
                elif PAN_CAMERA.info and path == PAN_CAMERA.info['profile']:
                    self.send(200, ios_profile(PAN_CAMERA.certificate), 'application/x-apple-aspen-config')
                else:
                    self.send(404, {'error': 'operationFailed'})
        elif match := re.fullmatch(r'/api/study-media/([a-f0-9]{16})', path):
            self.study_media(match[1])
        elif self.authorized():
            if path == '/api/study':
                with LOCK:
                    self.send(200, STATE.get('arriveStudy') or {})
            elif path == '/api/study-archives':
                files = sorted((DATA / 'arrive-archives').glob('*.json'), key=lambda f: f.stat().st_mtime, reverse=True)
                self.send(200, [{'id': f.stem, 'at': f.stat().st_mtime} for f in files if re.fullmatch('[a-f0-9]{24}', f.stem)])
            elif match := re.fullmatch(r'/api/study-report/([a-f0-9]{24})', path):
                with LOCK:
                    study, rows = STATE.get('arriveStudy'), STATE['rows']
                    if not study or study['id'] != match[1]:
                        archived = DATA / 'arrive-archives' / (match[1] + '.json')
                        if not archived.is_file():
                            self.send(404, {'error': 'planChanged'})
                            return
                        previous = json.loads(archived.read_text('utf-8'))
                        study, rows = previous['study'], previous['rows']
                lang = parse_qs(urlsplit(self.path).query).get('lang',['en'])[0]
                self.send(200, arrive_study.workbook(study, rows, language_table(lang if lang in LOCALES else 'en')), 'application/octet-stream', 'ARRIVE-study.xlsx')
            elif match := re.fullmatch(r'/api/study-play/([a-f0-9]{16})', path):
                with LOCK:
                    study = STATE.get('arriveStudy') or {}
                    if match[1] not in study.get('takes', {}):
                        self.send(404, {'error': 'fileError'})
                        return
                    expires = str(int(time.time()) + 4 * 3600)
                    signature = self.media_signature(study['id'], match[1], expires)
                    self.send(200, {'url': f'/api/study-media/{match[1]}?expires={expires}&sig={signature}'})
            elif path == '/api/state':
                with LOCK:
                    self.send(200, snapshot())
            elif path in ('/api/preview', '/api/framing'):
                frame = FRAMING if path == '/api/framing' else PREVIEW
                with LOCK:
                    frame['requested'] = time.monotonic()
                    image = frame['image'] if frame['source'] == STATE['source'] and time.monotonic() - frame['at'] < 3 else b''
                self.send(200 if image else 204, image, 'image/jpeg')
            elif path == '/api/internet-qr' and self.desktop_request() and (link := INTERNET.active_link):
                self.send(200, pairing_qr(link), 'image/svg+xml')
            elif (match := re.fullmatch(r'/api/pair-qr/([0-9]{1,4})', path)) and not hasattr(self.server, 'phone_token'):
                index = int(match.group(1))
                if index < len(LINKS) and urlsplit(LINKS[index]).hostname not in ('localhost', '127.0.0.1', '::1'):
                    self.send(200, pairing_qr(LINKS[index]), 'image/svg+xml')
                else:
                    self.send(404, {'error': 'noPhoneNetwork'})
            elif path == '/api/export/json':
                if not self.desktop_request():
                    self.send(403, {'error': 'desktopOnly'})
                    return
                with LOCK:
                    manifest = dict(version=provenance.VERSION, exportedUTC=provenance.utc(),
                                    rows=STATE['rows'], records=STATE.get('records', []),
                                    arriveStudy=STATE.get('arriveStudy'))
                    payload = json.dumps(manifest, ensure_ascii=False, indent=2).encode()
                self.send(200, payload, 'application/json', 'Behaviour-Record.json')
            elif path in ('/api/export/xlsx', '/api/export/csv', '/api/export/txt'):
                extension = path.rsplit('/', 1)[1]
                self.send(200, export_rows(extension), 'application/octet-stream', f'trials.{extension}')
            elif path.removeprefix('/api/export/') in analysis_export.FILENAMES and path.startswith('/api/export/'):
                profile = path.rsplit('/', 1)[1]
                with LOCK:
                    rows = [dict(row) for row in STATE['rows']]
                    folder = DATA / 'videos'
                try:
                    payload = analysis_export.export(profile, rows, folder)
                except analysis_export.ExportError as exc:
                    self.send(400, {'error': str(exc), 'detail': exc.detail})
                    return
                self.send(200, payload, 'application/octet-stream', analysis_export.FILENAMES[profile])
            else:
                self.send(404, {'error': 'operationFailed'})

    def media_signature(self, study_id, take, expires):
        key = getattr(self.server, 'phone_token', TOKEN).encode()
        return hmac.new(key, f'study-video/{study_id}/{take}/{expires}'.encode(), 'sha256').hexdigest()

    def study_media(self, take):
        query = parse_qs(urlsplit(self.path).query)
        expires = query.get('expires', [''])[0]
        with LOCK:
            study = STATE.get('arriveStudy') or {}
            record = study.get('takes', {}).get(take)
            sig = self.media_signature(study.get('id',''), take, expires)
        if (not record or not re.fullmatch(r'[0-9]{1,12}', expires) or int(expires) < time.time()
                or not hmac.compare_digest(sig.encode(), query.get('sig',[''])[0].encode())):
            self.send(403, {'error': 'pair'})
            return
        try:
            source = arrive_study.playable(record)
            stream = source.open('rb')
        except (OSError, ValueError):
            self.send(404, {'error': 'fileError'})
            return
        with stream:
            size = os.fstat(stream.fileno()).st_size
            start, end = 0, size - 1
            header = self.headers.get('Range')
            if header:
                span = re.fullmatch(r'bytes=([0-9]{0,15})-([0-9]{0,15})', header)
                if span and (span[1] or span[2]):
                    start = int(span[1]) if span[1] else max(0, size - int(span[2]))
                    if span[1] and span[2]:
                        end = min(end, int(span[2]))
                if not span or not (span[1] or span[2]) or start > end:
                    self.send_response(416)
                    self.send_header('Content-Range', f'bytes */{size}')
                    self.end_headers()
                    return
            self.send_response(206 if header else 200)
            self.send_header('Content-Type', mimetypes.guess_type(source.name)[0] or 'application/octet-stream')
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Length', str(end - start + 1))
            self.send_header('Cache-Control', 'private, no-store')
            self.send_header('Referrer-Policy', 'no-referrer')
            if header:
                self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
            self.end_headers()
            stream.seek(start)
            remaining = end - start + 1
            try:
                while remaining:
                    part = stream.read(min(65536, remaining))
                    if not part:
                        break
                    self.wfile.write(part)
                    remaining -= len(part)
            except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
                pass

    def do_POST(self):
        if not self.authorized():
            return
        path = urlsplit(self.path).path
        try:
            if path == '/api/video':
                result = self.save_video()
            elif path in ('/api/video-part', '/api/video-finish'):
                result = self.receive_part(path)
            elif path in ('/api/preview', '/api/framing'):
                frame = FRAMING if path == '/api/framing' else PREVIEW
                image = self.read(200_000)
                with LOCK:
                    if self.headers.get('X-Client') != STATE['source'] or not image.startswith(b'\xff\xd8'):
                        raise ValueError('operationFailed')
                    frame.update(source=STATE['source'], image=image, at=time.monotonic())
                self.send(204, b'')
                return
            elif path in ('/api/import/xlsx', '/api/import/csv', '/api/import/txt'):
                rows = import_rows(path.rsplit('/', 1)[1], self.read(5_000_000))
                result = self.action('plan', {'rows': rows})
            elif path in ('/api/folder', '/api/open-folder', '/api/remote-link', '/api/usb', '/api/networks', '/api/bluetooth', '/api/pan-live',
                          '/api/internet-start', '/api/internet-stop'):
                self.read(2000)
                if not self.desktop_request():
                    raise ValueError('desktopOnly')
                folder = None
                if path in ('/api/bluetooth', '/api/pan-live'):
                    ips = bluetooth_pan.addresses()
                    if path == '/api/pan-live' and ips and self.server.discover_lan:
                        PAN_CAMERA.start(ips[0], Handler, min(self.server.server_port + 1, 65535))
                    with LOCK:
                        if self.server.discover_lan:
                            for ip in ips:
                                link = f'http://{ip}:{self.server.server_port}/#{TOKEN}'
                                if link not in LINKS:
                                    LINKS.append(link)
                        index = next((i for i, link in enumerate(LINKS) if urlsplit(link).hostname in ips), None)
                        result = {**snapshot(), 'panIndex': index}
                    self.send(200, result)
                    return
                elif path == '/api/internet-start':
                    INTERNET.begin(Handler, pairing_qr)
                elif path == '/api/internet-stop':
                    INTERNET.close()
                elif path == '/api/folder':
                    folder = media_output.choose_folder()
                elif path == '/api/open-folder':
                    if os.name == 'nt':
                        os.startfile(str(video_folder()))
                    else:
                        opener = '/usr/bin/open' if sys.platform == 'darwin' else 'xdg-open'
                        subprocess.Popen([opener, str(video_folder())])
                elif path == '/api/networks':
                    if self.server.discover_lan:
                        local = [f'http://{ip}:{self.server.server_port}/#{TOKEN}' for ip in local_addresses()]
                        with LOCK:
                            LINKS[:] = [LINKS[0], *local, *(link for link in LINKS[1:] if link.startswith('https://'))]
                elif path == '/api/usb':
                    USB.start(self.server.server_port, urlsplit(LINKS[0]).scheme, TOKEN)
                else:
                    base = REMOTE.start(self.server.server_port, urlsplit(LINKS[0]).scheme)
                    link = base + '/#' + TOKEN
                    with LOCK:
                        if link not in LINKS:
                            LINKS.append(link)
                with LOCK:
                    if folder:
                        if JOB:
                            raise ValueError('busy')
                        change_state(videoFolder=str(folder))
                    result = snapshot()
            elif path.startswith('/api/'):
                result = self.action(path[5:], json.loads(self.read(12_000_000)))
            else:
                raise ValueError('operationFailed')
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as error:
            known = {'warming', 'duplicateTrial', 'mediaReadError', 'probeRequired', 'limit', 'invalidPlan', 'planRequired', 'fileError', 'headers',
                     'busy', 'chooseCamera', 'operationFailed', 'planChanged', 'needEncoder', 'invalidCapture',
                     'conversionFailed', 'desktopOnly', 'needTailscale', 'remoteUnavailable', 'usbDevice', 'usbTools',
                     'internetHelper', 'internetUnavailable'}
            default = 'fileError' if path.startswith('/api/import/') else 'operationFailed'
            self.send(400, {'error': str(error) if str(error) in known else default})
        else:
            self.send(200, result)

    def action(self, action, body):
        global JOB
        with LOCK:
            if action == 'heartbeat':
                client = body['client']
                if body['ready']:
                    details = CLIENTS.setdefault(client, {})
                    devices = body.get('devices', [])
                    choices = [(d[0][:256], d[1][:160]) for d in devices[:32] if isinstance(d, list)
                               and len(d) == 2 and all(isinstance(s, str) for s in d)]
                    details.update(label=str(body['label'])[:100], seen=time.monotonic(), devices=choices,
                                   native=body.get('native') is True, warming=body.get('warming') is True,
                                   targetFps=body.get('targetFps') if body.get('targetFps') in (24, 30, 60) else None,
                                   device=str(body.get('device', ''))[:256], actual=str(body.get('actual', ''))[:100])
                    selected = CLIENTS.get(STATE['source'])
                    if not JOB and (not selected or time.monotonic() - selected['seen'] >= 8):
                        change_state(source=client)
                else:
                    CLIENTS.pop(client, None)
            elif action == 'study-mark':
                study = STATE.get('arriveStudy')
                if not STATE.get('guided') or body.get('study') != (study or {}).get('id') or not study:
                    raise ValueError('planChanged')
                elapsed = time.monotonic() - JOB['markStart'] if JOB and 'markStart' in JOB else 0
                changed = arrive_study.mark(study, body, JOB, elapsed)
                change_state(arriveStudy=changed)
                return {**snapshot(), 'markedSeconds': changed['marks'][body['key']]['seconds']}
            elif action == 'stop':
                if JOB and JOB['status'] == 'starting':
                    JOB = None
                elif JOB and JOB['status'] == 'recording':
                    JOB = {**JOB, 'status': 'stopping', 'stoppedAt': time.time()}
            elif action == 'started':
                if (JOB and JOB['id'] == body['id'] and JOB['source'] == body['client']
                        and JOB['status'] == 'starting'):
                    if (study := STATE.get('arriveStudy')) and not study['firstCapture']:
                        change_state(arriveStudy=arrive_study.change(study, firstCapture=arrive_study.timestamp()))
                    JOB = {**JOB, 'status': 'recording', 'startedAt': time.time(), 'markStart': time.monotonic()}
            elif action == 'release':
                if JOB and (JOB['id'] == body.get('id') and JOB['source'] == body.get('client')
                            or JOB['source'] not in snapshot()['clients']):
                    JOB = None
                    discard_transfer()
            elif JOB:
                raise ValueError('busy')
            elif action == 'study-mode':
                if type(body.get('guided')) is not bool:
                    raise ValueError('invalidPlan')
                study = STATE.get('arriveStudy')
                patched = {}
                if body.get('study', '') != (study or {}).get('id', ''):
                    raise ValueError('planChanged')
                if body['guided'] and not study:
                    study, rows = arrive_study.adopt(STATE['rows'], DATA / 'videos')
                    patched['rows'] = rows
                change_state(guided=body['guided'], arriveStudy=study, **patched)
            elif action == 'study-edit':
                study = STATE.get('arriveStudy')
                if not STATE.get('guided') or not study or body.get('study') != study['id']:
                    raise ValueError('planChanged')
                change_state(arriveStudy=arrive_study.patch(study, STATE['rows'], body))
            elif action == 'start':
                if not STATE['rows']:
                    raise ValueError('planRequired')
                if STATE['source'] not in snapshot()['clients']:
                    raise ValueError('chooseCamera')
                if CLIENTS[STATE['source']].get('warming'):
                    raise ValueError('warming')
                native = CLIENTS[STATE['source']].get('native', False)
                provenance.tools()
                index = STATE['selected']
                if index != body.get('index', index) or STATE['planRevision'] != body.get('revision', STATE['planRevision']):
                    raise ValueError('planChanged')
                locale = body.get('locale', 'en')
                device = CLIENTS[STATE['source']]
                camera = dict(model=dict(device.get('devices', [])).get(device.get('device')),
                              mode=device.get('actual'), source=device.get('label'),
                              targetFps=None if native else device.get('targetFps'))
                JOB = {'camera': camera, 'id': secrets.token_hex(8), 'source': STATE['source'], 'index': index,
                       'capture': dict(STATE['capture']), 'folder': str(video_folder()),
                       'locale': locale if locale in LOCALES else 'en',
                       'fileStem': filename({'row': STATE['rows'][index]}),
                       'row': STATE['rows'][index], 'fields': STATE['fields'], 'native': native,
                       'status': 'awaitingClip' if native else 'starting'}
            elif action == 'plan':
                rows = clean_rows(body['rows'])
                study_patch = {}
                if STATE['rows'] and (study := STATE.get('arriveStudy')):
                    arrive_study.archive(DATA / 'arrive-archives', study, STATE['rows'])
                    study_patch['arriveStudy'] = arrive_study.new_study([]) if STATE.get('guided') else None
                change_state(rows=rows, records=[], selected=0, planRevision=STATE['planRevision'] + 1, **study_patch)
            elif action == 'restart':
                if body.get('revision') != STATE['planRevision']:
                    raise ValueError('planChanged')
                if not STATE['rows']:
                    raise ValueError('planRequired')
                change_state(rows=[preserve_take(row) for row in STATE['rows']],
                             selected=0, planRevision=STATE['planRevision'] + 1)
            elif action == 'select':
                index = int(body['index'])
                if not 0 <= index < len(STATE['rows']):
                    raise ValueError('operationFailed')
                change_state(selected=index)
            elif action == 'source':
                if body['source'] not in snapshot()['clients']:
                    raise ValueError('chooseCamera')
                change_state(source=body['source'])
            elif action == 'fields':
                change_state(fields=[key for key in COLUMNS if key in body['fields']])
            elif action == 'lens':
                ready = CLIENTS.get(STATE['source'])
                if not ready or body.get('source') != STATE['source'] or body['device'] not in [d[0] for d in ready['devices']]:
                    raise ValueError('chooseCamera')
                ready['lensRequest'] = {'id': secrets.token_hex(8), 'device': body['device']}
            elif action == 'draft':
                patch = body['patch']
                for key, value in patch.items():
                    if key in ('analysis', 'animals', 'trials', 'stageCount', 'idPrefix'):
                        valid = isinstance(value, str) and len(value) <= 100
                    elif key == 'ids':
                        valid = isinstance(value, dict) and len(value) <= LIMIT and all(
                            k.isdecimal() and len(k) <= 5 and isinstance(v, str) and len(v) <= 100 for k, v in value.items())
                    elif key == 'stages':
                        valid = isinstance(value, list) and len(value) <= 100 and all(
                            isinstance(row, list) and len(row) == 2 and
                            all(isinstance(v, str) and len(v) <= 100 for v in row) for row in value)
                    else:
                        valid = False
                    if not valid:
                        raise ValueError('invalidPlan')
                change_state(draft={**STATE.get('draft', {}), **patch})
            elif action == 'capture':
                change_state(capture=media_output.configure(STATE['capture'], body))
            else:
                raise ValueError('operationFailed')
            return snapshot()

    def upload_chunks(self):
        remaining = int(self.headers.get('Content-Length', '0'))
        if not 0 < remaining <= 2_000_000_000:
            raise ValueError('fileError')
        while remaining:
            chunk = self.rfile.read(min(remaining, 1_048_576))
            if not chunk:
                raise ValueError('fileError')
            remaining -= len(chunk)
            yield chunk

    def receive_part(self, path):
        global TRANSFER
        job_id = self.headers.get('X-Job')
        total = int(self.headers.get('X-Total', '0'))
        if not 0 < total <= 2_000_000_000:
            raise ValueError('fileError')
        data = self.read(4 * 1024 * 1024) if path == '/api/video-part' else None
        with LOCK:
            if any(row.get('takeId') == job_id for row in STATE['rows']) and job_id:
                return {'saved': True}
            if not JOB or JOB['id'] != job_id or JOB['source'] != self.headers.get('X-Client'):
                raise ValueError('operationFailed')
            if not TRANSFER or TRANSFER['id'] != job_id:
                discard_transfer()
                TRANSFER = {'id': job_id, 'total': total, 'offset': 0, 'working': False, 'error': None,
                            'path': Path(JOB['folder']) / (secrets.token_hex(12) + '.upload')}
            part = TRANSFER
            if total != part['total']:
                raise ValueError('fileError')
            if data is not None:
                offset = int(self.headers.get('X-Offset', '-1'))
                if offset < 0 or offset + len(data) > total:
                    raise ValueError('fileError')
                if offset == part['offset']:
                    with part['path'].open('r+b' if offset else 'wb') as output:
                        output.seek(offset)
                        output.write(data)
                    part['offset'] += len(data)
                return {'offset': part['offset']}
            if part['offset'] != total:
                return {'offset': part['offset']}
            if part['error']:
                error, part['error'] = part['error'], None
                raise ValueError(error)
            if not part['working']:
                part['working'] = True
                def finish():
                    try:
                        self.save_video(part['path'])
                    except Exception as error:
                        with LOCK:
                            part['error'] = str(error)
                    finally:
                        with LOCK:
                            part['working'] = False
                            if TRANSFER is not part or not JOB or JOB['id'] != job_id:
                                part['path'].unlink(missing_ok=True)
                threading.Thread(target=finish, daemon=True).start()
            return {'processing': True}

    def save_video(self, uploaded=None):
        global JOB
        job_id = self.headers.get('X-Job')
        with LOCK:
            job = JOB
            if not job or job['id'] != job_id or job['source'] != self.headers.get('X-Client'):
                if not any(job_id and (row.get('takeId') == job_id or row.get('video', '').rsplit('.', 1)[0].endswith('_' + job_id))
                           for row in STATE['rows']):
                    raise ValueError('operationFailed')
                job = None
        if job is None:
            # Consume a retried POST before responding so Windows does not reset the socket.
            if uploaded is None:
                for _ in self.upload_chunks():
                    pass
            with LOCK:
                return snapshot()
        extension = '.mp4' if self.headers.get('Content-Type', '').startswith('video/mp4') else '.webm'
        settings = job['capture']
        measured_ms = int(self.headers.get('X-Duration-Ms') or '0')
        elapsed = measured_ms / 1000 if 0 < measured_ms < 7 * 86400 * 1000 else max(
            0, job.get('stoppedAt', time.time()) - job.get('startedAt', time.time()))
        fmt = settings['format'] if settings['format'] != 'auto' else ('mp4' if job.get('native') else extension[1:])
        folder = Path(job['folder'])
        temporary = uploaded or folder / (secrets.token_hex(12) + '.part')
        converted = temporary.with_suffix('.encoded.' + fmt)
        try:
            if uploaded is None:
                with temporary.open('wb') as output:
                    for chunk in self.upload_chunks():
                        output.write(chunk)
            ready = temporary
            if job.get('native'):
                labels = overlay_labels(job['locale'])
                lines = [f"{labels[key]}  {job['row'][key]}" for key in job['fields']]
                elapsed = media_output.convert(temporary, converted, fmt, settings, native_labels=lines)
                ready = converted
            elif settings['format'] != 'auto' or settings['sharpness']:
                media_output.convert(temporary, converted, fmt, settings)
                ready = converted
            metadata = provenance.inspect_video(ready, job.get('camera', {}).get('targetFps'))
            with LOCK:
                if not JOB or JOB['id'] != job_id:
                    if any(row.get('takeId') == job_id for row in STATE['rows']):
                        return snapshot()
                    raise ValueError('operationFailed')
                target = publish_take(ready, folder, filename(job), fmt)
                rows = list(STATE['rows'])
                rows[job['index']] = {**preserve_take(job['row']), 'video': target.name, 'takeId': job_id, 'videoFolder': str(target.parent),
                                      'duration': elapsed}
                created = []
                try:
                    record, created = provenance.publish(job, rows[job['index']], target, temporary, metadata, elapsed, ready == converted)
                    study_patch = {}
                    if study := STATE.get('arriveStudy'):
                        study_patch['arriveStudy'] = arrive_study.saved_take(study, job['index'], rows[job['index']])
                    change_state(rows=rows, records=[*STATE.get('records', []), record],
                                 planRevision=STATE['planRevision'] + 1, **study_patch)
                except Exception:
                    for item in created:
                        item.unlink(missing_ok=True)
                    target.unlink()
                    raise
                JOB = None
                return snapshot()
        finally:
            if uploaded is None:
                temporary.unlink(missing_ok=True)
            converted.unlink(missing_ok=True)


def discard_transfer():
    global TRANSFER
    if TRANSFER and not TRANSFER['working']:
        TRANSFER['path'].unlink(missing_ok=True)
    TRANSFER = None


class RecordingServer(ThreadingHTTPServer):
    def server_close(self):
        INTERNET.close()
        with LOCK:
            discard_transfer()
        PAN_CAMERA.close()
        REMOTE.close()
        USB.close()
        super().server_close()

    def server_bind(self):
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def local_addresses():
    try:
        adapters = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
    except socket.gaierror:
        adapters = []
    addresses = {address for _, _, _, _, (address, _) in adapters
                 if ipaddress.ip_address(address).is_private and not address.startswith('127.')}
    # UDP connect selects an interface using the route table without sending a packet.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as route:
            route.connect(('192.0.2.1', 9))
            preferred = route.getsockname()[0]
        if ipaddress.ip_address(preferred).is_private and not preferred.startswith('127.'):
            return [preferred, *sorted(addresses - {preferred})]
    except OSError:
        pass
    return sorted(addresses)


def create_server(host, port, data, cert=None, key=None, addresses=None):
    global DATA, LINKS
    DATA = data.resolve()
    (DATA / 'videos').mkdir(parents=True, exist_ok=True)
    STATE.pop('arriveStudy', None)
    STATE.pop('guided', None)
    STATE.pop('records', None)
    if (DATA / 'sessao.json').exists():
        STATE.update(json.loads((DATA / 'sessao.json').read_text(encoding='utf-8')))
    STATE['source'] = ''
    server = RecordingServer((host, port), Handler)
    port = server.server_port
    scheme = 'https' if cert else 'http'
    server.discover_lan = host == '0.0.0.0' and not cert and not addresses
    addresses = addresses or (['localhost'] if cert or host == '127.0.0.1' else ['localhost', *local_addresses()])
    LINKS = [f'{scheme}://{address}:{port}/#{TOKEN}' for address in addresses]
    if cert:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
    return server


def parse_args(default_data):
    parser = argparse.ArgumentParser(description='Behaviour Record')
    parser.add_argument('--port', type=int, default=8090)
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--internet', action='store_true', help='Prepare the public QR on server startup')
    parser.add_argument('--data', '--dados', type=Path, default=default_data)
    parser.add_argument('--cert', type=Path)
    parser.add_argument('--key', type=Path)
    parser.add_argument('--address', '--endereco', action='append', default=[])
    args = parser.parse_args()
    if bool(args.cert) != bool(args.key):
        parser.error('Provide --cert and --key together.')
    return args


def main():
    args = parse_args(DATA)
    with create_server(args.host, args.port, args.data, args.cert, args.key, args.address) as server:
        if args.internet:
            INTERNET.begin(Handler, pairing_qr)
        print('Open the private pairing link:\n' + '\n'.join(LINKS), flush=True)
        print(f'Videos: {DATA / "videos"}', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
