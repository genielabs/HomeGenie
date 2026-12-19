"""Serve the public Playground on loopback with GitHub Pages-style asset access."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2] / "docs"


class Playground(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".woff2": "font/woff2",
                      ".svg": "image/svg+xml", ".wav": "audio/wav"}

    def translate_path(self, path):
        name = unquote(urlsplit(path).path).lstrip("/") or "index.html"
        file = (ROOT / name).resolve()
        if (file.is_relative_to(ROOT) and file.is_file()
                and file.relative_to(ROOT).parts[0] in ("index.html", "playground", "widgets")):
            return str(file)
        return str(ROOT / ".not-available")

    def end_headers(self):
        # The sandbox deliberately has an opaque origin.
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8766), Playground) as server:
        print("HomeGenie Playground at http://127.0.0.1:8766/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

