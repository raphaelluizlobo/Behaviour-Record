"""Compare independent stopwatch readings with decoded presentation timestamps."""
import argparse
import csv
import json
import math
import subprocess
from pathlib import Path

def compare(video, readings):
    data = subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_frames',
        '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'json', str(video)])
    pts = [float(f['best_effort_timestamp_time']) for f in json.loads(data)['frames']]
    if not all(map(math.isfinite, pts)) or any(b <= a for a, b in zip(pts, pts[1:])):
        raise ValueError('Invalid video timestamps')
    with readings.open(encoding='utf-8-sig') as src:
        rows = [(int(r['frame_zero_based']), float(r['stopwatch_seconds'])) for r in csv.DictReader(src)]
    if len(rows) < 2 or any(i < 0 or i >= len(pts) or not math.isfinite(t) or t < 0 for i, t in rows):
        raise ValueError('Provide at least two valid readings')
    if any(j <= i or b <= a for (i,a),(j,b) in zip(rows, rows[1:])):
        raise ValueError('Frames and stopwatch values must increase')
    first, start = rows[0]
    for index, reading in rows[1:]:
        video_s = pts[index] - pts[first]
        clock_s = reading - start
        yield first, index, round(video_s,6), round(clock_s,6), round(1000*(video_s-clock_s),3)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    parser.add_argument('readings', type=Path)
    args = parser.parse_args()
    results = list(compare(args.video,args.readings))
    print('first_frame,end_frame,video_s,stopwatch_s,difference_ms')
    for row in results:
        print(*row,sep=',')
