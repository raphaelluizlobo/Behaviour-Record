"""Launch Behaviour Record on a Linux desktop."""
import fcntl
import os
from pathlib import Path
import webbrowser

import server


def main(data_dir=None):
    if data_dir is None:
        base = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
        data_dir = base / "behaviour-record"
    args = server.parse_args(data_dir)
    args.data.mkdir(parents=True, exist_ok=True)
    with (args.data / ".desktop.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit("This study directory is already open.")
        with server.create_server(args.host, args.port, args.data, args.cert, args.key, args.address) as service:
            server.INTERNET.begin(server.Handler, server.pairing_qr)
            if not webbrowser.open(server.LINKS[0]):
                print("Open this private link in your browser:", server.LINKS[0], flush=True)
            try:
                service.serve_forever()
            except KeyboardInterrupt:
                pass


if __name__ == "__main__":
    main()
