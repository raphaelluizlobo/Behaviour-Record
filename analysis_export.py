"""Exchange a trial plan with behavioural analysis programs."""

import csv
import io
import json
import math
import re
import shutil
import subprocess
import zipfile
from datetime import datetime
from fractions import Fraction
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

import media_output


FILENAMES = {'anymaze': 'ANY-maze.zip', 'ethovision': 'EthoVision-Trial-List.xlsx',
             'boris': 'Behaviour-Record.boris'}
VARIABLES = ('Animal ID', 'Analysis', 'Stage', 'Day', 'Trial')
KEYS = ('id', 'analise', 'stage', 'dia', 'trial')


class ExportError(ValueError):
    def __init__(self, code, detail=''):
        super().__init__(code)
        self.detail = detail


def media_path(row, default_folder):
    if row.get('video'):
        return Path(row.get('videoFolder') or default_folder) / row['video']
    return None


def add_sheet(book, title, headings, rows, widths):
    sheet = book.create_sheet(title)
    sheet.freeze_panes = 'A2'
    for index, width in enumerate(widths, 1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    for column, heading in enumerate(headings, 1):
        sheet.cell(1, column, heading).font = Font(bold=True)
    for index, row in enumerate(rows, 2):
        for column, value in enumerate(row, 1):
            cell = sheet.cell(index, column, value)
            if isinstance(value, str):
                cell.data_type = 's'


def trial_book(rows, folder):
    book = Workbook()
    book.remove(book.active)
    add_sheet(book, 'Trial List', VARIABLES, ([row[k] for k in KEYS] for row in rows),
              (22, 33, 25, 12, 12))
    def recordings():
        for i, row in enumerate(rows, 1):
            path = media_path(row, folder)
            yield (i, row['id'], row['stage'], row['dia'], row['trial'],
                   str(path) if path else '', row.get('duration'))
    add_sheet(book, 'Videos', ('Row', 'Animal ID', 'Stage', 'Day', 'Trial', 'Video file', 'Duration (s)'),
              recordings(), (10, 22, 25, 12, 12, 90, 18))
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()


def anymaze(rows, folder):
    def csv_bytes(headers, records):
        stream = io.StringIO(newline='')
        writer = csv.writer(stream)
        writer.writerow(headers)
        writer.writerows(records)
        return stream.getvalue().encode('utf-8-sig')

    for row in rows:
        if len(row['id']) > 80 or re.fullmatch(r'#\d+', row['id']):
            raise ExportError('anyIdError', row['id'])
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as package:
        package.writestr('tests.csv', csv_bytes(['Animal'], ([r['id']] for r in rows)))
        if all(len(str(r[k])) <= 80 for r in rows for k in KEYS):
            headers = ('Animal', 'BR Analysis', 'BR Stage', 'BR Day', 'BR Trial')
            package.writestr('tests-with-fields.csv', csv_bytes(headers, ([r[k] for k in KEYS] for r in rows)))
        package.writestr('trial-reference.xlsx', trial_book(rows, folder))
    return output.getvalue()


def probe_media(path, recorded_duration):
    encoder = media_output.ffmpeg_path()
    cli = Path(encoder).with_name('ffprobe.exe') if encoder else None
    if not cli or not cli.is_file():
        cli = shutil.which('ffprobe')
    if not cli:
        raise ExportError('probeRequired')
    try:
        result = subprocess.run(
            [str(cli), '-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_entries',
             'stream=codec_type,avg_frame_rate,r_frame_rate,duration:format=duration', '-of', 'json',
             '-i', str(path)], stdin=subprocess.DEVNULL, capture_output=True, timeout=30, check=True,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        meta = json.loads(result.stdout)
        streams = meta['streams']
        video = next(s for s in streams if s['codec_type'] == 'video')
        fps = next(float(Fraction(rate)) for rate in (video.get('avg_frame_rate'), video.get('r_frame_rate'))
                   if rate and re.fullmatch(r'[1-9]\d*/[1-9]\d*', rate))
        duration = next(float(v) for v in (meta.get('format', {}).get('duration'), video.get('duration'), recorded_duration)
                        if v not in (None, '', 'N/A') and math.isfinite(float(v)) and float(v) > 0)
        return duration, fps, any(s['codec_type'] == 'audio' for s in streams)
    except (OSError, subprocess.SubprocessError, KeyError, ValueError, StopIteration) as exc:
        raise ExportError('mediaReadError', str(path)) from exc


def boris(rows, folder):
    created = datetime.now().isoformat(timespec='seconds')
    project = {'project_format_version': '7.0', 'project_name': 'Behaviour Record',
               'project_date': created, 'project_description': '', 'time_format': 'hh:mm:ss',
               'subjects_conf': {}, 'behaviors_conf': {}, 'behavioral_categories': [],
               'behavioral_categories_config': {}, 'coding_map': {}, 'behaviors_coding_map': [],
               'converters': {}, 'observations': {}, 'independent_variables': {
                   str(i): {'label': name, 'description': '', 'type': 'text',
                            'default value': '', 'possible values': ''} for i, name in enumerate(VARIABLES)}}
    subjects = {}
    for i, row in enumerate(rows, 1):
        path = media_path(row, folder)
        if path is None:
            continue
        if not path.is_file():
            raise ExportError('mediaReadError', str(path))
        duration, fps, audio = probe_media(path, row.get('duration'))
        target = str(path.resolve())
        subjects.setdefault(row['id'], {'key': '', 'name': row['id'], 'description': ''})
        project['observations'][f'Trial {i:05}'] = {
            'type': 'MEDIA', 'date': created, 'description': path.stem, 'file': {'1': [target], '2': []},
            'events': [], 'time offset': 0, 'observation time interval': [0, 0],
            'close_behaviors_between_videos': False, 'visualize_spectrogram': False,
            'independent_variables': {name: str(row[key]) for name, key in zip(VARIABLES, KEYS)},
            'media_info': {'length': {target: duration}, 'fps': {target: fps},
                           'hasVideo': {target: True}, 'hasAudio': {target: audio},
                           'offset': {'1': 0, '2': 0}, 'display': {target: 'Nothing'}}}
    if not subjects:
        raise ExportError('recordedRequired')
    project['subjects_conf'] = {str(i): item for i, item in enumerate(subjects.values())}
    # BORIS reads plain JSON with the platform default encoding on Windows.
    return json.dumps(project, ensure_ascii=True, allow_nan=False).encode('ascii')


def export(profile, rows, folder):
    if not rows:
        raise ExportError('planRequired')
    return {'anymaze': anymaze, 'ethovision': trial_book, 'boris': boris}[profile](rows, folder)
