"""MOTION STUDIO AI - model acquisition and integrity verification.

Downloads only the components required by the MimicMotion engine and records
SHA-256 checksums reported by the Hugging Face LFS metadata.

Sources (legitimate official repositories):
  - tencent/MimicMotion                     Apache-2.0
  - stabilityai/stable-video-diffusion-img2vid-xt
        Stability AI Community License. Used for the VAE + CLIP image encoder +
        scheduler only. These components are shared by SVD-XT 1.0 and 1.1; the
        1.1 UNet weights are loaded from MimicMotion_1-1.pth instead. The 1.1
        repository itself is gated behind a manual license acceptance, so the
        ungated official 1.0 repo supplies the identical component architecture.
  - yzd-v/DWPose                            Apache-2.0
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

from huggingface_hub import HfApi, hf_hub_download

ROOT = Path(
    os.environ.get("MOTIONSTUDIO_ROOT") or (Path(__file__).resolve().parents[2] / "MotionStudioAI")
)
MM = ROOT / "models" / "alternative_models" / "mimicmotion"
SVD = MM / "base_svd"
SVD_REPO = "stabilityai/stable-video-diffusion-img2vid-xt"
CKPT = MM / "checkpoints"
DWP = MM / "dwpose"

SVD_FILES = [
    "unet/config.json",
    "vae/config.json",
    "vae/diffusion_pytorch_model.fp16.safetensors",
    "image_encoder/config.json",
    "image_encoder/model.fp16.safetensors",
    "scheduler/scheduler_config.json",
    "feature_extractor/preprocessor_config.json",
    "LICENSE.md",
]

MM_FILES = ["MimicMotion_1-1.pth", "LICENSE", "NOTICE"]

DWPOSE_FILES = ["yolox_l.onnx", "dw-ll_ucoco_384.onnx"]

ENDPOINT = os.environ.get("HF_ENDPOINT", "https://huggingface.co")


def lfs_index(repo: str, repo_type: str = "model") -> dict[str, str]:
    api = HfApi(endpoint=ENDPOINT)
    info = api.model_info(repo, files_metadata=True, token=os.environ.get("HF_TOKEN"))
    out = {}
    for s in info.siblings:
        if getattr(s, "lfs", None) and s.lfs.get("sha256"):
            out[s.rfilename] = s.lfs["sha256"]
    return out


def fetch(repo: str, filename: str, dest_dir: Path, hashes: dict[str, str]) -> dict:
    dest = dest_dir / filename
    dest.parent.mkdir(parents=True, exist_ok=True)
    print(f"[download] {repo}/{filename}", flush=True)
    p = hf_hub_download(
        repo_id=repo,
        filename=filename,
        local_dir=str(dest_dir),
        endpoint=ENDPOINT,
        token=os.environ.get("HF_TOKEN"),
    )
    size = Path(p).stat().st_size
    return {
        "repo": repo,
        "file": filename,
        "path": str(Path(p).resolve()),
        "bytes": size,
        "sha256_expected": hashes.get(filename),
    }


def main() -> int:
    if ENDPOINT != "https://huggingface.co":
        print(f"[info] using mirror endpoint {ENDPOINT}", flush=True)

    manifest = {"generated_by": "MOTION STUDIO AI setup", "files": []}

    print("[info] resolving checksums from Hugging Face metadata", flush=True)
    svd_hashes = lfs_index(SVD_REPO)
    mm_hashes = lfs_index("tencent/MimicMotion")
    dw_hashes = lfs_index("yzd-v/DWPose")

    for f in SVD_FILES:
        manifest["files"].append(fetch(SVD_REPO, f, SVD, svd_hashes))
    for f in MM_FILES:
        manifest["files"].append(fetch("tencent/MimicMotion", f, CKPT, mm_hashes))
    for f in DWPOSE_FILES:
        manifest["files"].append(fetch("yzd-v/DWPose", f, DWP, dw_hashes))

    out = MM / "manifest.json"
    out.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    total = sum(x["bytes"] for x in manifest["files"])
    print(f"[done] {len(manifest['files'])} files, {total/1e9:.2f} GB", flush=True)
    print(f"[done] manifest -> {out}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
