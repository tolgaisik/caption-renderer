"use client";

import { useEffect, useRef, useState } from "react";
import { decodeAudioToMono16k } from "@/lib/audio-processing";
import { generateSrtContent, validateSrtContent } from "@/lib/srt";
import type {
  TranscriptionLanguage,
  TranscriptionWorkerResponse,
} from "@/lib/transcription-protocol";

export type TranscriptionStage =
  | "idle"
  | "preparing-audio"
  | "downloading-model"
  | "initializing-whisper"
  | "transcribing-audio"
  | "generating-srt"
  | "completed"
  | "error";

export type TranscriptionStats = {
  audioDuration: number;
  modelLoadingMs: number;
  transcriptionMs: number;
  totalProcessingMs: number;
  generatedWords: number;
  realTimeFactor: number;
};

type ModelProgress = {
  progress: number;
  file: string | null;
  loaded: number | null;
  total: number | null;
};

type TranscriptionState = {
  stage: TranscriptionStage;
  modelProgress: ModelProgress | null;
  elapsedMs: number;
  audioDuration: number | null;
  stats: TranscriptionStats | null;
  error: string | null;
};

const initialState: TranscriptionState = {
  stage: "idle",
  modelProgress: null,
  elapsedMs: 0,
  audioDuration: null,
  stats: null,
  error: null,
};

const activeStages: TranscriptionStage[] = [
  "preparing-audio",
  "downloading-model",
  "initializing-whisper",
  "transcribing-audio",
  "generating-srt",
];

export function useTranscription() {
  const [state, setState] = useState(initialState);
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);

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
    },
    [],
  );

  function getWorker() {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      throw new Error("Web Workers are not supported in this browser.");
    }

    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL("../workers/transcription.worker.ts", import.meta.url),
        { type: "module", name: "caption-maker-transcription" },
      );
    }
    return workerRef.current;
  }

  async function transcribe(
    file: File,
    language: TranscriptionLanguage,
  ): Promise<string | null> {
    const requestId = ++requestIdRef.current;
    const startedAt = performance.now();
    startedAtRef.current = startedAt;
    setState({
      stage: "preparing-audio",
      modelProgress: null,
      elapsedMs: 0,
      audioDuration: null,
      stats: null,
      error: null,
    });

    try {
      const preparedAudio = await decodeAudioToMono16k(file);
      setState((current) => ({
        ...current,
        stage: "initializing-whisper",
        audioDuration: preparedAudio.duration,
      }));

      const worker = getWorker();
      const result = await new Promise<{
        output: Extract<TranscriptionWorkerResponse, { type: "result" }>["output"];
        modelLoadingMs: number;
        transcriptionMs: number;
      }>((resolve, reject) => {
        const removeListeners = () => {
          worker.removeEventListener("message", handleMessage);
          worker.removeEventListener("error", handleError);
        };

        const handleMessage = (
          event: MessageEvent<TranscriptionWorkerResponse>,
        ) => {
          const message = event.data;
          if (message.requestId !== requestId) return;

          if (message.type === "stage") {
            const stageByWorkerStage = {
              "downloading-model": "downloading-model",
              "initializing-whisper": "initializing-whisper",
              "transcribing-audio": "transcribing-audio",
            } satisfies Record<
              Extract<
                TranscriptionWorkerResponse,
                { type: "stage" }
              >["stage"],
              TranscriptionStage
            >;
            setState((current) => ({
              ...current,
              stage: stageByWorkerStage[message.stage],
            }));
          } else if (message.type === "model-progress") {
            setState((current) => ({
              ...current,
              stage: "downloading-model",
              modelProgress: {
                progress: message.progress,
                file: message.file,
                loaded: message.loaded,
                total: message.total,
              },
            }));
          } else if (message.type === "result") {
            removeListeners();
            resolve({
              output: message.output,
              modelLoadingMs: message.modelLoadingMs,
              transcriptionMs: message.transcriptionMs,
            });
          } else if (message.type === "error") {
            removeListeners();
            reject(new Error(message.message));
          }
        };

        const handleError = (event: ErrorEvent) => {
          removeListeners();
          worker.terminate();
          workerRef.current = null;
          reject(
            new Error(
              event.message || "The transcription worker stopped unexpectedly.",
            ),
          );
        };

        worker.addEventListener("message", handleMessage);
        worker.addEventListener("error", handleError);
        try {
          worker.postMessage(
            {
              type: "transcribe",
              requestId,
              samples: preparedAudio.samples,
              language,
            },
            [preparedAudio.samples.buffer as ArrayBuffer],
          );
        } catch (error) {
          removeListeners();
          reject(
            error instanceof Error
              ? error
              : new Error("Could not send audio to the transcription worker."),
          );
        }
      });

      setState((current) => ({ ...current, stage: "generating-srt" }));
      const srtText = generateSrtContent(
        result.output,
        preparedAudio.duration,
      );
      const validation = validateSrtContent(srtText);
      if (!validation.valid || validation.entries.length === 0) {
        throw new Error(
          validation.errors[0] ??
            "The transcription did not contain any spoken words.",
        );
      }

      const totalProcessingMs = performance.now() - startedAt;
      const stats: TranscriptionStats = {
        audioDuration: preparedAudio.duration,
        modelLoadingMs: result.modelLoadingMs,
        transcriptionMs: result.transcriptionMs,
        totalProcessingMs,
        generatedWords: validation.entries.length,
        realTimeFactor:
          result.transcriptionMs / 1000 / preparedAudio.duration,
      };
      startedAtRef.current = null;
      setState({
        stage: "completed",
        modelProgress: null,
        elapsedMs: totalProcessingMs,
        audioDuration: preparedAudio.duration,
        stats,
        error: null,
      });
      return srtText;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Transcription failed. Check the audio file and try again.";
      startedAtRef.current = null;
      setState((current) => ({
        ...current,
        stage: "error",
        error: message,
      }));
      return null;
    }
  }

  function reset() {
    startedAtRef.current = null;
    setState(initialState);
  }

  return {
    ...state,
    isProcessing: activeStages.includes(state.stage),
    transcribe,
    reset,
  };
}
