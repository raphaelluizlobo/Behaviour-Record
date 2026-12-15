import hashlib, json, shutil, zipfile
from pathlib import Path

v=Path('validation')
for path in [*Path('work').glob('verify*.retry.log')]:
    shutil.copyfile(path,v/'logs'/path.name)
for path in [*(v/'logs').glob('*.log'),*(v/'raw/audit').rglob('*.txt'),v/'raw/audit/video_audit.csv',v/'raw/Behaviour-Record.boris']:
    data=path.read_bytes()
    for base in [str(Path.cwd()),Path.cwd().as_posix()]:
        for prefix in [json.dumps(base)[1:-1],base]:
            data=data.replace(prefix.encode(),b'.')
    path.write_bytes(data)
shutil.copyfile(v/'raw/audit/video_audit.csv',v/'tables/VIDEO_VALIDATION_RESULTS.csv')
def append(name,text):
    path=v/'tables'/name
    if text.splitlines()[0] not in path.read_text():
        with path.open('a') as out:
            out.write(text.rstrip()+'\n')
if Path('work/retry.csv').exists():
    append('AUTOMATED_TEST_RESULTS.csv',Path('work/retry.csv').read_text())
def require(log,marker):
    if marker not in (v/'logs'/log).read_text(encoding='utf8'):
        raise RuntimeError(log)
require('disconnect.log','PASS: loopback')
require('verify-internet.py.log','exact bytes, cancellation and failed start passed')
require('verify-qr-retake.cjs.log','Previous, retake, cancellation, full restart and stale reset verified')
append('STABILITY_TEST_RESULTS.csv','''loopback,premature TCP EOF then same-job retry,PASS,disconnect.log
loopback,duplicate and out of order chunks,PASS,verify-internet.py
browser,previous and recording cancellation,PASS,verify-qr-retake.cjs
physical,phone roaming or link failure,NOT_RUN,no controlled device
physical,power loss during recording,NOT_RUN,no isolated rig''')
require('reader.log','PASS: 20 observations, 100 variable values, 20 paths')
require('boris.log','found in project')
for i in range(1,21):
    require('playback.log',f'Trial {i:05} reached 0.5 s and ended')
append('INTEROPERABILITY_RESULTS.csv','''anymaze,native import and playback,,NOT_RUN
ethovision,native import and playback,,NOT_RUN
boris,10.0.2 native open_project_json and CLI integrity,20,PASS
boris,GUI playback and behavioral coding,,NOT_RUN''')
append('INTEROPERABILITY_RESULTS.csv','boris,bundled libmpv headless playback,20,PASS')
manifest=v/'SHA256SUMS'
files=sorted(p for p in v.rglob('*') if p.is_file() and p!=manifest and '__pycache__' not in p.parts)
with manifest.open('w') as out:
    for path in files:
        data=path.read_bytes()
        if (b'c:'+b'/users/') in data.lower().replace(b'\\',b'/'):
            raise ValueError(path)
        out.write(hashlib.sha256(data).hexdigest()+'  '+path.relative_to(v).as_posix()+'\n')
with zipfile.ZipFile('../../Behaviour-Record-validation.zip','w',zipfile.ZIP_DEFLATED) as archive:
    for path in files+[manifest]:
        archive.write(path)
