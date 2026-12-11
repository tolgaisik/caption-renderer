"use client";

import { useEffect, useRef, useState } from "react";
import {
  computeVisualStates,
  drawCaptionFrame,
} from "@/lib/caption-frame-renderer";
import type { CaptionSettings } from "@/lib/caption-settings";
import type { SrtEntry } from "@/lib/srt";
import type {
  EncodingProgress,
  ImageGenerationProgress,
  RenderResult,
  RenderStage,
} from "@/lib/video-render-types";

export type VideoRendererController = {
  stage: RenderStage;
  imageProgress: ImageGenerationProgress | null;
  encodingProgress: EncodingProgress | null;
  warnings: string[];
  error: string | null;
  logs: string[];
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  result: RenderResult | null;
  isRendering: boolean;
  isCancelling: boolean;
  render: () => void;
  cancel: () => void;
  download: () => void;
};

type RendererState = {
  stage: RenderStage;
  imageProgress: ImageGenerationProgress | null;
  encodingProgress: EncodingProgress | null;
  warnings: string[];
  error: string | null;
  logs: string[];
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  result: RenderResult | null;
};

const idleState: RendererState = {
  stage: "idle",
  imageProgress: null,
  encodingProgress: null,
  warnings: [],
  error: null,
  logs: [],
  elapsedMs: 0,
  estimatedRemainingMs: null,
  result: null,
};

const activeStages: RenderStage[] = ["loading", "generating-images", "encoding"];

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
};

type FfmpegLogEntry = {
  type: "stdout" | "stderr" | string;
  message: string;
};

type FfmpegProgressEntry = {
  progress: number;
  time: number;
};

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode the caption image."));
    }, "image/png");
  });
}

function computeScale(
  outputWidth: number,
  resolution: CaptionSettings["resolution"],
  previewWidth: number,
) {
  if (Number.isFinite(previewWidth) && previewWidth > 0) {
    return outputWidth / previewWidth;
  }
  return resolution === "1080x1920" ? outputWidth / 240 : outputWidth / 775;
}

function buildWarnings(entries: SrtEntry[]) {
  const warnings: string[] = [];
  const duration = entries.reduce(
    (latestEnd, entry) => Math.max(latestEnd, entry.end),
    0,
  );
  if (duration > 180) {
    warnings.push(
      "This video is over 3 minutes long. Rendering long videos can use a lot of memory and time in the browser.",
    );
  }
  if (entries.length > 500) {
    warnings.push(
      "This SRT has many words, so rendering will generate many frames and may take a while.",
    );
  }
  return warnings;
}

