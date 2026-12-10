"use strict";

const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const crypto = require("node:crypto");
const { spawn, spawnSync, execFileSync } = require("node:child_process");

const APP_NAME = "MOTION STUDIO AI";
const AUTHOR = "Youssef Cheham";
const DEV_ROOT = path.resolve(__dirname, "..", "MotionStudioAI");
const APP_ICON = app.isPackaged
  ? path.join(process.resourcesPath, "icon.ico")
  : path.join(__dirname, "..", "build", "icon.ico");

app.setName(APP_NAME);
nativeTheme.themeSource = "dark";

/* ------------------------------------------------------------------ */
/* Runtime root                                                        */
/* ------------------------------------------------------------------ */

function userConfigFile() {
  return path.join(app.getPath("userData"), "runtime.json");
}

function resolveRoot() {
  const arg = process.argv.find((a) => a.startsWith("--root="));
  if (arg) return path.resolve(arg.slice("--root=".length));
  if (process.env.MOTIONSTUDIO_ROOT) return path.resolve(process.env.MOTIONSTUDIO_ROOT);
  try {
    const cfg = JSON.parse(fs.readFileSync(userConfigFile(), "utf8"));
    if (cfg.root && fs.existsSync(cfg.root)) return cfg.root;
  } catch {
    /* no config yet */
  }
  if (!app.isPackaged && fs.existsSync(path.join(DEV_ROOT, "models"))) return DEV_ROOT;
  return path.join(process.env.LOCALAPPDATA || app.getPath("appData"), "MotionStudioAI");
}

let ROOT = resolveRoot();
const PATHS = {};

function refreshPaths() {
  PATHS.models = path.join(ROOT, "models");
  PATHS.outputs = path.join(ROOT, "outputs");
  PATHS.cache = path.join(ROOT, "cache");
  PATHS.logs = path.join(ROOT, "logs");
  PATHS.runtime = path.join(ROOT, "runtime");
  PATHS.python = path.join(PATHS.runtime, "venv", "Scripts", "python.exe");
  PATHS.mimic = path.join(PATHS.models, "alternative_models", "mimicmotion");
  PATHS.baseSvd = path.join(PATHS.mimic, "base_svd");
  PATHS.ckpt = path.join(PATHS.mimic, "checkpoints", "MimicMotion_1-1.pth");
  PATHS.dwdet = path.join(PATHS.mimic, "dwpose", "yolox_l.onnx");
  PATHS.dwpose = path.join(PATHS.mimic, "dwpose", "dw-ll_ucoco_384.onnx");
  PATHS.scail2 = path.join(PATHS.models, "alternative_models", "scail2");
}

function ensureDirs() {
  for (const dir of [
    PATHS.models,
    path.join(PATHS.models, "wan_animate", "checkpoints"),
    path.join(PATHS.models, "wan_animate", "configs"),
    path.join(PATHS.models, "wan_animate", "vae"),
    path.join(PATHS.models, "wan_animate", "text_encoders"),
    path.join(PATHS.models, "alternative_models"),
    path.join(PATHS.models, "alternative_models", "scail2", "unet"),
    path.join(PATHS.models, "alternative_models", "scail2", "text_encoders"),
    path.join(PATHS.models, "alternative_models", "scail2", "clip_vision"),
    path.join(PATHS.models, "alternative_models", "scail2", "vae"),
    path.join(PATHS.models, "alternative_models", "scail2", "sam"),
    path.join(PATHS.models, "alternative_models", "scail2", "loras"),
    PATHS.outputs,
    PATHS.cache,
    PATHS.logs,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function persistRoot() {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    fs.writeFileSync(userConfigFile(), JSON.stringify({ root: ROOT }, null, 2));
  } catch {
    /* non-fatal */
  }
}

refreshPaths();
ensureDirs();
persistRoot();

/* ------------------------------------------------------------------ */
/* Local media server (Range-capable, for <video> previews)            */
/* ------------------------------------------------------------------ */

const MEDIA_TOKEN = crypto.randomBytes(16).toString("hex");
const extraAllowed = new Set();
let mediaPort = 0;

const MIME = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mkv": "video/x-matroska",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

function isAllowed(p) {
  const resolved = path.resolve(p);
  if (resolved.startsWith(path.resolve(ROOT) + path.sep)) return true;
  return extraAllowed.has(resolved);
}

function serveMedia(req, res) {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname !== "/f") throw new Error("not found");
    if (url.searchParams.get("t") !== MEDIA_TOKEN) throw new Error("denied");
    const file = Buffer.from(url.searchParams.get("p") || "", "base64url").toString("utf8");
    if (!file || !isAllowed(file)) throw new Error("denied");
    const stat = fs.statSync(file);
    if (!stat.isFile()) throw new Error("not a file");
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
      if (Number.isNaN(start)) start = 0;
      if (Number.isNaN(end) || end >= stat.size) end = stat.size - 1;
      if (start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        return res.end();
      }
      res.writeHead(206, {
        "Content-Type": type,
        "Content-Length": end - start + 1,
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
      });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
    });
    fs.createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

