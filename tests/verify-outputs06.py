import csv
import io
import hashlib
import json
import os
import plistlib
import ssl
import sys
import subprocess
import tempfile
import threading
import urllib.request as http
from pathlib import Path
from unittest.mock import patch, MagicMock

sys.path.insert(0, str(Path('.').resolve()))
import media_output as media
import server
import usb_link
import remote_link

base = Path(tempfile.mkdtemp(dir='work')).resolve()
folder = base / 'videos selecionados'
folder.mkdir()
clip = base / 'fixture.mp4'
subprocess.run([media.ffmpeg_path(),'-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=20','-f','lavfi','-i','sine=frequency=440','-t','0.8','-c:v','libx264','-c:a','aac',str(clip)],check=True)
with server.create_server('127.0.0.1',0,base/'state') as api:
    threading.Thread(target=api.serve_forever,daemon=True).start()
    url = 'http://localhost:' + str(api.server_port) + '/api/'
    headers={'Authorization':'Bearer '+server.TOKEN}
    opener=http.build_opener(http.ProxyHandler({}))
    def request(route, data=None, more=None):
        if data is not None and not isinstance(data,bytes):
            data=json.dumps(data).encode()
        return opener.open(http.Request(url+route,data=data,headers={**headers,**(more or {})})).read()
    with patch.object(media,'choose_folder',return_value=folder):
        assert json.loads(request('folder',{}))['videoFolder']==str(folder)
    request('plan',{'rows':[dict(analise='FC',id='A',stage='test',trial='1',dia='1')]})
    request('heartbeat',{'client':'test','ready':True,'label':'computer'})
    for fmt in media.FORMATS:
        sound = fmt != 'wmv'
        request('capture',dict(format=fmt,sound=sound,sharpness=1))
        request('heartbeat',{'client':'test','ready':True,'label':'computer'})
        job=json.loads(request('start',{}))['job']['id']
        request('started',{'id':job,'client':'test'})
        request('stop',{})
        state=json.loads(request('video',clip.read_bytes(),{'X-Client':'test','X-Job':job,'Content-Type':'video/mp4'}))
        row=state['rows'][0]
        file=Path(row['videoFolder']) / row['video']
        assert file.parent==folder and file.name==f'FC_A_test_D1_T1.{fmt}'
        manifest=json.loads(request('export/json'))
        record=manifest['records'][-1]
        assert record['version']==manifest['version']=='0.16' and record['takeId']==job
        assert record['media']['sha256']==hashlib.sha256(file.read_bytes()).hexdigest()
        assert (folder/record['original']).read_bytes()==clip.read_bytes()
        assert record['originalSHA256']==hashlib.sha256(clip.read_bytes()).hexdigest()
        assert json.loads(Path(str(file)+'.json').read_bytes())==record
        again=json.loads(request('video',clip.read_bytes(),{'X-Client':'test','X-Job':job,'Content-Type':'video/mp4'}))
        assert again['rows'][0]['video']==file.name
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(file)]))
        assert any(s['codec_type']=='video' for s in info['streams'])
        assert any(s['codec_type']=='audio' for s in info['streams'])==sound
        print(fmt,info['format']['format_name'],[s['codec_name'] for s in info['streams']])
    assert len(list(folder.glob('*.json')))==6
    assert len(list(folder.glob('*.source')))==6
    assert len(list(folder.iterdir()))==18
    assert list(csv.DictReader(io.StringIO(request('export/csv').decode('utf-8-sig'))))[0]['video_folder']==str(folder)
    assert json.loads((base/'state/sessao.json').read_text('utf-8'))['videoFolder']==str(folder)
    with patch('bluetooth_pan.addresses', return_value=[]):
        assert json.loads(request('bluetooth', {}))['panIndex'] is None
    with patch.object(api, 'discover_lan', True), patch('bluetooth_pan.addresses', return_value=['192.0.2.39']):
        paired = json.loads(request('bluetooth', {}))
        assert paired['links'][paired['panIndex']].startswith('http://192.0.2.39:')
    with patch.object(api, 'discover_lan', True), patch('bluetooth_pan.addresses', return_value=['127.0.0.1']), patch.dict(os.environ, LOCALAPPDATA=str(base)):
        live = json.loads(request('pan-live', {}))['panCamera']
        public = opener.open(url.removesuffix('/api/') + live['path']).read()
        assert hashlib.sha256(public).hexdigest().upper() == live['fingerprint']
        profile = plistlib.loads(opener.open(url.removesuffix('/api/') + live['profile']).read())
        [root] = profile['PayloadContent']
        assert root['PayloadType'] == 'com.apple.security.root' and root['PayloadContent'] == public
        trusted = ssl.create_default_context(cadata=ssl.DER_cert_to_PEM_cert(public))
        https = http.build_opener(http.ProxyHandler({}), http.HTTPSHandler(context=trusted))
        response = https.open(http.Request(live['origin']+'/api/state', headers=headers))
        assert json.load(response)['rows'][0]['video'] == row['video']
        server.PAN_CAMERA.close()
        assert json.loads(request('pan-live', {}))['panCamera']['fingerprint'] == live['fingerprint']

    request('capture', dict(format='auto', sound=False, sharpness=0, left=10, right=10))
    request('heartbeat', dict(client='phone', ready=True, native=True, label='phone'))
    request('source', dict(source='phone'))
    native_job = json.loads(request('start', dict(locale='pt-BR')))['job']
    assert native_job['status'] == 'awaitingClip'
    headers_clip = {'X-Client':'phone', 'X-Job':native_job['id'], 'Content-Type':'video/quicktime'}
    mov = base / 'phone.mov'
    subprocess.run([media.ffmpeg_path(), '-v', 'error', '-i', str(clip), '-c', 'copy', str(mov)], check=True)
    take = json.loads(request('video', mov.read_bytes(), headers_clip))['rows'][0]
    assert 0.6 < take['duration'] < 1.1 and take['video'].endswith(' (2).mp4')
    streams = json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',
                        str(folder/take['video'])]))['streams']
    assert len(streams) == 1 and (streams[0]['width'],streams[0]['height']) == (128,90)
    assert json.loads(request('video', mov.read_bytes(), headers_clip))['rows'][0]['video'] == take['video']
    print('Bluetooth PAN selection and native MOV upload, crop, duration, silent output and retry passed.')
    assert server.overlay_labels('pt-PT')['stage'] == 'Fase'
    assert server.overlay_labels('pt-BR')['stage'] == 'Etapa'
    frames = set()
    for lang in ('pt-PT', 'hi', 'ar', 'ru', 'bn', 'vi'):
        request('heartbeat', dict(client='phone', ready=True, native=True, label='phone'))
        job = json.loads(request('start', dict(locale=lang)))['job']
        assert job['locale'] == lang
        assert server.overlay_labels(lang)['stage'] != server.overlay_labels('en')['stage']
        row = json.loads(request('video', mov.read_bytes(), {**headers_clip, 'X-Job':job['id']}))['rows'][0]
        frame = subprocess.check_output([media.ffmpeg_path(), '-v','error','-i',str(folder/row['video']),
                                         '-frames:v','1','-f','hash','-hash','sha256','-'])
        frames.add(frame)
    assert len(frames) == 6
    print('Six recording locales accepted and distinct captioned frames decoded.')
    api.shutdown()

