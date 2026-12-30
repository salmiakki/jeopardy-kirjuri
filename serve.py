"""Serve the app on this computer only, and hand it settings from the environment.

Every KIRJURI_<NAME>, from the environment or from the file .env next to this one, is a link to a Google
document; KIRJURI_SHEET is the public spreadsheet with the players. They are never written into the pages,
so they are not published.
"""
import json
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent


def settings() -> dict[str, str]:
    """Read the links the page may ask for, by name; the environment wins over the file."""
    env = ROOT / ".env"
    lines = env.read_text().splitlines() if env.exists() else []
    kept = dict(line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))
    return {
        name.strip().removeprefix("KIRJURI_").lower(): value.strip().strip("\"'")
        for name, value in {**kept, **os.environ}.items()
        if name.strip().startswith("KIRJURI_")
    }


class Handler(SimpleHTTPRequestHandler):
    """Files of the app, plus /env.json. Hidden files are not served."""

    def do_GET(self) -> None:
        if "/." in unquote(self.path):
            self.send_error(404)
        elif self.path == "/env.json":
            body = json.dumps(settings()).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=ROOT)).serve_forever()
