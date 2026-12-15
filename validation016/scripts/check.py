import csv, hashlib, io, json, struct, sys, zipfile
from datetime import datetime
from pathlib import Path
from openpyxl import load_workbook
sys.path.insert(0,str(Path.cwd()))
import server as s, arrive_study as a, analysis_export as e, media_output as media

v=Path('validation016')
raw=v/'raw'
digest=lambda data:hashlib.sha256(data).hexdigest()
ref=(v/'fixtures/reference.json').read_bytes()
assert digest(ref)==(v/'fixtures/reference.sha256').read_text()
plans=json.loads(ref)
observed=json.loads((raw/'plans.json').read_bytes())
source=(raw/'source.mp4').read_bytes()
stability=[]
scores=[]
mapping=[]
checks=[]
exchange=[]

def write(name,headers,data):
    with (v/name).open('w',newline='',encoding='utf8') as f:
        w=csv.writer(f)
        w.writerow(headers.split())
        w.writerows(data)

def status(ok):
    return 'PASS' if ok else 'FAIL'

def upload(index,take,payload,directory,extra=0):
    handler=object.__new__(s.Handler)
    handler.headers={'X-Job':take,'X-Client':'synthetic','Content-Type':'video/mp4',
        'Content-Length':str(len(payload)+extra),'X-Duration-Ms':'1000'}
    handler.rfile=io.BytesIO(payload)
    s.JOB=dict(id=take,index=index,source='synthetic',folder=str(directory),
        capture={**media.DEFAULTS,'format':'auto','sharpness':0},row=s.STATE['rows'][index])
    handler.save_video()
    return s.STATE['rows'][index]

def sheets(data):
    return {sheet.title:list(sheet.values)[1:] for sheet in load_workbook(io.BytesIO(data))}

def structural(records,rows,folder):
    expected=[[r[k] for k in ('id','analise','stage','dia','trial')] for r in records]
    paths=[str(folder/r['current']) for r in records]
    for profile in ['anymaze','ethovision','boris']:
        data=e.export(profile,rows,folder)
        if profile=='anymaze':
            package=zipfile.ZipFile(io.BytesIO(data))
            values=list(csv.reader(io.StringIO(package.read('tests-with-fields.csv').decode('utf-8-sig'))))[1:]
            files=[line[5] for line in sheets(package.read('trial-reference.xlsx'))['Videos']]
        elif profile=='ethovision':
            book=sheets(data)
            values=list(map(list,book['Trial List']))
            files=[line[5] for line in book['Videos']]
        else:
            obs=list(json.loads(data)['observations'].values())
            values=[[item['independent_variables'][k] for k in ('Animal ID','Analysis','Stage','Day','Trial')] for item in obs]
            files=[item['file']['1'][0] for item in obs]
        (raw/e.FILENAMES[profile]).write_bytes(data)
        ok=values==expected and [Path(p).resolve() for p in files]==[Path(p).resolve() for p in paths]
        exchange.append([profile,'OF fields and video references',len(values),status(ok)])

