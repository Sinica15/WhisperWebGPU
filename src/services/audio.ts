import type { AudioPayload } from "../types/whisper";

const TARGET_SAMPLE_RATE = 16_000;

export async function decodeAudioFile(file: File): Promise<AudioPayload> {
  const arrayBuffer = await file.arrayBuffer();
  const context = new AudioContext();

  try {
    const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
    const mono = mixToMono(decoded);
    const samples =
      decoded.sampleRate === TARGET_SAMPLE_RATE
        ? mono
        : resampleLinear(mono, decoded.sampleRate, TARGET_SAMPLE_RATE);

    return {
      samples,
      samplingRate: TARGET_SAMPLE_RATE,
      name: file.name,
      durationSeconds: decoded.duration
    };
  } finally {
    await context.close();
  }
}

function mixToMono(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) {
    return new Float32Array(buffer.getChannelData(0));
  }

  const output = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const input = buffer.getChannelData(channel);
    for (let i = 0; i < input.length; i += 1) {
      output[i] += input[i] / buffer.numberOfChannels;
    }
  }
  return output;
}

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  const ratio = fromRate / toRate;
  const length = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(length);

  for (let i = 0; i < length; i += 1) {
    const position = i * ratio;
    const index = Math.floor(position);
    const nextIndex = Math.min(index + 1, input.length - 1);
    const weight = position - index;
    output[i] = input[index] * (1 - weight) + input[nextIndex] * weight;
  }

  return output;
}
