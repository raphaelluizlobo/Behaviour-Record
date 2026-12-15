"""Additional v0.16 regression checks in an isolated data directory."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import io
import sys

sys.path.insert(0,str(Path.cwd()))
import server
import media_output

row = dict(analise='Test',id='01',stage='test',dia='1',trial='1')
server.STATE.update(rows=[row,row.copy()],records=[])
for extension in ('csv','xlsx','txt'):
    try:
        server.import_rows(extension,server.export_rows(extension))
    except ValueError as error:
        assert str(error)=='duplicateTrial'
    else:
        raise AssertionError(extension)
    print(extension,'duplicate rejected')

with TemporaryDirectory() as folder:
    server.DATA=Path(folder)
    server.STATE.update(rows=[row])
    payload=Path('validation016/raw/source.mp4').read_bytes()
    job=dict(id='1'*16,index=0,row=row,source='test',folder=folder,
             capture={**media_output.DEFAULTS,'format':'mov'})
    server.JOB=job
    handler=object.__new__(server.Handler)
    handler.headers={'Content-Length':str(len(payload)),'X-Job':job['id'],
                     'X-Client':'test','Content-Type':'video/mp4'}
    handler.rfile=io.BytesIO(payload)
    with patch.object(server,'change_state',side_effect=OSError('test write failure')):
        try:
            handler.save_video()
        except OSError as error:
            assert str(error)=='test write failure'
        else:
            raise AssertionError('expected state write failure')
    assert not list(server.DATA.iterdir()) and server.STATE['rows']==[row]
    print('Rollback after state failure: no media, source or sidecar left')
    handler.rfile=io.BytesIO(payload)
    handler.save_video()
    assert len(server.STATE['records'])==1
    record=server.STATE['records'][0]
    assert (server.DATA/record['original']).read_bytes()==payload
    print('Same-job retry and source recovery passed')
