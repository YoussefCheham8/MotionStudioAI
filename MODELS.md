# MOTION STUDIO AI — Model Manifest

MOTION STUDIO AI runs **real, local diffusion inference**. All weights are stored
outside the executable and installer, inside the runtime workspace:

```
MotionStudioAI/
  models/
    wan_animate/          reserved tree (checkpoints, configs, vae, text_encoders)
    alternative_models/
      mimicmotion/
        base_svd/         SVD-XT components (VAE, image encoder, scheduler, feature extractor, unet config)
        checkpoints/      MimicMotion_1-1.pth
        dwpose/           yolox_l.onnx, dw-ll_ucoco_384.onnx
  outputs/                generated MP4 + JSON metadata
  cache/                  job specs + pose previews
  runtime/venv/           Python 3.11 + PyTorch 2.4.1 (cu121)
```

## Primary candidate — Wan 2.2 Animate-14B

The requested primary model is **Wan2.2-Animate-14B** (Wan-AI, Apache-2.0).

It was evaluated and **not activated on this machine**, for documented reasons:

| Requirement | Wan 2.2 Animate-14B | This machine |
|---|---|---|
| Official single-GPU VRAM | ~80 GB | 11 GB (GTX 1080 Ti) |
| Full weight set | ~70 GB (diffusion + SAM2/BiRefNet process checkpoint + UMT5 + VAE) | ~55 GB free disk |
| Precision | bf16 / fp8 optimised | Pascal (CC 6.1) has neither |
| System RAM | 64 GB+ recommended | 16 GB |

Installing the weights would consume the entire free disk and still be unable to
run at any usable resolution. The `models/wan_animate` tree is kept in place so a
future GPU upgrade can enable it without changing the application interface.

Official project: https://humaneigc.github.io/wan-animate/
Official weights: https://huggingface.co/Wan-AI/Wan2.2-Animate-14B

## SCAIL-2 14B (ZAI) — registered in the switcher, not installed

SCAIL-2 is listed as a selectable engine entry but cannot run on this machine.

| Requirement | SCAIL-2 14B | This machine |
|---|---|---|
| Official checkpoint set | ~82 GB (65.6 GB DiT + 11.4 GB UMT5 + 2.5 GB CLIP + VAE) | ~31 GB free disk |
| Weight precision | bf16 / fp8 targets | Pascal (CC 6.1) has neither |
| System RAM | 32 GB+ to load fp16 weights | 16 GB |

The official inference code is https://github.com/zai-org/SCAIL-2 (Apache-2.0)
with MIT weights at https://huggingface.co/zai-org/SCAIL-2.

`backend/scripts/download_scail2.py` is prepared for a future machine: it fetches
a quantized GGUF runtime set (DiT, UMT5 encoder, Wan VAE, CLIP vision, SAM 3.1,
LightX2V LoRA) into `models/alternative_models/scail2/` and records SHA-256
checksums. The application does not run it on this hardware.

## Model switcher

The active engine is persisted as `model` in the user settings and resolved by
`modelStatus()` in `electron/main.js`. The Create workspace, the Models page and
the top bar all read the same registry, so a new engine only needs one catalog
entry plus a runner.

## Active engine — MimicMotion 1.1 (Tencent)

- Repository: https://github.com/Tencent/MimicMotion
- Paper: *MimicMotion: High-Quality Human Motion Video Generation with
  Confidence-Aware Pose Guiding* (ICML 2025)
- License: **Apache-2.0** (plus third-party notices shipped in `checkpoints/NOTICE`)
- Architecture: Stable Video Diffusion XT 1.1 backbone + confidence-aware pose
  network, fine-tuned for character motion transfer.
- Official minimum: ~8 GB VRAM with chunked VAE decode.

### Download sources and integrity

The Models page can perform the whole acquisition automatically: it installs
`uv`, creates the Python 3.11 environment from `backend/scripts/requirements.txt`,
installs CUDA 12.1 PyTorch, then runs `backend/scripts/download_models.py` and
`backend/scripts/verify_models.py` against the current runtime root. The same
scripts can be run manually with `backend/scripts/bootstrap.ps1`.

All files are downloaded from official or officially mirrored repositories and
SHA-256 verified. See `models/alternative_models/mimicmotion/manifest.json` for
the exact per-file hashes recorded at download time.

| Component | Source repository | License |
|---|---|---|
| `checkpoints/MimicMotion_1-1.pth` | `tencent/MimicMotion` | Apache-2.0 |
| `base_svd/vae/*` (fp16) | `stabilityai/stable-video-diffusion-img2vid-xt` | Stability AI Community License |
| `base_svd/image_encoder/*` (fp16) | `stabilityai/stable-video-diffusion-img2vid-xt` | Stability AI Community License |
| `base_svd/scheduler/*`, `feature_extractor/*`, `unet/config.json` | `stabilityai/stable-video-diffusion-img2vid-xt` | Stability AI Community License |
| `dwpose/yolox_l.onnx` | `yzd-v/DWPose` | Apache-2.0 |
| `dwpose/dw-ll_ucoco_384.onnx` | `yzd-v/DWPose` | Apache-2.0 |

The SVD-XT **1.1** repository is gated behind a manual license acceptance on
Hugging Face. The ungated official **1.0** repository publishes the identical
component architecture; MimicMotion's own checkpoint supplies the fine-tuned
UNet weights (`unet.*`) and the pose network (`pose_net.*`), so only the shared
VAE / CLIP image encoder / scheduler / feature extractor / UNet config are taken
from the base repository.

### Runtime pins

- Python 3.11 (via `uv`)
- `torch==2.4.1+cu121`, `torchvision==0.19.1+cu121`
- `diffusers==0.27.0`, `transformers==4.32.1`, `huggingface_hub==0.25.2`
- `decord==0.6.0`, `onnxruntime==1.17.3` (CPU providers for DWPose)
- `matplotlib`, `opencv-python`, `einops`, `omegaconf`, `imageio`

### License obligations

- **Stability AI Community License** applies to the SVD VAE and image encoder.
  The license text is stored at `models/alternative_models/mimicmotion/base_svd/LICENSE.md`
  and is shown on the About page. It permits commercial use below USD 1M annual
  revenue with attribution; larger organisations require a Stability AI license.
- **Apache-2.0** components ship their `LICENSE` / `NOTICE` files alongside the
  weights and are credited in the application About page.

## Engine protocol

`electron/main.js` spawns the local interpreter with `backend/engine/runner.py`
and passes a JSON job file. The runner streams newline-delimited JSON events:

```
{"type":"stage","stage":"pose|load|diffusion|decode|encode|done","percent":n,"message":"..."}
{"type":"posePreview","path":"...jpg"}
{"type":"done","output":"...mp4","thumb":"...jpg","meta":{...}}
{"type":"error","message":"...","detail":"traceback"}
```

Generated files are `outputs/motion_<timestamp>_<id>.mp4` with sidecar JSON
metadata (resolution, frames, fps, steps, guidance, seed, duration, engine).
