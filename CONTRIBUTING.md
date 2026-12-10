# Contributing

Thanks for your interest in MOTION STUDIO AI.

1. Fork the repository and create a branch from `main`.
2. Install dependencies with `npm install`.
3. Run the app with `npm run dev` (Vite renderer + Electron).
4. Keep the style of the surrounding code: plain JS/JSX, no new dependency unless it is really needed.
5. Open a pull request describing what changed and how you tested it.

Please do not commit model weights, the `MotionStudioAI/` runtime folder, or build output — they are excluded by `.gitignore`.

For engine changes, `node scripts/self-test.mjs` runs a real inference smoke test (it needs the local engine set up).
