import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import {
  AlertIcon,
  Aperture,
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  DownloadIcon,
  FilmIcon,
  FolderIcon,
  ImageIcon,
  PlayIcon,
  SparkIcon,
  StopIcon,
  UploadIcon,
} from "../icons";

const STAGES = [
  { id: "pose", label: "Pose" },
  { id: "diffusion", label: "Diffusion" },
  { id: "decode", label: "Decode" },
  { id: "encode", label: "MP4" },
];

const STAGE_INDEX = { load: -1, boot: -1, pose: 0, diffusion: 1, decode: 2, encode: 3, done: 4 };

function fmtBytes(n) {
  if (!n) return "";
  if (n > 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n > 1e6) return `${(n / 1e6).toFixed(0)} MB`;
  return `${Math.round(n / 1e3)} KB`;
}

function Segmented({ value, options, onChange, suffix }) {
  return (
    <div className="segmented">
      {options.map((opt) => {
        const val = typeof opt === "object" ? opt.value : opt;
        const label = typeof opt === "object" ? opt.label : opt;
        return (
          <button
            key={val}
            type="button"
            className={val === value ? "active" : ""}
            onClick={() => onChange(val)}
          >
            {label}
            {suffix ? <em>{suffix}</em> : null}
          </button>
        );
      })}
    </div>
  );
}

function Dropzone({ kind, asset, onPicked, onClear, children }) {
  const [over, setOver] = useState(false);
  const inputRef = useRef(null);

  const accept = kind === "image" ? "image/jpeg,image/png,image/webp" : "video/mp4,video/quicktime,video/x-matroska,video/webm";

  const pick = useCallback(async () => {
    const picked = await api.pick(kind);
    if (picked) onPicked(picked);
  }, [kind, onPicked]);

  const handleFiles = useCallback(
    async (files) => {
      const file = files && files[0];
      if (!file) return;
      const p = api.filePath(file);
      if (!p) return;
      const url = await api.mediaUrl(p);
      onPicked({ path: p, name: file.name, url });
    },
    [onPicked]
  );

  return (
    <div
      className={`dropzone ${asset ? "filled" : ""} ${over ? "over" : ""} ${kind}`}
      onClick={(e) => {
        if (e.target.closest(".asset-clear")) return;
        if (!asset) pick();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        handleFiles(e.dataTransfer.files);
      }}
      role="button"
      tabIndex={0}
    >
      <input ref={inputRef} type="file" accept={accept} hidden onChange={(e) => handleFiles(e.target.files)} />
      {asset ? (
        <>
          {children}
          <button
            className="asset-clear"
            type="button"
            title="Remove"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
          >
            <CloseIcon size={14} />
          </button>
        </>
      ) : (
        <div className="dropzone-empty">
          <span className="dropzone-icon">{kind === "image" ? <ImageIcon size={20} /> : <FilmIcon size={20} />}</span>
          <span className="dropzone-title">
            {kind === "image" ? "Drop a character image" : "Drop a motion video"}
          </span>
          <span className="dropzone-sub">
            {kind === "image" ? "JPG, PNG or WebP · full body preferred" : "MP4, MOV or WebM · 1–6 seconds"}
          </span>
          <span className="dropzone-browse">or browse files</span>
        </div>
      )}
    </div>
  );
}

