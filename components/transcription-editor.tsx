"use client";

import { useRef } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

type TranscriptionEditorProps = {
  value: string;
  sourceName: string | null;
  notice: string | null;
  validationErrors: string[];
  isValid: boolean;
  isProcessing: boolean;
  onChange: (value: string) => void;
  onDownload: () => void;
  onSrtFile: (file: File) => void;
};

export function TranscriptionEditor({
  value,
  sourceName,
  notice,
  validationErrors,
  isValid,
  isProcessing,
  onChange,
  onDownload,
  onSrtFile,
}: TranscriptionEditorProps) {
  const srtInput = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Caption file</h2>
          <p className="mt-1 truncate text-xs text-[#737780] dark:text-[#9b9fa7]">
            {sourceName ?? "Edit or import an SRT transcript"}
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={srtInput}
            type="file"
            accept=".srt,application/x-subrip"
            className="sr-only"
            disabled={isProcessing}
            aria-label="Choose an SRT file"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) onSrtFile(file);
              event.currentTarget.value = "";
            }}
          />
          <Button
            className="min-h-8 px-2.5 text-xs"
            disabled={isProcessing}
            onClick={() => srtInput.current?.click()}
          >
            <Upload aria-hidden="true" className="size-3.5" />
            Import SRT
          </Button>
          <Button
            className="min-h-8 px-2.5 text-xs"
            onClick={onDownload}
            disabled={!value.trim() || !isValid || isProcessing}
          >
            <Download aria-hidden="true" className="size-3.5" />
            Download SRT
          </Button>
        </div>
      </div>

      <label htmlFor="srt-editor" className="sr-only">
        SRT caption text
      </label>
      <textarea
        id="srt-editor"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        spellCheck={false}
        disabled={isProcessing}
        className="min-h-[176px] w-full resize-y rounded-md border border-[#e1e3e7] bg-[#fafbfc] p-3 font-mono text-xs leading-5 text-[#3b3e44] outline-none placeholder:text-[#92969d] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-[#363a40] dark:bg-[#1b1d20] dark:text-[#dfe2e6] dark:placeholder:text-[#858a93]"
        placeholder={"1\n00:00:00,000 --> 00:00:00,400\nYour"}
      />
      {validationErrors.length > 0 ? (
        <div
          role="alert"
          className="space-y-1 text-xs text-red-600 dark:text-red-400"
        >
          {validationErrors.slice(0, 3).map((error) => (
            <p key={error}>{error}</p>
          ))}
          {validationErrors.length > 3 && (
            <p>And {validationErrors.length - 3} more issue(s).</p>
          )}
        </div>
      ) : (
        <p
          aria-live="polite"
          className="text-xs text-[#777c84] dark:text-[#9b9fa7]"
        >
          {notice ?? "Valid word-level SRT"}
        </p>
      )}
    </div>
  );
}
