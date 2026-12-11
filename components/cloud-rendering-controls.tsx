"use client";

import {
  Download,
  Film,
  Info,
  LoaderCircle,
  Server,
  X,
} from "lucide-react";
import type { CloudRendererController, CloudRenderStage } from "@/hooks/use-cloud-renderer";
import { formatDuration, formatFileSize } from "@/lib/audio-processing";
import { Button } from "@/components/ui/button";

type CloudRenderingBodyProps = {
  renderer: CloudRendererController;
  onRender: () => void;
  hasCaptions: boolean;
  srtError: string | null;
};

function formatProcessingTime(milliseconds: number) {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return "—";
  return milliseconds < 1000
    ? `${Math.round(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(2)} s`;
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function cloudStageLabel(stage: CloudRenderStage): string {
  switch (stage) {
    case "checking":
      return "Checking server…";
    case "queued":
      return "Queued";
    case "processing":
      return "Processing on server";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    case "error":
      return "Failed";
    default:
      return "Ready";
  }
}

export function CloudRenderingBody({
  renderer,
  onRender,
  hasCaptions,
  srtError,
}: CloudRenderingBodyProps) {
  const disabledReason = renderer.isRendering
    ? "A render is already in progress."
    : !renderer.configured
      ? "Cloud rendering is not configured. Set NEXT_PUBLIC_RENDERER_API_URL."
      : !hasCaptions
        ? "Add word-level captions before rendering."
        : srtError
          ? "Fix the SRT validation issues before rendering."
          : null;
  const canRender = disabledReason === null;
  const progressPercent =
    renderer.stage === "completed" ? 100 : Math.round(renderer.progress * 100);
  const jobStats = renderer.job?.stats ?? null;

  const resultRows: [string, string][] = [];
  if (renderer.result) {
    resultRows.push(["File", renderer.result.fileName]);
    resultRows.push(["File size", formatFileSize(renderer.result.sizeBytes)]);
  }
  if (jobStats) {
    resultRows.push(
      ["Output resolution", `${jobStats.width} × ${jobStats.height}`],
      ["Output frame rate", `${jobStats.fps} FPS`],
      ["Video duration", formatDuration(jobStats.duration_seconds)],
      ["Output frames", `${jobStats.total_frames}`],
      ["FFmpeg render", formatProcessingTime(jobStats.ffmpeg_render_ms)],
      [
        "Total processing",
        formatProcessingTime(jobStats.total_processing_ms),
      ],
      ["Encoder", jobStats.encoder],
      ["Transparency", jobStats.transparency_verified ? "Verified" : "Not verified"],
    );
  }

  return (
    <div className="space-y-4">
      {!renderer.configured && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
        >
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Cloud rendering is not configured. Add{" "}
            <code className="rounded bg-black/5 px-1 dark:bg-white/10">
              NEXT_PUBLIC_RENDERER_API_URL
            </code>{" "}
            to your environment and restart the dev server.
          </span>
        </div>
      )}

      {renderer.health && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-[#e5e7e9] bg-[#fafbfc] px-3 py-2 text-[11px] text-[#6f747c] dark:border-[#34383e] dark:bg-[#1b1d20] dark:text-[#a7abb3]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Server aria-hidden="true" className="size-3.5" />
            FFmpeg {renderer.health.ffmpeg.version ?? "available"}
          </span>
          <span>ProRes: {renderer.health.ffmpeg.prores_ks ? "yes" : "no"}</span>
          <span>VP9: {renderer.health.ffmpeg.libvpx_vp9 ? "yes" : "no"}</span>
          <span>libass: {renderer.health.ffmpeg.libass ? "yes" : "no"}</span>
        </div>
      )}

      {renderer.stage === "error" && renderer.error && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          <p className="min-w-0 flex-1">{renderer.error}</p>
          <Button
            className="min-h-7 px-2 py-1 text-xs"
            onClick={onRender}
            disabled={!canRender}
          >
            Try again
          </Button>
        </div>
      )}

      {renderer.stage === "cancelled" && (
        <p
          role="status"
          className="rounded-md border border-[#e5e7e9] bg-[#fafbfc] px-3 py-2 text-xs text-[#6f747c] dark:border-[#34383e] dark:bg-[#1b1d20] dark:text-[#a7abb3]"
        >
          Rendering cancelled.
        </p>
      )}

      {renderer.isRendering && (
        <div className="space-y-2 rounded-md border border-[#e5e7e9] p-3 dark:border-[#34383e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              role="status"
              className="inline-flex items-center gap-2 text-xs font-medium text-[#3d4148] dark:text-[#dfe2e6]"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
              {cloudStageLabel(renderer.stage)}
            </span>
            <span className="text-xs tabular-nums text-[#737780] dark:text-[#a1a5ad]">
              {formatPercent(renderer.progress)}
            </span>
          </div>
          <progress
            aria-label="Cloud render progress"
            max={100}
            value={progressPercent}
            className="h-1.5 w-full accent-[#34383e] dark:accent-[#c8ccd2]"
          />
          {renderer.serverStage && (
            <p className="text-[11px] text-[#858a92] dark:text-[#969ba3]">
              Server stage: {renderer.serverStage}
            </p>
          )}
        </div>
      )}

      {renderer.result && (
        <div className="space-y-3 rounded-md border border-[#e5e7e9] p-3 dark:border-[#34383e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold">Rendered video</h3>
            <span className="text-[11px] text-[#777c84] dark:text-[#9b9fa7]">
              MOV · ProRes 4444 · transparent background
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
            {resultRows.map(([label, value]) => (
              <div key={label}>
                <dt className="text-[#858a92] dark:text-[#969ba3]">{label}</dt>
                <dd className="mt-0.5 break-all font-medium tabular-nums">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="flex flex-col gap-4 border-t border-[#eceef0] pt-4 dark:border-[#292c30] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#777c84] dark:text-[#9b9fa7]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`size-1.5 rounded-full ${
                renderer.stage === "error"
                  ? "bg-red-500"
                  : renderer.stage === "completed"
                    ? "bg-emerald-500"
                    : "bg-[#aeb3ba]"
              }`}
            />
            Progress: {formatPercent(renderer.progress)}
          </span>
          <span className="tabular-nums">
            Elapsed: {formatDuration(renderer.elapsedMs / 1000)}
          </span>
          <span className="tabular-nums">
            Estimated remaining:{" "}
            {renderer.estimatedRemainingMs !== null
              ? formatDuration(renderer.estimatedRemainingMs / 1000)
              : "—"}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {renderer.isRendering ? (
            <Button
              onClick={renderer.cancel}
              disabled={renderer.isCancelling}
              title="Stop the current render job"
            >
              {renderer.isCancelling ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <X aria-hidden="true" className="size-4" />
              )}
              {renderer.isCancelling ? "Cancelling…" : "Cancel rendering"}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={onRender}
              disabled={!canRender}
              title={
                disabledReason ??
                "Render a transparent ProRes 4444 MOV on the server"
              }
            >
              <Film aria-hidden="true" className="size-4" />
              {renderer.stage === "completed" ? "Render again" : "Render video"}
            </Button>
          )}
          <Button
            onClick={renderer.download}
            disabled={!renderer.result}
            title={
              renderer.result
                ? `Download ${renderer.result.fileName}`
                : "No rendered video is available yet"
            }
          >
            <Download aria-hidden="true" className="size-4" />
            Download video
          </Button>
        </div>
      </div>

      {renderer.stage !== "error" && renderer.stage !== "cancelled" && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md bg-[#f6f7f8] px-3 py-2 text-xs text-[#727780] dark:bg-[#1d2024] dark:text-[#a7abb3]"
        >
          <Info aria-hidden="true" className="size-3.5 shrink-0" />
          {renderer.stage === "completed"
            ? "Rendering complete. Download the ProRes 4444 MOV with a transparent background."
            : renderer.isRendering
              ? "Rendering on the server. You can close this tab; the job continues."
              : disabledReason ??
                "Ready to render a transparent ProRes 4444 MOV on the server."}
        </div>
      )}
    </div>
  );
}