for number,(name,plan) in enumerate(plans.items(),1):
    expected=plan['records']
    folder=Path(expected[0]['folder'])
    folder.mkdir(parents=True,exist_ok=True)
    if any(folder.iterdir()):
        raise RuntimeError('Use a fresh disposable work/sim016 directory')
    s.DATA=folder.parent
    rows=s.clean_rows(observed[name]['rows'])
    truth=[{k:r[k] for k in ('id','analise','stage','trial','dia')} for r in expected]
    checks.append([name,'JavaScript plan plus Python normalization',len(rows),status(rows==truth)])
    stability.append([name,'duplicate JS ID rejected',status(observed[name]['duplicate']=='uniqueIds')])
    study=a.new_study(rows)
    for key,value in plan['notes'].items():
        study=a.patch(study,rows,dict(section='items',key=key,value=value))
    for r in {record['id']:record for record in expected}.values():
        study=a.patch(study,rows,dict(section='animals',key=r['id'],value=dict(group=r['group'],unit=r['unit'])))
    outcomes=['latency','distance']
    study=a.patch(study,rows,dict(section='outcomes',key='',value=outcomes,expected=[]))
    s.change_state(rows=rows,arriveStudy=study,guided=True,records=[])
    takes=[]
    for i,r in enumerate(expected):
        for repeat in range(2 if i==0 else 1):
            take=f'{number:04x}{i:010x}{repeat:02x}'
            payload=source+struct.pack('>I4s',24,b'free')+take.encode()
            actual=upload(i,take,payload,folder)
            filename=r['current'] if repeat or i else r['original']
            path=Path(actual['videoFolder'])/actual['video']
            expected_path=folder/filename
            record=json.loads(Path(str(path)+'.json').read_bytes())
            assert record==s.STATE['records'][-1]
            assert record['media']['sha256']==record['originalSHA256']==digest(payload)
            assert record['media']['decodedFrames']==30 and record['takeId']==take
            if repeat:
                assert record['previousTake']==takes[-1][1]
            takes.append((i+1,take,filename,str(folder),1))
            ok=path==expected_path and actual['takeId']==take and all(actual[k]==val for k,val in truth[i].items())
            mapping.append([name,i+1,take,actual['takeId'],expected_path,path,digest(payload),digest(path.read_bytes()),status(ok and path.read_bytes()==payload)])
    rows=s.STATE['rows']
    first=folder/expected[0]['original']
    stability.append([name,'retake original retained and linked',status(rows[0]['previousVideos']==[str(first)] and digest(first.read_bytes())==mapping[-len(rows)-1][6])])
    for ext in ['csv','xlsx','txt']:
        data=s.export_rows(ext)
        (raw/f'{name}.{ext}').write_bytes(data)
        checks.append([name,ext+' plan round trip',len(rows),status(s.import_rows(ext,data)==truth)])
    study=s.STATE['arriveStudy']
    reviews=[]
    for i,r in enumerate(expected):
        for outcome in outcomes:
            decision,reason=r[outcome]
            study=a.patch(study,rows,dict(section='decisions',key='',row=i,take=rows[i]['takeId'],outcome=outcome,
                value=dict(status=decision,reason=reason,reviewer=r['reviewer'])))
            reviews.append((i+1,r['id'],r['group'],r['unit'],outcome,decision,reason or None,r['current'],r['reviewer']))
    study=a.mark(study,dict(key='a'*32,take=rows[0]['takeId'],seconds=0.2),None,0)
    s.change_state(arriveStudy=study)
    session=(s.DATA/'sessao.json').read_bytes()
    (raw/f'{name}.json').write_bytes(session)
    s.STATE['rows']=[]
    s.create_server('127.0.0.1',0,s.DATA).server_close()
    stability.append([name,'reload session',status(s.STATE['rows']==rows and s.STATE['arriveStudy']==study)])
    data=a.workbook(s.STATE['arriveStudy'],s.STATE['rows'],s.language_table('en'))
    (raw/f'{name}-arrive.xlsx').write_bytes(data)
    book=sheets(data)
    trials=[(i+1,r['id'],r['group'],r['unit'],name,r['stage'],r['dia'],r['trial'],r['current'],str(folder)) for i,r in enumerate(expected)]
    counts=sorted((g,o,len({r['unit'] for r in expected if r['group']==g and r[o][0]=='included'}),0,0) for g in 'AB' for o in outcomes)
    lengths=[]
    cells=[]
    for tab,reference in [('Trials',trials),('Outcome review',reviews),('Recordings',takes),('Sample sizes',counts)]:
        values=sorted(book[tab]) if tab=='Sample sizes' else book[tab]
        lengths.append(len(values)==len(reference))
        for j,line in enumerate(reference):
            cells.extend(j<len(values) and values[j][k]==val for k,val in enumerate(line) if val is not None)
    cells.extend(book['ARRIVE 2.0'][int(k)-1][2]==val for k,val in plan['notes'].items())
    cells.extend(x==y for x,y in zip(book['Moments'][0][:4],(1,takes[1][1],expected[0]['current'],0.2)))
    history=book['History']
    dates=[datetime.fromisoformat(line[0]) for line in history]
    matches=lengths+cells
    matches.extend([dates==sorted(dates),all(d.utcoffset().total_seconds()==0 for d in dates),len(history)==24+len(reviews)])
    for j,line in enumerate(history[24:24+len(reviews)]):
        value=json.loads(line[3])
        matches.append(line[1]=='decisions' and line[2]==f'{j//2}/{reviews[j][4]}' and line[4] and value==dict(status=reviews[j][5],reason=reviews[j][6] or '',reviewer='SIM',take=takes[j//2+1][1]))
    scores.append([name,len(rows),sum(cells),len(cells),sum(cells)/len(cells),len(history),sum(matches),len(matches)])
    print(scores[-1],flush=True)
    if name=='OF':
        structural(expected,rows,folder)

def rejects(label,action):
    try:
        action()
    except ValueError as error:
        stability.append(['FC',label,'PASS',str(error)])
    else:
        stability.append(['FC',label,'FAIL','accepted'])

rejects('invalid headers rejected',lambda:s.import_rows('csv',b'bad\nx'))
rejects('exact duplicate import rejected',lambda:s.import_rows('csv',b'analysis,id,stage,day,trial\nX,A,B,1,1\nX,A,B,1,1'))
rejects('truncated upload rejected',lambda:upload(0,'f'*16,b'partial',folder,100))
stability.append(['FC','partial cleaned and old row preserved',status(not list(folder.glob('*.part')) and s.STATE['rows']==rows)])
other=folder.parent/'alternate'
other.mkdir()
current=upload(0,'e'*16,source,other)
stability.append(['FC','folder switch retains link',status(Path(current['videoFolder'])==other and Path(current['previousVideos'][-1]).is_file())])
rejects('missing BORIS input rejected',lambda:e.export('boris',[dict(current,video='absent.mp4')],other))
rejects('invalid auto MP4 rejected',lambda:upload(1,'d'*16,b'garbage',other))
assert s.STATE['rows'][1]==rows[1]
(other/'bad.mp4').write_bytes(b'garbage')
rejects('corrupt BORIS input rejected',lambda:e.export('boris',[dict(current,video='bad.mp4')],other))
write('derived/takes.csv','plan row expected_id observed_id expected_path observed_path expected_sha256 observed_sha256 status',mapping)
write('tables/ARRIVE_VALIDATION_RESULTS.csv','plan rows matched applicable proportion history_entries checks_passed checks_total',scores)
write('tables/PLAN_RESULTS.csv','plan check rows status',checks)
write('tables/INTEROPERABILITY_RESULTS.csv','profile check rows status',exchange)
write('tables/STABILITY_TEST_RESULTS.csv','plan check status detail',[r+['']*(4-len(r)) for r in stability])
