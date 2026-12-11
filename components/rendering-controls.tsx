"use client";

import { Cloud, Cpu, Download, Film, Info } from "lucide-react";
import { Button } from "@/components/ui/button";

export type RenderingMode = "local" | "cloud";

type RenderingControlsProps = {
  mode: RenderingMode;
  onModeChange: (mode: RenderingMode) => void;
};

const modes = [
  {
    id: "local",
    label: "Local rendering",
    description: "Process the video directly on your computer.",
    Icon: Cpu,
  },
  {
    id: "cloud",
    label: "Cloud rendering",
    description: "Process the video using a remote server.",
    Icon: Cloud,
  },
] as const;

export function RenderingControls({
  mode,
  onModeChange,
}: RenderingControlsProps) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-[#737780] dark:text-[#9b9fa7]">
        Choose where your video will be processed.
      </p>
      <div className="grid gap-3 sm:grid-cols-2" aria-label="Rendering mode">
        {modes.map(({ id, label, description, Icon }) => {
          const selected = mode === id;
          return (
            <button
              type="button"
              key={id}
              aria-pressed={selected}
              onClick={() => onModeChange(id)}
              className={`flex min-h-[82px] items-start gap-3 rounded-md border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                selected
                  ? "border-[#aeb3ba] bg-[#f7f8f9] dark:border-[#646b75] dark:bg-[#202328]"
                  : "border-[#e3e5e8] bg-white hover:bg-[#fafbfc] dark:border-[#34383e] dark:bg-[#17191c] dark:hover:bg-[#1d2024]"
              }`}
            >
              <Icon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-[#5d626a] dark:text-[#b4b8c0]"
              />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="mt-1 block text-xs leading-4 text-[#777c84] dark:text-[#9b9fa7]">
                  {description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-4 border-t border-[#eceef0] pt-4 dark:border-[#292c30] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#777c84] dark:text-[#9b9fa7]">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[#aeb3ba]" />
            Progress: 0%
          </span>
          <span>Elapsed: 00:00</span>
          <span>Estimated remaining: —</span>
        </div>
        <div className="flex gap-2">
          <Button variant="primary" disabled title="Rendering is not connected yet">
            <Film aria-hidden="true" className="size-4" />
            Render video
          </Button>
          <Button disabled title="No rendered video is available yet">
            <Download aria-hidden="true" className="size-4" />
            Download video
          </Button>
        </div>
      </div>

      <div
        role="status"
        className="flex items-center gap-2 rounded-md bg-[#f6f7f8] px-3 py-2 text-xs text-[#727780] dark:bg-[#1d2024] dark:text-[#a7abb3]"
      >
        <Info aria-hidden="true" className="size-3.5 shrink-0" />
        Rendering is not connected yet. Your selected mode is saved for the
        future renderer.
      </div>
    </div>
  );
}
