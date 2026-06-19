import { Clipboard, Download } from "lucide-react";
import { downloadText, resultToJson } from "../services/download";
import type { TranscriptionResult } from "../types/whisper";

interface TranscriptPanelProps {
  result: TranscriptionResult | null;
}

export function TranscriptPanel({ result }: TranscriptPanelProps) {
  const text = result?.text.trim() ?? "";

  async function copy(): Promise<void> {
    if (text) {
      await navigator.clipboard.writeText(text);
    }
  }

  return (
    <section className="transcript-panel">
      <div className="section-heading">
        <div>
          <h2>Transcript</h2>
          <p>{result ? `${result.chunks.length} timestamp segments` : "No transcription yet"}</p>
        </div>
        <div className="result-actions">
          <button className="secondary icon-button" onClick={() => void copy()} disabled={!text} title="Copy transcript" type="button">
            <Clipboard size={17} />
          </button>
          <button className="secondary" onClick={() => downloadText("transcript.txt", text, "text/plain;charset=utf-8")} disabled={!text} type="button">
            <Download size={17} />
            TXT
          </button>
          <button className="secondary" onClick={() => result && downloadText("transcript.json", resultToJson(result), "application/json;charset=utf-8")} disabled={!result} type="button">
            <Download size={17} />
            JSON
          </button>
        </div>
      </div>
      <div className="transcript-text">{text || "Your transcript will appear here."}</div>
      {result && result.chunks.length > 0 && (
        <div className="segments">
          {result.chunks.map((chunk, index) => (
            <div className="segment" key={`${chunk.start}-${chunk.end}-${index}`}>
              <span>
                {chunk.start.toFixed(1)}s - {chunk.end.toFixed(1)}s
              </span>
              <p>{chunk.text}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
