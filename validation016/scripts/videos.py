from pathlib import Path
import sys, csv, subprocess
sys.path.insert(0,str(Path.cwd()))
import media_output as media

v=Path('validation016')
src=v/'raw/source.mp4'
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=160x90:rate=30','-t','1','-c:v','libx264',str(src)],check=True)
manifest=v/'fixtures/videos.csv'
with manifest.open('w',newline='') as f:
    w=csv.writer(f)
    w.writerow(['case_id','arm','path','target_duration_s','target_fps'])
    for fmt in ['mp4','mov','avi','wmv','webm','mkv']:
        dest=v/f'raw/converted.{fmt}'
        media.convert(src,dest,fmt,{**media.DEFAULTS,'sound':False})
        w.writerow([fmt,'synthetic','../raw/'+dest.name,1,30])
    (v/'raw/invalid.mp4').write_bytes(b'invalid')
    for case in ['invalid','missing']:
        w.writerow([case,'control',f'../raw/{case}.mp4',1,30])
result=subprocess.run([sys.executable,'scripts/BR_video_audit.py','--manifest','fixtures/videos.csv','--out','raw/audit'],cwd=v)
print('Audit return code',result.returncode)