function mediaUrl(file) {
  if (!file) return "";
  const resolved = path.resolve(file);
  extraAllowed.add(resolved);
  const p = Buffer.from(resolved, "utf8").toString("base64url");
  return `http://127.0.0.1:${mediaPort}/f?t=${MEDIA_TOKEN}&p=${p}`;
}

/* ------------------------------------------------------------------ */
/* Hardware                                                            */
/* ------------------------------------------------------------------ */

function detectHardware() {
  const info = {
    platform: `${require("node:os").type()} ${require("node:os").release()}`,
    ramGB: +(require("node:os").totalmem() / 1024 ** 3).toFixed(1),
    cpu: require("node:os").cpus()[0]?.model?.trim() || "Unknown CPU",
    cores: require("node:os").cpus().length,
    gpu: null,
    vramGB: null,
    diskFreeGB: null,
    ffmpeg: false,
  };
  try {
    const out = execFileSync(
      "nvidia-smi",
      ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
      { encoding: "utf8", timeout: 5000, windowsHide: true }
    ).trim();
    const [name, mem] = out.split(",").map((s) => s.trim());
    info.gpu = name;
    info.vramGB = +(parseInt(mem, 10) / 1024).toFixed(1);
  } catch {
    /* no nvidia gpu */
  }
  try {
    const stat = fs.statfsSync(ROOT);
    info.diskFreeGB = +((stat.bsize * stat.bavail) / 1024 ** 3).toFixed(1);
  } catch {
    try {
      const out = execFileSync(
        "powershell",
        ["-NoProfile", "-Command", "(Get-PSDrive ([IO.Path]::GetPathRoot($env:MOTIONSTUDIO_ROOT))).Free"],
        { encoding: "utf8", timeout: 5000, windowsHide: true, env: { ...process.env, MOTIONSTUDIO_ROOT: ROOT } }
      ).trim();
      if (/^\d+$/.test(out)) info.diskFreeGB = +(parseInt(out, 10) / 1024 ** 3).toFixed(1);
    } catch {
      /* ignore */
    }
  }
  try {
    spawnSync("ffmpeg", ["-version"], { timeout: 4000, windowsHide: true, stdio: "ignore" });
    info.ffmpeg = spawnSync("ffmpeg", ["-version"], { timeout: 4000, windowsHide: true }).status === 0;
  } catch {
    info.ffmpeg = false;
  }
  return info;
}

function fileInfo(p) {
  try {
    const st = fs.statSync(p);
    return { path: p, exists: true, bytes: st.size };
  } catch {
    return { path: p, exists: false, bytes: 0 };
  }
}

function readManifest(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  } catch {
    return null;
  }
}

/**
 * Every engine the application knows about. Each entry carries its own weight
 * tree and component list, so the Models page and the Create switcher are
 * driven by one registry instead of hard-coded MimicMotion paths.
 */
