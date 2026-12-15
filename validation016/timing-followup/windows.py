from pathlib import Path
import json,csv,statistics
base=Path('study')
with open('work/windows.csv','w',newline='') as f:
 w=csv.writer(f)
 w.writerow(['case','start_s','intervals','over_50ms','over_100ms','max_ms','max_at_s','fps'])
 for i,r in enumerate(csv.DictReader(open(base/'tables/physical.csv')),1):
  j=json.loads((base/f'raw/physical/raw/{i:05}/probe.json').read_text())
  p=[round(float(t['best_effort_timestamp_time'])*1e6) for t in j['frames']]
  assert len(p)==int(r['decoded_frames']),(i,len(p),r['case'])
  d=[(b-a,a-p[0]) for a,b in zip(p,p[1:])]
  assert sum(t>50000 for t,a in d)==int(r['gaps_gt_1_5_target_period'])
  rates=[]
  for s in range(0,int(r['seconds']),30):
   u=[(t,a) for t,a in d if s*1e6<=a and (s+30>=int(r['seconds']) or a<(s+30)*1e6)]
   m,k=max(u)
   rates.append(round(len(u)*1e6/sum(t for t,a in u),2))
   w.writerow([r['case'],s,len(u),sum(t>50000 for t,a in u),sum(t>100000 for t,a in u),m/1000,k/1e6,rates[-1]])
  print(r['case'],sum(t>100000 for t,a in d),max(d),rates)
