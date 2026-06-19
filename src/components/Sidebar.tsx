import { Check, Cpu, DownloadCloud, Gauge, HardDrive, Languages, ListRestart, Timer } from "lucide-react";
import type { Backend, CachedModelInfo, DownloadProgress, WhisperModelId, WhisperSettings, WorkerState } from "../types/whisper";
import { MODEL_OPTIONS } from "../types/whisper";

interface SidebarProps {
  backend: Backend;
  cachedModels: CachedModelInfo[];
  canUseWebGpu: boolean;
  downloadProgress: DownloadProgress | null;
  loadedModel: WhisperModelId | null;
  model: WhisperModelId;
  settings: WhisperSettings;
  state: WorkerState;
  onBackendChange: (backend: Backend) => void;
  onLoadModel: () => void;
  onModelChange: (model: WhisperModelId) => void;
  onSettingsChange: (settings: WhisperSettings) => void;
}

const LANGUAGES = [
  { value: "auto", label: "Auto detect" },
  { value: "en", label: "English" },
  { value: "ru", label: "Russian" },
  { value: "uk", label: "Ukrainian" },
  { value: "pl", label: "Polish" },
  { value: "de", label: "German" },
  { value: "fr", label: "French" },
  { value: "es", label: "Spanish" },
  { value: "it", label: "Italian" },
  { value: "pt", label: "Portuguese" },
  { value: "zh", label: "Chinese" },
  { value: "ja", label: "Japanese" }
];

export function Sidebar(props: SidebarProps) {
  const {
    backend,
    cachedModels,
    canUseWebGpu,
    downloadProgress,
    loadedModel,
    model,
    settings,
    state,
    onBackendChange,
    onLoadModel,
    onModelChange,
    onSettingsChange
  } = props;
  const isLoading = state === "loading";
  const selectedCached = cachedModels.some((cachedModel) => cachedModel.model === model);
  const percent = downloadProgress ? Math.round(downloadProgress.progress) : 0;

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">W</div>
        <div>
          <h1>Whisper Studio</h1>
          <p>Browser-only WebGPU transcription</p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-title">
          <Cpu size={18} />
          <h2>Model</h2>
        </div>
        <label className="field">
          <span>Whisper model</span>
          <select value={model} onChange={(event) => onModelChange(event.target.value as WhisperModelId)}>
            {MODEL_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label} ({option.size})
              </option>
            ))}
          </select>
        </label>
        <div className="model-meta">
          {MODEL_OPTIONS.map((option) => (
            <div className={option.id === model ? "model-row active" : "model-row"} key={option.id}>
              <span>
                {option.label}
                {cachedModels.some((cachedModel) => cachedModel.model === option.id) && <Check className="cache-check" size={14} />}
              </span>
              <strong>{option.size}</strong>
            </div>
          ))}
        </div>
        <div className="model-actions">
          <button className="primary full-button" onClick={onLoadModel} disabled={isLoading || (backend === "webgpu" && !canUseWebGpu)} type="button">
            <DownloadCloud size={17} />
            {isLoading ? "Loading..." : selectedCached ? "Load cached model" : "Preload model"}
          </button>
          <div className="status-pill">{loadedModel === model ? "Model loaded" : selectedCached ? "Cached locally" : "Not cached"}</div>
        </div>
        {isLoading && downloadProgress && (
          <div className="sidebar-progress">
            <div className="meter-header">
              <span>{downloadProgress.file || downloadProgress.status}</span>
              <strong>{percent}%</strong>
            </div>
            <div className="meter">
              <div style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel-title">
          <HardDrive size={18} />
          <h2>Cached models</h2>
        </div>
        {cachedModels.length > 0 ? (
          <div className="cache-list">
            {cachedModels.map((cachedModel) => {
              const option = MODEL_OPTIONS.find((candidate) => candidate.id === cachedModel.model);
              return (
                <button className="cache-item" key={cachedModel.model} onClick={() => onModelChange(cachedModel.model)} type="button">
                  <span>{option?.label ?? cachedModel.model}</span>
                  <strong>
                    {cachedModel.estimatedSize} / {cachedModel.fileCount} files
                  </strong>
                </button>
              );
            })}
          </div>
        ) : (
          <p>No cached Whisper models found yet.</p>
        )}
      </section>

      <section className="panel">
        <div className="panel-title">
          <Gauge size={18} />
          <h2>Backend</h2>
        </div>
        <div className="segmented">
          <button className={backend === "webgpu" ? "selected" : ""} onClick={() => onBackendChange("webgpu")} disabled={!canUseWebGpu}>
            WebGPU
          </button>
          <button className={backend === "wasm" ? "selected" : ""} onClick={() => onBackendChange("wasm")}>
            WASM
          </button>
        </div>
        {!canUseWebGpu && <p className="warning">WebGPU is not available. WASM can run, but expect slower transcription.</p>}
      </section>

      <section className="panel">
        <div className="panel-title">
          <Languages size={18} />
          <h2>Settings</h2>
        </div>
        <label className="field">
          <span>Language</span>
          <select value={settings.language} onChange={(event) => onSettingsChange({ ...settings, language: event.target.value })}>
            {LANGUAGES.map((language) => (
              <option key={language.value} value={language.value}>
                {language.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Task</span>
          <select value={settings.task} onChange={(event) => onSettingsChange({ ...settings, task: event.target.value === "translate" ? "translate" : "transcribe" })}>
            <option value="transcribe">Transcribe</option>
            <option value="translate">Translate to English</option>
          </select>
        </label>
        <label className="field">
          <span className="with-icon">
            <Timer size={16} />
            Chunk length: {settings.chunkLengthSeconds}s
          </span>
          <input
            type="range"
            min="10"
            max="60"
            step="5"
            value={settings.chunkLengthSeconds}
            onChange={(event) => onSettingsChange({ ...settings, chunkLengthSeconds: Number(event.target.value) })}
          />
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.returnTimestamps}
            onChange={(event) => onSettingsChange({ ...settings, returnTimestamps: event.target.checked })}
          />
          <span>
            <ListRestart size={16} />
            Return timestamps
          </span>
        </label>
      </section>
    </aside>
  );
}