function modelCatalog() {
  const active = readSettings().model || "mimicmotion";
  const mimicComponents = {
    svd: {
      label: "SVD VAE (fp16)",
      role: "Temporal decoder for latent → pixels",
      ...fileInfo(path.join(PATHS.baseSvd, "vae", "diffusion_pytorch_model.fp16.safetensors")),
    },
    imageEncoder: {
      label: "CLIP ViT-H image encoder",
      role: "Conditions the character identity",
      ...fileInfo(path.join(PATHS.baseSvd, "image_encoder", "model.fp16.safetensors")),
    },
    checkpoint: {
      label: "MimicMotion 1.1 weights",
      role: "Pose-net + animation UNet",
      ...fileInfo(PATHS.ckpt),
    },
    dwdet: {
      label: "DWPose detector",
      role: "YOLOX-L body detection (ONNX)",
      ...fileInfo(PATHS.dwdet),
    },
    dwpose: {
      label: "DWPose whole-body",
      role: "133-keypoint pose estimation (ONNX)",
      ...fileInfo(PATHS.dwpose),
    },
  };
  const scail2Components = {
    unet: {
      label: "SCAIL-2 DiT (GGUF Q3_K_M)",
      role: "14B Wan 2.1 backbone · quantized",
      ...fileInfo(path.join(PATHS.scail2, "unet", "SCAIL-2-Q3_K_M.gguf")),
    },
    textEncoder: {
      label: "UMT5-XXL text encoder (GGUF Q4_K_M)",
      role: "Prompt conditioning",
      ...fileInfo(path.join(PATHS.scail2, "text_encoders", "umt5-xxl-encoder-Q4_K_M.gguf")),
    },
    clipVision: {
      label: "CLIP ViT-H vision tower",
      role: "Reference-image conditioning",
      ...fileInfo(path.join(PATHS.scail2, "clip_vision", "clip_vision_h.safetensors")),
    },
    vae: {
      label: "Wan 2.1 VAE",
      role: "Latent ↔ pixel video conversion",
      ...fileInfo(path.join(PATHS.scail2, "vae", "wan_2.1_vae.safetensors")),
    },
    sam: {
      label: "SAM 3.1 multiplex",
      role: "Subject mask tracking",
      ...fileInfo(path.join(PATHS.scail2, "sam", "sam3.1_multiplex_fp16.safetensors")),
    },
    lora: {
      label: "LightX2V distill LoRA",
      role: "Few-step sampling",
      ...fileInfo(path.join(PATHS.scail2, "loras", "Wan21_I2V_14B_lightx2v_cfg_step_distill_lora_rank64.safetensors")),
    },
  };

  const entries = [
    {
      id: "mimicmotion",
      name: "MimicMotion 1.1",
      vendor: "Tencent",
      license: "Apache-2.0",
      precision: "fp16 · SVD-XT 1.1",
      engineLabel: "MimicMotion 1.1 (SVD-XT 1.1)",
      description: "Confidence-aware pose guidance · SVD-XT backbone · ICML 2025",
      task: "Pose-guided motion transfer",
      root: PATHS.mimic,
      manifest: readManifest(PATHS.mimic),
      components: mimicComponents,
      runnable: true,
      downloadGB: 5.3,
      links: [
        { label: "GitHub", url: "https://github.com/Tencent/MimicMotion" },
        { label: "Weights", url: "https://huggingface.co/tencent/MimicMotion" },
      ],
    },
    {
      id: "scail2",
      name: "SCAIL-2 14B",
      vendor: "ZAI",
      license: "MIT",
      precision: "quantized · Wan 2.1 backbone",
      engineLabel: "SCAIL-2 14B (Wan 2.1)",
      description: "End-to-end character animation, replacement and multi-reference driving",
      task: "In-context character animation",
      root: PATHS.scail2,
      manifest: readManifest(PATHS.scail2),
      components: scail2Components,
      runnable: false,
      downloadGB: 15.8,
      reason:
        "The official checkpoint set is 82 GB and targets bf16/fp8 GPUs. A quantized build fits the disk, but this GTX 1080 Ti has 11 GB VRAM and 16 GB RAM, and the local engine does not stream quantized weights yet.",
      links: [
        { label: "Official project", url: "https://github.com/zai-org/SCAIL-2" },
        { label: "Weights & license", url: "https://huggingface.co/zai-org/SCAIL-2" },
      ],
    },
    {
      id: "wan_animate",
      name: "Wan 2.2 Animate-14B",
      vendor: "Wan-AI",
      license: "Apache-2.0",
      precision: "bf16 / fp8",
      engineLabel: "Wan 2.2 Animate-14B",
      description: "Unified character animation model released by Wan-AI",
      task: "Character animation and replacement",
      root: path.join(PATHS.models, "wan_animate"),
      manifest: null,
      components: {},
      runnable: false,
      reason:
        "Official single-GPU inference targets ~80 GB VRAM and a ~70 GB checkpoint set. This machine has 11 GB VRAM, 16 GB RAM and limited free disk.",
      links: [
        { label: "Official project", url: "https://humaneigc.github.io/wan-animate/" },
        { label: "Weights & license", url: "https://huggingface.co/Wan-AI/Wan2.2-Animate-14B" },
      ],
    },
  ];

  for (const entry of entries) {
    const components = Object.values(entry.components);
    entry.active = entry.id === active;
    entry.installed = components.length > 0 && components.every((c) => c.exists);
    entry.bytes = components.reduce((sum, c) => sum + (c.bytes || 0), 0);
  }
  return entries;
}

