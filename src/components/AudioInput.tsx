import { Mic, MicOff, Upload, Wand2 } from "lucide-react";
import { useRef, useState } from "react";
import type { AudioPayload, WorkerState } from "../types/whisper";

interface AudioInputProps {
  audio: AudioPayload | null;
  state: WorkerState;
  onFile: (file: File) => void;
  onTranscribe: () => void;
}

const ACCEPTED_AUDIO = ".wav,.mp3,.m4a,.webm,audio/wav,audio/mpeg,audio/mp4,audio/webm";

export function AudioInput({ audio, state, onFile, onTranscribe }: AudioInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  const busy = state === "loading" || state === "transcribing";

  function pickFile(): void {
    inputRef.current?.click();
  }

  function handleFiles(files: FileList | null): void {
    const file = files?.item(0);
    if (file) {
      onFile(file);
    }
  }

  async function startRecording(): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream, { mimeType: preferredMimeType() });
    chunksRef.current = [];
    mediaRecorderRef.current = recorder;

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    });
    recorder.addEventListener("stop", () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
      onFile(new File([blob], `recording-${Date.now()}.webm`, { type: recorder.mimeType }));
    });

    recorder.start();
    setIsRecording(true);
  }

  function stopRecording(): void {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  }

  return (
    <section
      className={isDragging ? "upload-zone dragging" : "upload-zone"}
      onDragEnter={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        handleFiles(event.dataTransfer.files);
      }}
    >
      <input ref={inputRef} className="hidden-input" type="file" accept={ACCEPTED_AUDIO} onChange={(event) => handleFiles(event.target.files)} />
      <div className="upload-icon">
        <Upload size={28} />
      </div>
      <div>
        <h2>{audio ? audio.name : "Drop audio here"}</h2>
        <p>{audio ? `${formatDuration(audio.durationSeconds)} ready at 16 kHz mono` : "Supports wav, mp3, m4a, and webm files"}</p>
      </div>
      <div className="upload-actions">
        <button className="secondary" onClick={pickFile} type="button">
          <Upload size={17} />
          Choose file
        </button>
        <button className={isRecording ? "danger" : "secondary"} onClick={isRecording ? stopRecording : () => void startRecording()} type="button">
          {isRecording ? <MicOff size={17} /> : <Mic size={17} />}
          {isRecording ? "Stop" : "Record"}
        </button>
        <button className="primary" onClick={onTranscribe} disabled={!audio || busy} type="button">
          <Wand2 size={17} />
          Transcribe
        </button>
      </div>
    </section>
  );
}

function preferredMimeType(): string {
  if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
    return "audio/webm;codecs=opus";
  }
  return "audio/webm";
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}
