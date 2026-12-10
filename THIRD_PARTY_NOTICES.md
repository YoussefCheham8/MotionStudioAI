# Third-party notices

MOTION STUDIO AI is MIT licensed (see [LICENSE](LICENSE)). It bundles or loads
the following third-party components, and their licenses apply to those parts.

## Bundled in the installer (code)

| Component | License | Source |
|---|---|---|
| MimicMotion (Tencent) | Apache-2.0 | https://github.com/Tencent/MimicMotion — vendored in `backend/vendor/MimicMotion`, its `LICENSE` and `NOTICE` are kept |
| Electron / Chromium | MIT / BSD-style | https://www.electronjs.org — full text in `LICENSES.chromium.html` of the installed app |
| React | MIT | https://react.dev |
| Vite | MIT | https://vite.dev |

## Downloaded at first-run setup (weights, never redistributed)

| Component | License | Source |
|---|---|---|
| MimicMotion 1.1 weights | Apache-2.0 | https://huggingface.co/tencent/MimicMotion |
| SVD-XT 1.1 VAE + CLIP image encoder | Stability AI Community License | https://huggingface.co/stabilityai/stable-video-diffusion-img2vid-xt |
| DWPose ONNX models | Apache-2.0 | https://huggingface.co/yzd-v/DWPose |
| PyTorch / CUDA runtime | BSD-3-Clause / NVIDIA terms | installed from the official PyTorch index |

The Stability AI Community License applies to the SVD VAE and image encoder.
It permits use below USD 1M annual revenue; larger organisations need a license
from Stability AI. The license text is downloaded next to the weights and shown
in the application's About page.

## Registered but not installed

| Model | Code license | Weights license |
|---|---|---|
| SCAIL-2 | Apache-2.0 | MIT |
| Wan 2.2 Animate | Apache-2.0 | Apache-2.0 |

Model weights are never committed to this repository and never bundled in the
installer. The application downloads them into a local runtime folder.
