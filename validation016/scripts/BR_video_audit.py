#!/usr/bin/env python3
"""Independent video-file audit for Behaviour Record validation. Python 3.10+, FFmpeg/ffprobe on PATH.
Input CSV: case_id,arm,path,target_duration_s,target_fps (optional targets).
This measures encoded media, not physical capture accuracy or camera frame loss.
"""
import argparse, csv, hashlib, json, math, platform, statistics, subprocess, sys
from pathlib import Path
from collections import defaultdict, Counter
from datetime import datetime, timezone
from fractions import Fraction

FIELDS = ['case_id','arm','path','target_duration_s','target_fps','status','error','size_bytes','sha256','codec','width','height','pixel_format','stream_duration_s','container_duration_s','observed_span_s','duration_source','duration_error_s','abs_duration_error_s','reported_avg_fps','decoded_frames','timestamp_count','timestamp_missing','nonpositive_intervals','median_interval_ms','p95_interval_ms','max_interval_ms','gaps_gt_1_5_target_period','decode_ok']

def number(x):
    try:
        v=float(x); return v if math.isfinite(v) else None
    except (TypeError,ValueError): return None

def rate(x):
    try:
        v=float(Fraction(x)); return v if v>0 and math.isfinite(v) else None
    except (TypeError,ValueError,ZeroDivisionError): return None

def percentile(xs, q):
    a=sorted(xs); j=(len(a)-1)*q; k=int(j); return a[k]+(a[min(k+1,len(a)-1)]-a[k])*(j-k)

def run(args, timeout):
    return subprocess.run(args, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout)

def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''): h.update(block)
    return h.hexdigest()

