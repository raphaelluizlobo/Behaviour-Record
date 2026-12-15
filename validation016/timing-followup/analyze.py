import csv,hashlib,json,subprocess,sys
from pathlib import Path

def measure(times):
    gaps=[round(b-a,4) for a,b in zip(times,times[1:])]
    assert gaps and min(gaps)>0
    return [len(times),round((times[-1]-times[0])/1000,5),round(1000*len(gaps)/(times[-1]-times[0]),3),
            sum(x>50 for x in gaps),sum(x>100 for x in gaps),max(gaps),gaps[0]]
writer=csv.writer(sys.stdout,lineterminator='\n')
writer.writerow(['run','codec','sha256']+[s+'_'+k for s in ('request','encoded') for k in ('n','span_s','fps','gt50','gt100','max_ms','first_ms')])
for name in ('a_vp8','b_avc','c_avc','d_vp8'):
    d=Path('work')/name
    ticks=json.loads((d/'ticks.json').read_text())
    video,=[v for v in (d/'data/videos').glob('*') if v.suffix in ('.mp4','.webm')]
    probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height:frame=best_effort_timestamp_time','-of','json',str(video)]))
    stream=probe['streams'][0]
    assert (stream['width'],stream['height'])==(1920,1080)
    times=[float(t['best_effort_timestamp_time'])*1000 for t in probe['frames']]
    Path(__file__).with_name(name+'.json').write_text(json.dumps(dict(request_ms=ticks,encoded_ms=times)))
    writer.writerow([name,stream['codec_name'],hashlib.sha256(video.read_bytes()).hexdigest(),*measure(ticks),*measure(times)])

