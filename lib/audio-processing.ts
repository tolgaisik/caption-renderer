export const transcriptionSampleRate = 16_000;

export type PreparedAudio = {
  samples: Float32Array;
  duration: number;
};

export async function decodeAudioToMono16k(file: File): Promise<PreparedAudio> {
  if (typeof window === "undefined" || !window.AudioContext) {
    throw new Error("Audio decoding is not supported in this browser.");
  }

  const audioContext = new window.AudioContext();
  try {
    const encodedAudio = await file.arrayBuffer();
    const decodedAudio = await audioContext.decodeAudioData(encodedAudio);
    if (decodedAudio.length === 0 || decodedAudio.duration <= 0) {
      throw new Error("The selected audio file contains no audio samples.");
    }

    if (typeof window.OfflineAudioContext === "undefined") {
      throw new Error("This browser cannot resample audio for transcription.");
    }

    const targetLength = Math.ceil(
      decodedAudio.duration * transcriptionSampleRate,
    );
    const offlineContext = new window.OfflineAudioContext(
      1,
      targetLength,
      transcriptionSampleRate,
    );
    const source = offlineContext.createBufferSource();
    source.buffer = decodedAudio;
    source.connect(offlineContext.destination);
    source.start();

    const monoAudio = await offlineContext.startRendering();
    const samples = monoAudio.getChannelData(0).slice();
    if (samples.length === 0) {
      throw new Error("The selected audio could not be converted to PCM.");
    }

    return { samples, duration: decodedAudio.duration };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Could not prepare this audio file. ${error.message}`);
    }
    throw new Error("Could not decode this audio file in the browser.");
  } finally {
    if (audioContext.state !== "closed") {
      await audioContext.close();
    }
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainder = totalSeconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}