export default function Create({ info, probe, settings, job, elapsed, busy, onGenerate, onCancel, onNavigate, setup, onStartSetup, models = [], activeModel, onSelectModel }) {
  const [image, setImage] = useState(null);
  const [video, setVideo] = useState(null);
  const [videoMeta, setVideoMeta] = useState(null);
  const [advanced, setAdvanced] = useState(false);
  const [local, setLocal] = useState(null);

  useEffect(() => {
    if (settings) setLocal({ ...settings });
  }, [settings]);

  const engineOk = probe && probe.ok;
  const result = job.result;
  const stageIdx = STAGE_INDEX[job.stage] ?? -1;
  const activeEntry = models.find((m) => m.id === activeModel) || null;

  const update = (patch) => setLocal((s) => ({ ...s, ...patch }));

  const estimateMin = (() => {
    if (!local || (activeModel && activeModel !== "mimicmotion")) return null;
    const frames = local.frames ?? 16;
    const steps = local.steps ?? 20;
    const res = local.resolution ?? 448;
    const tiles = Math.max(1, Math.ceil((frames + 1) / 16));
    const seconds = 1.15e-5 * steps * tiles * frames * res * res;
    return Math.max(1, Math.round(seconds / 60));
  })();

  const pickImage = useCallback(async () => {
    const picked = await api.pick("image");
    if (picked) setImage(picked);
  }, []);

  const pickVideo = useCallback(async () => {
    const picked = await api.pick("video");
    if (picked) {
      setVideo(picked);
      setVideoMeta(null);
    }
  }, []);

  const handleGenerate = () => {
    if (!image || !video || !engineOk || busy) return;
    onGenerate(image, video, local);
  };

  const ready = image && video && engineOk;

  return (
    <div className="create-grid">
      <section className="composer">
        {probe && !engineOk && (
          <div className="notice error">
            <AlertIcon size={18} />
            <div>
              <strong>Local engine not ready.</strong>
              <span>{probe.error || "The model files or CUDA runtime are missing."}</span>
              {setup && !setup.pythonReady && !setup.running ? (
                <button className="link" onClick={onStartSetup}>
                  Run one-time engine setup
                </button>
              ) : (
                <button className="link" onClick={() => onNavigate("models")}>
                  Open model manager
                </button>
              )}
            </div>
          </div>
        )}

        {models.length > 0 && (
          <div className="card engine-switch-card">
            <div className="card-head">
              <div className="card-title">
                <span className="step-index">AI</span>
                <div>
                  <h3>Model</h3>
                  <p>Choose the local engine for this render</p>
                </div>
              </div>
            </div>
            <div className="engine-options">
              {models.map((m) => {
                const selectable = !!(m.runnable && m.installed);
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`engine-option ${m.id === activeModel ? "active" : ""} ${selectable ? "" : "locked"}`}
                    disabled={!selectable}
                    onClick={() => onSelectModel(m.id)}
                    title={!m.installed ? "Weights not installed" : !m.runnable ? m.reason : m.description}
                  >
                    <span className="engine-option-top">
                      <strong>{m.name}</strong>
                      {m.id === activeModel ? <CheckIcon size={12} /> : null}
                    </span>
                    <span className="engine-option-meta">
                      {m.vendor} · {m.precision}
                    </span>
                    {!m.installed ? (
                      <span className="engine-option-tag">Not installed</span>
                    ) : !m.runnable ? (
                      <span className="engine-option-tag">Unavailable</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-head">
            <div className="card-title">
              <span className="step-index">01</span>
              <div>
                <h3>Character</h3>
                <p>The still image that will be animated</p>
              </div>
            </div>
            <button className="ghost-btn small" onClick={pickImage} type="button">
              <UploadIcon size={14} />
              {image ? "Replace" : "Browse"}
            </button>
          </div>
          <Dropzone
            kind="image"
            asset={image}
            onPicked={setImage}
            onClear={() => setImage(null)}
          >
            <div className="asset-image">
              <img src={image?.url} alt="" />
            </div>
            <div className="asset-meta">
              <span className="asset-name">{image?.name}</span>
              <span className="asset-sub">Portrait framing is preserved · 9:16 canvas</span>
            </div>
          </Dropzone>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">
              <span className="step-index">02</span>
              <div>
                <h3>Motion reference</h3>
                <p>Video whose performance drives the character</p>
              </div>
            </div>
            <button className="ghost-btn small" onClick={pickVideo} type="button">
              <UploadIcon size={14} />
              {video ? "Replace" : "Browse"}
            </button>
          </div>
          <Dropzone
            kind="video"
            asset={video}
            onPicked={(v) => {
              setVideo(v);
              setVideoMeta(null);
            }}
            onClear={() => {
              setVideo(null);
              setVideoMeta(null);
            }}
          >
            <div className="asset-video">
              <video
                src={video?.url}
                muted
                loop
                playsInline
                onLoadedMetadata={(e) =>
                  setVideoMeta({
                    duration: e.currentTarget.duration,
                    width: e.currentTarget.videoWidth,
                    height: e.currentTarget.videoHeight,
                  })
                }
                onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
                onMouseLeave={(e) => {
                  e.currentTarget.pause();
                  e.currentTarget.currentTime = 0;
                }}
              />
              <span className="video-badge">
                <PlayIcon size={11} /> hover to preview
              </span>
            </div>
            <div className="asset-meta">
              <span className="asset-name">{video?.name}</span>
              <span className="asset-sub">
                {videoMeta?.duration ? `${videoMeta.duration.toFixed(1)}s` : "Motion clip"}
                {videoMeta?.width ? ` · ${videoMeta.width}×${videoMeta.height}` : ""}
                {` · ${local?.frames ?? 16} frames sampled`}
              </span>
            </div>
          </Dropzone>
        </div>

        <div className="card">
          <div className="card-head">
            <div className="card-title">
              <span className="step-index">03</span>
              <div>
                <h3>Direction</h3>
                <p>Balance quality against generation time</p>
              </div>
            </div>
            <button className="ghost-btn small" type="button" onClick={() => setAdvanced((v) => !v)}>
              <ChevronIcon size={14} style={{ transform: advanced ? "rotate(90deg)" : "none", transition: "transform .2s" }} />
              Advanced
            </button>
          </div>

          {local && (
            <div className="controls">
              <div className="control-row">
                <div className="control-label">
                  <span>Resolution</span>
                  <em>{local.resolution}px canvas</em>
                </div>
                <Segmented
                  value={local.resolution}
                  options={[
                    { value: 384, label: "384" },
                    { value: 448, label: "448" },
                    { value: 512, label: "512" },
                  ]}
                  onChange={(resolution) => update({ resolution })}
                />
              </div>

              <div className="control-row">
                <div className="control-label">
                  <span>Frames</span>
                  <em>
                    {local.frames} frames · {(local.frames / (local.fpsOut || 12)).toFixed(1)}s at {local.fpsOut || 12} fps
                  </em>
                </div>
                <Segmented
                  value={local.frames}
                  options={[8, 16, 24, 32]}
                  onChange={(frames) => update({ frames })}
                />
              </div>

              <div className="control-row slider-row">
                <div className="control-label">
                  <span>Inference steps</span>
                  <em>More steps, cleaner motion</em>
                </div>
                <div className="slider-wrap">
                  <input
                    type="range"
                    min="10"
                    max="30"
                    step="1"
                    value={local.steps}
                    onChange={(e) => update({ steps: +e.target.value })}
                  />
                  <span className="slider-value">{local.steps}</span>
                </div>
              </div>

              <div className="control-row slider-row">
                <div className="control-label">
                  <span>Pose adherence</span>
                  <em>Guidance scale</em>
                </div>
                <div className="slider-wrap">
                  <input
                    type="range"
                    min="1"
                    max="3.5"
                    step="0.1"
                    value={local.guidance}
                    onChange={(e) => update({ guidance: +e.target.value })}
                  />
                  <span className="slider-value">{Number(local.guidance).toFixed(1)}</span>
                </div>
              </div>

              {advanced && (
                <div className="advanced-grid">
                  <label className="field">
                    <span>Seed</span>
                    <div className="field-inline">
                      <input
                        type="number"
                        value={local.seed}
                        onChange={(e) => update({ seed: +e.target.value })}
                      />
                      <button
                        type="button"
                        className="icon-btn"
                        title="Randomise"
                        onClick={() => update({ seed: Math.floor(Math.random() * 1e6) })}
                      >
                        <SparkIcon size={15} />
                      </button>
                    </div>
                  </label>
                  <label className="field">
                    <span>Output FPS</span>
                    <input
                      type="number"
                      min="6"
                      max="24"
                      value={local.fpsOut}
                      onChange={(e) => update({ fpsOut: +e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>VAE chunk</span>
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={local.decodeChunk}
                      onChange={(e) => update({ decodeChunk: +e.target.value })}
                    />
                  </label>
                  <div className="field hint">
                    <span>VRAM</span>
                    <em>
                      {local.resolution >= 512 || local.frames > 24
                        ? "High — may exceed 11 GB. Lower frames if it fails."
                        : "Comfortable for this GPU."}
                    </em>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="generate-row">
            <button
              className="generate-btn"
              type="button"
              disabled={!ready || busy}
              onClick={handleGenerate}
            >
              {busy ? (
                <>
                  <span className="spinner" />
                  Generating…
                </>
              ) : (
                <>
                  <SparkIcon size={17} />
                  Generate video
                </>
              )}
            </button>
            <div className="generate-note">
              <CheckIcon size={13} />
              Runs entirely on {info?.hardware?.gpu ? info.hardware.gpu.replace("NVIDIA GeForce ", "") : "your GPU"}
              {estimateMin ? (
                <span className="eta" title="Measured on this GPU: 448px · 16 frames · 20 steps ≈ 25 min">
                  · ≈{estimateMin} min
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <aside className="monitor-col">
        <div className={`card monitor ${job.status}`}>
          <div className="monitor-head">
            <div>
              <span className="monitor-eyebrow">Render monitor</span>
              <h3>{result ? "Your motion take" : busy ? "Working locally" : "Awaiting inputs"}</h3>
            </div>
            {busy && (
              <button className="ghost-btn small danger" onClick={onCancel} type="button">
                <StopIcon size={14} /> Cancel
              </button>
            )}
          </div>

          <div className="screen">
            {result ? (
              <video key={result.url} src={result.url} controls autoPlay loop playsInline className="result-video" />
            ) : job.posePreview ? (
              <div className="pose-wrap">
                <img src={job.posePreview} alt="Detected pose" />
                <span className="pose-badge">Pose detected</span>
              </div>
            ) : (
              <div className="screen-empty">
                <span className={`aperture-wrap ${busy ? "spin" : ""}`}>
                  <Aperture size={74} id="screen" />
                </span>
                <p>{busy ? job.message || "Preparing the diffusion graph" : "Your generated video will appear here"}</p>
                <span className="screen-hint">
                  {busy ? "The first render of a session loads the model into VRAM" : "Add a character and a motion clip to begin"}
                </span>
              </div>
            )}

            {job.status === "error" && (
              <div className="error-overlay">
                <AlertIcon size={20} />
                <strong>Generation stopped</strong>
                <p>{job.message}</p>
                <div className="error-actions">
                  <button className="ghost-btn small" onClick={() => onNavigate("settings")}>
                    Open settings
                  </button>
                  <button className="ghost-btn small" onClick={onCancel}>
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="progress-block">
            <div className="progress-meta">
              <span>{job.status === "error" ? "Failed" : job.status === "done" ? "Complete" : busy ? job.message : "Idle"}</span>
              <span className="mono">{busy || job.status === "done" ? `${job.percent || 0}%` : "—"}</span>
            </div>
            <div className={`progress-rail ${job.status}`}>
              <span style={{ width: `${job.status === "done" ? 100 : job.percent || 0}%` }} />
            </div>
            <div className="stepper">
              {STAGES.map((s, i) => {
                const done = stageIdx > i || job.status === "done";
                const active = stageIdx === i && busy;
                return (
                  <div key={s.id} className={`step ${done ? "done" : ""} ${active ? "active" : ""}`}>
                    <span className="step-dot">{done ? <CheckIcon size={10} /> : i + 1}</span>
                    <span>{s.label}</span>
                  </div>
                );
              })}
            </div>
            {(busy || job.status === "done") && (
              <div className="run-meta">
                <span>Elapsed {elapsed}s</span>
                <span>{result ? `${result.meta?.width}×${result.meta?.height}` : `${local?.resolution ?? 448}px`}</span>
                <span>{result ? `${result.meta?.frames} frames` : `${local?.frames ?? 16} frames`}</span>
              </div>
            )}
          </div>

          {result && (
            <div className="result-actions">
              <button
                className="primary-btn"
                type="button"
                onClick={async () => {
                  const res = await api.exportOutput(result.path);
                  if (res?.path) window.motion && api.reveal(res.path);
                }}
              >
                <DownloadIcon size={16} /> Export MP4
              </button>
              <button className="ghost-btn" type="button" onClick={() => api.reveal(result.path)}>
                <FolderIcon size={15} /> Show in folder
              </button>
              <button className="ghost-btn" type="button" onClick={() => onNavigate("library")}>
                Library
              </button>
            </div>
          )}
        </div>

        <div className="card side-info">
          <div className="side-info-row">
            <span>Engine</span>
            <strong>{activeEntry?.name || "MimicMotion 1.1"}</strong>
          </div>
          <div className="side-info-row">
            <span>Base model</span>
            <strong>{activeEntry?.precision || "SVD-XT 1.1 · fp16"}</strong>
          </div>
          <div className="side-info-row">
            <span>Output</span>
            <strong>H.264 MP4</strong>
          </div>
          <div className="side-info-row">
            <span>Privacy</span>
            <strong className="accent">100% offline</strong>
          </div>
        </div>
      </aside>
    </div>
  );
}
