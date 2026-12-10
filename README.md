# MOTION STUDIO AI

[![GitHub](https://img.shields.io/badge/GitHub-YoussefCheham8-181717?logo=github&logoColor=white)](https://github.com/YoussefCheham8)
[![License: MIT](https://img.shields.io/badge/License-MIT-3DA639.svg)](LICENSE)

**Created by Youssef Cheham**

A premium Windows desktop workspace for local AI character animation. Load a
character image, load a reference performance, and a locally hosted diffusion
engine transfers the motion — fully offline, no cloud, no API keys.

<img width="1254" height="1254" alt="Icône turbine néon bleue 海南天天中彩票" src="https://github.com/user-attachments/assets/89edc792-ec36-4f76-aaee-40fa894e4c73" />

## What it does

1. Pick a character still (JPG / PNG / WebP).
2. Pick a reference motion clip (MP4 / MOV / WebM).
3. The local engine extracts whole-body pose from the video, aligns it to the
   character, and runs MimicMotion 1.1 (SVD-XT backbone) on the GPU.
4. The result is previewed in the app and exported as an H.264 MP4.

The Create workspace and the Models page share one model registry, so the
active engine (MimicMotion, or future entries such as SCAIL-2 and Wan Animate)
is switched from the same place and persisted in the user settings. Engines
that cannot run on the current hardware are listed with the reason instead of
being hidden.

All inference runs on the machine. Images and videos never leave it.

<img width="1364" height="841" alt="98c1d867-0f3b-4568-b710-0a0f8347a762" src="https://github.com/user-attachments/assets/bc145805-a06e-40c4-87e3-3655a6d5020c" />

## First run

The installer ships the application and the engine source, but not the model
weights. On first launch the Models page offers a one-time setup that:

1. installs `uv` (user scope) and creates a Python 3.11 environment in the
   runtime root,
2. installs CUDA 12.1 PyTorch and the pinned engine libraries,
3. downloads MimicMotion 1.1 + SVD-XT components + DWPose from the official
   Hugging Face repositories (about 5.3 GB),
4. verifies every file against the SHA-256 checksums published by the
   repositories,
5. probes the GPU and runs a smoke check of the engine.

Total download is about 8.2 GB and needs roughly 12 GB of free disk. The setup
is resumable: already-present files are skipped on retry.

## Stack

- **Shell:** Electron 33 + React 18 + Vite 5
- **Engine:** Python 3.11 + PyTorch 2.4.1 (CUDA 12.1) + Diffusers 0.27
- **Model:** [MimicMotion 1.1](https://github.com/Tencent/MimicMotion) (Tencent, Apache-2.0)
  with SVD-XT 1.1 VAE / CLIP image encoder (Stability AI Community License)
  and DWPose (Apache-2.0).
- **Packaging:** electron-builder → NSIS installer, `MotionStudioAI.exe`.

See [MODELS.md](MODELS.md) for the full model manifest, licenses, checksums and
the technical rationale for using MimicMotion instead of Wan 2.2 Animate-14B on
this hardware.

## Runtime layout

Weights and the Python environment live outside the executable:

```
MotionStudioAI/
  models/alternative_models/mimicmotion/   weights
  models/wan_animate/                      reserved tree
  outputs/                                 rendered MP4 + metadata
  cache/                                   job specs + pose previews
  logs/                                    engine logs
  runtime/venv/                            Python 3.11 + CUDA PyTorch
```

Root resolution order: `--root=...` → `MOTIONSTUDIO_ROOT` → `runtime.json` in
the app's user-data folder → dev `MotionStudioAI/` → `%LOCALAPPDATA%\MotionStudioAI`.

## Development

```powershell
npm install
npm run dev        # Vite renderer + Electron with the dev root
npm run assets     # regenerate icon.ico, installer art and EULA
npm run pack       # unpacked build in release/win-unpacked
npm run build      # NSIS installer in release/
```

Engine self-test (real inference on the bundled demo assets, exit code 0 on a
valid MP4):

```powershell
node scripts/self-test.mjs            # or:
npx electron . --self-test           # writes MotionStudioAI/logs/self-test.json
```

## Hardware profile validated here

| Component | Value |
|---|---|
| GPU | NVIDIA GeForce GTX 1080 Ti, 11 GB (Pascal, sm_6.1) |
| CPU | Intel Core i7-7700K |
| RAM | 16 GB |
| Default render | 448 px · 16 frames · 20 steps · ~1–2 min |
| Smoke render | 384 px · 8 frames · 10 steps · ~103 s |
Expected MP4: H.264, 448×768 (portrait) or 768×448 (landscape), 12 fps nominal.

## Branding

- Application / product name: **MOTION STUDIO AI**
- Creator: **Youssef Cheham**
- Executable: `MotionStudioAI.exe`
- Brand marks: sidebar wordmark, splash, dashboard header, About page, exe
  metadata, installer artwork and app icon.

## License

MIT © 2026 Youssef Cheham · see [LICENSE](LICENSE)

Third-party components and model licenses are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [MODELS.md](MODELS.md).
