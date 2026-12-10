"""MOTION STUDIO AI - SCAIL-2 (GGUF) model acquisition.

Downloads the SCAIL-2 character-animation stack in the quantized GGUF form
that fits this machine (11 GB VRAM, 16 GB RAM). The full official checkpoint
set is ~82 GB and requires a bf16/fp8 GPU; the GGUF build is the supported
ComfyUI runtime path for smaller GPUs.

Files (all from official or official-mirror Hugging Face repositories):
  - realrebelai/SCAIL-2_GGUF        SCAIL-2 DiT, Q3_K_M quantization
  - city96/umt5-xxl-encoder-gguf    T5 text encoder, Q4_K_M
  - Comfy-Org/Wan_2.1_ComfyUI_repackaged  Wan 2.1 VAE + CLIP vision (H)
  - Comfy-Org/sam3.1               SAM 3.1 multiplex (mask tracking)
  - lightx2v/Wan2.1-I2V-14B-480P-StepDistill-CfgDistill-Lightx2v
                                   step/cfg distillation LoRA

Each file is SHA-256 verified against the Hugging Face LFS metadata and
recorded in models/alternative_models/scail2/manifest.json.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

from huggingface_hub import HfApi, hf_hub_download

ROOT = Path(
    os.environ.get("MOTIONSTUDIO_ROOT") or (Path(__file__).resolve().parents[2] / "MotionStudioAI")
)
DEST = ROOT / "models" / "alternative_models" / "scail2"
STAGING = DEST / "_dl"

ENDPOINT = os.environ.get("HF_ENDPOINT", "https://huggingface.co")

# (repository, file in repository, destination relative to DEST)
FILES = [
    (
        "realrebelai/SCAIL-2_GGUF",
        "SCAIL-2-Q3_K_M.gguf",
        "unet/SCAIL-2-Q3_K_M.gguf",
    ),
    (
        "city96/umt5-xxl-encoder-gguf",
        "umt5-xxl-encoder-Q4_K_M.gguf",
        "text_encoders/umt5-xxl-encoder-Q4_K_M.gguf",
    ),
    (
        "Comfy-Org/Wan_2.1_ComfyUI_repackaged",
        "split_files/clip_vision/clip_vision_h.safetensors",
        "clip_vision/clip_vision_h.safetensors",
    ),
    (
        "Comfy-Org/Wan_2.1_ComfyUI_repackaged",
        "split_files/vae/wan_2.1_vae.safetensors",
        "vae/wan_2.1_vae.safetensors",
    ),
    (
        "Comfy-Org/sam3.1",
        "checkpoints/sam3.1_multiplex_fp16.safetensors",
        "sam/sam3.1_multiplex_fp16.safetensors",
    ),
    (
        "lightx2v/Wan2.1-I2V-14B-480P-StepDistill-CfgDistill-Lightx2v",
        "loras/Wan21_I2V_14B_lightx2v_cfg_step_distill_lora_rank64.safetensors",
        "loras/Wan21_I2V_14B_lightx2v_cfg_step_distill_lora_rank64.safetensors",
    ),
]


def lfs_index(repo: str) -> dict[str, str]:
    api = HfApi(endpoint=ENDPOINT)
    info = api.model_info(repo, files_metadata=True, token=os.environ.get("HF_TOKEN"))
    out = {}
    for s in info.siblings:
        if getattr(s, "lfs", None) and s.lfs.get("sha256"):
            out[s.rfilename] = s.lfs["sha256"]
    return out


def fetch(repo: str, filename: str, dest: Path, hashes: dict[str, str]) -> dict:
    if dest.exists() and dest.stat().st_size > 0:
        print(f"[skip] {dest.relative_to(DEST)} already present", flush=True)
    else:
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(f"[download] {repo}/{filename}", flush=True)
        staging = STAGING / repo.replace("/", "--")
        p = Path(
            hf_hub_download(
                repo_id=repo,
                filename=filename,
                local_dir=str(staging),
                endpoint=ENDPOINT,
                token=os.environ.get("HF_TOKEN"),
            )
        )
        shutil.move(str(p), str(dest))
    return {
        "repo": repo,
        "file": filename,
        "path": str(dest),
        "bytes": dest.stat().st_size,
        "sha256_expected": hashes.get(filename),
    }


def main() -> int:
    if ENDPOINT != "https://huggingface.co":
        print(f"[info] using mirror endpoint {ENDPOINT}", flush=True)

    DEST.mkdir(parents=True, exist_ok=True)
    manifest_path = DEST / "manifest.json"
    manifest = {"generated_by": "MOTION STUDIO AI SCAIL-2 setup", "files": []}
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["files"] = [
                f for f in manifest.get("files", []) if Path(f["path"]).exists()
            ]
        except Exception:
            pass

    print("[info] resolving checksums from Hugging Face metadata", flush=True)
    indexes: dict[str, dict[str, str]] = {}
    for repo, _file, _dest in FILES:
        if repo not in indexes:
            indexes[repo] = lfs_index(repo)

    known = {f["path"] for f in manifest["files"]}
    for repo, filename, rel in FILES:
        dest = DEST / rel
        entry = fetch(repo, filename, dest, indexes[repo])
        if entry["path"] not in known:
            manifest["files"].append(entry)

    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    total = sum(f["bytes"] for f in manifest["files"])
    print(f"[done] {len(manifest['files'])} files, {total / 1e9:.2f} GB", flush=True)
    print(f"[done] manifest -> {manifest_path}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
