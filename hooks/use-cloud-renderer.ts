"use client";

import { useEffect, useRef, useState } from "react";
import {
  createCaptionRendererClient,
  type HealthResponse,
  type RenderJob,
  type RenderRequest,
} from "@/lib/api";

export type CloudRenderStage =
  | "idle"
  | "checking"
  | "queued"
  | "processing"
  | "completed"
  | "cancelled"
  | "error";

export type CloudRenderResult = {
  url: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

export type CloudRendererController = {
  configured: boolean;
  stage: CloudRenderStage;
  progress: number;
  serverStage: string | null;
  job: RenderJob | null;
  health: HealthResponse | null;
  error: string | null;
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  result: CloudRenderResult | null;
  isRendering: boolean;
  isCancelling: boolean;
  render: (request: RenderRequest) => void;
  cancel: () => void;
  download: () => void;
  checkHealth: () => void;
};

type CloudRendererState = {
  stage: CloudRenderStage;
  progress: number;
  serverStage: string | null;
  job: RenderJob | null;
  health: HealthResponse | null;
  error: string | null;
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  result: CloudRenderResult | null;
};

const idleState: CloudRendererState = {
  stage: "idle",
  progress: 0,
  serverStage: null,
  job: null,
  health: null,
  error: null,
  elapsedMs: 0,
  estimatedRemainingMs: null,
  result: null,
};

const activeStages: CloudRenderStage[] = ["checking", "queued", "processing"];
const POLL_INTERVAL_MS = 1000;

function delay(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Cloud rendering failed. Check the server and try again.";
}

export function useCloudRenderer(): CloudRendererController {
  const baseUrl =
    (process.env.NEXT_PUBLIC_RENDERER_API_URL ?? "").trim().replace(/\/+$/, "");
  const configured = baseUrl.length > 0;

  const [state, setState] = useState<CloudRendererState>(idleState);
  const [isCancelling, setIsCancelling] = useState(false);

  const clientRef = useRef(
    configured ? createCaptionRendererClient(baseUrl) : null,
  );
  const jobIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const cancelRequestedRef = useRef(false);
  const renderingRef = useRef(false);
  const resultRef = useRef<CloudRenderResult | null>(null);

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
      if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    },
    [],
  );

  function getClient() {
    if (!configured || !clientRef.current) {
      throw new Error(
        "Cloud rendering is not configured. Set NEXT_PUBLIC_RENDERER_API_URL.",
      );
    }
    return clientRef.current;
  }

  function setResult(result: CloudRenderResult | null) {
    if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    resultRef.current = result;
  }

  function applyJob(job: RenderJob) {
    setState((current) => ({
      ...current,
      job,
      progress: Number.isFinite(job.progress) ? job.progress : current.progress,
      serverStage: job.stage || current.serverStage,
      estimatedRemainingMs:
        job.eta_seconds != null && job.eta_seconds > 0
          ? job.eta_seconds * 1000
          : null,
    }));
  }

  async function render(request: RenderRequest) {
    if (renderingRef.current) return;
    renderingRef.current = true;
    cancelRequestedRef.current = false;
    setIsCancelling(false);
    jobIdRef.current = null;
    startedAtRef.current = performance.now();
    setResult(null);
    setState({
      ...idleState,
      stage: "checking",
    });

    try {
      const client = getClient();
      const job = await client.createRender(request);
      jobIdRef.current = job.job_id;
      startedAtRef.current = performance.now();
      setState((current) => ({
        ...current,
        stage: job.status === "processing" ? "processing" : "queued",
        job,
        progress: job.progress ?? 0,
        serverStage: job.stage,
        estimatedRemainingMs:
          job.eta_seconds != null && job.eta_seconds > 0
            ? job.eta_seconds * 1000
            : null,
      }));

      while (!cancelRequestedRef.current) {
        await delay(POLL_INTERVAL_MS);
        const latest = await client.getRender(job.job_id);
        jobIdRef.current = latest.job_id;
        applyJob(latest);

        if (latest.status === "completed") {
          const downloaded = await client.downloadRender(latest.job_id);
          const url = URL.createObjectURL(downloaded.blob);
          const result: CloudRenderResult = {
            url,
            fileName: downloaded.filename,
            contentType: downloaded.contentType,
            sizeBytes: downloaded.blob.size,
          };
          setResult(result);
          startedAtRef.current = null;
          setState((current) => ({
            ...current,
            stage: "completed",
            progress: 1,
            job: latest,
            result,
            error: null,
          }));
          return;
        }

        if (latest.status === "failed") {
          throw new Error(latest.error ?? "Cloud rendering failed.");
        }

        if (latest.status === "cancelled") {
          startedAtRef.current = null;
          setState((current) => ({ ...current, stage: "cancelled" }));
          return;
        }

        setState((current) => ({
          ...current,
          stage: latest.status === "processing" ? "processing" : "queued",
        }));
      }

      startedAtRef.current = null;
      setState((current) => ({ ...current, stage: "cancelled" }));
    } catch (error) {
      const cancelled = cancelRequestedRef.current;
      startedAtRef.current = null;
      setState((current) => ({
        ...current,
        stage: cancelled ? "cancelled" : "error",
        error: cancelled ? null : errorMessage(error),
      }));
      if (cancelled) setIsCancelling(false);
    } finally {
      renderingRef.current = false;
    }
  }

  async function cancel() {
    const jobId = jobIdRef.current;
    if (!renderingRef.current || !jobId) return;
    cancelRequestedRef.current = true;
    setIsCancelling(true);
    try {
      await getClient().deleteRender(jobId);
    } catch {
      // Best effort; the server may already have finished the job.
    }
    startedAtRef.current = null;
    setState((current) => ({ ...current, stage: "cancelled" }));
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

  async function checkHealth() {
    if (!configured) return;
    try {
      const health = await getClient().health();
      setState((current) => ({ ...current, health }));
    } catch {
      // Ignore pre-flight failures; render() surfaces connection errors.
    }
  }

  return {
    configured,
    stage: state.stage,
    progress: state.progress,
    serverStage: state.serverStage,
    job: state.job,
    health: state.health,
    error: state.error,
    elapsedMs: state.elapsedMs,
    estimatedRemainingMs: state.estimatedRemainingMs,
    result: state.result,
    isRendering: activeStages.includes(state.stage),
    isCancelling,
    render,
    cancel,
    download,
    checkHealth,
  };
}
