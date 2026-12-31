"""Loopback-only preview. Serve the packaged app without exposing the repository."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from build import OUT, build

PAGE = """<!doctype html><html lang="vi"><meta charset="utf-8"><title>CAD</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{display:flex;margin:0;height:100dvh;background:#171e28}</style>
<main></main><script type="module">
import cad from '/app.js'
cad.mount({locale:'vi', signal:new AbortController().signal, entitlements:{access:()=>'full'}},
          document.querySelector('main'))
</script></html>""".encode()


class Preview(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm",
                      ".js": "text/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(OUT), **kwargs)

    def list_directory(self, path):
        self.send_error(404)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path in ("/", "/cad", "/cad/"):
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(PAGE)))
            self.end_headers()
            self.wfile.write(PAGE)
        elif path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
        else:
            super().do_GET()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--port", type=int, default=5187)
    port = args.parse_args().port
    build()
    with ThreadingHTTPServer(("127.0.0.1", port), Preview) as server:
        print(f"http://127.0.0.1:{port}/cad", flush=True)
        server.serve_forever()
