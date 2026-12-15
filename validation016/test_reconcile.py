import json
from pathlib import Path
from tempfile import TemporaryDirectory
from reconcile import reconcile, digest

with TemporaryDirectory() as root:
    d = Path(root)
    session = d / 'sessao.json'
    videos = d / 'videos'
    videos.mkdir()
    clip = videos / 'a.mp4'
    clip.write_bytes(b'fixture')
    rec = dict(file=clip.name, original=clip.name, takeId='test',
               media=dict(sha256=digest(clip)), originalSHA256=digest(clip))
    sidecar = videos / 'a.mp4.json'
    sidecar.write_text(json.dumps(rec))
    session.write_text(json.dumps(dict(rows=[dict(video=clip.name)], records=[rec])))
    assert not list(reconcile(session, videos))
    clip.write_bytes(b'changed')
    assert list(reconcile(session, videos)) == [('digest-mismatch', clip.name)]
    clip.rename(videos / 'moved.mp4')
    (videos / 'upload.part').write_bytes(b'partial')
    (videos / 'b.mp4.source').write_bytes(b'original')
    session.write_text(json.dumps(dict(rows=[dict(video=clip.name)])))
    before = {p.name:digest(p) for p in videos.iterdir()}
    flags = {code for code, name in reconcile(session, videos)}
    assert flags == {'missing-current-video','outside-current-session','missing-or-linked',
                     'without-metadata','partial-upload','unlinked-source'}, flags
    assert before == {p.name:digest(p) for p in videos.iterdir()}
print('Read-only reconciliation passed')
