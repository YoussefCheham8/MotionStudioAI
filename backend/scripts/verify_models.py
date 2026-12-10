"""Verify downloaded model weights against Hugging Face LFS SHA-256 metadata."""

from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

ROOT = Path(
    os.environ.get("MOTIONSTUDIO_ROOT") or (Path(__file__).resolve().parents[2] / "MotionStudioAI")
)
MANIFEST = ROOT / "models" / "alternative_models" / "mimicmotion" / "manifest.json"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(8 * 1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    failures = []
    for entry in data["files"]:
        p = Path(entry["path"])
        if not p.exists():
            failures.append(f"missing: {p}")
            continue
        actual_size = p.stat().st_size
        if actual_size != entry["bytes"]:
            failures.append(f"size mismatch: {p.name} {actual_size} != {entry['bytes']}")
            continue
        expected = entry.get("sha256_expected")
        if expected:
            actual = sha256(p)
            if actual != expected:
                failures.append(f"sha256 mismatch: {p.name}")
                continue
            print(f"[ok] {p.name} sha256={actual[:16]}...")
        else:
            print(f"[ok] {p.name} ({actual_size/1e6:.1f} MB, no upstream hash)")
    if failures:
        print("\n".join(failures))
        return 1
    print("[done] all model files verified")
    return 0


if __name__ == "__main__":
    sys.exit(main())
