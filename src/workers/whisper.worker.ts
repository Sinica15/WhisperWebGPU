import type {
  Backend,
  CachedModelInfo,
  DownloadProgress,
  TimestampSegment,
  TranscriptionResult,
  WhisperModelId,
  WhisperSettings,
  WorkerRequest,
  WorkerResponse
} from "../types/whisper";
import { MODEL_OPTIONS, MODELS } from "../types/whisper";

type PipelineFactory = (
  task: "automatic-speech-recognition",
  model: string,
  options: {
    device: Backend;
    dtype: "q4";
    progress_callback: (progress: unknown) => void;
  }
) => Promise<WhisperPipeline>;

interface WhisperPipeline {
  (samples: Float32Array, options: {
    chunk_length_s: number;
    language?: string;
    task: "transcribe" | "translate";
    return_timestamps: boolean;
  }): Promise<unknown>;
  dispose?: () => Promise<void> | void;
}

let transcriber: WhisperPipeline | null = null;
let loadedModel: WhisperModelId | null = null;
let loadedBackend: Backend | null = null;
let loadingKey: string | null = null;
let pipelineFactoryPromise: Promise<PipelineFactory> | null = null;

console.info("[Whisper worker] ready");

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  void handleRequest(event.data);
});

async function handleRequest(message: WorkerRequest): Promise<void> {
  try {
    if (message.type === "load") {
      await load(message);
      return;
    }

    if (message.type === "list-cache") {
      post({ type: "cache-list", id: message.id, models: await listCachedModels() });
      return;
    }

    if (!transcriber) {
      throw new Error("Load a Whisper model before transcribing.");
    }

    post({ type: "state", state: "transcribing", model: loadedModel ?? undefined });
    const result = await transcribe(message.audio.samples, message.settings);
    post({ type: "result", id: message.id, result });
    post({ type: "state", state: "done", model: loadedModel ?? undefined });
  } catch (error) {
    post({
      type: "error",
      id: message.id,
      message: error instanceof Error ? error.message : "Unexpected worker error."
    });
    post({ type: "state", state: "error", model: loadedModel ?? undefined });
  }
}

async function load(message: Extract<WorkerRequest, { type: "load" }>): Promise<void> {
  const key = `${message.model}:${message.backend}`;
  if (transcriber && loadedModel === message.model && loadedBackend === message.backend) {
    post({ type: "loaded", id: message.id, model: message.model, backend: message.backend });
    post({ type: "state", state: "ready", model: message.model });
    return;
  }
  if (loadingKey === key) {
    throw new Error("This model is already loading. Wait for the current download to finish.");
  }

  loadingKey = key;
  console.info("[Whisper worker] preload received", {
    model: message.model,
    backend: message.backend
  });
  post({ type: "state", state: "loading", model: message.model });
  post({
    type: "progress",
    id: message.id,
    progress: {
      status: "preparing",
      file: "Preparing model load",
      loaded: 0,
      total: 0,
      progress: 0
    }
  });

  try {
    await disposePipeline();
    await verifyRemoteModelReachable(message.id, message.model);

    const createPipeline = await getPipelineFactory(message.id);
    console.info("[Whisper worker] creating pipeline", {
      model: message.model,
      backend: message.backend
    });
    transcriber = await createPipeline("automatic-speech-recognition", message.model, {
      device: message.backend,
      dtype: message.dtype,
      progress_callback: (progress: unknown) => {
        post({
          type: "progress",
          id: message.id,
          progress: normalizeProgress(progress)
        });
      }
    });

    loadedModel = message.model;
    loadedBackend = message.backend;

    post({ type: "loaded", id: message.id, model: message.model, backend: message.backend });
    post({ type: "state", state: "ready", model: message.model });
  } finally {
    loadingKey = null;
  }
}

async function getPipelineFactory(id: string): Promise<PipelineFactory> {
  if (!pipelineFactoryPromise) {
    post({
      type: "progress",
      id,
      progress: {
        status: "loading-runtime",
        file: "Loading Transformers.js runtime",
        loaded: 0,
        total: 0,
        progress: 2
      }
    });

    pipelineFactoryPromise = import("@huggingface/transformers").then((module) => {
      module.env.allowLocalModels = false;
      module.env.useBrowserCache = true;
      return module.pipeline as unknown as PipelineFactory;
    });
  }

  return pipelineFactoryPromise;
}

