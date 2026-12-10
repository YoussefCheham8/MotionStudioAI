import React from "react";
import { api } from "../api";
import {
  AlertIcon,
  CheckIcon,
  CubeIcon,
  FolderIcon,
  InfoIcon,
  RefreshIcon,
  SparkIcon,
} from "../icons";
import { fmtBytes, shortPath } from "../format";

function ModelCard({ model, active, onSelect }) {
  const components = Object.entries(model.components || {});
  return (
    <section className={`card model-card ${active ? "is-active" : ""}`}>
      <div className="model-head">
        <span className="model-icon">
          {model.installed ? <SparkIcon size={22} /> : <CubeIcon size={22} />}
        </span>
        <div className="model-title">
          <div className="model-name-row">
            <h2>{model.name}</h2>
            {active && <span className="badge active-badge">Active</span>}
            <span className={`badge ${model.installed ? "ok" : "warn"}`}>
              {model.installed ? "Installed" : "Not installed"}
            </span>
            <span className="badge license">{model.license}</span>
          </div>
          <p>
            {model.vendor} · {model.description}
          </p>
        </div>
        <div className="model-size">
          <span>On disk</span>
          <strong>{model.bytes ? fmtBytes(model.bytes) : "—"}</strong>
        </div>
      </div>

      {components.length > 0 && (
        <div className="component-list">
          {components.map(([key, value]) => (
            <div className="component-row" key={key}>
              <span className={`component-check ${value?.exists ? "ok" : "bad"}`}>
                {value?.exists ? <CheckIcon size={12} /> : <AlertIcon size={12} />}
              </span>
              <div className="component-info">
                <strong>{value.label}</strong>
                <span>{value.role}</span>
              </div>
              <span className="component-size">{value?.exists ? fmtBytes(value.bytes) : "missing"}</span>
            </div>
          ))}
        </div>
      )}

      {!model.runnable && model.reason && (
        <div className="alt-reason">
          <AlertIcon size={16} />
          <div>
            <strong>Why it cannot run on this machine</strong>
            <p className="alt-reason-text">{model.reason}</p>
          </div>
        </div>
      )}

      <div className="model-foot">
        <div className="model-path">
          <span>Library location</span>
          <code title={model.root}>{shortPath(model.root, 70)}</code>
        </div>
        <div className="model-actions">
          {(model.links || []).map((link) => (
            <button key={link.url} className="ghost-btn small" onClick={() => api.open(link.url)}>
              {link.label}
            </button>
          ))}
          <button className="ghost-btn small" onClick={() => api.open(model.root)}>
            <FolderIcon size={14} /> Open folder
          </button>
          {model.installed && model.runnable && !active && (
            <button className="primary-btn small" onClick={() => onSelect(model.id)}>
              Use this model
            </button>
          )}
        </div>
        <div className="model-foot-note">
          <InfoIcon size={14} />
          Weights stay outside the executable and are never redistributed inside the installer.
        </div>
      </div>
    </section>
  );
}