function modelStatus() {
  const list = modelCatalog();
  const activeEntry = list.find((m) => m.active) || list[0];
  return {
    active: activeEntry.id,
    activeName: activeEntry.name,
    root: PATHS.models,
    list,
  };
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

const settingsFile = () => path.join(app.getPath("userData"), "settings.json");
const defaultSettings = {
  model: "mimicmotion",
  resolutions: [384, 448, 512, 576],
  resolution: 448,
  frames: 16,
  steps: 20,
  guidance: 2,
  seed: 42,
  fpsOut: 12,
  decodeChunk: 4,
  theme: "graphite",
};

function readSettings() {
  try {
    return { ...defaultSettings, ...JSON.parse(fs.readFileSync(settingsFile(), "utf8")) };
  } catch {
    return { ...defaultSettings };
  }
}

function writeSettings(patch) {
  const next = { ...readSettings(), ...patch };
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(next, null, 2));
  return next;
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

class Engine {
  constructor() {
    this.job = null;
    this.probeCache = null;
    this.probeAt = 0;
  }

  runnerPath() {
    return app.isPackaged
      ? path.join(process.resourcesPath, "engine", "runner.py")
      : path.join(__dirname, "..", "backend", "engine", "runner.py");
  }

  pythonPath() {
    if (fs.existsSync(PATHS.python)) return PATHS.python;
    return "python";
  }

  probe(force = false) {
    if (!force && this.probeCache && Date.now() - this.probeAt < 45000) {
      return Promise.resolve(this.probeCache);
    }
    const code = [
      "import json,platform",
      "r={'python':platform.python_version()}",
      "try:",
      "  import torch",
      "  r['torch']=torch.__version__",
      "  r['cuda']=bool(torch.cuda.is_available())",
      "  r['gpu']=torch.cuda.get_device_name(0) if r['cuda'] else None",
      "  r['vramGB']=round(torch.cuda.get_device_properties(0).total_memory/1e9,1) if r['cuda'] else None",
      "  r['capability']='.'.join(map(str,torch.cuda.get_device_capability(0))) if r['cuda'] else None",
      "except Exception as e:",
      "  r['torch_error']=str(e)",
      "print(json.dumps(r))",
    ].join("\n");
    return new Promise((resolve) => {
      const started = Date.now();
      const child = spawn(this.pythonPath(), ["-c", code], {
        cwd: ROOT,
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      });
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      child.on("close", (codeExit) => {
        let py = null;
        try {
          py = JSON.parse(out.trim().split(/\r?\n/).pop());
        } catch {
          py = null;
        }
        const models = modelStatus();
        const activeEntry = models.list.find((m) => m.id === models.active) || models.list[0];
        const allModels = Object.values(activeEntry.components).every((c) => c.exists);
        const result = {
          ok: !!py && !!py.torch && !!py.cuda && allModels,
          python: py,
          models,
          runner: fs.existsSync(this.runnerPath()),
          pythonExe: this.pythonPath(),
          runnerPath: this.runnerPath(),
          ms: Date.now() - started,
          error: py ? py.torch_error || null : err.slice(-400) || "Python runtime not found",
        };
        this.probeCache = result;
        this.probeAt = Date.now();
        resolve(result);
      });
      child.on("error", (e) => {
        const result = { ok: false, python: null, models: modelStatus(), error: String(e), ms: Date.now() - started };
        this.probeCache = result;
        this.probeAt = Date.now();
        resolve(result);
      });
    });
  }

  start(job, win) {
    if (this.job) throw new Error("A generation is already running.");
    const catalog = modelCatalog();
    const modelId = job.model || readSettings().model || "mimicmotion";
    const entry = catalog.find((m) => m.id === modelId);
    if (!entry) throw new Error(`Unknown model: ${modelId}`);
    if (!entry.runnable) {
      throw new Error(`${entry.name} cannot run on this machine yet. ${entry.reason || ""}`.trim());
    }
    if (!entry.installed) {
      throw new Error(`${entry.name} is not installed. Open Models to download its weights.`);
    }
    const id = job.id || `job_${Date.now().toString(36)}${crypto.randomBytes(3).toString("hex")}`;
    const spec = {
      ...job,
      id,
      model: entry.id,
      engineLabel: entry.engineLabel,
      cacheDir: PATHS.cache,
      outputDir: PATHS.outputs,
      models: {
        base: PATHS.baseSvd,
        ckpt: PATHS.ckpt,
        dwdet: PATHS.dwdet,
        dwpose_pose: PATHS.dwpose,
      },
    };
    const jobFile = path.join(PATHS.cache, `job-${id}.json`);
    fs.writeFileSync(jobFile, JSON.stringify(spec, null, 2));
    const logFile = path.join(PATHS.logs, "engine.log");
    const logStream = fs.createWriteStream(logFile, { flags: "a" });
    logStream.write(`\n=== ${new Date().toISOString()} ${id} ===\n`);

    const child = spawn(this.pythonPath(), [this.runnerPath(), "--job", jobFile], {
      cwd: ROOT,
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUNBUFFERED: "1" },
    });
    this.job = { id, child, started: Date.now(), state: "running" };

    const send = (payload) => {
      if (win && !win.isDestroyed()) win.webContents.send("job:event", { jobId: id, ...payload });
    };
    let buf = "";
    let gotError = false;
    child.stdout.on("data", (d) => {
      buf += d.toString("utf8");
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        try {
          const evt = JSON.parse(line);
          if (evt.type === "error") gotError = true;
          send(evt);
        } catch {
          logStream.write(`[stdout] ${line}\n`);
        }
      }
    });
    child.stderr.on("data", (d) => {
      const text = d.toString("utf8");
      logStream.write(text);
      const last = text.trim().split(/\r?\n/).pop();
      if (last) send({ type: "log", line: last.slice(0, 500) });
    });
    child.on("close", (codeExit) => {
      logStream.end();
      const wasCancelled = this.job?.state === "cancelled";
      this.job = null;
      if (wasCancelled) {
        send({ type: "cancelled" });
      } else if (codeExit !== 0 && !gotError) {
        send({
          type: "error",
          message: `The engine exited with code ${codeExit}. See logs for details.`,
          detail: logFile,
        });
      }
    });
    return { id };
  }

  cancel() {
    if (!this.job) return { ok: false };
    this.job.state = "cancelled";
    try {
      spawnSync("taskkill", ["/pid", String(this.job.child.pid), "/T", "/F"], {
        windowsHide: true,
        timeout: 10000,
      });
    } catch {
      try {
        this.job.child.kill();
      } catch {
        /* ignore */
      }
    }
    return { ok: true };
  }
}

const engine = new Engine();

/* ------------------------------------------------------------------ */
/* First-run setup (Python runtime + model weights)                    */
/* ------------------------------------------------------------------ */

function scriptsDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "scripts")
    : path.join(__dirname, "..", "backend", "scripts");
}