async function verifyRemoteModelReachable(id: string, model: WhisperModelId): Promise<void> {
  const url = `https://huggingface.co/${model}/resolve/main/config.json`;
  post({
    type: "progress",
    id,
    progress: {
      status: "checking",
      file: "Checking Hugging Face model config",
      loaded: 0,
      total: 0,
      progress: 1
    }
  });

  console.info("[Whisper worker] fetching model config", url);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not reach Hugging Face model config: ${response.status} ${response.statusText}`);
  }
  await response.arrayBuffer();
}

async function disposePipeline(): Promise<void> {
  const disposable = transcriber as { dispose?: () => Promise<void> | void } | null;
  if (disposable?.dispose) {
    await disposable.dispose();
  }
  transcriber = null;
  loadedModel = null;
  loadedBackend = null;
}

async function transcribe(samples: Float32Array, settings: WhisperSettings): Promise<TranscriptionResult> {
  if (!transcriber) {
    throw new Error("No active transcription pipeline.");
  }

  const output = await transcriber(samples, {
    chunk_length_s: settings.chunkLengthSeconds,
    language: toWhisperLanguageToken(settings.language),
    task: settings.task,
    return_timestamps: settings.returnTimestamps
  });

  return normalizeResult(output);
}

function toWhisperLanguageToken(language: string): string | undefined {
  if (language === "auto") {
    return undefined;
  }

  return `<|${language}|>`;
}

function normalizeProgress(progress: unknown): DownloadProgress {
  const record = progress as Record<string, unknown>;
  const loaded = typeof record.loaded === "number" ? record.loaded : 0;
  const total = typeof record.total === "number" ? record.total : 0;
  const explicitProgress = typeof record.progress === "number" ? record.progress : 0;
  const computedProgress = total > 0 ? (loaded / total) * 100 : explicitProgress;

  return {
    status: typeof record.status === "string" ? record.status : "downloading",
    file: typeof record.file === "string" ? record.file : "",
    loaded,
    total,
    progress: Math.max(0, Math.min(100, computedProgress))
  };
}

async function listCachedModels(): Promise<CachedModelInfo[]> {
  if (typeof caches === "undefined") {
    return [];
  }

  try {
    const cache = await caches.open("transformers-cache");
    const requests = await cache.keys();
    const urls = requests.map((request) => request.url);

    return MODELS.flatMap((model) => {
      const fileCount = urls.filter((url) => url.includes(`huggingface.co/${model}/resolve/`)).length;
      if (fileCount === 0) {
        return [];
      }

      const option = MODEL_OPTIONS.find((candidate) => candidate.id === model);
      return [
        {
          model,
          fileCount,
          estimatedSize: option?.size ?? "cached"
        }
      ];
    });
  } catch {
    return [];
  }
}

function normalizeResult(output: unknown): TranscriptionResult {
  const record = output as Record<string, unknown>;
  const text = typeof record.text === "string" ? record.text : "";
  const chunks = Array.isArray(record.chunks) ? record.chunks.map(normalizeChunk).filter(isSegment) : [];

  return {
    text,
    chunks,
    json: output
  };
}

function normalizeChunk(chunk: unknown): TimestampSegment | null {
  const record = chunk as Record<string, unknown>;
  const timestamp = record.timestamp;
  const text = typeof record.text === "string" ? record.text.trim() : "";

  if (!Array.isArray(timestamp) || timestamp.length < 2) {
    return null;
  }

  const start = typeof timestamp[0] === "number" ? timestamp[0] : 0;
  const end = typeof timestamp[1] === "number" ? timestamp[1] : start;
  return { start, end, text };
}

function isSegment(segment: TimestampSegment | null): segment is TimestampSegment {
  return segment !== null;
}

function post(message: WorkerResponse): void {
  self.postMessage(message);
}
