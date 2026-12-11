import {
  env,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type ProgressInfo,
} from "@huggingface/transformers";
import type {
  TranscriptionWorkerRequest,
  TranscriptionWorkerResponse,
} from "@/lib/transcription-protocol";

const modelId = "Xenova/whisper-tiny";
let transcriber: AutomaticSpeechRecognitionPipeline | null = null;

env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = true;

function send(message: TranscriptionWorkerResponse) {
  self.postMessage(message);
}

async function handleTranscription(request: TranscriptionWorkerRequest) {
  let modelLoadingMs = 0;

  try {
    if (!transcriber) {
      const modelStartedAt = performance.now();
      send({
        type: "stage",
        requestId: request.requestId,
        stage: "initializing-whisper",
      });

      transcriber = await pipeline(
        "automatic-speech-recognition",
        modelId,
        {
          device: "wasm",
          dtype: "q8",
          progress_callback: (progress: ProgressInfo) => {
            if (
              progress.status === "download" ||
              progress.status === "progress" ||
              progress.status === "progress_total"
            ) {
              send({
                type: "stage",
                requestId: request.requestId,
                stage: "downloading-model",
              });
            }

            if (
              progress.status === "progress" ||
              progress.status === "progress_total"
            ) {
              send({
                type: "model-progress",
                requestId: request.requestId,
                progress: progress.progress,
                file: "file" in progress ? progress.file : null,
                loaded: "loaded" in progress ? progress.loaded : null,
                total: "total" in progress ? progress.total : null,
              });
            }

            if (progress.status === "ready") {
              send({
                type: "stage",
                requestId: request.requestId,
                stage: "initializing-whisper",
              });
            }
          },
        },
      );
      modelLoadingMs = performance.now() - modelStartedAt;
    }

    send({
      type: "stage",
      requestId: request.requestId,
      stage: "transcribing-audio",
    });

    const transcriptionStartedAt = performance.now();
    const output = await transcriber(request.samples, {
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5,
      task: "transcribe",
      ...(request.language === "auto"
        ? {}
        : { language: request.language === "en" ? "english" : "turkish" }),
    });
    const transcriptionMs = performance.now() - transcriptionStartedAt;

    send({
      type: "result",
      requestId: request.requestId,
      output,
      modelLoadingMs,
      transcriptionMs,
    });
  } catch (error) {
    send({
      type: "error",
      requestId: request.requestId,
      message:
        error instanceof Error
          ? error.message
          : "The browser transcription worker failed.",
    });
  }
}

self.onmessage = (event: MessageEvent<TranscriptionWorkerRequest>) => {
  if (event.data.type === "transcribe") {
    void handleTranscription(event.data);
  }
};
