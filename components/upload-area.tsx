"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import {
  formatDuration,
  formatFileSize,
} from "@/lib/audio-processing";

type UploadAreaProps = {
  audioFile: File | null;
  audioUrl: string | null;
  audioDuration: number | null;
  isProcessing: boolean;
  playbackError: string | null;
  onAudioFile: (file: File) => void;
  onAudioDuration: (duration: number) => void;
  onPlaybackError: () => void;
};

const audioExtensions = [".mp3", ".wav", ".m4a"];

export function UploadArea({
  audioFile,
  audioUrl,
  audioDuration,
  isProcessing,
  playbackError,
  onAudioFile,
  onAudioDuration,
  onPlaybackError,
}: UploadAreaProps) {
  const audioInput = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function acceptAudio(file: File | undefined) {
    if (!file || isProcessing) return;
    const isAudio = audioExtensions.some((extension) =>
      file.name.toLowerCase().endsWith(extension),
    );
    if (!isAudio) {
      setError("Choose an MP3, WAV, or M4A audio file.");
      return;
    }

    setError(null);
    onAudioFile(file);
  }

  function handleDrop(event: React.DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragging(false);
    acceptAudio(event.dataTransfer.files[0]);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">Audio track</h2>
        <span className="text-xs text-[#777c84] dark:text-[#9b9fa7]">
          MP3, WAV or M4A
        </span>
      </div>
      <input
        ref={audioInput}
        type="file"
        accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
        className="sr-only"
        disabled={isProcessing}
        aria-label="Choose an audio file"
        onChange={(event) => {
          acceptAudio(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <button
        type="button"
        disabled={isProcessing}
        onClick={() => audioInput.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex min-h-[104px] w-full flex-col items-center justify-center rounded-md border border-dashed px-4 py-4 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60 ${
          isDragging
            ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
            : "border-[#d7dade] bg-[#fafbfc] hover:border-[#aeb3bb] dark:border-[#3a3e44] dark:bg-[#1b1d20] dark:hover:border-[#555b64]"
        }`}
      >
        <span className="mb-2 flex size-8 items-center justify-center rounded-md border border-[#e2e4e7] bg-white dark:border-[#3a3e44] dark:bg-[#24272b]">
          <Upload
            aria-hidden="true"
            className="size-4 text-[#646971] dark:text-[#c2c6cd]"
          />
        </span>
        <span className="max-w-full truncate text-sm font-medium">
          {audioFile?.name ?? "Drop audio here or browse"}
        </span>
        <span className="mt-1 text-xs text-[#777c84] dark:text-[#9b9fa7]">
          {audioFile ? "Click or drop to replace" : "Audio files only"}
        </span>
      </button>

      {audioFile && (
        <div className="space-y-2 rounded-md border border-[#e5e7e9] bg-[#fafbfc] p-3 dark:border-[#34383e] dark:bg-[#1b1d20]">
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-[#6f747c] dark:text-[#a7abb3]">
            <span>{formatFileSize(audioFile.size)}</span>
            <span>
              Duration:{" "}
              {audioDuration === null
                ? "Reading…"
                : formatDuration(audioDuration)}
            </span>
          </div>
          {audioUrl && (
            <audio
              controls
              preload="metadata"
              src={audioUrl}
              aria-label={`Preview ${audioFile.name}`}
              onLoadedMetadata={(event) => {
                const duration = event.currentTarget.duration;
                if (Number.isFinite(duration)) onAudioDuration(duration);
              }}
              onError={onPlaybackError}
              className="h-9 w-full"
            />
          )}
          {playbackError && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {playbackError}
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
