import type { TimestampSegment, TranscriptionResult } from "../types/whisper";

export function downloadText(filename: string, text: string, mimeType: string): void {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function resultToJson(result: TranscriptionResult): string {
  const payload: TimestampSegment[] | unknown = result.chunks.length > 0 ? result.chunks : result.json;
  return JSON.stringify(payload, null, 2);
}