def usb_command(args):
    out = 'reverse' if 'help' in args else 'List of devices attached\n1234 device usb:1\n' if 'devices' in args else ''
    return subprocess.CompletedProcess(args,0,out,'')
with patch.object(usb_link.AndroidUSB,'run',side_effect=usb_command) as run, patch.object(usb_link.shutil,'which',return_value=sys.executable):
    link=usb_link.AndroidUSB()
    link.start(8097,'http','dummy')
    assert any('http://localhost:19840/#dummy' in call.args[0] for call in run.call_args_list)
    link.close()
    assert '--remove' in run.call_args.args[0]

popen=MagicMock()
popen.poll.return_value=None
def status(args,**kwargs):
    if args[1:3]==['serve','status']:
        config={} if not proc.called else {'Foreground':{'Web':{'example.demo.ts.net:8443':{'Proxy':'http://127.0.0.1:8097'}}}}
    else:
        config={'BackendState':'Running','Self':{'DNSName':'example.demo.ts.net.'}}
    return subprocess.CompletedProcess(args,0,json.dumps(config).encode())
with patch.object(remote_link.shutil,'which',return_value=sys.executable), patch.object(subprocess,'Popen',return_value=popen) as proc, patch.object(subprocess,'run',side_effect=status):
    link=remote_link.RemoteLink()
    assert link.start(8097,'http')=='https://example.demo.ts.net:8443'
    link.close()
print('Folder persistence, six video containers, silent and audio tracks, export path, USB and Tailscale command-flow checks passed.')
