import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import {
  Aperture,
  CpuIcon,
  CubeIcon,
  GridIcon,
  InfoIcon,
  SlidersIcon,
  SparkIcon,
  Wordmark,
} from "./icons";
import Create from "./pages/Create";
import Library from "./pages/Library";
import Models from "./pages/Models";
import Settings from "./pages/Settings";
import About from "./pages/About";

const NAV = [
  { id: "create", label: "Create", hint: "Motion transfer", icon: SparkIcon },
  { id: "library", label: "Library", hint: "Your renders", icon: GridIcon },
  { id: "models", label: "Models", hint: "Local weights", icon: CubeIcon },
  { id: "settings", label: "Settings", hint: "Engine & defaults", icon: SlidersIcon },
  { id: "about", label: "About", hint: "Product info", icon: InfoIcon },
];

const TITLES = {
  create: ["Motion transfer", "Animate a character with a reference performance"],
  library: ["Library", "Every render is stored locally on this machine"],
  models: ["Models", "Downloaded weights, licenses and storage"],
  settings: ["Settings", "Engine paths, hardware and generation defaults"],
  about: ["About", "Product, creator and open-source credits"],
};

export default function App() {
  const [route, setRoute] = useState(() => {
    const hash = (window.location.hash || "").replace(/^#\/?/, "");
    return NAV.some((item) => item.id === hash) ? hash : "create";
  });
  const [info, setInfo] = useState(null);
  const [probe, setProbe] = useState(null);
  const [settings, setSettings] = useState(null);
  const [outputs, setOutputs] = useState([]);
  const [toast, setToast] = useState(null);
  const [setup, setSetup] = useState(null);
  const [job, setJob] = useState({ status: "idle", percent: 0, stage: "boot", message: "", logs: [] });
  const [elapsed, setElapsed] = useState(0);
  const jobRef = useRef(job);
  jobRef.current = job;
  const toastTimer = useRef(null);

  const notify = useCallback((message, tone = "ok") => {
    setToast({ message, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const refreshOutputs = useCallback(async () => {
    try {
      const list = await api.outputs();
      setOutputs(list || []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [i, p, s] = await Promise.all([api.info(), api.probe(), api.settings()]);
      if (!mounted) return;
      setInfo(i);
      setProbe(p);
      setSettings(s);
      refreshOutputs();
      document.title = "MOTION STUDIO AI";
    })();
    return () => {
      mounted = false;
    };
  }, [refreshOutputs]);

  useEffect(() => {
    const off = api.onJobEvent(async (evt) => {
      if (!evt) return;
      if (evt.type === "stage") {
        setJob((j) => ({
          ...j,
          status: "running",
          stage: evt.stage || j.stage,
          percent: typeof evt.percent === "number" ? evt.percent : j.percent,
          message: evt.message || j.message,
        }));
      } else if (evt.type === "posePreview") {
        const url = await api.mediaUrl(evt.path);
        setJob((j) => ({ ...j, posePreview: url }));
      } else if (evt.type === "done") {
        const url = await api.mediaUrl(evt.output);
        const thumb = evt.thumb ? await api.mediaUrl(evt.thumb) : null;
        setJob((j) => ({
          ...j,
          status: "done",
          percent: 100,
          stage: "done",
          message: "Complete",
          result: { path: evt.output, url, thumb, meta: evt.meta },
          logs: [],
        }));
        refreshOutputs();
        notify("Render complete — MP4 saved");
      } else if (evt.type === "error") {
        setJob((j) => ({ ...j, status: "error", message: evt.message, detail: evt.detail, logs: [] }));
        notify("Generation failed", "error");
      } else if (evt.type === "cancelled") {
        setJob((j) => ({ ...j, status: "idle", percent: 0, stage: "boot", message: "" }));
        notify("Generation cancelled", "warn");
      } else if (evt.type === "log") {
        setJob((j) => ({ ...j, logs: [...(j.logs || []).slice(-60), evt.line] }));
      }
    });
    return () => off && off();
  }, [notify, refreshOutputs]);

  useEffect(() => {
    if (job.status !== "running") return undefined;
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [job.status]);

  const generate = useCallback(
    async (image, video, overrides) => {
      if (!settings) return;
      const config = { ...settings, ...(overrides || {}) };
      setElapsed(0);
      setJob({
        status: "running",
        percent: 0,
        stage: "boot",
        message: "Starting engine",
        posePreview: null,
        result: null,
        logs: [],
        startedAt: Date.now(),
      });
      try {
        await api.generate({
          model: config.model,
          image: image.path,
          video: video.path,
          resolution: config.resolution,
          frames: config.frames,
          steps: config.steps,
          guidance: config.guidance,
          seed: config.seed,
          fpsOut: config.fpsOut,
          decodeChunk: config.decodeChunk,
        });
      } catch (err) {
        setJob((j) => ({ ...j, status: "error", message: String(err && err.message ? err.message : err) }));
      }
    },
    [settings]
  );

  const cancel = useCallback(async () => {
    await api.cancel();
  }, []);

  const saveSettings = useCallback(
    async (patch) => {
      const next = await api.saveSettings(patch);
      setSettings(next);
      notify("Defaults saved");
    },
    [notify]
  );

  const selectModel = useCallback(
    async (id) => {
      try {
        const next = await api.saveSettings({ model: id });
        setSettings(next);
        const probed = await api.probe(true);
        setProbe(probed);
        const name = probed?.models?.list?.find((m) => m.id === id)?.name || "Model";
        notify(`${name} selected`);
      } catch (err) {
        notify(String(err && err.message ? err.message : err), "error");
      }
    },
    [notify]
  );

  const refreshProbe = useCallback(async () => {
    setProbe({ ...(probe || {}), pending: true });
    const next = await api.probe(true);
    setProbe(next);
    notify(next.ok ? "Engine verified" : "Engine needs attention", next.ok ? "ok" : "error");
  }, [probe, notify]);

  useEffect(() => {
    let off = null;
    (async () => {
      try {
        const status = await api.setupStatus();
        setSetup(status);
      } catch {
        /* ignore */
      }
      off = api.onSetupEvent((evt) => {
        if (!evt) return;
        if (evt.type === "log") {
          setSetup((s) => (s ? { ...s, logs: [...(s.logs || []).slice(-160), evt.line] } : s));
          return;
        }
        if (evt.type === "state") {
          setSetup((s) => ({
            ...(s || {}),
            running: evt.status === "running",
            state: { status: evt.status, percent: evt.percent, stage: evt.stage, message: evt.message },
          }));
          if (evt.status === "done") {
            api.probe(true).then((next) => setProbe(next));
            setSetup((s) => (s ? { ...s, pythonReady: true, modelsReady: true } : s));
            notify("Local engine ready");
          }
          if (evt.status === "error") notify("Setup failed", "error");
        }
      });
    })();
    return () => off && off();
  }, [notify]);

  const startSetup = useCallback(async () => {
    try {
      await api.startSetup();
    } catch (err) {
      notify(String(err && err.message ? err.message : err), "error");
    }
  }, [notify]);

  const cancelSetup = useCallback(async () => {
    try {
      await api.cancelSetup();
    } catch {
      /* ignore */
    }
  }, []);

  const title = TITLES[route] || TITLES.create;
  const engineOk = probe && probe.ok;
  const busy = job.status === "running";

  return (
    <div className="app">
      <div className="ambient" />
      <aside className="sidebar">
        <div className="sidebar-brand" onClick={() => setRoute("create")} role="button" tabIndex={0}>
          <Wordmark />
        </div>

        <nav className="nav">
          <span className="nav-section">Workspace</span>
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${route === item.id ? "active" : ""}`}
                onClick={() => setRoute(item.id)}
              >
                <span className="nav-icon">
                  <Icon size={18} />
                </span>
                <span className="nav-labels">
                  <span className="nav-label">{item.label}</span>
                  <span className="nav-hint">{item.hint}</span>
                </span>
                {item.id === "library" && outputs.length > 0 && (
                  <span className="nav-count">{outputs.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="engine-pill">
            <span className={`dot ${engineOk ? "ok" : probe ? "warn" : "idle"}`} />
            <div>
              <span className="engine-pill-title">{engineOk ? "Local engine ready" : probe ? "Engine attention" : "Checking engine"}</span>
              <span className="engine-pill-sub">
                {probe?.python?.gpu ? probe.python.gpu.replace("NVIDIA ", "") : "GPU detection"}
              </span>
            </div>
          </div>
          <div className="creator">
            <div className="creator-avatar">YC</div>
            <div className="creator-text">
              <span className="creator-name">Youssef Cheham</span>
              <span className="creator-role">Creator</span>
            </div>
            <Aperture size={18} id="foot" />
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="eyebrow">MOTION STUDIO AI</span>
            <div className="title-row">
              <h1>{title[0]}</h1>
              <span className="title-sub">{title[1]}</span>
            </div>
          </div>
          <div className="topbar-actions">
            <button className="chip chip-muted" onClick={() => setRoute("models")} title="Active model">
              <span className="chip-dot" />
              {probe?.models?.activeName || "MimicMotion 1.1"}
            </button>
            <div className="chip chip-muted" title="Hardware">
              <CpuIcon size={14} />
              {info?.hardware?.gpu
                ? info.hardware.gpu.replace("NVIDIA GeForce ", "").replace("NVIDIA ", "")
                : "GPU"}
              {info?.hardware?.vramGB ? ` · ${Math.round(info.hardware.vramGB)} GB` : ""}
            </div>
          </div>
        </header>

        <div className={`page ${route}`} key={route}>
          {route === "create" && (
            <Create
              info={info}
              probe={probe}
              settings={settings}
              job={job}
              elapsed={elapsed}
              busy={busy}
              onGenerate={generate}
              onCancel={cancel}
              onNavigate={setRoute}
              notify={notify}
              setup={setup}
              onStartSetup={startSetup}
              models={probe?.models?.list || []}
              activeModel={probe?.models?.active || settings?.model}
              onSelectModel={selectModel}
            />
          )}
          {route === "library" && (
            <Library outputs={outputs} refresh={refreshOutputs} notify={notify} />
          )}
          {route === "models" && (
            <Models
              probe={probe}
              info={info}
              refreshProbe={refreshProbe}
              notify={notify}
              setup={setup}
              onStartSetup={startSetup}
              onCancelSetup={cancelSetup}
              models={probe?.models?.list || []}
              activeModel={probe?.models?.active || settings?.model}
              onSelectModel={selectModel}
            />
          )}
          {route === "settings" && (
            <Settings info={info} probe={probe} settings={settings} onSave={saveSettings} refreshProbe={refreshProbe} notify={notify} />
          )}
          {route === "about" && <About info={info} probe={probe} />}
        </div>
      </main>

      {toast && (
        <div className={`toast ${toast.tone}`}>
          <span className="toast-dot" />
          {toast.message}
        </div>
      )}
    </div>
  );
}