def audit(row, base, ffprobe, ffmpeg, timeout, raw):
    out={k:row.get(k,'') for k in FIELDS}; out['status']='error'
    p=Path(row['path']); p=p if p.is_absolute() else base/p
    try:
        if not p.is_file(): raise FileNotFoundError(str(p))
        out.update(size_bytes=p.stat().st_size,sha256=digest(p))
        cmd=[ffprobe,'-v','error','-select_streams','v:0','-show_streams','-show_format','-show_frames','-show_entries','stream=codec_name,width,height,pix_fmt,duration,avg_frame_rate:format=duration:frame=best_effort_timestamp_time,duration_time,pkt_duration_time','-of','json',str(p)]
        probe=run(cmd,timeout)
        (raw/'probe.json').write_text(probe.stdout,encoding='utf-8'); (raw/'probe_stderr.txt').write_text(probe.stderr,encoding='utf-8')
        if probe.returncode: raise RuntimeError(f'ffprobe exit {probe.returncode}: {probe.stderr[-500:]}')
        data=json.loads(probe.stdout); stream=data['streams'][0]; frames=data.get('frames',[])
        ts=[number(f.get('best_effort_timestamp_time')) for f in frames]
        valid=[x for x in ts if x is not None]; delta=[b-a for a,b in zip(ts,ts[1:]) if a is not None and b is not None]; positive=[x for x in delta if x>0]
        target_fps=number(row.get('target_fps')); target=number(row.get('target_duration_s'))
        out.update(codec=stream.get('codec_name'),width=stream.get('width'),height=stream.get('height'),pixel_format=stream.get('pix_fmt'),stream_duration_s=number(stream.get('duration')),container_duration_s=number(data.get('format',{}).get('duration')),reported_avg_fps=rate(stream.get('avg_frame_rate')),decoded_frames=len(frames),timestamp_count=len(valid),timestamp_missing=len(frames)-len(valid),nonpositive_intervals=sum(d<=0 for d in delta))
        if positive:
            out.update(median_interval_ms=1000*statistics.median(positive),p95_interval_ms=1000*percentile(positive,.95),max_interval_ms=1000*max(positive))
        if target_fps and target_fps>0: out['gaps_gt_1_5_target_period']=sum(d > 1.5/target_fps + 1e-9 for d in delta)
        if ts and ts[0] is not None and ts[-1] is not None:
            end=number(frames[-1].get('duration_time')) or number(frames[-1].get('pkt_duration_time'))
            if end is None and positive: end=statistics.median(positive)
            if end is not None and end>0: out['observed_span_s']=ts[-1]-ts[0]+end
        duration=out['stream_duration_s']; source='stream_duration'
        if duration is None: duration=number(out.get('observed_span_s')); source='timestamp_span_estimate'
        if duration is None: duration=out['container_duration_s']; source='container_duration_fallback'
        if duration is not None:
            out['duration_source']=source
            if target is not None: out['duration_error_s']=duration-target; out['abs_duration_error_s']=abs(duration-target)
        decode=run([ffmpeg,'-v','error','-xerror','-i',str(p),'-map','0:v:0','-enc_time_base','demux','-f','null','-'],timeout)
        (raw/'decode_stderr.txt').write_text(decode.stderr,encoding='utf-8')
        out['decode_ok']=int(decode.returncode==0 and not decode.stderr.strip() and len(frames)>0)
        out['status']='ok' if out['decode_ok'] and not probe.stderr.strip() else 'decode_or_probe_warning'
    except (OSError,subprocess.TimeoutExpired,RuntimeError,ValueError,KeyError,IndexError) as exc: out['error']=str(exc)
    return out

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('--manifest',required=True,type=Path); ap.add_argument('--out',required=True,type=Path); ap.add_argument('--ffprobe',default='ffprobe'); ap.add_argument('--ffmpeg',default='ffmpeg'); ap.add_argument('--timeout',type=int,default=600); args=ap.parse_args()
    with args.manifest.open(encoding='utf-8-sig',newline='') as f:
        reader=csv.DictReader(f); required={'case_id','arm','path'}
        if not required.issubset(reader.fieldnames or []): ap.error('CSV requires case_id,arm,path')
        rows=list(reader)
    if not rows or any(not all(r.get(k,'').strip() for k in required) for r in rows): ap.error('Manifest must contain nonempty case_id,arm,path rows')
    if len({(r['case_id'],r['arm']) for r in rows})!=len(rows): ap.error('Duplicate (case_id,arm); give each repeat a unique case_id')
    for r in rows:
        for k in ('target_duration_s','target_fps'):
            if r.get(k,'').strip() and (number(r[k]) is None or number(r[k])<=0): ap.error(f'Invalid {k}: {r[k]}')
    versions={}
    for name,exe in [('ffmpeg',args.ffmpeg),('ffprobe',args.ffprobe)]:
        try: p=run([exe,'-version'],30); versions[name]=p.stdout.splitlines()[0]; assert p.returncode==0
        except (OSError,IndexError,AssertionError,subprocess.TimeoutExpired): ap.error(f'{name} unavailable: {exe}')
    args.out.mkdir(parents=True,exist_ok=False); raw=args.out/'raw'; raw.mkdir()
    results=[]
    for i,row in enumerate(rows,1):
        sub=raw/f'{i:05d}'; sub.mkdir(); result=audit(row,args.manifest.resolve().parent,args.ffprobe,args.ffmpeg,args.timeout,sub); results.append(result); print(f"{i}/{len(rows)} {row['case_id']} {row['arm']}: {result['status']}")
    with (args.out/'video_audit.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=FIELDS); w.writeheader(); w.writerows(results)
    groups=defaultdict(list)
    for r in results: groups[r['arm']].append(r)
    summary=[]
    for arm,rs in sorted(groups.items()):
        errors=[float(r['abs_duration_error_s']) for r in rs if r['status']=='ok' and number(r['abs_duration_error_s']) is not None]
        summary.append({'arm':arm,'n_expected':len(rs),'n_ok':sum(r['status']=='ok' for r in rs),'n_not_ok':sum(r['status']!='ok' for r in rs),'n_duration_measured_ok':len(errors),'median_abs_duration_error_s':statistics.median(errors) if errors else None})
    payload={'timestamp_utc':datetime.now(timezone.utc).isoformat(),'platform':platform.platform(),'python':sys.version,'tools':versions,'manifest_sha256':digest(args.manifest),'summary':summary,'duplicate_hash_counts':{h:n for h,n in Counter(r['sha256'] for r in results if r['sha256']).items() if n>1},'limitations':'Encoded media timestamps are not independently measured acquisition timestamps; gaps are flags, not proven dropped frames. Synthetic fixtures do not validate Behaviour Record.'}
    (args.out/'summary.json').write_text(json.dumps(payload,indent=2,ensure_ascii=False),encoding='utf-8'); print(json.dumps(summary,indent=2)); return int(any(r['status']!='ok' for r in results))
if __name__=='__main__': sys.exit(main())