export default function Models({
  probe,
  info,
  refreshProbe,
  notify,
  setup,
  onStartSetup,
  onCancelSetup,
  models = [],
  activeModel,
  onSelectModel,
}) {
  const activeEntry = models.find((m) => m.id === activeModel) || null;
  const setupReady = !!(setup && setup.pythonReady && setup.modelsReady);
  const setupState = setup?.state || { status: "idle", percent: 0, message: "" };
  const showSetup = setup && (!setupReady || setupState.status === "running" || setupState.status === "error");

  return (
    <div className="models-page">
      <div className="page-actions">
        <div className="page-actions-text">
          <strong>Active engine · {activeEntry?.name || "MimicMotion 1.1"}</strong>
          <span>
            {models.length
              ? `${models.filter((m) => m.installed).length} of ${models.length} models installed on this machine`
              : "Checking model library"}
          </span>
        </div>
        <div className="page-actions-btns">
          <button className="ghost-btn" onClick={refreshProbe} disabled={probe?.pending}>
            <RefreshIcon size={15} /> Re-check integrity
          </button>
          <button className="ghost-btn" onClick={() => api.open(info?.paths?.models || info?.root)}>
            <FolderIcon size={15} /> Open folder
          </button>
        </div>
      </div>

      {showSetup && (
        <section className="card setup-card">
          <div className="setup-head">
            <span className="setup-icon">
              <CubeIcon size={20} />
            </span>
            <div className="setup-title">
              <h3>One-time engine setup</h3>
              <p>
                Downloads the CUDA runtime and the MimicMotion weights into{" "}
                <code>{shortPath(setup.root, 46)}</code>. Nothing is installed system-wide.
              </p>
            </div>
            <div className="setup-facts">
              <span>~{setup.downloadGB || 8.2} GB download</span>
              <span>{setup.diskFreeGB != null ? `${setup.diskFreeGB} GB free` : "disk unknown"}</span>
            </div>
          </div>

          <div className="setup-body">
            <div className="setup-steps">
              <span className={setup.pythonReady ? "done" : ""}>Python 3.11 + CUDA PyTorch</span>
              <span className={setup.modelsReady ? "done" : ""}>MimicMotion + SVD weights</span>
              <span className={setupReady ? "done" : ""}>Engine verification</span>
            </div>
            <div className="setup-actions">
              {setupState.status === "running" ? (
                <button className="ghost-btn" onClick={onCancelSetup}>
                  Cancel setup
                </button>
              ) : (
                <button className="primary-btn" onClick={onStartSetup}>
                  {setupState.status === "error" ? "Retry setup" : "Install local engine"}
                </button>
              )}
            </div>
          </div>

          {setupState.status !== "idle" && (
            <div className="progress-block setup-progress">
              <div className="progress-meta">
                <span>{setupState.message || setupState.stage}</span>
                <span className="mono">{Math.round(setupState.percent || 0)}%</span>
              </div>
              <div
                className={`progress-rail ${
                  setupState.status === "running" ? "running" : setupState.status === "error" ? "error" : "done"
                }`}
              >
                <span style={{ width: `${Math.max(2, setupState.percent || 0)}%` }} />
              </div>
            </div>
          )}

          {setupState.status === "error" && <p className="setup-error">{setupState.message}</p>}

          {setup.logs && setup.logs.length > 0 && (
            <pre className="setup-log">{setup.logs.slice(-14).join("\n")}</pre>
          )}

          <p className="setup-license">
            Weights: MimicMotion 1.1 (Apache-2.0, Tencent) · SVD VAE / image encoder under the Stability AI
            Community License · DWPose (Apache-2.0). Weights are never bundled in the installer.
          </p>
        </section>
      )}

      <div className="model-grid">
        {models.map((model) => (
          <ModelCard
            key={model.id}
            model={model}
            active={model.id === activeModel}
            onSelect={onSelectModel}
          />
        ))}
      </div>

      <section className="card storage-card">
        <div className="storage-head">
          <div>
            <h3>Model storage</h3>
            <p>Large weights are isolated from the executable and installer.</p>
          </div>
          <span className="mono-root" title={info?.root}>
            {shortPath(info?.root, 64)}
          </span>
        </div>
        <div className="tree">
          <div className="tree-row root">MotionStudioAI/</div>
          <div className="tree-row lvl1">models/</div>
          <div className="tree-row lvl2">
            wan_animate/ <span className="tree-note">reserved · checkpoints, configs, vae, text_encoders</span>
          </div>
          <div className="tree-row lvl2">
            alternative_models/ <span className="tree-note">mimicmotion · scail2</span>
          </div>
          <div className="tree-row lvl1">
            outputs/ <span className="tree-note">generated MP4 + metadata</span>
          </div>
          <div className="tree-row lvl1">
            cache/ <span className="tree-note">job specs, pose previews</span>
          </div>
          <div className="tree-row lvl1">
            runtime/ <span className="tree-note">Python 3.11 venv + CUDA PyTorch</span>
          </div>
        </div>
      </section>
    </div>
  );
}
