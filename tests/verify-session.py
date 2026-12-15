import errno
import json
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    session = root / "sessao.json"
    row = dict.fromkeys(server.COLUMNS, "1")
    legacy = [row, dict(row, video="old.mp4")]
    session.write_text(json.dumps(dict(rows=legacy)))
    with server.create_server("127.0.0.1", 0, root):
        assert server.STATE["rows"] == legacy
        before = session.read_bytes()
        duplicate = dict(row, id=" 1 ")
        for check in (
            lambda: server.Handler.action(None, "plan", dict(rows=[row, duplicate])),
            lambda: server.import_rows("csv", b"analysis,id,stage,trial,day\n1,1,1,1,1\n1, 1 ,1,1,1\n"),
        ):
            try:
                check()
            except ValueError as exc:
                assert str(exc) == "duplicateTrial"
            else:
                raise AssertionError("accepted duplicate")
        assert len(server.clean_rows([row, dict(row, trial="2")])) == 2
        for method in ("server.os.fsync", "pathlib.Path.replace"):
            with patch(method, side_effect=OSError(errno.ENOSPC, "disk full")):
                try:
                    server.change_state(rows=[])
                except OSError as exc:
                    assert exc.errno == errno.ENOSPC
                else:
                    raise AssertionError("expected failure")
            assert session.read_bytes() == before and server.STATE["rows"] == legacy
            assert not list(root.glob("sessao-*.tmp"))
        for name in ("clip.mp4.json", "clip (2).mp4.source"):
            (root / name).write_bytes(b"preserve")
        source = root / "ready"
        source.write_bytes(b"test")
        target = server.publish_take(source, root, "clip", "mp4")
        assert target.name == "clip (3).mp4" and target.read_bytes() == b"test"
print("Plan admission, legacy session, injected write failures and moved-file collisions passed")
