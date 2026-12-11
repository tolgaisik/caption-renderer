"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  Check,
  ChevronDown,
  Circle,
  LoaderCircle,
  Moon,
  Sun,
  WandSparkles,
} from "lucide-react";
import { CaptionPreview } from "@/components/caption-preview";
import { CaptionSettingsPanel } from "@/components/caption-settings-panel";
import {
  RenderingControls,
  type RenderingMode,
} from "@/components/rendering-controls";
import { TranscriptionEditor } from "@/components/transcription-editor";
import { UploadArea } from "@/components/upload-area";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/audio-processing";
import { initialCaptionSettings } from "@/lib/caption-settings";
import type { CaptionSettings } from "@/lib/caption-settings";
import { parseSrtContent, validateSrtContent } from "@/lib/srt";
import {
  useTranscription,
  type TranscriptionStage,
} from "@/hooks/use-transcription";
import { useVideoRenderer } from "@/hooks/use-video-renderer";
import { useCloudRenderer } from "@/hooks/use-cloud-renderer";
import { buildRenderRequest } from "@/lib/render-request";
import type { TranscriptionLanguage } from "@/lib/transcription-protocol";

const initialSrt =
  "1\n00:00:00,000 --> 00:00:00,420\nCreate\n\n2\n00:00:00,420 --> 00:00:01,100\namazing\n\n3\n00:00:01,100 --> 00:00:01,850\ncaptions\n\n4\n00:00:01,850 --> 00:00:02,200\nfor\n\n5\n00:00:02,200 --> 00:00:02,550\nyour\n\n6\n00:00:02,550 --> 00:00:03,400\nvideos.\n";

const transcriptionStages: {
  id: Exclude<TranscriptionStage, "idle" | "error">;
  label: string;
}[] = [
  { id: "preparing-audio", label: "Preparing audio" },
  { id: "downloading-model", label: "Downloading model" },
  { id: "initializing-whisper", label: "Initializing Whisper" },
  { id: "transcribing-audio", label: "Transcribing audio" },
  { id: "generating-srt", label: "Generating SRT" },
  { id: "completed", label: "Completed" },
];

function formatElapsed(milliseconds: number) {
  return formatDuration(milliseconds / 1000);
}

function formatProcessingTime(milliseconds: number) {
  return milliseconds < 1000
    ? `${Math.round(milliseconds)} ms`
    : `${(milliseconds / 1000).toFixed(2)} s`;
}

function getSrtFilename(audioFile: File | null, sourceName: string | null) {
  const filename = audioFile?.name ?? sourceName ?? "captions.srt";
  const basename = filename.replace(/\.[^.]+$/u, "");
  return `${basename || "captions"}.srt`;
}

