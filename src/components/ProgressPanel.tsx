import { CheckCircle2, DownloadCloud, Loader2 } from "lucide-react";
import type { DownloadProgress, WorkerState } from "../types/whisper";

interface ProgressPanelProps {
  progress: DownloadProgress | null;
  state: WorkerState;
  partialText: string;
}

export function ProgressPanel({ progress, state, partialText }: ProgressPanelProps) {
  const percent = progress ? Math.round(progress.progress) : 0;

  return (
    <section className="progress-panel">
      <div className="run-status">
        {state === "loading" || state === "transcribing" ? <Loader2 className="spin" size={20} /> : <CheckCircle2 size={20} />}
        <div>
          <h2>{statusLabel(state)}</h2>
          <p>{progress?.file || progress?.status || "Transformers.js caches model files in the browser after download."}</p>
        </div>
      </div>
      {progress && (
        <div className="download-meter">
          <div className="meter-header">
            <span>
              <DownloadCloud size={16} />
              Download progress
            </span>
            <strong>{percent}%</strong>
          </div>
          <div className="meter">
            <div style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}
      {partialText && (
        <div className="partial">
          <span>Live text</span>
          <p>{partialText}</p>
        </div>
      )}
    </section>
  );
}

function statusLabel(state: WorkerState): string {
  if (state === "loading") return "Model loading";
  if (state === "ready") return "Model loaded";
  if (state === "transcribing") return "Transcription running";
  if (state === "done") return "Transcription finished";
  if (state === "error") return "Attention required";
  return "Ready";
}
