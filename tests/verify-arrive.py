"""Exercise the study lifecycle on the recorder's normal HTTP routes with synthetic data."""
import io
import json
import secrets
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from pathlib import Path

from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server


def main():
    legacy = {'id':'A','video':'legacy.mp4','previousVideos':['older.mp4']}
    migrated, adopted = server.arrive_study.adopt([legacy],Path('videos'))
    assert 'takeId' not in legacy and adopted[0]['takeId'] in migrated['takes']
    assert {v['file'] for v in migrated['takes'].values()} == {'older.mp4', 'legacy.mp4'}
    assert migrated['priorData'] and not migrated['firstCapture']
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        authentic = {'Authorization': 'Bearer '+server.TOKEN}
        def open_api(path, data=None, **headers):
            raw = None if data is None else json.dumps(data).encode()
            return urllib.request.urlopen(urllib.request.Request(origin+'/api/'+path, data=raw, headers={**authentic, **headers}),timeout=5)
        def api(path, data=None):
            with open_api(path, data) as reply:
                return json.load(reply)
        def rejected(action):
            try:
                action()
            except urllib.error.HTTPError as exc:
                assert exc.code in (400,403,404), exc.code
            else:
                raise AssertionError('Unexpected success')
        with server.create_server('127.0.0.1',0,root) as host:
            threading.Thread(target=host.serve_forever,daemon=True).start()
            origin = 'http://127.0.0.1:'+str(host.server_port)
            rows = [dict(analise='OFT',id='A',stage='S',dia='1',trial=str(i)) for i in (1,2)]
            assert not api('state').get('guided')
            study_id = api('study-mode',{'guided':True})['studyId']
            def edit(section,key,value,expected=None,**extra):
                return api('study-edit',dict(study=study_id,section=section,key=key,value=value,expected=expected,**extra))
            edit('items','3','=predefined')
            rejected(lambda:edit('items','3','overwrite'))
            edit('outcomes','',['Distance'],[])
            api('plan',{'rows':rows})
            edit('animals','A',{'group':'G1','unit':'cage-01'})
            api('heartbeat',{'ready':True,'client':'source','label':'computer'})
            job=api('start',{})['job']['id']
            api('started',{'id':job,'client':'source'})
            key=secrets.token_hex(16)
            marker=dict(study=study_id,take=job,key=key)
            stamp=api('study-mark',marker)['markedSeconds']
            assert api('study-mark',marker)['markedSeconds']==stamp
            rejected(lambda:api('study-mode',{'guided':False,'study':study_id}))
            assert api('state')['job']['status']=='recording'
            api('stop',{})
            fixture=root/'fixture.mp4'
            subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=size=64x64:rate=10',
                            '-t','5','-c:v','libx264',str(fixture)],check=True)
            raw=fixture.read_bytes()
            rq=urllib.request.Request(origin+'/api/video',data=raw,headers={**authentic,'X-Client':'source','X-Job':job,'X-Duration-Ms':'5000','Content-Type':'video/mp4'})
            with urllib.request.urlopen(rq) as response:
                row=json.load(response)['rows'][0]
            signed=api('study-play/'+job)['url']
            with urllib.request.urlopen(urllib.request.Request(origin+signed,headers={'Range':'bytes=2-5'})) as r:
                assert r.status==206 and r.read()==raw[2:6]
            rejected(lambda:urllib.request.urlopen(origin+signed.replace('sig=','sig=x')))
            old=api('study')['marks'][key]
            edit('marks',key,{'note':'Moved'},old)
            assert len(api('study')['marks'])==1
            decision=dict(status='included',reason='')
            rejected(lambda:edit('decisions','',decision,row=0,outcome='Distance',take=''))
            assert not api('study')['decisions']
            edit('decisions','',decision,row=0,outcome='Distance',take=job)
            edit('decisions','',decision,row=1,outcome='Distance',take='')
            rejected(lambda:edit('decisions','',dict(status='excluded',reason=''),row=0,outcome='Distance',take=job))
            api('study-mode',{'guided':False,'study':study_id})
            api('study-mode',{'guided':True,'study':study_id})
            assert api('study')['marks'][key]['note']=='Moved'
            def report():
                with open_api('study-report/'+study_id+'?lang=pt-BR') as reply:
                    return load_workbook(io.BytesIO(reply.read()),read_only=True)
            book=report()
            assert list(book['Sample sizes'].values)[1]==('G1','Distance',1,0,0)
            assert list(book['ARRIVE 2.0'].values)[3]==(3,'Critérios de inclusão e exclusão','=predefined')
            assert book['ARRIVE 2.0']['C4'].data_type=='s'
            assert list(book['Moments'].values)[1][-1]=='Moved'
            book.close()
            api('restart',{'revision':api('state')['planRevision']})
            book=report()
            assert list(book['Sample sizes'].values)[1][3]==1
            book.close()
            fresh=api('plan',{'rows':rows})
            assert fresh['studyId']!=study_id
            assert api('study-archives')[0]['id']==study_id
            assert not api('study')['marks']
            rejected(lambda:edit('items','3','from stale study'))
            book=report()
            assert list(book['Moments'].values)[1][2]==row['video']
            book.close()
            host.shutdown()
        with server.create_server('127.0.0.1',0,root):
            assert server.snapshot()['studyId']==fresh['studyId']
    print('Study mode, dated criteria, concurrent edits, manual marks, playback range, reviews, distinct n, archive and reload passed.')


if __name__=='__main__':
    main()
