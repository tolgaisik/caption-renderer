import type { AutomaticSpeechRecognitionOutput } from "@huggingface/transformers";

export type TranscriptionLanguage = "auto" | "en" | "tr";

export type TranscriptionRequest = {
  type: "transcribe";
  requestId: number;
  samples: Float32Array;
  language: TranscriptionLanguage;
};

export type TranscriptionWorkerRequest = TranscriptionRequest;

export type TranscriptionWorkerResponse =
  | {
      type: "stage";
      requestId: number;
      stage: "downloading-model" | "initializing-whisper" | "transcribing-audio";
    }
  | {
      type: "model-progress";
      requestId: number;
      progress: number;
      file: string | null;
      loaded: number | null;
      total: number | null;
    }
  | {
      type: "result";
      requestId: number;
      output: AutomaticSpeechRecognitionOutput;
      modelLoadingMs: number;
      transcriptionMs: number;
    }
  | {
      type: "error";
      requestId: number;
      message: string;
    };
