"""Read-only reconciliation of a recording folder against a session after interruption."""
import argparse
import hashlib
import json
from pathlib import Path


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def reconcile(session, folder):
    state = json.loads(session.read_text(encoding='utf-8'))
    records = {r['takeId']: r for r in state.get('records', [])}
    for row in state['rows']:
        if not row.get('video'):
            continue
        parent = Path(row.get('videoFolder') or session.parent / 'videos')
        if parent.resolve() == folder.resolve():
            name = row['video']
            if Path(name).name != name or not (folder / name).is_file():
                yield 'missing-current-video', name
    for path in sorted(folder.iterdir()):
        if not path.is_file() or path.is_symlink():
            continue
        if path.suffix == '.part':
            yield 'partial-upload', path.name
        elif path.suffix == '.source':
            if not path.with_suffix('.json').is_file():
                yield 'unlinked-source', path.name
        elif path.suffix == '.json':
            try:
                info = json.loads(path.read_text(encoding='utf-8'))
                if info['file'] + '.json' != path.name:
                    raise ValueError
                if info['takeId'] not in records:
                    yield 'outside-current-session', path.name
                elif records[info['takeId']] != info:
                    yield 'metadata-mismatch', path.name
                checks = [(info['file'], info['media']['sha256']),
                          (info['original'], info['originalSHA256'])]
                for name, expected in dict.fromkeys(checks):
                    if name not in (info['file'], info['file'] + '.source'):
                        raise ValueError
                    item = folder / name
                    if not item.is_file() or item.is_symlink():
                        yield 'missing-or-linked', name
                    elif digest(item) != expected:
                        yield 'digest-mismatch', name
            except (ValueError, TypeError, KeyError):
                yield 'unreadable-metadata', path.name
        elif path.suffix.lower() in ('.mp4', '.webm', '.avi', '.mov', '.mkv', '.wmv'):
            if not path.with_name(path.name + '.json').is_file():
                yield 'without-metadata', path.name


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('session', type=Path)
    parser.add_argument('folder', type=Path)
    args = parser.parse_args()
    findings = list(reconcile(args.session, args.folder))
    print(json.dumps(findings, indent=2))
    raise SystemExit(int(bool(findings)))