function sendSetup(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("setup:event", payload);
}

function runStreamed(cmd, args, { env, onLine, cwd, onSpawn } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: cwd || ROOT,
      windowsHide: true,
      env: { ...process.env, ...(env || {}) },
    });
    if (onSpawn) onSpawn(child);
    const feed = (stream) => {
      if (!stream) return;
      let buf = "";
      stream.setEncoding("utf8");
      stream.on("data", (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line) onLine && onLine(line);
        }
      });
      stream.on("end", () => {
        if (buf.trim()) onLine && onLine(buf.trim());
      });
    };
    feed(child.stdout);
    feed(child.stderr);
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(cmd)} exited with code ${code}`))));
  });
}

class Setup {
  constructor() {
    this.proc = null;
    this.killed = false;
    this.logs = [];
    this.state = { status: "idle", percent: 0, stage: "", message: "" };
  }

  uvPath() {
    const local = path.join(PATHS.runtime, "tools", "uv", "uv.exe");
    if (fs.existsSync(local)) return local;
    const userUv = path.join(process.env.USERPROFILE || "", ".local", "bin", "uv.exe");
    if (fs.existsSync(userUv)) return userUv;
    return null;
  }

  diskspaceGB() {
    try {
      const stat = fs.statfsSync(ROOT);
      return +((stat.bsize * stat.bavail) / 1024 ** 3).toFixed(1);
    } catch {
      return null;
    }
  }

  status() {
    const svd = path.join(PATHS.baseSvd, "vae", "diffusion_pytorch_model.fp16.safetensors");
    const enc = path.join(PATHS.baseSvd, "image_encoder", "model.fp16.safetensors");
    const weights = [PATHS.ckpt, PATHS.dwdet, PATHS.dwpose, svd, enc];
    return {
      root: ROOT,
      pythonReady: fs.existsSync(PATHS.python),
      modelsReady: weights.every((f) => fs.existsSync(f)),
      uv: this.uvPath(),
      diskFreeGB: this.diskspaceGB(),
      downloadGB: 8.2,
      running: !!this.proc,
      state: this.state,
      logs: this.logs.slice(-60),
    };
  }

  emit(patch) {
    this.state = { ...this.state, ...patch };
    sendSetup({ type: "state", ...this.state });
  }

  log(line) {
    this.logs.push(line);
    if (this.logs.length > 600) this.logs.shift();
    sendSetup({ type: "log", line });
  }

  run(cmd, args, opts = {}) {
    return runStreamed(cmd, args, {
      ...opts,
      onSpawn: (child) => {
        this.proc = child;
      },
    }).finally(() => {
      this.proc = null;
    });
  }

  async downloadUv() {
    const dir = path.join(PATHS.runtime, "tools", "uv");
    const zip = path.join(PATHS.runtime, "tools", "uv.zip");
    fs.mkdirSync(dir, { recursive: true });
    this.emit({ stage: "uv", percent: 3, message: "Fetching uv installer" });
    await this.run(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip' -OutFile '${zip}'`,
      ],
      { onLine: (l) => this.log(l) }
    );
    this.emit({ stage: "uv", percent: 5, message: "Unpacking uv" });
    await this.run(
      "powershell",
      ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dir}' -Force`],
      { onLine: (l) => this.log(l) }
    );
    try {
      await fsp.rm(zip, { force: true });
    } catch {
      /* ignore */
    }
    if (!fs.existsSync(path.join(dir, "uv.exe"))) throw new Error("uv could not be installed.");
  }

  start() {
    if (this.proc || this.state.status === "running") throw new Error("Setup is already running.");
    if (engine.job) throw new Error("Wait for the current render to finish before running setup.");
    const free = this.diskspaceGB();
    if (free != null && free < 9.5) {
      throw new Error(`Not enough free disk space in ${ROOT}: ${free} GB available, about 9.5 GB required.`);
    }

    this.logs = [];
    this.killed = false;
    this.emit({ status: "running", stage: "preflight", percent: 1, message: "Checking prerequisites" });

    (async () => {
      const scripts = scriptsDir();
      const env = { MOTIONSTUDIO_ROOT: ROOT, HF_HUB_ENABLE_HF_TRANSFER: "1", PYTHONIOENCODING: "utf-8" };
      const watchdog = { onLine: (l) => this.log(l) };
      try {
        ensureDirs();
        if (!this.uvPath()) await this.downloadUv();
        const uv = this.uvPath();

        if (!fs.existsSync(PATHS.python)) {
          this.emit({ stage: "python", percent: 7, message: "Creating Python 3.11 environment" });
          await this.run(uv, ["venv", "--python", "3.11", path.join(PATHS.runtime, "venv")], watchdog);
        }
        if (this.killed) throw new Error("Setup cancelled.");

        this.emit({ stage: "torch", percent: 12, message: "Installing CUDA PyTorch (about 2.5 GB)" });
        await this.run(
          uv,
          [
            "pip",
            "install",
            "--python",
            PATHS.python,
            "torch==2.4.1",
            "torchvision==0.19.1",
            "--index-url",
            "https://download.pytorch.org/whl/cu121",
          ],
          watchdog
        );
        if (this.killed) throw new Error("Setup cancelled.");

        this.emit({ stage: "deps", percent: 40, message: "Installing engine libraries" });
        await this.run(uv, ["pip", "install", "--python", PATHS.python, "-r", path.join(scripts, "requirements.txt")], watchdog);
        if (this.killed) throw new Error("Setup cancelled.");

        const weights = [
          PATHS.ckpt,
          PATHS.dwdet,
          PATHS.dwpose,
          path.join(PATHS.baseSvd, "vae", "diffusion_pytorch_model.fp16.safetensors"),
          path.join(PATHS.baseSvd, "image_encoder", "model.fp16.safetensors"),
        ];
        if (!weights.every((f) => fs.existsSync(f))) {
          this.emit({ stage: "models", percent: 58, message: "Downloading model weights (about 5.3 GB)" });
          let files = 0;
          await this.run(PATHS.python, [path.join(scripts, "download_models.py")], {
            env,
            onLine: (line) => {
              this.log(line);
              if (line.startsWith("[download]")) {
                files += 1;
                this.emit({
                  stage: "models",
                  percent: Math.min(92, 58 + Math.round((files / 13) * 34)),
                  message: `Downloading weights ${Math.min(files, 13)}/13`,
                });
              }
            },
          });
        }

        this.emit({ stage: "verify", percent: 94, message: "Verifying SHA-256 checksums" });
        await this.run(PATHS.python, [path.join(scripts, "verify_models.py")], { env, onLine: (l) => this.log(l) });

        this.emit({ stage: "probe", percent: 98, message: "Testing the local engine" });
        const probe = await engine.probe(true);
        if (!probe.ok) throw new Error(probe.error || "Engine probe failed after setup.");

        this.emit({ status: "done", percent: 100, stage: "done", message: "Local engine ready" });
      } catch (err) {
        const message = String(err && err.message ? err.message : err);
        this.log(`[error] ${message}`);
        this.emit({ status: this.killed ? "idle" : "error", stage: this.killed ? "" : "error", message });
      }
    })();

    return { ok: true };
  }

  cancel() {
    this.killed = true;
    if (this.proc) {
      try {
        spawnSync("taskkill", ["/pid", String(this.proc.pid), "/T", "/F"], { windowsHide: true, timeout: 10000 });
      } catch {
        /* ignore */
      }
    }
    this.emit({ status: "idle", percent: 0, stage: "", message: "Setup cancelled" });
    return { ok: true };
  }
}

