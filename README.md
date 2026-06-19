# Whisper WebGPU Studio

Browser-only speech-to-text with Vite, React, TypeScript, Transformers.js, and Whisper ONNX models from Hugging Face.

Audio stays in the browser. Models are downloaded from Hugging Face on first use and cached by Transformers.js in browser storage for later runs.

## Features

- WebGPU by default with a WASM fallback.
- Default model: `onnx-community/whisper-large-v3-turbo`.
- Quantized loading with `dtype: "q4"` to reduce memory use.
- Drag and drop upload, file picker, and microphone recording.
- Language, task, chunk length, and timestamp controls.
- Worker-based model execution to keep the UI responsive.
- Transcript copy plus TXT and JSON export.
- Relative Vite asset paths for GitHub Pages.

## Requirements

- Node.js 20 or newer.
- Chrome or Edge with WebGPU enabled for the fastest path.
- A network connection on first model load so model files can be fetched from Hugging Face.

## Run Locally

```bash
npm install
npm run dev
```

Then open the local URL printed by Vite.

## Build

```bash
npm run build
npm run preview
```

## GitHub Pages

This project uses `base: "./"` in `vite.config.ts`, so built assets work from a GitHub Pages project path such as `https://username.github.io/repository-name/`.

The repository includes `.github/workflows/deploy-pages.yml`, which builds and deploys `dist/` with GitHub's official Pages actions.

One-time repository setup:

1. Push the project to GitHub.
2. Open repository `Settings` -> `Pages`.
3. Set `Build and deployment` -> `Source` to `GitHub Actions`.
4. Push to the `main` branch, or run `Deploy GitHub Pages` manually from the `Actions` tab.

Local production build:

```bash
npm run deploy
```

The deployed site is a static app. Whisper model files are still downloaded directly by the browser from Hugging Face and cached locally by Transformers.js.

## Model Sizes

The UI displays approximate download sizes:

- `onnx-community/whisper-tiny`: ~75 MB
- `onnx-community/whisper-base`: ~145 MB
- `onnx-community/whisper-small`: ~480 MB
- `onnx-community/whisper-medium`: ~1.5 GB
- `onnx-community/whisper-large-v3-turbo`: ~1.6 GB

Actual cache usage can vary by browser, quantization files, and Transformers.js version.

## Screenshot Placeholders

Add screenshots after the first successful local run:

- `public/screenshots/main-ui.png`
- `public/screenshots/model-loading.png`
- `public/screenshots/transcript-result.png`

## Notes

WebGPU support is detected with `navigator.gpu`. If unavailable, the app allows WASM selection and warns that performance will be slower. The active pipeline is reused for the selected model/backend pair, and a previous pipeline is disposed before loading another model to avoid keeping multiple models in memory.
