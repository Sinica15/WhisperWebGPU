import { AlertTriangle } from "lucide-react";
import { AudioInput } from "./components/AudioInput";
import { ProgressPanel } from "./components/ProgressPanel";
import { Sidebar } from "./components/Sidebar";
import { TranscriptPanel } from "./components/TranscriptPanel";
import { useWhisper } from "./hooks/useWhisper";

export function App() {
  const whisper = useWhisper();

  return (
    <div className="app-shell">
      <Sidebar
        backend={whisper.backend}
        cachedModels={whisper.cachedModels}
        canUseWebGpu={whisper.canUseWebGpu}
        downloadProgress={whisper.downloadProgress}
        loadedModel={whisper.loadedModel}
        model={whisper.model}
        settings={whisper.settings}
        state={whisper.state}
        onBackendChange={whisper.setBackend}
        onLoadModel={() => void whisper.loadModel()}
        onModelChange={whisper.setModel}
        onSettingsChange={whisper.setSettings}
      />
      <main className="workspace">
        {whisper.error && (
          <div className="notice">
            <AlertTriangle size={18} />
            <span>{whisper.error}</span>
          </div>
        )}
        <AudioInput audio={whisper.audio} state={whisper.state} onFile={(file) => void whisper.acceptFile(file)} onTranscribe={() => void whisper.transcribe()} />
        <ProgressPanel progress={whisper.downloadProgress} state={whisper.state} partialText={whisper.partialText} />
        <TranscriptPanel result={whisper.result} />
      </main>
    </div>
  );
}
