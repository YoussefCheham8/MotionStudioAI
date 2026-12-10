import React from "react";
import { api } from "../api";
import { Aperture, CheckIcon, GitHubIcon, InfoIcon } from "../icons";

const CREDITS = [
  {
    name: "MimicMotion",
    role: "Motion transfer engine",
    license: "Apache-2.0",
    url: "https://github.com/Tencent/MimicMotion",
  },
  {
    name: "Stable Video Diffusion XT",
    role: "Latent video backbone (VAE + CLIP encoder)",
    license: "Stability AI Community License",
    url: "https://huggingface.co/stabilityai/stable-video-diffusion-img2vid-xt",
  },
  {
    name: "DWPose",
    role: "Whole-body pose estimation",
    license: "Apache-2.0",
    url: "https://github.com/IDEA-Research/DWPose",
  },
  {
    name: "PyTorch · CUDA",
    role: "Local GPU inference runtime",
    license: "BSD-3-Clause",
    url: "https://pytorch.org",
  },
  {
    name: "Electron · React",
    role: "Desktop application shell",
    license: "MIT",
    url: "https://www.electronjs.org",
  },
];

export default function About({ info, probe }) {
  return (
    <div className="about-page">
      <section className="card about-hero">
        <div className="about-glow" />
        <div className="about-mark">
          <Aperture size={92} id="about" />
        </div>
        <span className="about-eyebrow">LOCAL AI MOTION STUDIO</span>
        <h1>MOTION STUDIO AI</h1>
        <p className="about-signature">Created by Youssef Cheham</p>
        <button
          className="about-github"
          type="button"
          onClick={() => api.open("https://github.com/YoussefCheham8")}
          title="Open GitHub profile"
        >
          <GitHubIcon size={16} />
          <span>github.com/YoussefCheham8</span>
        </button>
        <p className="about-desc">
          A premium desktop workspace for character animation. Load a still image, load a performance, and let a
          locally hosted diffusion engine transfer the motion — with no cloud, no API keys and no uploads.
        </p>
        <div className="about-badges">
          <span className="badge ok">
            <CheckIcon size={11} /> 100% offline
          </span>
          <span className="badge">Windows desktop</span>
          <span className="badge">v{info?.version || "1.0.0"}</span>
          {probe?.python?.cuda ? <span className="badge license">CUDA ready</span> : null}
        </div>
      </section>

      <div className="about-grid">
        <section className="card">
          <h3>Product</h3>
          <div className="about-kv">
            <div>
              <span>Application</span>
              <strong>MOTION STUDIO AI</strong>
            </div>
            <div>
              <span>Creator</span>
              <strong>Youssef Cheham</strong>
            </div>
            <div>
              <span>Version</span>
              <strong>{info?.version || "1.0.0"}</strong>
            </div>
            <div>
              <span>Executable</span>
              <strong className="mono">MotionStudioAI.exe</strong>
            </div>
            <div>
              <span>Inference</span>
              <strong>MimicMotion 1.1 · SVD-XT 1.1</strong>
            </div>
            <div>
              <span>Output</span>
              <strong>H.264 MP4 · 16:9 / 9:16</strong>
            </div>
          </div>
        </section>

        <section className="card">
          <h3>Designed for</h3>
          <ul className="about-list">
            <li>
              <CheckIcon size={13} /> Fully local generation on consumer NVIDIA hardware
            </li>
            <li>
              <CheckIcon size={13} /> A calm, professional interface built around a single creative flow
            </li>
            <li>
              <CheckIcon size={13} /> Transparent model provenance, licenses and on-disk verification
            </li>
            <li>
              <CheckIcon size={13} /> Reproducible renders with saved seed, steps and guidance values
            </li>
          </ul>
          <div className="about-note">
            <InfoIcon size={16} />
            <p>
              Use only images and motion footage you have the rights to process. Generated performances should not
              depict real people without their consent.
            </p>
          </div>
        </section>
      </div>

      <section className="card credits">
        <div className="credits-head">
          <h3>Open-source credits</h3>
          <span>Model weights are licensed by their respective authors.</span>
        </div>
        <div className="credits-list">
          {CREDITS.map((c) => (
            <button className="credit-row" key={c.name} onClick={() => api.open(c.url)} type="button">
              <div className="credit-name">
                <strong>{c.name}</strong>
                <span>{c.role}</span>
              </div>
              <span className="badge license">{c.license}</span>
              <span className="credit-arrow">↗</span>
            </button>
          ))}
        </div>
        <div className="credits-foot">
          MOTION STUDIO AI · Youssef Cheham — {new Date().getFullYear()}
        </div>
      </section>
    </div>
  );
}
