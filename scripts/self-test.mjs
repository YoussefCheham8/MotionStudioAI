import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electron from "electron";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const resultFile = path.join(root, "MotionStudioAI", "logs", "self-test.json");
fs.rmSync(resultFile, { force: true });

console.log("[self-test] launching engine validation ...");
const child = spawn(electron, [".", "--self-test"], {
  cwd: root,
  stdio: "inherit",
});

child.on("close", (code) => {
  let result = null;
  try {
    result = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  } catch {
    /* no result */
  }
  if (result) {
    console.log("\n[self-test] result:");
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log("\n[self-test] no result file produced");
  }
  process.exit(code ?? 1);
});