const setup = new Setup();


/* ------------------------------------------------------------------ */
/* Outputs                                                             */
/* ------------------------------------------------------------------ */

async function listOutputs() {
  let entries = [];
  try {
    entries = await fsp.readdir(PATHS.outputs);
  } catch {
    return [];
  }
  const items = [];
  for (const name of entries) {
    if (!name.toLowerCase().endsWith(".mp4")) continue;
    const file = path.join(PATHS.outputs, name);
    const stem = name.slice(0, -4);
    let meta = null;
    try {
      meta = JSON.parse(await fsp.readFile(path.join(PATHS.outputs, `${stem}.json`), "utf8"));
    } catch {
      meta = { file: name, title: stem, frames: null, fps: null, createdAt: null };
    }
    let thumb = null;
    const thumbFile = path.join(PATHS.outputs, `${stem}.thumb.jpg`);
    if (fs.existsSync(thumbFile)) thumb = thumbFile;
    try {
      const st = await fsp.stat(file);
      items.push({
        ...meta,
        file,
        size: st.size,
        mtime: st.mtimeMs,
        url: mediaUrl(file),
        thumb: thumb ? mediaUrl(thumb) : null,
      });
    } catch {
      /* skip unreadable */
    }
  }
  items.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "") || b.mtime - a.mtime);
  return items;
}

/* ------------------------------------------------------------------ */
/* Windows                                                             */
/* ------------------------------------------------------------------ */

let mainWindow = null;
let splash = null;
let splashShownAt = 0;
let selfTest = process.argv.includes("--self-test");

