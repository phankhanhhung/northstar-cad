"""Package the patched application with its matching upstream worker and assets."""
import gzip
import hashlib
import json
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory

from engine import install

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist-remote"
VERSION = "2026.53"
UPSTREAM = "https://github.com/HakanSeven12/OpenCADStudio"
SOURCE = "ee68090f69da8216cb73d8d25d8a2f1caef09f03"
SHA256 = "c17f601be76c669d2924e83da84b1826b2e620184496b7bef3c57ffb473c8a8b"
ARCHIVE = ROOT / "dist/northstar-cache" / f"OpenCADStudio-v{VERSION}-web.zip"


def verify(path):
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != SHA256:
            raise ValueError(f"Unexpected SHA-256 for {path}. Check the upstream release.")


def release():
    if ARCHIVE.exists():
        verify(ARCHIVE)
        return ARCHIVE
    ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=ARCHIVE.parent) as directory:
        path = Path(directory) / ARCHIVE.name
        url = f"{UPSTREAM}/releases/download/v{VERSION}/{ARCHIVE.name}"
        with urllib.request.urlopen(url, timeout=120) as response, path.open("wb") as dest:
            shutil.copyfileobj(response, dest)
        verify(path)
        path.replace(ARCHIVE)
    return ARCHIVE


def embed_location(engine):
    # Home frames a same-origin srcdoc, which has no query string. Supply the
    # upstream embed flags only to the generated Window.location binding.
    # An event's origin and KeyboardEvent.location must never be rewritten.
    glue = engine / "OpenCADStudio.js"
    code = glue.read_text(encoding="utf-8")
    getter = "const ret = arg0.location;"
    if code.count(getter) != 2:
        raise ValueError("Review wasm-bindgen location bindings before updating CAD")
    embedded = """const ret = arg0 === globalThis && globalThis.location.href === 'about:srcdoc'
                && document.documentElement.hasAttribute('data-drive')
                && new URL(import.meta.url).origin === globalThis.origin
                ? new URL('./?embed=1&automation=1', import.meta.url) : arg0.location;"""
    code = code.replace(getter, embedded)
    # The generated WebGL bindings receive only size, target and usage. Ask
    # Rust which allocation is in progress instead of guessing from size.
    if "export function northstar_wire_buffer_bytes(" in code:
        allocate = "arg0.bufferData(arg1 >>> 0, arg2, arg3 >>> 0);"
        if code.count(allocate) != 4:
            raise ValueError("Review wasm-bindgen bufferData bindings before updating CAD")
        helper = Path(__file__).with_name("wire-buffer.js").read_text(encoding="utf-8")
        code = code.replace(allocate, "arg0.bufferData(arg1 >>> 0, arg2, "
                            "cadWireBufferUsage(arg0, arg1 >>> 0, arg2, arg3 >>> 0, wasm));")
        code += "\n" + helper
    glue.write_text(code, encoding="utf-8")


def pack_wasm(engine, *, compresslevel=5):
    # Wrangler limits a single upload to 300 MiB. Keep the cached build intact.
    wasm = engine / "OpenCADStudio_bg.wasm"
    packed = engine / "OpenCADStudio_bg.wasm.gz"
    with wasm.open("rb") as src, packed.open("wb") as dest:
        with gzip.GzipFile(filename="", fileobj=dest, mode="wb", compresslevel=compresslevel, mtime=0) as compressed:
            shutil.copyfileobj(src, compressed)
    if packed.stat().st_size > 300 * 1024 * 1024:
        raise ValueError("CAD engine exceeds the single upload limit")
    with gzip.open(packed, "rb") as decoded, wasm.open("rb") as original:
        if hashlib.file_digest(decoded, "sha256").digest() != hashlib.file_digest(original, "sha256").digest():
            raise ValueError("Compressed CAD engine failed verification")
    wasm.unlink()


def build():
    engine = OUT / "engine"
    engine.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(release()) as archive:
        meta = json.loads(archive.read("app/release.json"))
        if meta["commit"] != SOURCE or meta["version"] != VERSION:
            raise ValueError("Unexpected Open CAD Studio release")
        # Keep the worker and font paths intact. Home owns analytics and service workers.
        for item in archive.infolist():
            if item.is_dir() or not item.filename.startswith("app/"):
                continue
            name = item.filename.removeprefix("app/")
            if not name.startswith(("worker_pkg/", "fonts/",
                                    "ocs-", "app-icon-")) and name not in {
                    "release.json", "locale-labels.json", "discussions.json", "logo.svg"}:
                continue
            if name.endswith((".d.ts", ".sh")):
                continue
            dest = engine / name
            if not dest.resolve().is_relative_to(engine.resolve()):
                raise ValueError(f"Invalid asset path: {name}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(item) as src, dest.open("wb") as output:
                shutil.copyfileobj(src, output)
    # The release omits the website's thumbnail and supporter feeds. Avoid
    # third-party thumbnail requests when opening a local drawing.
    for feed in ("videos.json", "supporters.json"):
        (engine / feed).write_text("[]\n", encoding="utf-8")
    install(SOURCE, engine)
    pack_wasm(engine)
    embed_location(engine)
    for name in ("app.js", "drive.js", "workspace.js", "file-bar.js"):
        shutil.copyfile(ROOT / "northstar" / name, OUT / name)
    shutil.copyfile(ROOT / "northstar/boot.js", engine / "boot.js")
    # Retire the two old generated binaries only after installing the new loader.
    for old in ("OpenCADStudio-a9af672c9d4a75c2_bg.wasm", "OpenCADStudio-f4997ea81c0fd55d.js"):
        (engine / old).unlink(missing_ok=True)
    shutil.copyfile(ROOT / "LICENSE", engine / "LICENSE.txt")
    shutil.copyfile(ROOT / "THIRD_PARTY.md", engine / "THIRD_PARTY.txt")
    (engine / "SOURCE.txt").write_text(
        f"Open CAD Studio v{VERSION}\n{UPSTREAM}/tree/{SOURCE}\n"
        f"{UPSTREAM}/releases/tag/v{VERSION}\nGPL-3.0-or-later. See LICENSE.txt and THIRD_PARTY.txt.\n"
        "NorthStar CAD rebuilds the application with keep-dimension-blocks.patch and web-frames.patch.\n"
        "The worker and static assets are from the verified release.\n"
        "NorthStar adds Drive integration, a custom loader and an embedded location binding.\n"
        "https://github.com/phankhanhhung/northstar-cad/tree/feat/northstar-cad/northstar\n"
        "See ../published.json for the exact NorthStar source commit.\n",
        encoding="utf-8")
    print(f"CAD with Open CAD Studio v{VERSION} -> {OUT}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--dual"]:
        if len(sys.argv) < 4:
            sys.exit("npm run build:dual -- NORTHSTAR_ROOT NEW_OUTPUT [--pair-only DIST32 DIST64]")
        # Keep the release path and the current dist-remote intact.
        tool = Path(sys.argv[2]).resolve() / "scripts/wasm/graphics-build.py"
        subprocess.run([sys.executable, tool, "cad", ROOT, *sys.argv[3:]], check=True)
    else:
        build()
