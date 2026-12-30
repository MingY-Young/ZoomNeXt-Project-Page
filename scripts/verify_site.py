"""Check the generated site against Stage 2/3 assets and live HTTP responses."""

import argparse
from datetime import datetime
from html.parser import HTMLParser
import json
from pathlib import Path
from queue import Empty, Queue
import re
import subprocess
import sys
from threading import Thread
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urlsplit
from urllib.request import ProxyHandler, Request, build_opener

from build_site_data import (
    ASSET_COUNTS, JSON_LIMIT, JS_PREFIX, SITE_ROOT, VIDEO_LIMIT,
    compile_site, project_path, sha256,
)


ASSET_LIMIT = 100_000_000
LOCAL_PATH = re.compile(r"(?:^|\s)(?:[a-z]:[/\\]|\\\\|file:)|^[/\\]", re.I)
PARENT_PATH = re.compile(r"(?:^|[/\\])\.\.(?:[/\\]|$)")
CSS_URL = re.compile(r"""url\(\s*(?:"([^"]+)"|'([^']+)'|([^)'"\s]+))\s*\)""", re.I)
CSS_IMPORT = re.compile(r"""@import\s+['"]([^'"]+)['"]""", re.I)
JS_MODULE = re.compile(
    r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"]((?:\.{1,2}/|/)[^'"\s]+)['"]"""
)
JS_PATH = re.compile(
    r"""['"`]((?:\.{1,2}/|/|(?:assets|css|js|data)/)[^\s'"`{}]*"""
    r"""\.(?:png|jpe?g|gif|svg|webp|avif|mp4|webm|vtt|woff2?|ttf|css|m?js|json|html)"""
    r"""(?:[?#][^\s'"`{}]*)?)['"`]""",
    re.I,
)


