"""Study records, manual video bookmarks and ARRIVE 2.0 workbook."""
import io
import json
import hashlib
import math
import re
import secrets
import subprocess
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import Workbook
from analysis_export import add_sheet
import media_output


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds')


def new_study(rows):
    return {'id': secrets.token_hex(12), 'created': timestamp(), 'version': 0,
            'priorData': any(r.get('video') or r.get('previousVideos') for r in rows),
            'firstCapture': '', 'items': {}, 'animals': {}, 'outcomes': [],
            'takes': {}, 'marks': {}, 'decisions': {}, 'history': []}


def adopt(rows, default_folder):
    study = new_study(rows)
    adopted = []
    for index, original in enumerate(rows):
        row = dict(original)
        for previous in row.get('previousVideos', []):
            path = default_folder / previous
            study['takes'][secrets.token_hex(8)] = {'index': index, 'file': path.name,
                                                    'folder': str(path.parent), 'duration': None}
        if row.get('video'):
            if not re.fullmatch('[a-f0-9]{16}', row.get('takeId') or ''):
                row['takeId'] = secrets.token_hex(8)
            study['takes'][row['takeId']] = {'index': index, 'file': row['video'],
                                              'folder': str(row.get('videoFolder') or default_folder),
                                              'duration': row.get('duration')}
        adopted.append(row)
    return study, adopted


def change(study, **patch):
    return {**study, **patch, 'version': study['version'] + 1}


def text(value, limit, required=False):
    if not isinstance(value, str) or len(value) > limit or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', value):
        raise ValueError('invalidPlan')
    value = value.strip()
    if required and not value:
        raise ValueError('invalidPlan')
    return value


def entry(study, section, key, value, expected):
    old = study[section] if section == 'outcomes' else study[section].get(key)
    if old == value:
        return study
    if expected != old:
        raise ValueError('planChanged')
    record = {'at': timestamp(), 'section': section, 'key': key, 'value': value,
              'duringStudy': bool(study['priorData'] or study['firstCapture'])}
    updated = value if section == 'outcomes' else {**study[section], key: value}
    return change(study, **{section: updated}, history=[*study['history'], record])


def patch(study, rows, body):
    kind, key, value = body['section'], body['key'], body['value']
    if kind == 'items' and key in {str(i) for i in range(1, 22)}:
        value = text(value, 8000)
    elif kind == 'animals' and any(r['id'] == key for r in rows):
        value = {'group': text(value['group'], 100, True), 'unit': text(value['unit'], 100, True)}
    elif kind == 'outcomes' and key == '' and isinstance(value, list) and len(value) <= 100:
        value = [text(v, 120, True) for v in value]
        if len(set(value)) != len(value):
            raise ValueError('invalidPlan')
    elif kind == 'marks' and key in study['marks']:
        value = {**study['marks'][key], 'note': text(value['note'], 2000)}
    elif kind == 'decisions':
        index, outcome = body['row'], body['outcome']
        if type(index) is not int or not 0 <= index < len(rows) or outcome not in study['outcomes']:
            raise ValueError('planChanged')
        if body.get('take') != rows[index].get('takeId', ''):
            raise ValueError('planChanged')
        key = decision_key(index, outcome)
        status = value['status']
        if status not in ('included', 'excluded', 'missing', 'pending'):
            raise ValueError('invalidPlan')
        value = {'status': status, 'reason': text(value['reason'], 2000, status in ('excluded', 'missing')),
                 'reviewer': text(value.get('reviewer',''), 100), 'take': body['take']}
    else:
        raise ValueError('invalidPlan')
    return entry(study, kind, key, value, body.get('expected'))


def decision_key(index, outcome):
    return f'{index}/{outcome}'


def mark(study, body, job, elapsed):
    key, take = body.get('key', ''), body['take']
    if not re.fullmatch('[0-9a-f]{32}', key):
        raise ValueError('invalidPlan')
    if key in study['marks']:
        if study['marks'][key]['take'] != take:
            raise ValueError('planChanged')
        return study
    if job:
        if job['id'] != take or job['status'] != 'recording':
            raise ValueError('busy')
        # The recording device knows its media clock. Controllers interpolate the
        # last server timestamp so network transit after the tap does not shift it.
        seconds = body.get('seconds', elapsed)
        if type(seconds) not in (int, float) or not math.isfinite(seconds):
            raise ValueError('invalidPlan')
        seconds = min(max(0, seconds), elapsed + 0.5)
        index = job['index']
    else:
        record = study['takes'].get(take)
        seconds = body.get('seconds')
        if not record or type(seconds) not in (float, int) or not math.isfinite(seconds) or not 0 <= seconds <= (record['duration'] or 7 * 86400) + 0.1:
            raise ValueError('planChanged')
        index = record['index']
    value = {'take': take, 'row': index, 'seconds': round(max(0, seconds), 3),
             'at': timestamp(), 'note': ''}
    return change(study, marks={**study['marks'], key: value})


