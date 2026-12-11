"use client";

import {
  Check,
  ChevronDown,
  Circle,
  Cloud,
  Cpu,
  Download,
  Film,
  Info,
  LoaderCircle,
  TriangleAlert,
  X,
} from "lucide-react";
import type { CloudRendererController } from "@/hooks/use-cloud-renderer";
import type { VideoRendererController } from "@/hooks/use-video-renderer";
import { formatDuration, formatFileSize } from "@/lib/audio-processing";
import { renderStageSequence } from "@/lib/video-render-types";
import type { RenderStage } from "@/lib/video-render-types";
import { Button } from "@/components/ui/button";
import { CloudRenderingBody } from "@/components/cloud-rendering-controls";

export type RenderingMode = "local" | "cloud";

type RenderingControlsProps = {
  mode: RenderingMode;
  onModeChange: (mode: RenderingMode) => void;
  renderer: VideoRendererController;
  cloudRenderer: CloudRendererController;
  onRender: () => void;
  onCloudRender: () => void;
  hasCaptions: boolean;
  srtError: string | null;
};

const modes = [
  {
    id: "local",
    label: "Local rendering",
    description: "Process the video directly on your computer.",
    Icon: Cpu,
    available: true,
  },
  {
    id: "cloud",
    label: "Cloud rendering",
    description: "Process the video using a remote server.",
    Icon: Cloud,
    available: true,
  },
] as const;

