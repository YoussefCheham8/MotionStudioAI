import { createServer } from "vite";
import { spawn } from "node:child_process";
import electronPath from "electron";

const server = await createServer();
await server.listen();
const port = server.config.server.port;
const url = `http://127.0.0.1:${port}`;
console.log(`[dev] renderer ${url}`);

const child = spawn(electronPath, ["."], {
  stdio: "inherit",
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});

child.on("close", async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
