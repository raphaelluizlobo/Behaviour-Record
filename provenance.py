from pathlib import Path
import hashlib
import json
import shutil
import subprocess
from datetime import datetime, timezone

import media_output

VERSION = "0.16"


def utc(epoch=None):
    if epoch is None:
        return datetime.now(timezone.utc).isoformat()
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat()


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def tools():
    encoder = media_output.ffmpeg_path()
    if not encoder:
        raise ValueError('needEncoder')
    probe = Path(encoder).with_name('ffprobe.exe')
    if not probe.is_file():
        probe = shutil.which('ffprobe')
    if not probe:
        raise ValueError('probeRequired')
    return encoder, probe


def timing_summary(timestamps, target):
    intervals = [(b-a)*1000 for a, b in zip(timestamps, timestamps[1:])]
    span = timestamps[-1]-timestamps[0] if timestamps else 0
    threshold = 1500/target if target else None
    return dict(targetFps=target, timestampCount=len(timestamps),
                observedFps=len(intervals)/span if span > 0 else None,
                nonpositiveIntervals=sum(v <= 0 for v in intervals),
                maxIntervalMs=max(intervals, default=None), gapThresholdMs=threshold,
                gaps=sum(v > threshold + 1e-6 for v in intervals) if target else None)


def inspect_video(path, target=None):
    encoder, probe = tools()
    args = ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-format_whitelist',
            'mov,matroska,webm,avi,asf', '-i', str(path)]
    options = dict(stdin=subprocess.DEVNULL, capture_output=True, check=True, timeout=3600,
                   creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    try:
        result = subprocess.run([probe, *args, '-select_streams', 'V:0', '-show_entries',
                                 'frame=best_effort_timestamp_time:stream=codec_name,width,height,avg_frame_rate,r_frame_rate,duration:format=format_name,duration',
                                 '-of', 'json'], **options)
        info = json.loads(result.stdout)
        video = info['streams'][0]
        timestamps = [float(frame['best_effort_timestamp_time']) for frame in info.get('frames', [])
                      if 'best_effort_timestamp_time' in frame]
        video['timing'] = timing_summary(timestamps, target)
        decoded = subprocess.run([encoder, '-xerror', *args, '-map', '0:V:0', '-an',
                                  '-enc_time_base', 'demux', '-progress', 'pipe:1', '-f', 'null', '-'], **options)
        progress = dict(line.split('=', 1) for line in decoded.stdout.decode().splitlines() if '=' in line)
        count = int(progress['frame'])
        if count < 1 or decoded.stderr:
            raise ValueError('mediaReadError')
        return {**video, 'container': info['format'], 'decodedFrames': count, 'sha256': digest(path)}
    except (OSError, subprocess.SubprocessError, IndexError, KeyError, ValueError) as error:
        raise ValueError('mediaReadError') from error


def publish(job, row, target, source, metadata, elapsed, converted):
    created = []
    try:
        if not converted:
            original = target
            source_hash = metadata['sha256']
        else:
            original = target.with_name(target.name + '.source')
            source_hash = digest(source)
            with original.open('xb') as output:
                created.append(original)
                with source.open('rb') as stream:
                    shutil.copyfileobj(stream, output)
            if digest(original) != source_hash:
                raise ValueError('fileError')
        record = dict(version=VERSION, takeId=job['id'], row=job['index'] + 1,
                      trial={k: row[k] for k in ('analise','id','stage','dia','trial')},
                      previousTake=job['row'].get('takeId'), savedUTC=utc(),
                      startedUTC=utc(job['startedAt']) if job.get('startedAt') else None,
                      stoppedUTC=utc(job['stoppedAt']) if job.get('stoppedAt') else None,
                      durationSeconds=elapsed, camera=job.get('camera'), native=bool(job.get('native')),
                      settings=job['capture'], overlayFields=job.get('fields'), locale=job.get('locale'),
                      file=target.name, media=metadata, original=original.name, originalSHA256=source_hash)
        sidecar = target.with_name(target.name + '.json')
        with sidecar.open('x', encoding='utf8') as out:
            created.append(sidecar)
            json.dump(record, out, indent=2, ensure_ascii=False)
        return record, created
    except Exception:
        for item in created:
            item.unlink(missing_ok=True)
        raise
