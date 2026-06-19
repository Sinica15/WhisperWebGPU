import type {
  AudioPayload,
  Backend,
  CachedModelInfo,
  DownloadProgress,
  TranscriptionResult,
  WhisperModelId,
  WhisperSettings,
  WorkerRequest,
  WorkerResponse,
  WorkerState
} from "../types/whisper";

type ProgressHandler = (progress: DownloadProgress) => void;
type StateHandler = (state: WorkerState, model?: WhisperModelId) => void;
type TextHandler = (text: string) => void;
type ErrorHandler = (message: string) => void;

interface PendingRequest<T> {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
  timeoutId?: number;
}

export class WhisperService {
  private worker: Worker;
  private loadPromise: Promise<void> | null = null;
  private activeModel: WhisperModelId | null = null;
  private activeBackend: Backend | null = null;
  private pendingLoads = new Map<string, PendingRequest<void>>();
  private pendingCacheLists = new Map<string, PendingRequest<CachedModelInfo[]>>();
  private pendingTranscriptions = new Map<string, PendingRequest<TranscriptionResult>>();
  private progressHandler: ProgressHandler | null = null;
  private stateHandler: StateHandler | null = null;
  private textHandler: TextHandler | null = null;
  private errorHandler: ErrorHandler | null = null;

  constructor() {
    this.worker = new Worker(new URL("../workers/whisper.worker.ts", import.meta.url), {
      type: "module"
    });
    this.worker.addEventListener("message", this.handleMessage);
    this.worker.addEventListener("error", this.handleWorkerError);
    this.worker.addEventListener("messageerror", this.handleWorkerMessageError);
  }

  listCachedModels(): Promise<CachedModelInfo[]> {
    const id = crypto.randomUUID();

    return new Promise<CachedModelInfo[]>((resolve, reject) => {
      this.pendingCacheLists.set(id, { resolve, reject });
      this.post({ type: "list-cache", id });
    });
  }

  onProgress(handler: ProgressHandler | null): void {
    this.progressHandler = handler;
  }

  onState(handler: StateHandler | null): void {
    this.stateHandler = handler;
  }

  onText(handler: TextHandler | null): void {
    this.textHandler = handler;
  }

  onError(handler: ErrorHandler | null): void {
    this.errorHandler = handler;
  }

  async loadModel(model: WhisperModelId, backend: Backend): Promise<void> {
    if (this.activeModel === model && this.activeBackend === backend) {
      return;
    }

    if (this.loadPromise) {
      return this.loadPromise;
    }

    const id = crypto.randomUUID();
    this.loadPromise = new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        if (!this.pendingLoads.has(id)) {
          return;
        }
        this.pendingLoads.get(id)?.reject(new Error("Worker did not acknowledge the preload request. Check whether worker scripts are blocked by the browser."));
        this.pendingLoads.delete(id);
        this.loadPromise = null;
        this.stateHandler?.("error");
      }, 15_000);

      this.pendingLoads.set(id, { resolve, reject, timeoutId });
      console.info("[Whisper] preload request", { model, backend });
      this.post({
        type: "load",
        id,
        model,
        backend,
        dtype: "q4"
      });
    }).finally(() => {
      this.loadPromise = null;
    });

    return this.loadPromise;
  }

  transcribe(audio: AudioPayload, settings: WhisperSettings): Promise<TranscriptionResult> {
    const id = crypto.randomUUID();
    const samples = new Float32Array(audio.samples);

    return new Promise<TranscriptionResult>((resolve, reject) => {
      this.pendingTranscriptions.set(id, { resolve, reject });
      this.post(
        {
          type: "transcribe",
          id,
          audio: {
            samples,
            samplingRate: audio.samplingRate
          },
          settings
        },
        [samples.buffer]
      );
    });
  }

  destroy(): void {
    this.worker.removeEventListener("message", this.handleMessage);
    this.worker.removeEventListener("error", this.handleWorkerError);
    this.worker.removeEventListener("messageerror", this.handleWorkerMessageError);
    this.worker.terminate();
  }

  private post(message: WorkerRequest, transfer?: Transferable[]): void {
    this.worker.postMessage(message, transfer ?? []);
  }

  private handleMessage = (event: MessageEvent<WorkerResponse>): void => {
    const message = event.data;

    if (message.type === "state") {
      this.stateHandler?.(message.state, message.model);
      return;
    }

    if (message.type === "progress") {
      this.progressHandler?.(message.progress);
      return;
    }

    if (message.type === "cache-list") {
      this.pendingCacheLists.get(message.id)?.resolve(message.models);
      this.pendingCacheLists.delete(message.id);
      return;
    }

    if (message.type === "transcription-progress") {
      this.textHandler?.(message.text);
      return;
    }

    if (message.type === "loaded") {
      this.activeModel = message.model;
      this.activeBackend = message.backend;
      const pendingLoad = this.pendingLoads.get(message.id);
      if (pendingLoad?.timeoutId) {
        window.clearTimeout(pendingLoad.timeoutId);
      }
      pendingLoad?.resolve();
      this.pendingLoads.delete(message.id);
      return;
    }

    if (message.type === "result") {
      this.pendingTranscriptions.get(message.id)?.resolve(message.result);
      this.pendingTranscriptions.delete(message.id);
      return;
    }

    const error = new Error(message.message);
    if (message.id && this.pendingLoads.has(message.id)) {
      const pendingLoad = this.pendingLoads.get(message.id);
      if (pendingLoad?.timeoutId) {
        window.clearTimeout(pendingLoad.timeoutId);
      }
      pendingLoad?.reject(error);
      this.pendingLoads.delete(message.id);
      return;
    }
    if (message.id && this.pendingTranscriptions.has(message.id)) {
      this.pendingTranscriptions.get(message.id)?.reject(error);
      this.pendingTranscriptions.delete(message.id);
      return;
    }
    if (message.id && this.pendingCacheLists.has(message.id)) {
      this.pendingCacheLists.get(message.id)?.reject(error);
      this.pendingCacheLists.delete(message.id);
      return;
    }
    this.errorHandler?.(message.message);
    this.stateHandler?.("error");
  };

  private handleWorkerError = (event: ErrorEvent): void => {
    this.rejectAll(new Error(event.message || "Worker failed while loading the model."));
  };

  private handleWorkerMessageError = (): void => {
    this.rejectAll(new Error("Worker could not read an app message."));
  };

  private rejectAll(error: Error): void {
    this.pendingLoads.forEach((request) => {
      if (request.timeoutId) {
        window.clearTimeout(request.timeoutId);
      }
      request.reject(error);
    });
    this.pendingCacheLists.forEach((request) => request.reject(error));
    this.pendingTranscriptions.forEach((request) => request.reject(error));
    this.pendingLoads.clear();
    this.pendingCacheLists.clear();
    this.pendingTranscriptions.clear();
    this.loadPromise = null;
    this.errorHandler?.(error.message);
    this.stateHandler?.("error");
  }
}
