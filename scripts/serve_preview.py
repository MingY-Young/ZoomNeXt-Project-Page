"""Serve the static site locally with MIME types and single HTTP byte ranges."""

import argparse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
import os
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit


SITE_ROOT = Path(__file__).resolve().parent.parent
RANGE_PATTERN = re.compile(r"bytes=(\d{0,20})-(\d{0,20})", re.IGNORECASE | re.ASCII)


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".css": "text/css",
        ".js": "text/javascript",
        ".json": "application/json",
        ".mp4": "video/mp4",
        ".jpg": "image/jpeg",
        ".png": "image/png",
        ".svg": "image/svg+xml",
    }

    def guess_type(self, path):
        return self.extensions_map.get(path.suffix.lower()) or (
            mimetypes.guess_type(path)[0] or "application/octet-stream"
        )

    def send_head(self):
        self.remaining = None
        root = Path(self.directory).resolve()
        path = Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(root):
            self.send_error(HTTPStatus.NOT_FOUND)
            return None

        if path.is_dir():
            url = urlsplit(self.path)
            if not url.path.endswith("/"):
                self.send_response(HTTPStatus.MOVED_PERMANENTLY)
                self.send_header("Location", urlunsplit(url._replace(path=url.path + "/")))
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
            for name in ("index.html", "index.htm"):
                index = (path / name).resolve()
                if index.is_relative_to(root) and index.is_file():
                    path = index
                    break
            else:
                return self.list_directory(path)

        try:
            stream = path.open("rb")
        except OSError:
            self.send_error(HTTPStatus.NOT_FOUND)
            return None

        try:
            info = os.fstat(stream.fileno())
            size = info.st_size
            last_modified = self.date_time_string(info.st_mtime)
            # Range applies to GET. Unsupported or multipart ranges get the full file.
            match = RANGE_PATTERN.fullmatch(self.headers.get("Range", "").strip())
            if_range = self.headers.get("If-Range")
            if self.command == "GET" and match and (if_range is None or if_range == last_modified):
                first, last = match.groups()
                if not first and not last:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    stream.close()
                    return None
                start = int(first) if first else max(0, size - int(last))
                end = min(int(last), size - 1) if first and last else size - 1
                if start > end:
                    self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    stream.close()
                    return None
                stream.seek(start)
                self.remaining = end - start + 1
                self.send_response(HTTPStatus.PARTIAL_CONTENT)
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")

            if self.remaining is None:
                self.send_response(HTTPStatus.OK)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Type", self.guess_type(path))
            self.send_header("Content-Length", str(size if self.remaining is None else self.remaining))
            self.send_header("Last-Modified", last_modified)
            self.end_headers()
            return stream
        except BaseException:
            stream.close()
            raise

    def copyfile(self, source, outputfile):
        if self.remaining is None:
            super().copyfile(source, outputfile)
            return
        remaining = self.remaining
        while remaining:
            block = source.read(min(remaining, 64 * 1024))
            if not block:
                break
            outputfile.write(block)
            remaining -= len(block)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=SITE_ROOT,
                        help="directory to serve (default: parent of scripts/)")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080, help="use 0 for an available port")
    args = parser.parse_args()
    directory = args.dir.resolve()
    if not directory.is_dir():
        parser.error(f"directory does not exist: {directory}")

    def handler(*request):
        return PreviewHandler(*request, directory=str(directory))

    with ThreadingHTTPServer((args.host, args.port), handler) as server:
        print(f"http://{args.host}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