function formatProcessingTime(milliseconds: number) {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return "—";
  return milliseconds < 1000
    ? `${Math.round(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(2)} s`;
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function getStageIndex(stage: RenderStage) {
  return renderStageSequence.findIndex((entry) => entry.id === stage);
}

export function RenderingControls({
  mode,
  onModeChange,
  renderer,
  cloudRenderer,
  onRender,
  onCloudRender,
  hasCaptions,
  srtError,
}: RenderingControlsProps) {
  const stageIndex = getStageIndex(renderer.stage);
  const activeStage =
    stageIndex >= 0 ? renderStageSequence[stageIndex] : undefined;

  const imageProgress = renderer.imageProgress;
  const encodingProgress = renderer.encodingProgress;

  const measurableProgress =
    renderer.stage === "generating-images" &&
    imageProgress &&
    imageProgress.total > 0
      ? imageProgress.completed / imageProgress.total
      : renderer.stage === "encoding" && encodingProgress?.progress != null
        ? encodingProgress.progress
        : renderer.stage === "completed"
          ? 1
          : null;

  const disabledReason = renderer.isRendering
    ? "A render is already in progress."
    : !hasCaptions
      ? "Add word-level captions before rendering."
      : srtError
        ? "Fix the SRT validation issues before rendering."
        : null;
  const canRender = disabledReason === null;

  const modeSelector = (
    <>
      <p className="text-xs text-[#737780] dark:text-[#9b9fa7]">
        Choose where your video will be processed.
      </p>
      <div className="grid gap-3 sm:grid-cols-2" aria-label="Rendering mode">
        {modes.map(({ id, label, description, Icon, available }) => {
          const selected = mode === id;
          const isModeBusy =
            id === "cloud" ? cloudRenderer.isRendering : renderer.isRendering;
          const notConfigured = id === "cloud" && !cloudRenderer.configured;
          return (
            <button
              type="button"
              key={id}
              aria-pressed={selected}
              disabled={!available || isModeBusy}
              onClick={() => available && onModeChange(id)}
              className={`flex min-h-[82px] items-start gap-3 rounded-md border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed ${
                selected
                  ? "border-[#aeb3ba] bg-[#f7f8f9] dark:border-[#646b75] dark:bg-[#202328]"
                  : "border-[#e3e5e8] bg-white hover:bg-[#fafbfc] dark:border-[#34383e] dark:bg-[#17191c] dark:hover:bg-[#1d2024]"
              } ${available ? "" : "opacity-60"}`}
            >
              <Icon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-[#5d626a] dark:text-[#b4b8c0]"
              />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {label}
                  {notConfigured && (
                    <span className="rounded border border-[#e0e2e6] px-1.5 py-0.5 text-[10px] font-normal uppercase tracking-[0.06em] text-[#7b8088] dark:border-[#3c4047] dark:text-[#a3a8b0]">
                      Not configured
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-xs leading-4 text-[#777c84] dark:text-[#9b9fa7]">
                  {description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );

  if (mode === "cloud") {
    return (
      <div className="space-y-4">
        {modeSelector}
        <CloudRenderingBody
          renderer={cloudRenderer}
          onRender={onCloudRender}
          hasCaptions={hasCaptions}
          srtError={srtError}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {modeSelector}

      {renderer.warnings.length > 0 && (
        <div
          role="status"
          className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
        >
          {renderer.warnings.map((warning) => (
            <p key={warning} className="flex items-start gap-2">
              <TriangleAlert
                aria-hidden="true"
                className="mt-0.5 size-3.5 shrink-0"
              />
              {warning}
            </p>
          ))}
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
          Rendering cancelled. Temporary files were removed.
        </p>
      )}

      {renderer.isRendering && (
        <div className="space-y-3 rounded-md border border-[#e5e7e9] p-3 dark:border-[#34383e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              role="status"
              className="inline-flex items-center gap-2 text-xs font-medium text-[#3d4148] dark:text-[#dfe2e6]"
            >
              <LoaderCircle
                aria-hidden="true"
                className="size-3.5 animate-spin"
              />
              {activeStage?.label ?? "Rendering"}
            </span>
            <span className="text-xs tabular-nums text-[#737780] dark:text-[#a1a5ad]">
              {measurableProgress !== null
                ? formatPercent(measurableProgress)
                : "—"}
            </span>
          </div>

          <ol className="grid gap-x-3 gap-y-1.5 text-[11px] sm:grid-cols-2">
            {renderStageSequence.map((stage, index) => {
              const done =
                renderer.stage === "completed" ||
                (stageIndex >= 0 && index < stageIndex);
              const current =
                renderer.stage !== "completed" && index === stageIndex;
              return (
                <li
                  key={stage.id}
                  aria-current={current ? "step" : undefined}
                  className={`flex min-w-0 items-center gap-1.5 ${
                    current
                      ? "font-medium text-[#34383e] dark:text-[#e8eaed]"
                      : done
                        ? "text-[#687d69] dark:text-[#9fb5a0]"
                        : "text-[#9a9ea5] dark:text-[#777d86]"
                  }`}
                >
                  {done ? (
                    <Check aria-hidden="true" className="size-3.5 shrink-0" />
                  ) : current ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-3.5 shrink-0 animate-spin"
                    />
                  ) : (
                    <Circle aria-hidden="true" className="size-3 shrink-0" />
                  )}
                  <span className="truncate">{stage.label}</span>
                </li>
              );
            })}
          </ol>

          {renderer.stage === "generating-images" && imageProgress && (
            <div className="space-y-1">
              <div className="flex justify-between gap-3 text-[11px] text-[#858a92] dark:text-[#969ba3]">
                <span>
                  Caption images: {imageProgress.completed} /{" "}
                  {imageProgress.total}
                </span>
                <span className="tabular-nums">
                  {imageProgress.total > 0
                    ? formatPercent(
                        imageProgress.completed / imageProgress.total,
                      )
                    : "—"}
                </span>
              </div>
              <progress
                aria-label="Caption image generation progress"
                max={Math.max(1, imageProgress.total)}
                value={imageProgress.completed}
                className="h-1.5 w-full accent-[#34383e] dark:accent-[#c8ccd2]"
              />
            </div>
          )}

          {renderer.stage === "encoding" && encodingProgress && (
            <div className="space-y-2">
              <div className="flex justify-between gap-3 text-[11px] text-[#858a92] dark:text-[#969ba3]">
                <span className="tabular-nums">
                  Encoded frames: {encodingProgress.encodedFrames} /{" "}
                  {encodingProgress.totalFrames}
                </span>
                <span className="tabular-nums">
                  {encodingProgress.speed !== null
                    ? `${encodingProgress.speed.toFixed(2)}× speed`
                    : "Measuring speed…"}
                </span>
              </div>
              <progress
                aria-label="Video encoding progress"
                max={100}
                value={
                  encodingProgress.progress !== null
                    ? encodingProgress.progress * 100
                    : undefined
                }
                className="h-1.5 w-full accent-[#34383e] dark:accent-[#c8ccd2]"
              />
            </div>
          )}
        </div>
      )}

      {renderer.logs.length > 0 && (
        <details className="group rounded-md border border-[#e5e7e9] dark:border-[#34383e]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-[#555a62] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-[#b6bbc3]">
            FFmpeg log ({renderer.logs.length} lines)
            <ChevronDown
              aria-hidden="true"
              className="size-3.5 transition-transform group-open:rotate-180"
            />
          </summary>
          <pre className="max-h-56 overflow-auto border-t border-[#eceef0] px-3 py-2 font-mono text-[11px] leading-4 text-[#5c6169] dark:border-[#292c30] dark:text-[#a9adb5]">
            {renderer.logs.join("\n")}
          </pre>
        </details>
      )}

      {renderer.result && (
        <div className="space-y-3 rounded-md border border-[#e5e7e9] p-3 dark:border-[#34383e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold">Rendered video</h3>
            <span className="text-[11px] text-[#777c84] dark:text-[#9b9fa7]">
              ProRes 4444 MOV · transparent background · no audio
            </span>
          </div>
          <div className="checkerboard flex items-center justify-center rounded-md border border-[#e3e5e8] p-3 dark:border-[#34383e]">
            {renderer.result.posterUrl ? (
              <div
                role="img"
                aria-label="Preview of a rendered transparent caption frame"
                className="rounded-sm bg-[length:contain] bg-center bg-no-repeat"
                style={{
                  width: "100%",
                  maxWidth: `${Math.round(
                    (360 * renderer.result.stats.width) /
                      renderer.result.stats.height,
                  )}px`,
                  aspectRatio: `${renderer.result.stats.width} / ${renderer.result.stats.height}`,
                  backgroundImage: `url(${renderer.result.posterUrl})`,
                }}
              />
            ) : (
              <p className="px-4 py-10 text-center text-xs text-[#858a92] dark:text-[#969ba3]">
                No preview frame available.
              </p>
            )}
          </div>
          <p className="text-[11px] leading-4 text-[#858a92] dark:text-[#969ba3]">
            ProRes 4444 MOV files can&apos;t be played in most browsers. The
            frame above shows the rendered caption over a transparent
            background — download the MOV to view the full video.
          </p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
            {[
              [
                "Output resolution",
                `${renderer.result.stats.width} × ${renderer.result.stats.height}`,
              ],
              ["Output frame rate", `${renderer.result.stats.frameRate} FPS`],
              [
                "Video duration",
                formatDuration(renderer.result.stats.durationSeconds),
              ],
              ["Output frames", `${renderer.result.stats.totalFrames}`],
              ["Caption images", `${renderer.result.stats.imageCount}`],
              [
                "Image generation",
                formatProcessingTime(renderer.result.stats.imageGenerationMs),
              ],
              [
                "FFmpeg encoding",
                formatProcessingTime(renderer.result.stats.encodingMs),
              ],
              [
                "Total rendering",
                formatProcessingTime(renderer.result.stats.totalMs),
              ],
              ["File size", formatFileSize(renderer.result.stats.fileSizeBytes)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-[#858a92] dark:text-[#969ba3]">{label}</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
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
            Progress:{" "}
            {measurableProgress !== null
              ? formatPercent(measurableProgress)
              : "0%"}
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
              title={disabledReason ?? "Render a transparent ProRes 4444 MOV"}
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
            ? "Rendering complete. The ProRes 4444 MOV file keeps a fully transparent background."
            : renderer.isRendering
              ? "Rendering in your browser. Keep this tab open until it finishes."
              : disabledReason ??
                "Ready to render a transparent ProRes 4444 MOV with FFmpeg.wasm."}
        </div>
      )}
    </div>
  );
}
