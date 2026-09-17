"""Serve this checkout; opt into the developer scene with --demo."""
from argparse import ArgumentParser
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import webbrowser

class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--demo", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1] / "client"
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(PreviewHandler, directory=str(root)))
    suffix = "?debug=1&tankdemo=1" if args.demo else ""
    url = f"http://127.0.0.1:{server.server_port}/index.html{suffix}"
    print(f"PROJECT OUTRAGE: {root.parent.name}\n{url}", flush=True)
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()

if __name__ == "__main__":
    main()
