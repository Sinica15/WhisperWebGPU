import { useCallback, useEffect, useRef, useState } from "react";
import { decodeAudioFile } from "../services/audio";
import { WhisperService } from "../services/whisper";
import type {
  AudioPayload,
  Backend,
  CachedModelInfo,
  DownloadProgress,
  TranscriptionResult,
  WhisperModelId,
  WhisperSettings,
  WorkerState
} from "../types/whisper";

const DEFAULT_SETTINGS: WhisperSettings = {
  language: "auto",
  task: "transcribe",
  chunkLengthSeconds: 30,
  returnTimestamps: true
};

export function useWhisper() {
  const serviceRef = useRef<WhisperService | null>(null);
  const [model, setModel] = useState<WhisperModelId>("onnx-community/whisper-large-v3-turbo");
  const [backend, setBackend] = useState<Backend>(() => (navigator.gpu ? "webgpu" : "wasm"));
  const [settings, setSettings] = useState<WhisperSettings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<WorkerState>("idle");
  const [loadedModel, setLoadedModel] = useState<WhisperModelId | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
  const [cachedModels, setCachedModels] = useState<CachedModelInfo[]>([]);
  const [audio, setAudio] = useState<AudioPayload | null>(null);
  const [result, setResult] = useState<TranscriptionResult | null>(null);
  const [partialText, setPartialText] = useState("");
  const [error, setError] = useState<string | null>(navigator.gpu ? null : "WebGPU is unavailable in this browser. You can switch to WASM, but transcription will be slower.");
  const loadingRef = useRef(false);

  useEffect(() => {
    const service = new WhisperService();
    serviceRef.current = service;

    service.onState((nextState, activeModel) => {
      setState(nextState);
      if (nextState === "ready" && activeModel) {
        setLoadedModel(activeModel);
      }
    });
    service.onProgress(setDownloadProgress);
    service.onText(setPartialText);
    service.onError(setError);
    void service.listCachedModels().then(setCachedModels).catch(() => setCachedModels([]));

    return () => {
      service.destroy();
      if (serviceRef.current === service) {
        serviceRef.current = null;
      }
    };
  }, []);

  const refreshCachedModels = useCallback(async () => {
    const service = serviceRef.current;
    if (!service) {
      setCachedModels([]);
      return;
    }

    try {
      setCachedModels(await service.listCachedModels());
    } catch {
      setCachedModels([]);
    }
  }, []);

  const loadModel = useCallback(async (): Promise<boolean> => {
    const service = serviceRef.current;
    if (!service) {
      setError("Worker is still starting. Try again in a moment.");
      return false;
    }
    if (backend === "webgpu" && !navigator.gpu) {
      setError("WebGPU is unavailable. Switch to WASM to continue in this browser.");
      return false;
    }
    if (loadingRef.current) {
      return false;
    }

    setError(null);
    setState("loading");
    setDownloadProgress({
      status: "queued",
      file: "Sending preload request to worker",
      loaded: 0,
      total: 0,
      progress: 0
    });
    loadingRef.current = true;
    try {
      await service.loadModel(model, backend);
      await refreshCachedModels();
      return true;
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load model.");
      return false;
    } finally {
      loadingRef.current = false;
    }
  }, [backend, model, refreshCachedModels]);

  const acceptFile = useCallback(async (file: File) => {
    setError(null);
    setResult(null);
    setPartialText("");
    try {
      setAudio(await decodeAudioFile(file));
    } catch (decodeError) {
      setError(decodeError instanceof Error ? decodeError.message : "Could not decode this audio file.");
    }
  }, []);

  const transcribe = useCallback(async () => {
    if (!audio) {
      setError("Choose or record an audio file first.");
      return;
    }

    setError(null);
    setResult(null);
    setPartialText("");

    try {
      if (settings.language === "auto") {
        setError("Transformers.js does not currently auto-detect Whisper language in this path. Select Russian to keep Russian output, or use Translate for English output.");
      }
      const service = serviceRef.current;
      if (!service) {
        setError("Worker is still starting. Try again in a moment.");
        return;
      }
      const loaded = await loadModel();
      if (!loaded) {
        return;
      }
      const nextResult = await service.transcribe(audio, settings);
      setResult(nextResult);
    } catch (transcribeError) {
      setError(transcribeError instanceof Error ? transcribeError.message : "Transcription failed.");
    }
  }, [audio, loadModel, settings]);

  return {
    audio,
    backend,
    cachedModels,
    downloadProgress,
    error,
    loadedModel,
    model,
    partialText,
    result,
    settings,
    state,
    canUseWebGpu: Boolean(navigator.gpu),
    acceptFile,
    loadModel,
    refreshCachedModels,
    setBackend,
    setModel,
    setSettings,
    transcribe
  };
}
