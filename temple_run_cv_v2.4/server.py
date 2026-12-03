#!/usr/bin/env python3
"""
Lightweight zero-dependency local dev server for Temple Run CV.
Run: python3 server.py
Open: http://localhost:8000 (pose mode) or http://localhost:8000/?dev=1 (skip calibration + keyboard test mode)
"""
import http.server
import json
import os
import socketserver

PORT = int(os.environ.get("PORT", "8000"))
BASE_DIR = os.path.dirname(os.path.abspath(__file__))


class DevHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/health":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"status": "ok", "devUrl": f"http://localhost:{PORT}/?dev=1"}).encode())
            return
        super().do_GET()


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), DevHandler) as httpd:
        print(f"Serving Temple Run CV at http://localhost:{PORT}")
        print(f"Dev Test Mode (skip calibration): http://localhost:{PORT}/?dev=1")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")
