import React, { useEffect, useState } from "react";
import { api } from "../api";
import { CheckIcon, CpuIcon, FolderIcon, RefreshIcon, SlidersIcon } from "../icons";
import { shortPath } from "../format";

function Row({ label, value, mono }) {
  return (
    <div className="kv-row">
      <span>{label}</span>
      <strong className={mono ? "mono" : ""} title={typeof value === "string" ? value : undefined}>
        {value ?? "—"}
      </strong>
    </div>
  );
}

export default function Settings({ info, probe, settings, onSave, refreshProbe, notify }) {
  const [form, setForm] = useState(settings);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  if (!form) return null;
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);
  const hw = info?.hardware || {};
  const paths = info?.paths || {};
  const activeModel =
    (probe?.models?.list || []).find((m) => m.id === probe?.models?.active) || (probe?.models?.list || [])[0];

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div className="settings-page">
      <div className="settings-grid">
        <section className="card">
          <div className="card-head">
            <div className="card-title">
              <span className="step-index">
                <SlidersIcon size={15} />
              </span>
              <div>
                <h3>Generation defaults</h3>
                <p>Applied to new renders from the Create workspace</p>
              </div>
            </div>
            <button className="primary-btn small" disabled={!dirty} onClick={() => onSave(form)}>
              <CheckIcon size={14} /> Save defaults
            </button>
          </div>

          <div className="settings-form">
            <label className="field">
              <span>Output resolution</span>
              <select value={form.resolution} onChange={(e) => set({ resolution: +e.target.value })}>
                <option value={384}>384 px — fastest</option>
                <option value={448}>448 px — balanced</option>
                <option value={512}>512 px — higher detail</option>
              </select>
            </label>
            <label className="field">
              <span>Frames per render</span>
              <select value={form.frames} onChange={(e) => set({ frames: +e.target.value })}>
                <option value={8}>8 frames</option>
                <option value={16}>16 frames — recommended</option>
                <option value={24}>24 frames</option>
                <option value={32}>32 frames — slow on 11 GB</option>
              </select>
            </label>
            <label className="field">
              <span>Inference steps</span>
              <input
                type="number"
                min="8"
                max="40"
                value={form.steps}
                onChange={(e) => set({ steps: +e.target.value })}
              />
            </label>
            <label className="field">
              <span>Pose guidance</span>
              <input
                type="number"
                min="1"
                max="4"
                step="0.1"
                value={form.guidance}
                onChange={(e) => set({ guidance: +e.target.value })}
              />
            </label>
            <label className="field">
              <span>Default seed</span>
              <input
                type="number"
                value={form.seed}
                onChange={(e) => set({ seed: +e.target.value })}
              />
            </label>
            <label className="field">
              <span>Output FPS</span>
              <input
                type="number"
                min="6"
                max="30"
                value={form.fpsOut}
                onChange={(e) => set({ fpsOut: +e.target.value })}
              />
            </label>
            <label className="field">
              <span>VAE decode chunk</span>
              <input
                type="number"
                min="1"
                max="8"
                value={form.decodeChunk}
                onChange={(e) => set({ decodeChunk: +e.target.value })}
              />
            </label>
            <div className="field hint">
              <span>Memory note</span>
              <em>
                16 frames at 448 px is the tested profile for this 11 GB GPU. Raise resolution only if a render fits.
              </em>
            </div>
          </div>
        </section>

        <div className="settings-side">
          <section className="card">
            <div className="card-head compact">
              <div className="card-title">
                <span className="step-index">
                  <CpuIcon size={15} />
                </span>
                <div>
                  <h3>Hardware</h3>
                  <p>Detected at runtime</p>
                </div>
              </div>
            </div>
            <div className="kv">
              <Row label="GPU" value={hw.gpu} />
              <Row label="VRAM" value={hw.vramGB ? `${hw.vramGB} GB` : "—"} />
              <Row label="System RAM" value={hw.ramGB ? `${hw.ramGB} GB` : "—"} />
              <Row label="CPU" value={hw.cpu} />
              <Row label="Disk free" value={hw.diskFreeGB ? `${hw.diskFreeGB} GB` : "—"} />
              <Row label="FFmpeg" value={hw.ffmpeg ? "Available" : "Missing"} />
            </div>
          </section>

          <section className="card">
            <div className="card-head compact">
              <div className="card-title">
                <span className="step-index">
                  <RefreshIcon size={15} />
                </span>
                <div>
                  <h3>Local engine</h3>
                  <p>Python · PyTorch · CUDA</p>
                </div>
              </div>
              <button className="ghost-btn small" onClick={refreshProbe} disabled={probe?.pending}>
                Verify
              </button>
            </div>
            <div className="kv">
              <Row label="Status" value={probe?.ok ? "Ready" : probe?.pending ? "Checking…" : "Attention needed"} />
              <Row label="Python" value={probe?.python?.python} mono />
              <Row label="PyTorch" value={probe?.python?.torch} mono />
              <Row label="CUDA" value={probe?.python?.cuda ? `Available · sm_${probe.python.capability}` : "Not available"} mono />
              <Row label="Engine" value={activeModel?.name || "MimicMotion 1.1"} />
              <Row label="Runtime" value={shortPath(paths.python, 34)} mono />
            </div>
            <div className="engine-actions">
              <button className="ghost-btn small" onClick={() => api.open(paths.logs || info?.root)}>
                <FolderIcon size={14} /> Logs folder
              </button>
              <button className="ghost-btn small" onClick={() => api.open(paths.models || info?.root)}>
                <FolderIcon size={14} /> Models
              </button>
            </div>
          </section>

          <section className="card">
            <div className="card-head compact">
              <div className="card-title">
                <span className="step-index">
                  <FolderIcon size={15} />
                </span>
                <div>
                  <h3>Workspace</h3>
                  <p>Where outputs and weights live</p>
                </div>
              </div>
            </div>
            <div className="kv">
              <Row label="Root" value={shortPath(info?.root, 40)} mono />
              <Row label="Outputs" value={shortPath(paths.outputs, 40)} mono />
              <Row label="Cache" value={shortPath(paths.cache, 40)} mono />
            </div>
            <div className="engine-actions">
              <button className="ghost-btn small" onClick={() => api.open(info?.root)}>
                <FolderIcon size={14} /> Open workspace
              </button>
              <button className="ghost-btn small" onClick={() => api.open(paths.outputs)}>
                <FolderIcon size={14} /> Outputs
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