FORBIDDEN_DATA_TOKENS = (
    "stickinsect",
    "Tiger-2887",
    "camourflage_01126",
    "is_failure_demo",
    "ual_and_failure_grid",
    "失败案例",
    "失败样例",
    "失败诊断",
    "低 IoU 失败",
)
FORBIDDEN_FRONTEND_PATTERNS = (
    re.compile(r"stickinsect", re.I),
    re.compile(r"Tiger-2887", re.I),
    re.compile(r"camourflage_01126", re.I),
    re.compile(r"is_failure_demo"),
    re.compile(r"ual_and_failure_grid", re.I),
    re.compile(r"\bis-fail\b"),
    re.compile(r"\bfail-tag\b"),
    re.compile(r"""role\s*!==?\s*['"]failure['"]"""),
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def check_equal(actual, expected, path="$"):
    require(type(actual) is type(expected), f"Type mismatch at {path}")
    if isinstance(expected, dict):
        require(actual.keys() == expected.keys(), f"Field mismatch at {path}: {actual.keys() ^ expected.keys()}")
        for key in expected:
            check_equal(actual[key], expected[key], f"{path}.{key}")
    elif isinstance(expected, list):
        require(len(actual) == len(expected), f"Length mismatch at {path}")
        for index, (item, source) in enumerate(zip(actual, expected, strict=True)):
            check_equal(item, source, f"{path}[{index}]")
    else:
        require(actual == expected, f"Value differs at {path}: {actual!r} != {expected!r}")


def verify_data(source_root):
    json_bytes = (SITE_ROOT / "data/site_data.json").read_bytes()
    require(len(json_bytes) < JSON_LIMIT, f"JSON reaches the {JSON_LIMIT:,} B size limit")
    data = json.loads(json_bytes)
    js = (SITE_ROOT / "data/site_data.js").read_text(encoding="utf-8")
    require(js.startswith(JS_PREFIX) and js.endswith(";\n"), "Invalid offline JavaScript wrapper")
    check_equal(json.loads(js[len(JS_PREFIX):-2]), data)
    print(f"PASS JSON and JS deep equality ({len(json_bytes):,} B JSON < {JSON_LIMIT:,} B)")

    stamp = datetime.fromisoformat(data["generated_at"])
    require(stamp.utcoffset() is not None, "generated_at must include its UTC offset")
    expected, assets = compile_site(source_root, data["generated_at"])
    check_equal(data, expected)
    print("PASS source equality: ICOD metrics, curves, references, CAD single rounding, efficiency,")
    print("     RN50 calibration, Exp 3.1/3.2/3.3 values, KPIs and all other contract fields")
    return data, assets, json_bytes


def asset_references(value, location="$"):
    if isinstance(value, dict):
        for key, item in value.items():
            yield from asset_references(item, f"{location}.{key}")
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from asset_references(item, f"{location}[{index}]")
    elif isinstance(value, str):
        decoded = unquote(value)
        require(not LOCAL_PATH.search(decoded), f"Local absolute path at {location}: {value}")
        require(not PARENT_PATH.search(decoded), f"Parent traversal at {location}: {value}")
        if value.startswith("./assets/"):
            yield value


def verify_assets(data, sources):
    references = set(asset_references(data))
    require(references == sources.keys(), f"Mismatch in asset references: {references ^ sources.keys()}")
    packaged = {
        "./" + path.relative_to(SITE_ROOT).as_posix()
        for path in (SITE_ROOT / "assets").rglob("*") if path.is_file()
    }
    require(packaged == references, f"Missing or unreferenced assets: {packaged ^ references}")
    empty_dirs = [
        path.relative_to(SITE_ROOT).as_posix()
        for path in (SITE_ROOT / "assets").rglob("*")
        if path.is_dir() and not any(path.iterdir())
    ]
    require(not empty_dirs, f"Empty directories under assets/: {empty_dirs}")
    total = 0
    for url, source in sources.items():
        target = project_path(SITE_ROOT, url)
        require(target.stat().st_size == source.stat().st_size, f"File size differs: {url}")
        require(sha256(target) == sha256(source), f"SHA-256 differs: {url}")
        total += target.stat().st_size
    for video in data["exp3_videos"]["videos"]:
        path = project_path(SITE_ROOT, video["video"])
        size = path.stat().st_size
        require(size == video["size_bytes"] < VIDEO_LIMIT, f"Invalid video size: {video['seq']}")
    require(total < ASSET_LIMIT, f"Assets reach the {ASSET_LIMIT:,} B site budget")
    require((SITE_ROOT / ".nojekyll").read_bytes() == b"", ".nojekyll must be empty")
    categories = ", ".join(f"{key}={count}" for key, count in ASSET_COUNTS.items())
    print(f"PASS SHA-256 and portable links for {len(packaged)} assets ({categories})")
    print(f"PASS video size limits, .nojekyll, zero empty dirs, and asset budget: {total:,} B ({total / 1024**2:.2f} MiB)")
    return packaged


def verify_showcase_cleanliness(data, json_bytes, packaged):
    require("visual_grids" not in data, "Unused visual_grids key must not be packaged")
    require(
        not any(url.startswith("./assets/grids/") for url in packaged),
        "Unused grids assets must not be packaged",
    )
    require(len(data["slider_samples"]) == 6, f"Expected 6 slider samples, got {len(data['slider_samples'])}")
    require(
        all(s.get("role") != "failure" and "display_location" not in s for s in data["slider_samples"]),
        "Slider samples must contain only showcased success samples without grid metadata",
    )
    curated = data["exp2_mechanism"]["curated_samples"]
    require(len(curated) == 4, f"Expected 4 mechanism curated samples, got {len(curated)}")
    require(
        all("failure" not in s["sample_id"].casefold() and "失败" not in s["tag_zh"] for s in curated),
        "Mechanism curated samples must exclude failure cases",
    )
    exp3 = data["exp3_videos"]
    require(len(exp3["videos"]) == 3, f"Expected 3 CAD videos, got {len(exp3['videos'])}")
    require(
        all("is_failure_demo" not in v and v["seq"] != "stickinsect" for v in exp3["videos"]),
        "CAD videos must exclude stickinsect and omit is_failure_demo flag",
    )
    require(
        exp3["total_frames_rendered"] == 353
        and exp3["total_stage2_verified_frames"] == 94
        and exp3["total_stage2_pixel_diffs"] == 0,
        "CAD video totals must match the 3 showcased sequences (353 frames, 94 verified, 0 diffs)",
    )
    require(
        data["kpis"]["video_count"] == 3 and data["kpis"]["total_video_frames"] == 353,
        "KPIs must match the 3 showcased CAD videos (353 frames)",
    )

    # Objective scientific statistics must remain completely intact.
    inv = data["icod"]["inventory"]
    require(
        inv["verified_prediction_count"] == 19419
        and inv["evaluation_records"] == 6473
        and inv["unique_images"] == 6470,
        "ICOD objective inventory statistics were unexpectedly altered",
    )
    require(
        data["exp1_intervention"]["results"]["PvtV2B2_ZoomNeXt"]["cod10k_te"][
            "full_triplet_05_10_15"
        ]["size_stratified"]["small_lt2pct"]["count"] == 390,
        "Exp 3.1 COD10K small-target stratification count was unexpectedly altered",
    )
    require(
        set(data["exp2_mechanism"]["chameleon_76_stage_statistics"]) == {"siu_5", "siu_4", "siu_3", "siu_2"},
        "Exp 3.2 CHAMELEON 76-image stage statistics were unexpectedly altered",
    )
    require(len(data["cad"]["models"]) == 3, "CAD full evaluation statistics were unexpectedly altered")

    json_text = json_bytes.decode("utf-8")
    for token in FORBIDDEN_DATA_TOKENS:
        require(token.casefold() not in json_text.casefold(), f"Forbidden failure token in site_data.json: {token}")

    frontend_files = [
        *(path for path in (SITE_ROOT / "index.html",) if path.is_file()),
        *sorted((SITE_ROOT / "css").rglob("*.css")),
        *sorted((SITE_ROOT / "js").rglob("*.js")),
        *sorted((SITE_ROOT / "js").rglob("*.mjs")),
    ]
    for path in frontend_files:
        text = path.read_text(encoding="utf-8-sig")
        for pattern in FORBIDDEN_FRONTEND_PATTERNS:
            require(
                not pattern.search(text),
                f"Forbidden failure filter/style pattern {pattern.pattern!r} found in {path.relative_to(SITE_ROOT)}",
            )
    print("PASS anti-regression check: zero failure-case assets/data/filters and intact scientific stats")


def css_links(css):
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    yield from (next(part for part in match.groups() if part) for match in CSS_URL.finditer(css))
    yield from CSS_IMPORT.findall(css)


def js_links(js, module_dir):
    for match in JS_MODULE.finditer(js):
        yield match.group(1), module_dir
    without_imports = JS_MODULE.sub("", js)
    for value in JS_PATH.findall(without_imports):
        yield value, SITE_ROOT


def srcset_links(value):
    # The URL token includes embedded commas (for example in data URLs).
    candidate = re.compile(r"\s*([^\s]+?)(?:,(?=\s|$)|\s+[^,]+(?:,|$)|$)")
    yield from (match.group(1) for match in candidate.finditer(value))


class HtmlLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.inline = None

    def handle_starttag(self, tag, attrs):
        if tag in {"style", "script"}:
            self.inline = tag
        attr_map = dict(attrs)
        for key, value in attrs:
            if not value:
                continue
            if key in {"src", "href", "poster"} or (key == "data" and tag == "object"):
                # Anchors (<a href>) may point to external paper/repo URLs; resource tags may not.
                allow_external = tag == "a" and key == "href"
                if tag == "link" and key == "href" and attr_map.get("rel", "").lower() not in {
                    "stylesheet", "preload", "modulepreload", "icon",
                }:
                    allow_external = True
                self.links.append((value, SITE_ROOT, allow_external))
            elif key == "style":
                self.links.extend((link, SITE_ROOT, False) for link in css_links(value))
            elif key == "srcset":
                self.links.extend((link, SITE_ROOT, False) for link in srcset_links(value))

    def handle_endtag(self, tag):
        if tag == self.inline:
            self.inline = None

    def handle_data(self, data):
        if self.inline == "style":
            self.links.extend((link, SITE_ROOT, False) for link in css_links(data))
        elif self.inline == "script":
            self.links.extend((val, base, False) for val, base in js_links(data, SITE_ROOT))


def verify_frontend():
    files = [
        *(path for path in (SITE_ROOT / "index.html",) if path.is_file()),
        *sorted((SITE_ROOT / "css").rglob("*.css")),
        *sorted((SITE_ROOT / "js").rglob("*.js")),
        *sorted((SITE_ROOT / "js").rglob("*.mjs")),
    ]
    if not files:
        print("SKIP frontend: no index.html, CSS or JS files yet")
        return

    targets = set()
    for path in files:
        content = path.read_text(encoding="utf-8-sig")
        if path.suffix == ".html":
            parser = HtmlLinks()
            parser.feed(content)
            parser.close()
            links = parser.links
        elif path.suffix == ".css":
            links = [(link, path.parent, False) for link in css_links(content)]
        else:
            links = [(val, base, False) for val, base in js_links(content, path.parent)]
        for value, base, allow_external in links:
            url = urlsplit(value.strip())
            if url.scheme == "file":
                raise ValueError(f"Nonportable file URL in {path.name}: {value}")
            if url.scheme == "data":
                continue
            if url.scheme or url.netloc:
                if not allow_external:
                    raise ValueError(f"External resource dependency forbidden in {path.name}: {value}")
                continue
            if not url.path:
                continue
            relative = unquote(url.path)
            require(not relative.startswith(("/", "\\")) and "\\" not in relative,
                    f"Nonportable site URL in {path.name}: {value}")
            target = (base / relative).resolve()
            require(target.is_relative_to(SITE_ROOT) and target.exists(),
                    f"Unreachable static link in {path.name}: {value}")
            targets.add(target)
    print(f"PASS frontend static links & zero-CDN check: {len(targets)} local targets in {len(files)} files")


def verify_ranges(opener, base, video, path):
    size = video["size_bytes"]
    with path.open("rb") as stream:
        for header, start, end in (
            ("bytes=0-1023", 0, 1023),
            ("bytes=1024-2047", 1024, 2047),
            ("bytes=-64", size - 64, size - 1),
            (f"bytes={size - 64}-", size - 64, size - 1),
            (f"bytes={size - 64}-{size + 64}", size - 64, size - 1),
        ):
            stream.seek(start)
            length = end - start + 1
            req = Request(base, headers={"Range": header})
            with opener.open(req, timeout=5) as response:
                require(response.status == 206, f"Expected HTTP 206 for {header}")
                require(response.headers["Content-Range"] == f"bytes {start}-{end}/{size}",
                        f"Wrong Content-Range for {header}")
                require(response.headers["Accept-Ranges"] == "bytes", "Missing Accept-Ranges")
                require(response.headers["Content-Length"] == str(length), "Wrong Content-Length")
                require(response.headers.get_content_type() == "video/mp4", "Wrong MP4 MIME type")
                body = response.read()
                require(len(body) == length and body == stream.read(length), f"Incorrect bytes for {header}")

    with opener.open(Request(base, method="HEAD"), timeout=5) as response:
        require(response.status == 200 and response.headers["Content-Length"] == str(size),
                "Incorrect HEAD response")
        require(response.headers["Accept-Ranges"] == "bytes" and not response.read(),
                "HEAD response must advertise ranges and have no body")
    try:
        with opener.open(Request(base, headers={"Range": f"bytes={size}-"}), timeout=5):
            raise ValueError("Expected HTTP 416 for a range beyond EOF")
    except HTTPError as error:
        with error:
            require(error.code == 416 and error.headers["Content-Range"] == f"bytes */{size}",
                    "Incorrect HTTP 416 response")
    print("PASS HTTP 206 Partial Content for bytes=0-1023 (exactly 1024 matching MP4 bytes)")
    print("PASS HTTP seek, suffix, open-ended and EOF-clamped ranges, HEAD and unsatisfiable HTTP 416")


def verify_http(data, json_bytes):
    command = [
        sys.executable, "-B", str(SITE_ROOT / "scripts/serve_preview.py"),
        "--port", "0",
    ]
    with subprocess.Popen(command, cwd=SITE_ROOT, stdout=subprocess.PIPE, text=True) as server:
        output = Queue()
        Thread(target=lambda: output.put(server.stdout.readline()), daemon=True).start()
        try:
            try:
                origin = output.get(timeout=10).strip()
            except Empty as error:
                raise ValueError("Preview server did not announce a URL within 10 seconds") from error
            require(re.fullmatch(r"http://127\.0\.0\.1:[1-9]\d*/", origin), f"Invalid preview URL: {origin!r}")
            opener = build_opener(ProxyHandler({}))
            with opener.open(origin + "data/site_data.json", timeout=5) as response:
                require(response.status == 200, "Expected HTTP 200 for site_data.json")
                require(response.headers.get_content_type() == "application/json", "Wrong JSON MIME type")
                require(response.read() == json_bytes, "HTTP JSON body differs from disk")
            for rel, expected_mime in (
                ("index.html", "text/html"),
                ("css/style.css", "text/css"),
                ("js/charts.js", "text/javascript"),
                ("js/labs.js", "text/javascript"),
                ("js/app.js", "text/javascript"),
            ):
                disk_file = SITE_ROOT / rel
                if disk_file.is_file():
                    with opener.open(origin + rel, timeout=5) as response:
                        require(response.status == 200, f"Expected HTTP 200 for {rel}")
                        require(response.headers.get_content_type() == expected_mime, f"Wrong MIME for {rel}")
                        require(response.read() == disk_file.read_bytes(), f"HTTP body differs for {rel}")
            print("PASS HTTP 200 for data/site_data.json and core frontend assets (MIME & matching bytes)")
            for idx, video in enumerate(data["exp3_videos"]["videos"]):
                path = project_path(SITE_ROOT, video["video"])
                url = origin + quote(video["video"].removeprefix("./"))
                if idx == 0:
                    verify_ranges(opener, url, video, path)
                else:
                    with path.open("rb") as stream:
                        expected_head = stream.read(1024)
                    with opener.open(Request(url, headers={"Range": "bytes=0-1023"}), timeout=5) as response:
                        require(response.status == 206, f"Expected HTTP 206 for {video['seq']}")
                        require(response.headers.get_content_type() == "video/mp4", f"Wrong MIME for {video['seq']}")
                        require(response.read() == expected_head, f"Range bytes differ for {video['seq']}")
            print(f"PASS HTTP 206 Partial Content verified across all {len(data['exp3_videos']['videos'])} MP4 videos")
        finally:
            server.terminate()
            server.wait(timeout=5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=SITE_ROOT.parent,
                        help="parent directory of ZoomNeXt, stage2_reproduction and stage3_experiments")
    parser.add_argument("--skip-frontend", action="store_true", help="check only the packaged backend")
    args = parser.parse_args()
    try:
        data, assets, json_bytes = verify_data(args.source_dir.resolve())
        packaged = verify_assets(data, assets)
        verify_showcase_cleanliness(data, json_bytes, packaged)
        if not args.skip_frontend:
            verify_frontend()
        verify_http(data, json_bytes)
    except (KeyError, TypeError, ValueError, OSError) as error:
        parser.exit(1, f"FAIL {error}\n")
    print("All executed checks passed.")


if __name__ == "__main__":
    main()
