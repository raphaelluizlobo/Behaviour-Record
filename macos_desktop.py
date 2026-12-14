"""Launch Behaviour Record on macOS using the default browser."""
from pathlib import Path

from linux_desktop import main


if __name__ == "__main__":
    main(Path.home() / "Library/Application Support/Behaviour Record")