export function CaptionMakerApp() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [settings, setSettings] =
    useState<CaptionSettings>(initialCaptionSettings);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [srtText, setSrtText] = useState(initialSrt);
  const [srtSourceName, setSrtSourceName] = useState<string | null>(null);
  const [language, setLanguage] = useState<TranscriptionLanguage>("auto");
  const [renderingMode, setRenderingMode] = useState<RenderingMode>("local");
  const [editorNotice, setEditorNotice] = useState<string | null>(null);
  const [previewWidth, setPreviewWidth] = useState<number>(0);
  const audioUrlRef = useRef<string | null>(null);
  const transcription = useTranscription();
  const srtValidation = useMemo(() => validateSrtContent(srtText), [srtText]);
  const srtEntries = useMemo(() => parseSrtContent(srtText).entries, [srtText]);
  const renderer = useVideoRenderer(settings, srtEntries, previewWidth);
  const cloudRenderer = useCloudRenderer();
  const activeStageIndex = transcriptionStages.findIndex(
    (stage) => stage.id === transcription.stage,
  );
  const currentStage = transcriptionStages[activeStageIndex];

  useEffect(
    () => () => {
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    },
    [],
  );

  function toggleTheme() {
    setTheme((currentTheme) => (currentTheme === "light" ? "dark" : "light"));
  }

  function updateSetting<K extends keyof CaptionSettings>(
    key: K,
    value: CaptionSettings[K],
  ) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function selectAudioFile(file: File) {
    const nextUrl = URL.createObjectURL(file);
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = nextUrl;
    setAudioFile(file);
    setAudioUrl(nextUrl);
    setAudioDuration(null);
    setPlaybackError(null);
    setEditorNotice(null);
    transcription.reset();
  }

  async function importSrt(file: File) {
    if (!file.name.toLowerCase().endsWith(".srt")) {
      setEditorNotice("Choose a valid .srt file.");
      return;
    }
    try {
      const content = await file.text();
      setSrtText(content);
      setSrtSourceName(file.name);
      const validation = validateSrtContent(content);
      setEditorNotice(
        validation.valid
          ? "SRT imported"
          : `Imported with ${validation.errors.length} validation issue(s)`,
      );
      transcription.reset();
    } catch {
      setEditorNotice("Could not read this SRT file. Try another file.");
    }
  }

  function downloadSrt() {
    if (!srtValidation.valid) return;
    const file = new Blob([srtText], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = getSrtFilename(audioFile, srtSourceName);
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function generateCaptions() {
    if (!audioFile || transcription.isProcessing) return;
    const generatedSrt = await transcription.transcribe(audioFile, language);
    if (generatedSrt === null) return;

    setSrtText(generatedSrt);
    setSrtSourceName(getSrtFilename(audioFile, null));
    setEditorNotice(null);
  }

  return (
    <div
      className={`min-h-screen bg-[#f5f6f7] text-[#25282d] dark:bg-[#111315] dark:text-[#e7e9ec] ${
        theme === "dark" ? "dark" : ""
      }`}
    >
      <header className="border-b border-[#e5e7e9] bg-white dark:border-[#292c30] dark:bg-[#17191c]">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-md bg-[#25282d] text-white dark:bg-[#e9ebee] dark:text-[#202226]">
              <Captions aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h1 className="text-sm font-semibold leading-5">Caption Maker</h1>
              <p className="text-xs text-[#777c84] dark:text-[#9b9fa7]">
                Create transparent video captions
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            className="size-9 min-h-9 px-0"
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            onClick={toggleTheme}
          >
            {theme === "light" ? (
              <Moon aria-hidden="true" className="size-[17px]" />
            ) : (
              <Sun aria-hidden="true" className="size-[17px]" />
            )}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[#858a92] dark:text-[#969ba3]">
              Workspace
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em]">
              New caption project
            </h2>
          </div>
          <span className="hidden items-center gap-1 text-xs text-[#858a92] dark:text-[#969ba3] sm:inline-flex">
            Draft
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </span>
        </div>

        <section
          aria-label="Media and transcript input"
          className="grid gap-4 lg:grid-cols-2"
        >
          <div className="space-y-3">
            <UploadArea
              audioFile={audioFile}
              audioUrl={audioUrl}
              audioDuration={
                audioDuration ?? transcription.audioDuration ?? null
              }
              isProcessing={transcription.isProcessing}
              playbackError={playbackError}
              onAudioFile={selectAudioFile}
              onAudioDuration={setAudioDuration}
              onPlaybackError={() =>
                setPlaybackError(
                  "Audio preview is unavailable in this browser. You can still try transcription.",
                )
              }
            />
            <div className="rounded-lg border border-[#e3e5e8] bg-white p-4 dark:border-[#2b2e33] dark:bg-[#17191c] sm:px-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="language"
                    className="mb-1.5 block text-xs font-medium text-[#555a62] dark:text-[#b6bbc3]"
                  >
                    Spoken language
                  </label>
                  <select
                    id="language"
                    value={language}
                    onChange={(event) =>
                      setLanguage(
                        event.currentTarget.value as TranscriptionLanguage,
                      )
                    }
                    className="h-9 w-full rounded-md border border-[#dfe2e6] bg-white px-2.5 text-sm text-[#303339] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-[#393d43] dark:bg-[#1c1e21] dark:text-[#e1e4e8] sm:max-w-[220px]"
                  >
                    <option value="auto">Auto Detect</option>
                    <option value="en">English</option>
                    <option value="tr">Turkish</option>
                  </select>
                </div>
                <Button
                  variant="primary"
                  className="w-full sm:w-auto"
                  onClick={() => void generateCaptions()}
                  disabled={!audioFile || transcription.isProcessing}
                >
                  {transcription.isProcessing ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="size-4 animate-spin"
                    />
                  ) : (
                    <WandSparkles aria-hidden="true" className="size-4" />
                  )}
                  {transcription.isProcessing
                    ? "Transcribing…"
                    : "Generate captions"}
                </Button>
              </div>
              <div className="mt-3 space-y-3">
                <div className="flex items-center justify-between gap-3 text-xs text-[#737780] dark:text-[#9b9fa7]">
                  <span role="status">
                    {transcription.stage === "idle"
                      ? audioFile
                        ? "Ready to transcribe on this device"
                        : "Add audio to begin"
                      : transcription.stage === "error"
                        ? "Transcription failed"
                        : currentStage?.label}
                  </span>
                  {transcription.isProcessing && (
                    <span className="shrink-0 tabular-nums">
                      Elapsed {formatElapsed(transcription.elapsedMs)}
                    </span>
                  )}
                </div>

                {transcription.stage !== "idle" &&
                  transcription.stage !== "error" && (
                    <ol className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] sm:grid-cols-3">
                      {transcriptionStages.map(({ id, label }, index) => {
                        const completed =
                          transcription.stage === "completed" ||
                          (activeStageIndex >= 0 && index < activeStageIndex);
                        const current =
                          transcription.stage !== "completed" &&
                          index === activeStageIndex;
                        return (
                          <li
                            key={id}
                            aria-current={current ? "step" : undefined}
                            className={`flex min-w-0 items-center gap-1.5 ${
                              current
                                ? "font-medium text-[#34383e] dark:text-[#e8eaed]"
                                : completed
                                  ? "text-[#687d69] dark:text-[#9fb5a0]"
                                  : "text-[#9a9ea5] dark:text-[#777d86]"
                            }`}
                          >
                            {completed ? (
                              <Check
                                aria-hidden="true"
                                className="size-3.5 shrink-0 flex"
                              />
                            ) : current ? (
                              <LoaderCircle
                                aria-hidden="true"
                                className="size-3.5 shrink-0 animate-spin"
                              />
                            ) : (
                              <Circle
                                aria-hidden="true"
                                className="size-3 shrink-0"
                              />
                            )}
                            <span className="truncate">{label}</span>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                {transcription.stage === "downloading-model" &&
                  transcription.modelProgress && (
                    <div className="space-y-1">
                      <div className="flex justify-between gap-3 text-[11px] text-[#858a92] dark:text-[#969ba3]">
                        <span className="min-w-0 truncate">
                          {transcription.modelProgress.file ?? "Model files"}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {transcription.modelProgress.progress.toFixed(0)}%
                        </span>
                      </div>
                      <progress
                        aria-label="Model download progress"
                        max={100}
                        value={transcription.modelProgress.progress}
                        className="h-1.5 w-full accent-[#34383e]"
                      />
                    </div>
                  )}

                {transcription.error && (
                  <p
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
                  >
                    {transcription.error}
                  </p>
                )}

                {transcription.stats && (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#eceef0] pt-3 text-xs dark:border-[#292c30] sm:grid-cols-3">
                    <div>
                      <dt className="text-[#858a92] dark:text-[#969ba3]">
                        Audio duration
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatDuration(transcription.stats.audioDuration)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#858a92] dark:text-[#969ba3]">
                        Model loading
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatProcessingTime(
                          transcription.stats.modelLoadingMs,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#858a92] dark:text-[#969ba3]">
                        Transcription
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatProcessingTime(
                          transcription.stats.transcriptionMs,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#858a92] dark:text-[#969ba3]">
                        Total processing
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatProcessingTime(
                          transcription.stats.totalProcessingMs,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#858a92] dark:text-[#969ba3]">
                        Generated words
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {transcription.stats.generatedWords}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#858a92] dark:text-[#969ba3]">
                        Real-time factor
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {transcription.stats.realTimeFactor.toFixed(2)}×
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </div>
          <TranscriptionEditor
            value={srtText}
            sourceName={srtSourceName}
            notice={editorNotice}
            validationErrors={srtValidation.errors}
            isValid={srtValidation.valid}
            isProcessing={transcription.isProcessing}
            onChange={(value) => {
              setSrtText(value);
              setEditorNotice(null);
            }}
            onDownload={downloadSrt}
            onSrtFile={importSrt}
          />
        </section>

        <section
          aria-label="Caption styling and preview"
          className="grid items-start gap-4 lg:grid-cols-[minmax(300px,0.82fr)_minmax(0,1.5fr)]"
        >
          <CaptionSettingsPanel
            settings={settings}
            onChange={updateSetting}
          />
          <CaptionPreview
            settings={settings}
            entries={srtEntries}
            onPreviewWidthChange={setPreviewWidth}
          />
        </section>

        <RenderingControls
          mode={renderingMode}
          onModeChange={(nextMode) => {
            setRenderingMode(nextMode);
            if (nextMode === "cloud") void cloudRenderer.checkHealth();
          }}
          renderer={renderer}
          cloudRenderer={cloudRenderer}
          onRender={() => void renderer.render()}
          onCloudRender={() => {
            const durationSeconds =
              audioDuration ?? transcription.audioDuration ?? undefined;
            const request = buildRenderRequest(
              settings,
              srtText,
              durationSeconds !== undefined
                ? Math.round(durationSeconds * 1000)
                : undefined,
            );
            void cloudRenderer.render(request);
          }}
          hasCaptions={srtEntries.length > 0}
          srtError={
            srtValidation.valid
              ? null
              : (srtValidation.errors[0] ?? "Fix the SRT validation issues.")
          }
        />

        <section className="border-t border-[#e1e4e7] pt-5 dark:border-[#2b2e33]">
          <h2 className="text-sm font-semibold">About Caption Maker</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-[#777c84] dark:text-[#a0a5ad]">
            Caption Maker turns spoken audio into editable subtitle files and
            styled, transparent video captions. Upload an MP3, WAV, or M4A
            recording and transcribe it in your browser without sending audio
            to a server. Review and export word-level captions as an SRT file,
            then render a transparent video locally with FFmpeg.wasm or on a
            remote server as ProRes 4444 MOV.
          </p>
          <div className="mt-4 grid gap-4 text-xs leading-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <h3 className="font-medium">Create transparent captions</h3>
              <p className="mt-1 text-[#777c84] dark:text-[#a0a5ad]">
                Set the canvas size and caption style, then use the preview to
                check placement over a transparent background.
              </p>
            </div>
            <div>
              <h3 className="font-medium">Local or cloud rendering</h3>
              <p className="mt-1 text-[#777c84] dark:text-[#a0a5ad]">
                Local rendering processes media on your computer. Cloud
                rendering sends it to a remote server for processing.
              </p>
            </div>
            <div>
              <h3 className="font-medium">Use captions in an editor</h3>
              <p className="mt-1 text-[#777c84] dark:text-[#a0a5ad]">
                Import the exported SRT into compatible video editing software
                to time, position, or style subtitles on your timeline.
              </p>
            </div>
            <div>
              <h3 className="font-medium">Your project stays editable</h3>
              <p className="mt-1 text-[#777c84] dark:text-[#a0a5ad]">
                Edit caption text and adjust settings here; downloaded subtitle
                files are ready for a supported video workflow.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