function createSplash() {
  splashShownAt = Date.now();
  splash = new BrowserWindow({
    width: 480,
    height: 300,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    center: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  splash.loadFile(path.join(__dirname, "splash.html"));
  splash.once("ready-to-show", () => splash && splash.show());
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    backgroundColor: "#07090C",
    title: APP_NAME,
    icon: fs.existsSync(APP_ICON) ? APP_ICON : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  mainWindow.removeMenu();
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const routeArg = process.argv.find((a) => a.startsWith("--route="));
  const initialRoute = routeArg ? routeArg.slice("--route=".length) : null;
  if (devUrl) mainWindow.loadURL(initialRoute ? `${devUrl}#${initialRoute}` : devUrl);
  else
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"), initialRoute ? { hash: initialRoute } : undefined);

  if (process.argv.includes("--diag")) {
    const logs = [];
    mainWindow.webContents.on("console-message", (_e, level, message) => {
      logs.push(`[${level}] ${message}`);
    });
    mainWindow.webContents.on("did-fail-load", (_e, code, desc, url) => {
      logs.push(`[fail-load] ${code} ${desc} ${url}`);
    });
    mainWindow.webContents.once("did-finish-load", () => {
      setTimeout(async () => {
        try {
          const info = await mainWindow.webContents.executeJavaScript(
            `(() => ({
               title: document.title,
               url: location.href,
               hasApi: typeof window.motion === "object",
               bodyText: (document.body.innerText || "").slice(0, 600),
               htmlLength: document.body.innerHTML.length,
               rootChildren: document.getElementById("root")?.children.length ?? -1
             }))()`
          );
          console.log("[diag]", JSON.stringify({ ...info, logs }, null, 2));
        } catch (err) {
          console.error("[diag] failed", err, logs);
        }
        app.exit(0);
      }, 2500);
    });
  }

  const shotArg = process.argv.find((a) => a.startsWith("--screenshot="));
  if (shotArg) {
    const target = path.resolve(shotArg.slice("--screenshot=".length));
    const delayArg = process.argv.find((a) => a.startsWith("--shot-delay="));
    const delay = delayArg ? parseInt(delayArg.split("=")[1], 10) || 7000 : 7000;
    mainWindow.webContents.once("did-finish-load", () => {
      setTimeout(async () => {
        try {
          const image = await mainWindow.webContents.capturePage();
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, image.toPNG());
          console.log(`[shot] ${target} ${image.getSize().width}x${image.getSize().height}`);
        } catch (err) {
          console.error("[shot]", err);
        }
        app.exit(0);
      }, delay);
    });
  }

  mainWindow.once("ready-to-show", () => {
    const wait = Math.max(0, 1500 - (Date.now() - splashShownAt));
    setTimeout(() => {
      if (splash && !splash.isDestroyed()) splash.close();
      splash = null;
      if (!selfTest) mainWindow.show();
      mainWindow.focus();
    }, wait);
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    engine.cancel();
  });
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle("app:info", async () => ({
    name: APP_NAME,
    author: AUTHOR,
    version: app.getVersion(),
    packaged: app.isPackaged,
    root: ROOT,
    paths: PATHS,
    hardware: detectHardware(),
    settings: readSettings(),
    mediaToken: MEDIA_TOKEN,
  }));

  ipcMain.handle("engine:probe", async (_e, force) => engine.probe(!!force));

  ipcMain.handle("engine:generate", async (_e, job) => {
    if (!job || !job.image || !job.video) throw new Error("Character image and motion video are required.");
    for (const f of [job.image, job.video]) {
      if (!fs.existsSync(f)) throw new Error(`Input file not found: ${f}`);
    }
    const settings = readSettings();
    return engine.start(
      {
        model: job.model,
        image: job.image,
        video: job.video,
        title: job.title || "",
        resolution: job.resolution ?? settings.resolution,
        frames: job.frames ?? settings.frames,
        steps: job.steps ?? settings.steps,
        guidance: job.guidance ?? settings.guidance,
        seed: job.seed ?? settings.seed,
        fpsOut: job.fpsOut ?? settings.fpsOut,
        decodeChunk: job.decodeChunk ?? settings.decodeChunk,
        vaeDecode: job.vaeDecode || "auto",
      },
      mainWindow
    );
  });

  ipcMain.handle("engine:cancel", async () => engine.cancel());

  ipcMain.handle("media:url", async (_e, file) => mediaUrl(file));

  ipcMain.handle("dialog:pick", async (_e, kind) => {
    const filters =
      kind === "image"
        ? [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp"] }]
        : [{ name: "Video", extensions: ["mp4", "mov", "mkv", "webm", "avi"] }];
    const res = await dialog.showOpenDialog(mainWindow, {
      title: kind === "image" ? "Select character image" : "Select reference motion video",
      properties: ["openFile"],
      filters,
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const file = res.filePaths[0];
    return { path: file, name: path.basename(file), url: mediaUrl(file) };
  });

  ipcMain.handle("outputs:list", async () => listOutputs());

  ipcMain.handle("outputs:delete", async (_e, file) => {
    const resolved = path.resolve(file);
    if (!resolved.startsWith(path.resolve(PATHS.outputs) + path.sep)) throw new Error("Invalid path");
    await fsp.rm(resolved, { force: true });
    const stem = resolved.replace(/\.mp4$/i, "");
    await fsp.rm(`${stem}.json`, { force: true });
    await fsp.rm(`${stem}.thumb.jpg`, { force: true });
    return { ok: true };
  });

  ipcMain.handle("outputs:export", async (_e, file) => {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: "Export video",
      defaultPath: path.join(app.getPath("videos"), path.basename(file)),
      filters: [{ name: "MP4 video", extensions: ["mp4"] }],
    });
    if (res.canceled || !res.filePath) return null;
    await fsp.copyFile(file, res.filePath);
    return { path: res.filePath };
  });

  ipcMain.handle("shell:show", async (_e, file) => {
    shell.showItemInFolder(path.resolve(file));
    return { ok: true };
  });

  ipcMain.handle("shell:open", async (_e, target) => {
    if (/^https:\/\//.test(target)) {
      await shell.openExternal(target);
      return { ok: true };
    }
    const resolved = path.resolve(target);
    if (!isAllowed(resolved) && resolved !== path.resolve(ROOT)) return { ok: false };
    await shell.openPath(resolved);
    return { ok: true };
  });

  ipcMain.handle("settings:get", async () => readSettings());
  ipcMain.handle("settings:set", async (_e, patch) => writeSettings(patch));

  ipcMain.handle("setup:status", async () => setup.status());
  ipcMain.handle("setup:start", async () => setup.start());
  ipcMain.handle("setup:cancel", async () => setup.cancel());

  ipcMain.handle("logs:tail", async (_e, lines = 120) => {
    try {
      const text = await fsp.readFile(path.join(PATHS.logs, "engine.log"), "utf8");
      return text.split(/\r?\n/).slice(-lines).join("\n");
    } catch {
      return "";
    }
  });
}

/* ------------------------------------------------------------------ */
/* Self test                                                           */
/* ------------------------------------------------------------------ */

async function runSelfTest() {
  const fsx = require("node:fs");
  const resultFile = path.join(PATHS.logs, "self-test.json");
  const write = (obj) => {
    fsx.mkdirSync(PATHS.logs, { recursive: true });
    fsx.writeFileSync(resultFile, JSON.stringify(obj, null, 2));
  };
  const timeout = setTimeout(() => {
    write({ ok: false, error: "self-test timeout" });
    app.exit(4);
  }, 45 * 60 * 1000);
  try {
    const probe = await engine.probe(true);
    if (!probe.ok) {
      write({ ok: false, probe, error: "engine not ready" });
      clearTimeout(timeout);
      return app.exit(3);
    }
    const assets = path.join(
      app.isPackaged ? process.resourcesPath : path.join(__dirname, "..", "backend"),
      "tests",
      "assets"
    );
    const image = path.join(assets, "demo1.jpg");
    const video = path.join(assets, "pose1.mp4");
    if (!fs.existsSync(image) || !fs.existsSync(video)) {
      write({ ok: false, error: "test assets missing", assets });
      clearTimeout(timeout);
      return app.exit(3);
    }
    const started = Date.now();
    let output = null;
    const id = `selftest_${Date.now()}`;
    const finished = new Promise((resolve) => {
      const onEvent = (_e, evt) => {
        if (evt.jobId !== id) return;
        if (evt.type === "done") {
          ipcMain.removeListener("job:event-proxy", onEvent);
          resolve({ ok: true, output: evt.output, meta: evt.meta });
        }
        if (evt.type === "error") {
          resolve({ ok: false, error: evt.message, detail: evt.detail });
        }
      };
      ipcMain.on("job:event-proxy", onEvent);
      const win = { isDestroyed: () => false, webContents: { send: (ch, p) => ipcMain.emit("job:event-proxy", null, p) } };
      engine.start(
        {
          id,
          image,
          video,
          resolution: 384,
          frames: 8,
          steps: 12,
          guidance: 2,
          seed: 42,
          fpsOut: 10,
          decodeChunk: 2,
          vaeDecode: "auto",
          title: "Self test",
        },
        win
      );
    });
    const res = await finished;
    clearTimeout(timeout);
    if (!res.ok) {
      write({ ok: false, ...res, probe });
      return app.exit(3);
    }
    const exists = fs.existsSync(res.output);
    const size = exists ? fs.statSync(res.output).size : 0;
    const ok = exists && size > 2048;
    write({
      ok,
      output: res.output,
      bytes: size,
      seconds: +((Date.now() - started) / 1000).toFixed(1),
      probe,
      meta: res.meta,
    });
    app.exit(ok ? 0 : 5);
  } catch (err) {
    clearTimeout(timeout);
    write({ ok: false, error: String(err && err.stack ? err.stack : err) });
    app.exit(3);
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

const gotLock = selfTest ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    await new Promise((resolve) => {
      const srv = http.createServer(serveMedia);
      srv.listen(0, "127.0.0.1", () => {
        mediaPort = srv.address().port;
        resolve();
      });
    });

    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      const csp = app.isPackaged
        ? "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http://127.0.0.1:*; media-src 'self' blob: http://127.0.0.1:*; connect-src 'self' http://127.0.0.1:*; font-src 'self' data:"
        : "default-src 'self' 'unsafe-inline' data: blob: http://127.0.0.1:* http://localhost:* ws://127.0.0.1:* ws://localhost:*; script-src 'self' 'unsafe-inline' 'unsafe-eval' http://127.0.0.1:* http://localhost:*; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http://127.0.0.1:*; media-src 'self' blob: http://127.0.0.1:*; connect-src 'self' http://127.0.0.1:* ws://127.0.0.1:* http://localhost:* ws://localhost:*";
      callback({ responseHeaders: { ...details.responseHeaders, "Content-Security-Policy": [csp] } });
    });

    registerIpc();
    createSplash();
    createMainWindow();

    if (selfTest) setTimeout(() => runSelfTest(), 2500);
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
}
