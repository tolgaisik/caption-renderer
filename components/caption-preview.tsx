"use client";

import { Pause, Play, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDuration } from "@/lib/audio-processing";
import type { CaptionSettings } from "@/lib/caption-settings";
import type { SrtEntry } from "@/lib/srt";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

type CaptionPreviewProps = {
  settings: CaptionSettings;
  entries: SrtEntry[];
  onPreviewWidthChange?: (width: number) => void;
};

export function CaptionPreview({
  settings,
  entries,
  onPreviewWidthChange,
}: CaptionPreviewProps) {
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const duration = Math.max(
    0.1,
    entries.reduce((latestEnd, entry) => Math.max(latestEnd, entry.end), 0),
  );
  const timelineTime = Math.min(currentTime, duration);
  const activeWordIndex = entries.findIndex(
    (entry) => timelineTime >= entry.start && timelineTime < entry.end,
  );
  const groupStart =
    activeWordIndex < 0
      ? -1
      : Math.floor(activeWordIndex / settings.wordsPerCaption) *
        settings.wordsPerCaption;
  const visibleEntries =
    groupStart < 0
      ? []
      : entries.slice(groupStart, groupStart + settings.wordsPerCaption);
  const isPortrait = settings.resolution === "1080x1920";

  useEffect(() => {
    const element = previewBoxRef.current;
    if (!element || !onPreviewWidthChange) return;
    const observer = new ResizeObserver((observed) => {
      const entry = observed[0];
      if (entry) onPreviewWidthChange(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onPreviewWidthChange]);

  useEffect(() => {
    if (!isPlaying) return;
    const intervalId = window.setInterval(() => {
      setCurrentTime((time) => {
        if (time >= duration) {
          setIsPlaying(false);
          return 0;
        }
        return Math.min(duration, time + 0.1);
      });
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [duration, isPlaying]);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <div>
          <h2 className="text-sm font-semibold">Live preview</h2>
          <p className="mt-1 text-xs text-[#737780] dark:text-[#9b9fa7]">
            Preview uses the current SRT timing and text
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#e5e7e9] px-2 py-1 text-[11px] text-[#6c7179] dark:border-[#34383e] dark:text-[#b1b5bc]">
          <Sparkles aria-hidden="true" className="size-3" />
          SRT preview
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className="flex items-center justify-center overflow-hidden rounded-md bg-[#eff1f3] p-3 dark:bg-[#1d2024]"
          style={{
            height: isPortrait ? "460px" : "clamp(300px, 42vw, 460px)",
          }}
        >
          <div
            ref={previewBoxRef}
            role="img"
            aria-label={`Transparent ${isPortrait ? "portrait" : "landscape"} video preview`}
            className="checkerboard relative w-full overflow-hidden border border-[#e3e5e8] dark:border-[#34383e]"
            style={{
              aspectRatio: isPortrait ? "9 / 16" : "16 / 9",
              maxWidth: isPortrait ? "240px" : "100%",
              maxHeight: "100%",
            }}
          >
            <div
              className={`absolute inset-x-0 flex px-3 ${
                settings.horizontalPosition === "left"
                  ? "justify-start"
                  : settings.horizontalPosition === "right"
                    ? "justify-end"
                    : "justify-center"
              } ${
                settings.verticalPosition === "top"
                  ? "top-[12%]"
                  : settings.verticalPosition === "middle"
                    ? "top-1/2 -translate-y-1/2"
                    : "bottom-[12%]"
              }`}
            >
              {visibleEntries.length > 0 && (
                <span
                  className="inline-flex max-w-full flex-wrap justify-center gap-x-[0.3em] gap-y-1 text-center leading-[1.25] shadow-sm"
                  style={{
                    fontFamily: `${settings.fontFamily}, sans-serif`,
                    fontWeight: settings.fontWeight,
                    fontSize: `${settings.fontSize}px`,
                    padding: `${settings.backgroundPadding}px`,
                    borderRadius: `${settings.backgroundRadius}px`,
                    backgroundColor: "rgba(12, 14, 18, 0.76)",
                  }}
                >
                  {visibleEntries.map((entry, index) => {
                    const isActive = groupStart + index === activeWordIndex;
                    return (
                      <span
                        key={`${entry.index}-${entry.start}-${index}`}
                        style={{
                          color: isActive
                            ? settings.activeWordColor
                            : settings.textColor,
                          backgroundColor: isActive
                            ? settings.activeWordBackgroundColor
                            : "transparent",
                          borderRadius: `${Math.max(1, settings.backgroundRadius - 1)}px`,
                          paddingInline: isActive ? "0.12em" : undefined,
                        }}
                      >
                        {entry.text}
                      </span>
                    );
                  })}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsPlaying((playing) => !playing)}
            aria-label={isPlaying ? "Pause preview" : "Play preview"}
            disabled={entries.length === 0}
            className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[#dfe2e6] text-[#3c4046] hover:bg-[#f4f5f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-[#393d43] dark:text-[#e3e6e9] dark:hover:bg-[#24272b]"
          >
            {isPlaying ? (
              <Pause aria-hidden="true" className="size-4" />
            ) : (
              <Play aria-hidden="true" className="ml-0.5 size-4" />
            )}
          </button>
          <span className="w-[88px] shrink-0 text-xs tabular-nums text-[#737780] dark:text-[#a1a5ad]">
            {formatDuration(timelineTime)} / {formatDuration(duration)}
          </span>
          <input
            aria-label="Preview timeline"
            type="range"
            min={0}
            max={duration}
            step={0.01}
            value={timelineTime}
            onChange={(event) => {
              setCurrentTime(Number(event.currentTarget.value));
              setIsPlaying(false);
            }}
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[#34383e]"
          />
          <span className="text-[11px] text-[#888d95] dark:text-[#9398a1]">
            {settings.resolution}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
