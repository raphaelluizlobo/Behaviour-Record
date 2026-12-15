import csv, hashlib, itertools, json, random, subprocess, sys
from pathlib import Path

root = Path('validation016')
rng = random.Random(20261214)
plans = {}
for name, stages, trials in [('OF',['Arena'],1), ('EPM',['Maze'],1),
        ('NOR',['Familiar','Novel'],1), ('MWM',['Swim']*5,4), ('FC',['Train','Context','Cue'],1)]:
    ids = ['Á01'] + [f'{i:04}' for i in range(2,21)]
    rng.shuffle(ids)
    phases = [[stage,str(i+1 if name=='MWM' else 1)] for i,stage in enumerate(stages)]
    records = []
    for phase, animal, trial in itertools.product(phases,ids,range(1,trials+1)):
        stage, day = phase
        index = len(records)
        position = ids.index(animal)
        stem = f'{name}_{animal}_{stage}_D{day}_T{trial}'
        records.append(dict(analise=name,id=animal,stage=stage,dia=day,trial=str(trial),
            group='A' if position<10 else 'B',unit=f'U{position//2}',original=stem+'.mp4',
            current=stem+(' (2)' if index==0 else '')+'.mp4',
            folder=f'work/sim016/{name}/vídeos',reviewer='SIM',
            latency=['excluded','Obstructed target'] if index==0 else ['included',''],
            distance=['missing','No measurement'] if index==1 else ['included','']))
    plans[name]=dict(ids=ids,phases=phases,trials=trials,records=records,
        notes={'1':'Two groups with paired housing units','3':'Exclude obstructed target','6':'Latency and distance'})
truth=root/'fixtures/reference.json'
truth.write_text(json.dumps(plans,ensure_ascii=False,indent=2),encoding='utf8')
(root/'fixtures/reference.sha256').write_text(hashlib.sha256(truth.read_bytes()).hexdigest())
orders=list(itertools.permutations(['Behaviour Record','OBS Studio','MultiCam Recorder']))*3
rng.shuffle(orders)
with (root/'fixtures/pilot.csv').open('w',newline='') as f:
    w=csv.writer(f)
    w.writerow(['block','duration_s','height','fps','replicate','order','arm','status'])
    for i,(seconds,height,rep) in enumerate(itertools.product([10,60,300],[720,1080],[1,2,3])):
        for pos,arm in enumerate(orders[i],1):
            w.writerow([i+1,seconds,height,30,rep,pos,arm,'NOT_RUN'])