export function useVideoRenderer(
  settings: CaptionSettings,
  entries: SrtEntry[],
  previewWidth: number,
): VideoRendererController {
  const [state, setState] = useState<RendererState>(idleState);
  const [isCancelling, setIsCancelling] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const workerLoadingRef = useRef<Promise<Worker> | null>(null);
  const pendingRef = useRef(new Map<number, PendingRequest>());
  const requestIdRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const cancelRequestedRef = useRef(false);
  const renderingRef = useRef(false);
  const resultRef = useRef<RenderResult | null>(null);
  const totalFramesRef = useRef(0);
  const lastProgressRef = useRef(0);
  const lastProgressAtRef = useRef(0);
  const lastSpeedRef = useRef<number | null>(null);

  useEffect(() => {
    if (!activeStages.includes(state.stage)) return;

    const timerId = window.setInterval(() => {
      const startedAt = startedAtRef.current;
      if (startedAt !== null) {
        setState((current) => ({
          ...current,
          elapsedMs: performance.now() - startedAt,
        }));
      }
    }, 250);
    return () => window.clearInterval(timerId);
  }, [state.stage]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      for (const { reject } of pendingRef.current.values()) {
        reject(new Error("The renderer was unmounted."));
      }
      pendingRef.current.clear();
      const result = resultRef.current;
      if (result) {
        URL.revokeObjectURL(result.url);
        if (result.posterUrl) {
          URL.revokeObjectURL(result.posterUrl);
        }
      }
    },
    [],
  );

  function failPending(error: unknown) {
    for (const { reject } of pendingRef.current.values()) {
      reject(error);
    }
    pendingRef.current.clear();
  }

  function requestWorker(
    worker: Worker,
    id: number,
    type: string,
    data?: unknown,
  ): Promise<unknown> {
    return new Promise((resolve, reject) => {
      pendingRef.current.set(id, { resolve, reject });

      const removeListeners = () => {
        worker.removeEventListener("message", handleMessage);
        worker.removeEventListener("error", handleError);
      };

      const handleMessage = (event: MessageEvent) => {
        const message = event.data;
        if (!message || message.id !== id) return;
        removeListeners();
        pendingRef.current.delete(id);
        if (message.type === "ERROR") {
          reject(new Error(message.data));
        } else {
          resolve(message.data);
        }
      };

      const handleError = (event: ErrorEvent) => {
        removeListeners();
        pendingRef.current.delete(id);
        reject(
          new Error(
            event.message || "The FFmpeg worker stopped unexpectedly.",
          ),
        );
      };

      worker.addEventListener("message", handleMessage);
      worker.addEventListener("error", handleError);
      try {
        worker.postMessage({ id, type, data });
      } catch (error) {
        removeListeners();
        pendingRef.current.delete(id);
        reject(error);
      }
    });
  }

  function handleProgress(entry: FfmpegProgressEntry) {
    const totalFrames = totalFramesRef.current;
    if (totalFrames <= 0) return;

    const raw = Number.isFinite(entry.progress) ? entry.progress : 0;
    const progress = Math.min(1, Math.max(0, raw));
    const now = performance.now();
    const elapsedSinceLast = (now - lastProgressAtRef.current) / 1000;

    if (lastProgressAtRef.current === 0) {
      lastProgressRef.current = progress;
      lastProgressAtRef.current = now;
    } else if (elapsedSinceLast >= 0.25) {
      lastSpeedRef.current =
        ((progress - lastProgressRef.current) * totalFrames) / elapsedSinceLast;
      lastProgressRef.current = progress;
      lastProgressAtRef.current = now;
    }

    const speed = lastSpeedRef.current;
    setState((current) =>
      current.stage === "encoding"
        ? {
            ...current,
            encodingProgress: {
              encodedFrames: Math.round(progress * totalFrames),
              totalFrames,
              progress,
              speed,
            },
          }
        : current,
    );
  }

  function attachRuntimeListeners(worker: Worker) {
    worker.addEventListener("message", (event: MessageEvent) => {
      const message = event.data;
      if (!message || typeof message.id === "number") return;

      if (message.type === "LOG") {
        const entry = message.data as FfmpegLogEntry;
        const line =
          entry.type === "stderr"
            ? entry.message
            : `[${entry.type}] ${entry.message}`;
        if (typeof line === "string" && line.trim()) {
          setState((current) => ({
            ...current,
            logs: [...current.logs, line].slice(-200),
          }));
        }
      } else if (message.type === "PROGRESS") {
        handleProgress(message.data as FfmpegProgressEntry);
      }
    });
  }

  async function getWorker() {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      throw new Error("Web Workers are not supported in this browser.");
    }
    if (workerRef.current) return workerRef.current;
    if (workerLoadingRef.current) return workerLoadingRef.current;

    const load = (async () => {
      const worker = new Worker(
        new URL("../workers/ffmpeg.worker.js", import.meta.url),
        { name: "caption-maker-ffmpeg" },
      );
      attachRuntimeListeners(worker);
      const id = ++requestIdRef.current;
      await requestWorker(worker, id, "LOAD", {
        coreURL: "/ffmpeg/ffmpeg-core.js",
      });
      workerRef.current = worker;
      workerLoadingRef.current = null;
      return worker;
    })();

    workerLoadingRef.current = load;
    try {
      return await load;
    } catch (error) {
      workerLoadingRef.current = null;
      throw error;
    }
  }

  async function render() {
    if (renderingRef.current) return;
    renderingRef.current = true;
    cancelRequestedRef.current = false;
    setIsCancelling(false);
    const previousResult = resultRef.current;
    if (previousResult) {
      URL.revokeObjectURL(previousResult.url);
      if (previousResult.posterUrl) {
        URL.revokeObjectURL(previousResult.posterUrl);
      }
    }
    resultRef.current = null;
    startedAtRef.current = performance.now();
    lastProgressRef.current = 0;
    lastProgressAtRef.current = 0;
    lastSpeedRef.current = null;
    totalFramesRef.current = 0;

    const startedAt = startedAtRef.current;
    setState({ ...idleState, stage: "loading", warnings: buildWarnings(entries) });

    try {
      const worker = await getWorker();
      if (cancelRequestedRef.current) throw new Error("cancelled");

      const [width, height] = settings.resolution.split("x").map(Number);
      const duration = Math.max(
        0.1,
        entries.reduce((latestEnd, entry) => Math.max(latestEnd, entry.end), 0),
      );
      const totalFrames = Math.max(1, Math.round(duration * settings.frameRate));
      totalFramesRef.current = totalFrames;

      const scale = computeScale(width, settings.resolution, previewWidth);
      const states = computeVisualStates(entries, duration);
      if (states.length === 0) {
        throw new Error("There are no captions to render.");
      }

      const imageGenerationStart = performance.now();
      setState((current) => ({
        ...current,
        stage: "generating-images",
        imageProgress: { completed: 0, total: states.length },
      }));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Canvas 2D rendering is not supported in this browser.");
      }

      const writtenFiles: string[] = [];
      let posterBlob: Blob | null = null;

      for (let i = 0; i < states.length; i += 1) {
        if (cancelRequestedRef.current) throw new Error("cancelled");
        const visualState = states[i];
        drawCaptionFrame(context, {
          width,
          height,
          entries,
          activeIndex: visualState.activeIndex,
          settings,
          scale,
        });

        const blob = await canvasToBlob(canvas);
        if (posterBlob === null && visualState.activeIndex >= 0) {
          posterBlob = blob;
        }
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const fileName = `state_${String(i).padStart(4, "0")}.png`;
        await requestWorker(worker, ++requestIdRef.current, "WRITE_FILE", {
          path: fileName,
          data: bytes,
        });
        writtenFiles.push(fileName);

        setState((current) =>
          current.stage === "generating-images"
            ? {
                ...current,
                imageProgress: { completed: i + 1, total: states.length },
              }
            : current,
        );
      }

      const imageGenerationMs = performance.now() - imageGenerationStart;
      const outputFileName = "output.mov";
      const posterUrl = posterBlob ? URL.createObjectURL(posterBlob) : null;

      const inputArgs: string[] = [];
      for (let i = 0; i < states.length; i += 1) {
        const holdSeconds = Math.max(0.001, states[i].end - states[i].start);
        inputArgs.push(
          "-framerate",
          String(settings.frameRate),
          "-loop",
          "1",
          "-t",
          holdSeconds.toFixed(6),
          "-i",
          writtenFiles[i],
        );
      }

      const filterInputs = states
        .map((_, index) => `[${index}:v]`)
        .join("");
      const filterGraph = `${filterInputs}concat=n=${states.length}:v=1:a=0[outv]`;

      const encodingStart = performance.now();
      setState((current) => ({
        ...current,
        stage: "encoding",
        encodingProgress: {
          encodedFrames: 0,
          totalFrames,
          progress: 0,
          speed: null,
        },
      }));

      const returnCode = await requestWorker(
        worker,
        ++requestIdRef.current,
        "EXEC",
        {
          args: [
            ...inputArgs,
            "-filter_complex",
            filterGraph,
            "-map",
            "[outv]",
            "-c:v",
            "prores_ks",
            "-profile:v",
            "4",
            "-pix_fmt",
            "yuva444p10le",
            "-r",
            String(settings.frameRate),
            "-y",
            outputFileName,
          ],
          timeout: -1,
        },
      );
      if (returnCode !== 0) {
        throw new Error(
          `FFmpeg exited with code ${returnCode}. Check the FFmpeg log below.`,
        );
      }
      const encodingMs = performance.now() - encodingStart;

      const output = await requestWorker(worker, ++requestIdRef.current, "READ_FILE", {
        path: outputFileName,
      });
      if (!(output instanceof Uint8Array) || output.byteLength === 0) {
        throw new Error("FFmpeg did not produce a video file.");
      }

      const videoBytes = new Uint8Array(output);
      const blob = new Blob([videoBytes], { type: "video/quicktime" });
      const url = URL.createObjectURL(blob);
      const totalMs = performance.now() - startedAt;
      const result: RenderResult = {
        url,
        fileName: "captions.mov",
        posterUrl,
        stats: {
          width,
          height,
          frameRate: settings.frameRate,
          durationSeconds: duration,
          totalFrames,
          imageCount: states.length,
          imageGenerationMs: Math.round(imageGenerationMs),
          encodingMs: Math.round(encodingMs),
          totalMs: Math.round(totalMs),
          fileSizeBytes: output.byteLength,
        },
      };
      resultRef.current = result;

      for (const fileName of writtenFiles) {
        try {
          await requestWorker(worker, ++requestIdRef.current, "DELETE_FILE", {
            path: fileName,
          });
        } catch {
          // best-effort cleanup; a missing file should not fail the render
        }
      }
      try {
        await requestWorker(worker, ++requestIdRef.current, "DELETE_FILE", {
          path: outputFileName,
        });
      } catch {
        // best-effort cleanup
      }

      startedAtRef.current = null;
      setState((current) => ({
        ...current,
        stage: "completed",
        result,
        imageProgress: null,
        encodingProgress: null,
        elapsedMs: totalMs,
      }));
    } catch (error) {
      const cancelled = cancelRequestedRef.current;
      startedAtRef.current = null;
      setState((current) => ({
        ...current,
        stage: cancelled ? "cancelled" : "error",
        error: cancelled
          ? null
          : error instanceof Error
            ? error.message
            : "Rendering failed. Check the FFmpeg log below.",
        imageProgress: null,
        encodingProgress: null,
      }));
      if (cancelled) {
        setIsCancelling(false);
      } else {
        workerRef.current?.terminate();
        workerRef.current = null;
        workerLoadingRef.current = null;
      }
    } finally {
      renderingRef.current = false;
    }
  }

  function cancel() {
    if (!renderingRef.current) return;
    cancelRequestedRef.current = true;
    setIsCancelling(true);
    startedAtRef.current = null;
    failPending(new Error("cancelled"));
    workerRef.current?.terminate();
    workerRef.current = null;
    workerLoadingRef.current = null;
    setState((current) => ({
      ...current,
      stage: "cancelled",
      imageProgress: null,
      encodingProgress: null,
      elapsedMs: 0,
    }));
    setIsCancelling(false);
  }

  function download() {
    const result = resultRef.current;
    if (!result) return;
    const link = document.createElement("a");
    link.href = result.url;
    link.download = result.fileName;
    document.body.append(link);
    link.click();
    link.remove();
  }

  function computeEstimatedRemaining() {
    const startedAt = startedAtRef.current;
    if (startedAt === null) return null;
    const elapsed = performance.now() - startedAt;

    if (
      state.stage === "generating-images" &&
      state.imageProgress &&
      state.imageProgress.total > 0 &&
      state.imageProgress.completed > 0
    ) {
      return (
        (elapsed / state.imageProgress.completed) *
        (state.imageProgress.total - state.imageProgress.completed)
      );
    }
    if (
      state.stage === "encoding" &&
      state.encodingProgress?.progress != null &&
      state.encodingProgress.progress > 0
    ) {
      return (
        (elapsed / state.encodingProgress.progress) *
        (1 - state.encodingProgress.progress)
      );
    }
    return null;
  }

  return {
    stage: state.stage,
    imageProgress: state.imageProgress,
    encodingProgress: state.encodingProgress,
    warnings: state.warnings,
    error: state.error,
    logs: state.logs,
    elapsedMs: state.elapsedMs,
    estimatedRemainingMs: computeEstimatedRemaining(),
    result: state.result,
    isRendering: activeStages.includes(state.stage),
    isCancelling,
    render,
    cancel,
    download,
  };
}
