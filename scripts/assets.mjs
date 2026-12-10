import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const here = path.dirname(fileURLToPath(import.meta.url));
const build = path.join(here, "..", "build");
await fs.mkdir(build, { recursive: true });

const mark = `
<g transform="translate(256 256)">
  <g>
    ${[0, 60, 120, 180, 240, 300]
      .map(
        (a, i) => `
      <path d="M0 -128 L64 -88 L26 -16 L0 0 Z"
        fill="url(#blade)" opacity="${(1 - i * 0.07).toFixed(2)}"
        transform="rotate(${a})" />`
      )
      .join("")}
  </g>
  <circle r="28" fill="#07090D" stroke="rgba(255,255,255,0.18)" stroke-width="2" />
  <circle r="9" fill="url(#core)" />
</g>
<path d="M332 122 A152 152 0 0 1 400 214" stroke="url(#arc)" stroke-width="7" stroke-linecap="round" opacity="0.9" />
<path d="M120 380 A152 152 0 0 1 102 300" stroke="url(#arc)" stroke-width="4" stroke-linecap="round" opacity="0.45" />
`;

function svg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop stop-color="#121826" />
      <stop offset="0.55" stop-color="#0B0E15" />
      <stop offset="1" stop-color="#07090D" />
    </linearGradient>
    <linearGradient id="blade" x1="120" y1="360" x2="392" y2="152" gradientUnits="userSpaceOnUse">
      <stop stop-color="#2E6BFF" />
      <stop offset="0.5" stop-color="#4B9BFF" />
      <stop offset="1" stop-color="#A98BFF" />
    </linearGradient>
    <linearGradient id="arc" x1="320" y1="112" x2="416" y2="232" gradientUnits="userSpaceOnUse">
      <stop stop-color="#9F7BFF" />
      <stop offset="1" stop-color="#3D8BFF" />
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.45" r="0.6">
      <stop stop-color="#3D8BFF" stop-opacity="0.28" />
      <stop offset="1" stop-color="#3D8BFF" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="core" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#DCE8FF" />
      <stop offset="1" stop-color="#7FB0FF" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="118" fill="url(#bg)" />
  <rect x="1" y="1" width="510" height="510" rx="117" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="2" />
  <circle cx="256" cy="256" r="210" fill="url(#glow)" />
  ${mark}
</svg>`;
}

await fs.writeFile(path.join(build, "icon.svg"), svg(512), "utf8");
await sharp(Buffer.from(svg(512))).resize(512, 512).png().toFile(path.join(build, "icon.png"));

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = [];
for (const s of sizes) {
  const out = path.join(build, `.ico-${s}.png`);
  await sharp(Buffer.from(svg(512))).resize(s, s, { kernel: "lanczos3" }).png().toFile(out);
  pngs.push(out);
}
const ico = await pngToIco(pngs);
await fs.writeFile(path.join(build, "icon.ico"), ico);
await Promise.all(pngs.map((p) => fs.unlink(p)));

/* --- NSIS installer artwork ------------------------------------- */
const header = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="114" viewBox="0 0 300 114">
  <defs>
    <linearGradient id="b" x1="0" y1="0" x2="300" y2="114" gradientUnits="userSpaceOnUse">
      <stop stop-color="#0F1420"/><stop offset="1" stop-color="#080A0F"/>
    </linearGradient>
  </defs>
  <rect width="300" height="114" fill="url(#b)"/>
  <g transform="translate(56 57) scale(0.19) translate(-256 -256)">${svg(512).split("<svg")[1].split(">").slice(1).join(">").replace("</svg>", "")}</g>
  <text x="104" y="54" font-family="Segoe UI" font-size="13" font-weight="700" letter-spacing="3.2" fill="#EAF0FF">MOTION STUDIO AI</text>
  <text x="104" y="72" font-family="Segoe UI" font-size="8.5" letter-spacing="2.4" fill="#78839A">YOUSSEF CHEHAM</text>
</svg>`;

const sidebar = `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314" viewBox="0 0 164 314">
  <defs>
    <linearGradient id="s" x1="0" y1="0" x2="0" y2="314" gradientUnits="userSpaceOnUse">
      <stop stop-color="#0F1420"/><stop offset="0.55" stop-color="#0A0D14"/><stop offset="1" stop-color="#070910"/>
    </linearGradient>
    <radialGradient id="g" cx="0.5" cy="0.28" r="0.7">
      <stop stop-color="#3D8BFF" stop-opacity="0.22"/><stop offset="1" stop-color="#3D8BFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="164" height="314" fill="url(#s)"/>
  <rect width="164" height="314" fill="url(#g)"/>
  <g transform="translate(82 108) scale(0.42) translate(-256 -256)">${svg(512).split("<svg")[1].split(">").slice(1).join(">").replace("</svg>", "")}</g>
  <text x="82" y="190" text-anchor="middle" font-family="Segoe UI" font-size="9.5" font-weight="700" letter-spacing="2.6" fill="#E7EDFA">MOTION STUDIO</text>
  <text x="82" y="204" text-anchor="middle" font-family="Segoe UI" font-size="9.5" font-weight="700" letter-spacing="2.6" fill="#E7EDFA">AI</text>
  <text x="82" y="286" text-anchor="middle" font-family="Segoe UI" font-size="7.5" letter-spacing="1.8" fill="#77839A">YOUSSEF CHEHAM</text>
</svg>`;

async function bmp(svgText, w, h, name) {
  const png = path.join(build, `.${name}.png`);
  const bmpFile = path.join(build, `${name}.bmp`);
  await sharp(Buffer.from(svgText)).resize(w, h).png().toFile(png);
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-pix_fmt", "bgr24", bmpFile], {
    windowsHide: true,
  });
  if (r.status !== 0) console.warn(`[assets] BMP conversion failed for ${name}`);
  await fs.rm(png, { force: true });
}

await bmp(header, 150, 57, "installerHeader");
await bmp(sidebar, 164, 314, "installerSidebar");

/* --- EULA / third-party notices --------------------------------- */
const license = `MOTION STUDIO AI
Created by Youssef Cheham

End User License Agreement

1. MOTION STUDIO AI is an offline desktop application that runs open-source
   generative models on your own hardware. No cloud inference is used.

2. The application and its interface are provided by Youssef Cheham.
   Copyright (c) 2026 Youssef Cheham. All rights reserved.

3. Bundled / downloaded model components remain under their own licenses:
   - MimicMotion (Tencent) - Apache License 2.0
   - DWPose (yzd-v / OpenMMLab) - Apache License 2.0
   - Stable Video Diffusion XT 1.1 (Stability AI) - Stability AI Community License
   Copies of these licenses are stored with the model files and on the About page.

4. You are responsible for the content you generate and for having the rights
   to the images and videos you process.

5. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
`;
await fs.writeFile(path.join(build, "license.txt"), license, "utf8");

console.log("[assets] icon, installer artwork and license generated");
