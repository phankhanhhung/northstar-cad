"""Build the CAD application WASM against the exact release used by its worker."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
PATCHES = tuple(Path(__file__).with_name(name) for name in ("keep-dimension-blocks.patch", "web-frames.patch"))
BINDGEN = "0.2.108"
TARGET = "wasm32-unknown-unknown"


def run(*args, cwd=ROOT, **kwargs):
    subprocess.run(args, cwd=cwd, check=True, **kwargs)


def prepare(commit, folder):
    # The fork includes newer upstream changes. Only apply the packaged patches
    # to the release, without checking out another branch or touching its index.
    with (folder.parent / "source.tar").open("w+b") as stream:
        run("git", "archive", "--format=tar", commit, stdout=stream)
        stream.seek(0)
        with tarfile.open(fileobj=stream) as archive:
            archive.extractall(folder, filter="data")
    run("git", "apply", "--no-index", "--directory=" + folder.relative_to(ROOT).as_posix(), *PATCHES)


def cache_path(commit):
    key = hashlib.sha256(commit.encode() + b"".join(p.read_bytes() for p in PATCHES) + Path(__file__).read_bytes()).hexdigest()
    return DIST / "northstar-cache" / ("engine-" + key)


def checksums(folder):
    hashes = {}
    for path in sorted(folder.rglob("*")):
        if path.is_file():
            with path.open("rb") as stream:
                hashes[path.relative_to(folder).as_posix()] = hashlib.file_digest(stream, "sha256").hexdigest()
    return hashes


def bindgen(binary, folder):
    version = subprocess.check_output(["wasm-bindgen", "--version"], text=True).strip()
    if version != "wasm-bindgen " + BINDGEN:
        raise ValueError(f"Expected wasm-bindgen {BINDGEN}, found {version}")
    assets = folder / "web"
    run("wasm-bindgen", "--target", "web", "--no-typescript", "--remove-name-section", "--out-dir", assets,
        "--out-name", "OpenCADStudio", binary)
    if not (assets / "OpenCADStudio_bg.wasm").is_file() or not (assets / "OpenCADStudio.js").is_file():
        raise RuntimeError("Incomplete CAD WebAssembly output")
    (folder / "hashes.json").write_text(json.dumps(checksums(assets)), encoding="utf-8")


def install(commit, engine):
    cache = cache_path(commit)
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=DIST) as temp:
            source = Path(temp) / "source"
            prepare(commit, source)
            target = Path(os.environ.get("CARGO_TARGET_DIR", DIST / "rust-build")).resolve()
            env = os.environ.copy()
            env.setdefault("CARGO_PROFILE_RELEASE_OPT_LEVEL", "2")
            env.setdefault("CARGO_PROFILE_RELEASE_CODEGEN_UNITS", "64")
            run("cargo", "build", "--locked", "--release", "--target", TARGET,
                "--target-dir", target, "--bin", "OpenCADStudio", cwd=source, env=env)
            result = Path(temp) / "engine"
            bindgen(target / TARGET / "release/OpenCADStudio.wasm", result)
            result.rename(cache)
    if checksums(cache / "web") != json.loads((cache / "hashes.json").read_text(encoding="utf-8")):
        raise ValueError(f"CAD engine cache changed: {cache}")
    shutil.copytree(cache / "web", engine, dirs_exist_ok=True)
