"""MOTION STUDIO AI - local inference engine.

Runs a single motion-transfer job with MimicMotion (Tencent, Apache-2.0).
Protocol: one JSON job file in, newline-delimited JSON events out on stdout.
All human-readable library logs go to stderr so stdout stays clean.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import time
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[1]
VENDOR = HERE / "vendor" / "MimicMotion"
if not VENDOR.is_dir():
    # Development layout: backend/vendor/MimicMotion next to backend/engine.
    VENDOR = HERE.parent / "vendor" / "MimicMotion"
if str(VENDOR) not in sys.path:
    sys.path.insert(0, str(VENDOR))

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "max_split_size_mb:256")
os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass


def emit(kind: str, **data) -> None:
    payload = {"type": kind, **data}
    print(json.dumps(payload, ensure_ascii=True), flush=True)


def log(message: str) -> None:
    print(message, file=sys.stderr, flush=True)


def fail(message: str, detail: str = "") -> int:
    emit("error", message=message, detail=detail[-6000:])
    return 2


def preprocess(video_path: Path, image_path: Path, resolution: int, max_frames: int, out_fps: float):
    """Pose extraction and reference-frame preparation (confidence-aware pose guidance)."""
    import numpy as np
    import decord
    import torch
    from PIL import Image, ImageOps
    from torchvision.transforms.functional import pil_to_tensor, resize, center_crop

    from mimicmotion.dwpose.util import draw_pose

    # Force the singleton detector onto absolute paths + CPU ONNX providers.
    from mimicmotion.dwpose import dwpose_detector as dw_module
    model_paths = JOB["models"]
    det = Path(model_paths.get("dwdet") or model_paths["dwpose_det"])
    pose = Path(model_paths.get("dwpose_pose") or model_paths["dwpose"])
    dw_module.dwpose_detector.args = (str(det), str(pose), "cpu")
    detector = dw_module.dwpose_detector

    emit("stage", stage="pose", percent=8, message="Preparing character reference")
    img = ImageOps.exif_transpose(Image.open(image_path)).convert("RGB")

    # Match MimicMotion's 9:16 framing rule.
    aspect = 9 / 16
    w0, h0 = img.size
    if h0 > w0:
        w_target, h_target = resolution, int(resolution / aspect // 64) * 64
    else:
        w_target, h_target = int(resolution / aspect // 64) * 64, resolution

    ratio = h0 / w0
    if ratio < h_target / w_target:
        h_resize, w_resize = h_target, math.ceil(h_target / ratio)
    else:
        h_resize, w_resize = math.ceil(w_target * ratio), w_target
    img = img.resize((w_resize, h_resize), Image.LANCZOS)
    left = (w_resize - w_target) // 2
    top = (h_resize - h_target) // 2
    img = img.crop((left, top, left + w_target, top + h_target))
    target_w, target_h = img.size
    image_pixels = np.asarray(img)

    ref_pose = detector(image_pixels)
    if ref_pose["bodies"]["candidate"].shape[0] != 18:
        raise RuntimeError(
            "No full-body person was detected in the character image. "
            "Use a clear, front-facing photo with the whole body visible."
        )
    ref_keypoint_id = [0, 1, 2, 5, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]
    ref_keypoint_id = [
        i for i in ref_keypoint_id
        if len(ref_pose["bodies"]["subset"]) > 0 and ref_pose["bodies"]["subset"][0][i] >= 0.0
    ]
    ref_body = ref_pose["bodies"]["candidate"][ref_keypoint_id]
    image_pose_img = draw_pose(ref_pose, target_h, target_w)

    emit("stage", stage="pose", percent=10, message="Reading reference motion")
    vr = decord.VideoReader(str(video_path), ctx=decord.cpu(0))
    src_fps = float(vr.get_avg_fps() or 24.0)
    stride = max(1, int(round(src_fps / max(1.0, out_fps))))
    total_src = len(vr)
    indices = list(range(0, total_src, stride))
    # Always allow at least `max_frames`; cap for memory safety.
    indices = indices[: max_frames]
    if len(indices) < 4:
        raise RuntimeError("The reference video is too short. Use at least 1 second of motion.")
    frames = vr.get_batch(indices).asnumpy()
    real_fps = src_fps / stride

    emit("stage", stage="pose", percent=12, message=f"Detecting body motion ({len(frames)} frames)")
    detected = []
    for i, frame in enumerate(frames):
        detected.append(detector(frame))
        pct = 12 + int(10 * (i + 1) / len(frames))
        emit("stage", stage="pose", percent=pct,
             message=f"Detecting body motion {i + 1}/{len(frames)}")
    detector.release_memory()

    valid = [p for p in detected if p["bodies"]["candidate"].shape[0] == 18]
    if len(valid) < max(2, len(detected) // 2):
        raise RuntimeError(
            "The reference video does not contain a reliably detected full-body person. "
            "Use footage where the person is fully visible and well lit."
        )

    bodies = np.stack([p["bodies"]["candidate"] for p in valid])[:, ref_keypoint_id]
    ys = bodies[:, :, 1].flatten()
    if np.ptp(ys) < 1e-3:
        raise RuntimeError("The reference motion is static; no usable movement was detected.")
    ay, by = np.polyfit(ys, np.tile(ref_body[:, 1], len(bodies)), 1)
    fh, fw, _ = frames[0].shape
    ax = ay / (fh / fw / target_h * target_w)
    bx = float(np.mean(np.tile(ref_body[:, 0], len(bodies)) - bodies[:, :, 0].flatten() * ax))
    a = np.array([ax, ay])
    b = np.array([bx, by])

    pose_frames = []
    for p in valid:
        p = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in p.items()}
        p["bodies"] = dict(p["bodies"])
        p["bodies"]["candidate"] = p["bodies"]["candidate"] * a + b
        p["faces"] = p["faces"] * a + b
        p["hands"] = p["hands"] * a + b
        pose_frames.append(np.asarray(draw_pose(p, target_h, target_w)))

    pose_pixels = np.concatenate([np.expand_dims(np.asarray(image_pose_img), 0), np.stack(pose_frames)])
    image_np = np.transpose(np.expand_dims(image_pixels, 0), (0, 3, 1, 2))

    # Save a pose preview for the UI (first driving frame).
    try:
        cache = Path(JOB["cacheDir"])
        cache.mkdir(parents=True, exist_ok=True)
        preview = np.transpose(np.asarray(pose_frames[0]), (1, 2, 0))
        Image.fromarray(preview).save(cache / "pose_preview.jpg", quality=88)
        emit("posePreview", path=str((cache / "pose_preview.jpg").resolve()))
    except Exception as exc:  # preview is non-critical
        log(f"[warn] pose preview failed: {exc}")

    pose_t = torch.from_numpy(pose_pixels.copy()) / 127.5 - 1
    image_t = torch.from_numpy(image_np.copy()) / 127.5 - 1
    dtype = torch.get_default_dtype()
    return pose_t.to(dtype), image_t.to(dtype), target_w, target_h, real_fps


def build_pipeline():
    import torch
    from mimicmotion.utils.geglu_patch import patch_geglu_inplace

    patch_geglu_inplace()
    from mimicmotion.utils.loader import MimicMotionModel
    from mimicmotion.pipelines.pipeline_mimicmotion import MimicMotionPipeline

    base = JOB["models"]["base"]
    ckpt = JOB["models"]["ckpt"]
    emit("stage", stage="load", percent=2, message="Loading SVD components")
    models = MimicMotionModel(base)
    emit("stage", stage="load", percent=5, message="Loading MimicMotion weights")
    checkpoint = torch.load(ckpt, map_location="cpu", weights_only=True)
    missing, unexpected = models.load_state_dict(checkpoint, strict=False)
    if missing:
        log(f"[warn] missing keys: {missing[:6]}")
    if unexpected:
        log(f"[warn] unexpected keys: {unexpected[:6]}")
    pipe = MimicMotionPipeline(
        vae=models.vae,
        image_encoder=models.image_encoder,
        unet=models.unet,
        scheduler=models.noise_scheduler,
        feature_extractor=models.feature_extractor,
        pose_net=models.pose_net,
    )
    pipe.set_progress_bar_config(disable=True)
    return pipe


def run():
    import numpy as np
    import torch
    from PIL import Image

    started = time.time()
    torch.set_default_dtype(torch.float16)
    if not torch.cuda.is_available():
        raise RuntimeError(
            "CUDA is not available to PyTorch. Install the NVIDIA driver and re-run the engine setup."
        )
    device = torch.device("cuda:0")
    free, total = torch.cuda.mem_get_info()
    log(f"[gpu] {torch.cuda.get_device_name(0)} total={total/1e9:.1f}GB free={free/1e9:.1f}GB")

    pose_t, image_t, width, height, real_fps = preprocess(
        Path(JOB["video"]), Path(JOB["image"]),
        int(JOB.get("resolution", 448)),
        int(JOB.get("frames", 16)),
        float(JOB.get("fpsOut", 12)),
    )
    # MimicMotion conditions the first latent on the reference frame, so the
    # pipeline generates pose_t frames and we drop frame 0 afterwards.
    num_frames = int(pose_t.shape[0])

    pipe = build_pipeline()
    emit("stage", stage="load", percent=18, message="Model ready")

    from torchvision.transforms.functional import to_pil_image

    image_pixels = [
        to_pil_image(img.to(torch.uint8)) for img in (image_t + 1.0) * 127.5
    ]
    if len(image_pixels) != 1:
        image_pixels = image_pixels[:1]

    steps = int(JOB.get("steps", 20))
    guidance = float(JOB.get("guidance", 2.0))
    seed = int(JOB.get("seed", 42))
    tile = min(16, num_frames)
    overlap = 6 if num_frames > tile else 0
    tiles = 1 + max(0, math.ceil((num_frames - tile) / max(1, tile - overlap)))
    total_calls = tiles * steps * 2

    counter = {"n": 0}

    def on_unet(*_args, **_kwargs):
        counter["n"] += 1
        pct = 20 + int(70 * min(1.0, counter["n"] / total_calls))
        if counter["n"] % 2 == 0 or counter["n"] == total_calls:
            emit("stage", stage="diffusion", percent=pct,
                 message=f"Generating motion {counter['n']}/{total_calls}")

    handle = pipe.unet.register_forward_hook(on_unet)
    emit("stage", stage="diffusion", percent=20, message="Starting diffusion")

    generator = torch.Generator(device=device).manual_seed(seed)
    decode_mode = JOB.get("vaeDecode", "auto")

    try:
        result = pipe(
            image_pixels,
            image_pose=pose_t,
            num_frames=num_frames,
            tile_size=tile,
            tile_overlap=overlap,
            height=height,
            width=width,
            fps=max(1, int(round(real_fps))),
            noise_aug_strength=float(JOB.get("noiseAug", 0.0)),
            num_inference_steps=steps,
            generator=generator,
            min_guidance_scale=guidance,
            max_guidance_scale=guidance,
            decode_chunk_size=int(JOB.get("decodeChunk", 4)),
            output_type="pt",
            device=device,
        )
        frames = result.frames
    except torch.cuda.OutOfMemoryError:
        torch.cuda.empty_cache()
        emit("stage", stage="decode", percent=90, message="GPU memory limit hit, decoding on CPU")
        # Re-run only the decode on CPU is not possible after OOM in sampling.
        raise RuntimeError(
            "The GPU ran out of memory. Lower the output resolution (384) or frame count and try again."
        )
    finally:
        handle.remove()

    frames = frames.cpu().float()
    if frames.max() > 1.5:
        frames = frames / 255.0
    # Output is (batch, frames, channels, H, W) for output_type="pt".
    # Drop the duplicated reference frame, keep RGB.
    clip = frames[0]
    if clip.shape[-1] in (3, 4):  # (T, H, W, C)
        video = clip[1:]
        if video.shape[-1] == 4:
            video = video[..., :3]
        arr = (video.clamp(0, 1) * 255.0).round().to(torch.uint8).numpy()
    else:  # (T, C, H, W)
        video = clip[1:]
        arr = np.transpose(
            (video.clamp(0, 1) * 255.0).round().to(torch.uint8).numpy(), (0, 2, 3, 1)
        )
    if arr.shape[0] == 0:
        raise RuntimeError("The engine produced no frames.")

    out_dir = Path(JOB["outputDir"])
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d_%H%M%S")
    stem = f"motion_{stamp}_{JOB['id'][-6:]}"
    mp4 = out_dir / f"{stem}.mp4"

    emit("stage", stage="encode", percent=95, message="Encoding MP4")
    write_mp4(arr, mp4, real_fps)

    thumb = out_dir / f"{stem}.thumb.jpg"
    try:
        Image.fromarray(arr[0]).save(thumb, quality=88)
    except Exception as exc:
        log(f"[warn] thumbnail failed: {exc}")

    elapsed = time.time() - started
    meta = {
        "id": JOB["id"],
        "file": mp4.name,
        "title": JOB.get("title") or stem,
        "createdAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "image": JOB["image"],
        "video": JOB["video"],
        "width": int(width),
        "height": int(height),
        "frames": int(arr.shape[0]),
        "fps": round(float(real_fps), 3),
        "duration": round(arr.shape[0] / float(real_fps), 3),
        "seconds": round(elapsed, 2),
        "settings": {
            "resolution": int(JOB.get("resolution", 448)),
            "frames": int(arr.shape[0]),
            "steps": steps,
            "guidance": guidance,
            "seed": seed,
        },
        "engine": JOB.get("engineLabel") or "MimicMotion 1.1 (SVD-XT 1.1)",
    }
    (out_dir / f"{stem}.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    emit("stage", stage="done", percent=100, message="Complete")
    emit("done", output=str(mp4.resolve()), thumb=str(thumb.resolve()), meta=meta)
    return 0


def write_mp4(frames, path: Path, fps: float) -> None:
    """Write RGB uint8 frames to H.264 MP4 with the system ffmpeg, imageio fallback."""
    import numpy as np

    ffmpeg = shutil.which("ffmpeg")
    height, width = frames.shape[1:3]
    if ffmpeg:
        cmd = [
            ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
            "-f", "rawvideo", "-pix_fmt", "rgb24",
            "-s", f"{width}x{height}", "-r", f"{fps:.6f}",
            "-i", "-", "-an", "-c:v", "libx264", "-preset", "medium",
            "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            str(path),
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        try:
            proc.stdin.write(frames.tobytes())
            proc.stdin.close()
            err = proc.stderr.read().decode("utf-8", "replace")
            if proc.wait() != 0:
                raise RuntimeError(f"ffmpeg failed: {err[-800:]}")
        finally:
            if proc.poll() is None:
                proc.kill()
        return

    import imageio.v2 as imageio
    with imageio.get_writer(str(path), fps=fps, codec="libx264", quality=8,
                            macro_block_size=None) as writer:
        for frame in frames:
            writer.append_data(np.asarray(frame))


JOB: dict = {}


def main() -> int:
    global JOB
    parser = argparse.ArgumentParser()
    parser.add_argument("--job", required=True)
    args = parser.parse_args()
    job_path = Path(args.job)
    JOB = json.loads(job_path.read_text(encoding="utf-8-sig"))
    emit("stage", stage="boot", percent=0, message="Starting engine")
    try:
        return run()
    except Exception as exc:
        log(traceback.format_exc())
        return fail(str(exc), traceback.format_exc())


if __name__ == "__main__":
    sys.exit(main())
