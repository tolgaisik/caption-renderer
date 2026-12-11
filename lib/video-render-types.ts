export type RenderStage =
  | "idle"
  | "loading"
  | "generating-images"
  | "encoding"
  | "completed"
  | "cancelled"
  | "error";

export const renderStageSequence = [
  { id: "loading", label: "Loading FFmpeg" },
  { id: "generating-images", label: "Generating caption images" },
  { id: "encoding", label: "Encoding ProRes 4444" },
  { id: "completed", label: "Completed" },
] as const satisfies ReadonlyArray<{ id: RenderStage; label: string }>;

export type ImageGenerationProgress = {
  completed: number;
  total: number;
};

export type EncodingProgress = {
  encodedFrames: number;
  totalFrames: number;
  progress: number | null;
  speed: number | null;
};

export type RenderResultStats = {
  width: number;
  height: number;
  frameRate: number;
  durationSeconds: number;
  totalFrames: number;
  imageCount: number;
  imageGenerationMs: number;
  encodingMs: number;
  totalMs: number;
  fileSizeBytes: number;
};

export type RenderResult = {
  url: string;
  fileName: string;
  posterUrl: string | null;
  stats: RenderResultStats;
};
