"use strict";

/**
 * Brand the packaged Windows executable.
 *
 * electron-builder normally edits the Electron stub through winCodeSign's
 * rcedit. That helper archive contains macOS symlinks which cannot be created
 * without Windows Developer Mode, so resource editing is disabled in the
 * builder config and performed here with a vendored rcedit build instead.
 */

const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;

  const appDir = context.appOutDir;
  const candidates = ["MotionStudioAI.exe", "MOTION STUDIO AI.exe", "electron.exe"];
  let exe = null;
  for (const name of candidates) {
    const p = path.join(appDir, name);
    if (fs.existsSync(p)) {
      exe = p;
      break;
    }
  }
  if (!exe) {
    const match = fs.readdirSync(appDir).find((f) => f.toLowerCase().endsWith(".exe"));
    if (match) exe = path.join(appDir, match);
  }
  if (!exe) throw new Error("[afterPack] packaged executable not found");

  const rcedit = path.join(context.packager.projectDir, "build", "tools", "rcedit-x64.exe");
  const icon = path.join(context.packager.projectDir, "build", "icon.ico");
  if (!fs.existsSync(rcedit)) throw new Error(`[afterPack] rcedit missing: ${rcedit}`);

  const version = context.packager.appInfo.version || "1.0.0";
  const args = [
    exe,
    "--set-version-string", "ProductName", "MOTION STUDIO AI",
    "--set-version-string", "FileDescription", "MOTION STUDIO AI",
    "--set-version-string", "CompanyName", "Youssef Cheham",
    "--set-version-string", "LegalCopyright", "Copyright \u00a9 2026 Youssef Cheham",
    "--set-version-string", "LegalTrademarks", "MOTION STUDIO AI",
    "--set-version-string", "InternalName", "MotionStudioAI",
    "--set-version-string", "OriginalFilename", "MotionStudioAI.exe",
    "--set-file-version", version,
    "--set-product-version", version,
  ];
  if (fs.existsSync(icon)) args.push("--set-icon", icon);

  execFileSync(rcedit, args, { stdio: "inherit", timeout: 60000 });
  console.log(`[afterPack] branded ${path.basename(exe)}`);
};
