"""Check downloadable files with synthetic data, optionally using BORIS's official CLI."""
import argparse
import csv
import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
import media_output


def main(boris_python):
    with tempfile.TemporaryDirectory() as tmp, server.create_server('127.0.0.1', 0, Path(tmp)) as service:
        threading.Thread(target=service.serve_forever, daemon=True).start()
        def download(fmt):
            req = urllib.request.Request(f'http://localhost:{service.server_port}/api/export/{fmt}',
                                         headers={'Authorization': 'Bearer ' + server.TOKEN})
            with urllib.request.urlopen(req) as reply:
                assert reply.headers.get_filename() == server.analysis_export.FILENAMES[fmt]
                return reply.read()

        def error(fmt, code):
            try:
                download(fmt)
            except urllib.error.HTTPError as exc:
                assert exc.code == 400 and json.load(exc)['error'] == code
            else:
                raise AssertionError('Expected ' + code)

        error('ethovision', 'planRequired')
        row = dict(id='0001', analise='Campo, aberto', stage='=Treino', dia='1', trial='1')
        rows = [dict(row), dict(row, trial='2'), dict(row, id='B,02', trial='1')]
        server.change_state(rows=rows)
        error('boris', 'recordedRequired')
        movie = Path(tmp) / 'videos' / 'sessão 1.mp4'
        subprocess.run([media_output.ffmpeg_path(), '-v', 'error', '-f', 'lavfi', '-i', 'color=s=160x90:r=20',
                        '-f', 'lavfi', '-i', 'sine', '-t', '0.5', '-c:v', 'libx264', '-c:a', 'aac', str(movie)], check=True)
        rows[0].update(video=movie.name, duration=.5)
        with zipfile.ZipFile(io.BytesIO(download('anymaze'))) as package:
            def data(name):
                return list(csv.reader(io.StringIO(package.read(name).decode('utf-8-sig'))))
            assert data('tests.csv') == [['Animal'], ['0001'], ['0001'], ['B,02']]
            assert data('tests-with-fields.csv')[1] == ['0001', 'Campo, aberto', '=Treino', '1', '1']
            reference = load_workbook(io.BytesIO(package.read('trial-reference.xlsx')))
            assert reference['Videos']['F2'].value == str(movie)
        book = load_workbook(io.BytesIO(download('ethovision')))
        sheet = book['Trial List']
        assert list(sheet.values)[0] == ('Animal ID', 'Analysis', 'Stage', 'Day', 'Trial')
        assert sheet['A2'].value == '0001' and sheet['C2'].data_type == 's'
        assert book['Videos']['F3'].value is None and book['Videos']['G2'].value == .5
        project = Path(tmp) / 'trial.boris'
        project.write_bytes(download('boris'))
        doc = json.loads(project.read_bytes())
        assert list(doc['observations']) == ['Trial 00001']
        obs = doc['observations']['Trial 00001']
        assert obs['file']['1'] == [str(movie)] and not obs['events']
        assert obs['independent_variables']['Animal ID'] == '0001'
        meta = obs['media_info']
        assert meta['fps'][str(movie)] == 20 and meta['hasAudio'][str(movie)]
        assert abs(meta['length'][str(movie)] - .5) < .1
        if boris_python:
            interpreter = Path(boris_python).resolve()
            misc = interpreter.parent / 'Lib/site-packages/boris/misc'
            env = {**os.environ, 'PATH': str(misc) + os.pathsep + os.environ.get('PATH', '')}
            command = [str(interpreter), '-m', 'boris.boris_cli', '-p', str(project), '-c', 'check_project_integrity']
            report = subprocess.run(command, env=env, capture_output=True, text=True, timeout=60)
            assert report.returncode == 0, (report.stdout, report.stderr)
            print(report.stdout.strip())
            assert 'found in project' in report.stdout and 'No iss' in report.stdout, report.stderr
        rows[0]['video'] = 'missing.mp4'
        error('boris', 'mediaReadError')
        rows[0]['id'] = '#4'
        error('anymaze', 'anyIdError')
        service.shutdown()
    print('Verified schedule order, IDs, metadata, media paths, true video streams and export errors.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--boris-python', help='Python from the official portable BORIS distribution')
    main(parser.parse_args().boris_python)