# The browser can seek the original MP4/WebM directly. Other recorder formats
# use a disposable H.264 viewing copy shared by this desktop session.
_preview_lock = threading.Lock()
_preview_folder = None


def playable(record):
    global _preview_folder
    source = Path(record['folder']) / record['file']
    stat = source.stat()
    if source.suffix.lower() in ('.mp4', '.webm'):
        return source
    encoder = media_output.ffmpeg_path()
    if not encoder:
        raise ValueError('needEncoder')
    fingerprint = f'{source.resolve()}|{stat.st_mtime_ns}|{stat.st_size}'
    key = hashlib.sha256(fingerprint.encode()).hexdigest()
    with _preview_lock:
        if _preview_folder is None:
            _preview_folder = tempfile.TemporaryDirectory(prefix='Behaviour-Review-')
        out = Path(_preview_folder.name) / (key + '.mp4')
        if not out.is_file():
            cmd = [encoder,'-nostdin','-v','error','-protocol_whitelist','file,pipe',
                   '-format_whitelist','avi,asf,matroska,webm,mov','-i',str(source),'-map','0:v:0',
                   '-map','0:a:0?','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264',
                   '-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',str(out)]
            try:
                subprocess.run(cmd, check=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                               stderr=subprocess.DEVNULL, creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            except (OSError,subprocess.CalledProcessError):
                out.unlink(missing_ok=True)
                raise ValueError('conversionFailed')
        return out


def saved_take(study, index, row):
    record = {'index': index, 'file': row['video'], 'folder': row['videoFolder'],
              'duration': row['duration']}
    return change(study, firstCapture=study['firstCapture'] or ('' if study['priorData'] else timestamp()),
                  takes={**study['takes'], row['takeId']: record})


def archive(folder, study, rows):
    if not study:
        return
    folder.mkdir(exist_ok=True)
    path = folder / (study['id'] + '.json')
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps({'study': study, 'rows': rows}, ensure_ascii=False), 'utf-8')
    tmp.replace(path)


def workbook(study, rows, labels):
    book = Workbook()
    book.remove(book.active)
    add_sheet(book, 'Study', ['Study ID', 'Created (UTC)', 'First capture observed (UTC)', 'Existing recordings at activation'],
              [(study['id'], study['created'], study['firstCapture'], study['priorData'])], [30, 32, 32, 34])
    add_sheet(book, 'ARRIVE 2.0', ['Item', 'ARRIVE 2.0', 'Study notes'], [(i, labels['arriveItem'+str(i)], study['items'].get(str(i), '')) for i in range(1, 22)], [10, 42, 92])
    trials, reviews, counts = [], [], {}
    for i, row in enumerate(rows):
        animal = study['animals'].get(row['id'], {})
        group, unit = animal.get('group', ''), animal.get('unit', '')
        trials.append((i+1, row['id'], group, unit, row['analise'], row['stage'], row['dia'], row['trial'], row.get('video', ''), row.get('videoFolder','')))
        for outcome in study['outcomes']:
            d = study['decisions'].get(decision_key(i, outcome), {})
            current = d.get('take') == row.get('takeId','')
            status = d.get('status','pending') if current else 'pending'
            reviews.append((i+1, row['id'], group, unit, outcome, status, d.get('reason','') if current else '', row.get('video',''), d.get('reviewer','') if current else ''))
            included, pending, unassigned = counts.setdefault((group, outcome), (set(), [], []))
            if status == 'included' and unit and group:
                included.add(unit)
            if status == 'pending':
                pending.append(i)
            if not group or not unit:
                unassigned.append(i)
    add_sheet(book, 'Trials', ['Row','Animal ID','Group','Unit','Analysis','Stage','Day','Trial','Current video','Folder'], trials,[10,16,20,20,28,20,10,10,56,48])
    add_sheet(book, 'Outcome review', ['Row','Animal ID','Group','Unit','Outcome','Decision','Reason','Current video','Reviewer'], reviews,[10,16,20,20,30,16,55,55,24])
    add_sheet(book, 'Sample sizes', ['Group','Outcome','Confirmed included units','Pending trial reviews','Trials without group or unit'],
              [(g,o,len(s),len(p),len(a)) for (g,o),(s,p,a) in counts.items()], [22,32,27,26,30])
    add_sheet(book, 'Recordings', ['Row','Take ID','File','Folder','Duration (s)'],
              [(v['index']+1,k,v['file'],v['folder'],v['duration']) for k,v in study['takes'].items()], [10,22,60,60,18])
    def moments():
        for m in study['marks'].values():
            v = study['takes'].get(m['take'], {})
            yield (m['row']+1,m['take'],v.get('file',''),m['seconds'],m['at'],m['note'])
    add_sheet(book, 'Moments', ['Row','Take ID','Video','Seconds','Created (UTC)','Note'], moments(),[10,22,55,15,32,70])
    add_sheet(book, 'History', ['Changed (UTC)','Section','Key','Value','After collection began'],
              [(h['at'],h['section'],h['key'],json.dumps(h['value'],ensure_ascii=False),h['duringStudy']) for h in study['history']], [32,20,35,88,25])
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()
