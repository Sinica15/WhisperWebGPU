export const MODELS = [
  "onnx-community/whisper-tiny",
  "onnx-community/whisper-base",
  "onnx-community/whisper-small",
  "onnx-community/whisper-medium",
  "onnx-community/whisper-large-v3-turbo"
] as const;

export type WhisperModelId = (typeof MODELS)[number];
export type Backend = "webgpu" | "wasm";
export type WhisperTask = "transcribe" | "translate";
export type WorkerState = "idle" | "loading" | "ready" | "transcribing" | "done" | "error";

export interface CachedModelInfo {
  model: WhisperModelId;
  fileCount: number;
  estimatedSize: string;
}

export interface ModelOption {
  id: WhisperModelId;
  label: string;
  size: string;
  note: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  { id: "onnx-community/whisper-tiny", label: "Whisper tiny", size: "~75 MB", note: "Fastest, lowest accuracy" },
  { id: "onnx-community/whisper-base", label: "Whisper base", size: "~145 MB", note: "Good quick checks" },
  { id: "onnx-community/whisper-small", label: "Whisper small", size: "~480 MB", note: "Balanced local use" },
  { id: "onnx-community/whisper-medium", label: "Whisper medium", size: "~1.5 GB", note: "Higher accuracy" },
  { id: "onnx-community/whisper-large-v3-turbo", label: "Whisper large v3 turbo", size: "~1.6 GB", note: "Default, best quality/speed" }
];

export interface WhisperSettings {
  language: string;
  task: WhisperTask;
  chunkLengthSeconds: number;
  returnTimestamps: boolean;
}

export interface AudioPayload {
  samples: Float32Array;
  samplingRate: number;
  name: string;
  durationSeconds: number;
}

export interface DownloadProgress {
  status: string;
  file: string;
  loaded: number;
  total: number;
  progress: number;
}

export interface TimestampSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptionResult {
  text: string;
  chunks: TimestampSegment[];
  json: unknown;
}

export type WorkerRequest =
  | {
      type: "load";
      id: string;
      model: WhisperModelId;
      backend: Backend;
      dtype: "q4";
    }
  | {
      type: "list-cache";
      id: string;
    }
  | {
      type: "transcribe";
      id: string;
      audio: {
        samples: Float32Array;
        samplingRate: number;
      };
      settings: WhisperSettings;
    };

export type WorkerResponse =
  | { type: "state"; state: WorkerState; model?: WhisperModelId }
  | { type: "progress"; id: string; progress: DownloadProgress }
  | { type: "cache-list"; id: string; models: CachedModelInfo[] }
  | { type: "loaded"; id: string; model: WhisperModelId; backend: Backend }
  | { type: "transcription-progress"; id: string; text: string }
  | { type: "result"; id: string; result: TranscriptionResult }
  | { type: "error"; id?: string; message: string };
