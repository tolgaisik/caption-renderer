"use client";

import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import type { CaptionSettings } from "@/lib/caption-settings";

type CaptionSettingsPanelProps = {
  settings: CaptionSettings;
  onChange: <K extends keyof CaptionSettings>(
    key: K,
    value: CaptionSettings[K],
  ) => void;
};

const inputClass =
  "h-9 w-full rounded-md border border-[#dfe2e6] bg-white px-2.5 text-sm text-[#303339] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-[#393d43] dark:bg-[#1c1e21] dark:text-[#e1e4e8]";
const labelClass =
  "mb-1.5 block text-xs font-medium text-[#555a62] dark:text-[#b6bbc3]";

function SettingField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label className={labelClass}>
        {label}
        {children}
      </label>
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label className="text-xs font-medium text-[#555a62] dark:text-[#b6bbc3]">
          {label}
        </label>
        <span className="text-xs tabular-nums text-[#777c84] dark:text-[#9b9fa7]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        aria-label={label}
        className="h-1.5 w-full cursor-pointer accent-[#30343a]"
      />
    </div>
  );
}

export function CaptionSettingsPanel({
  settings,
  onChange,
}: CaptionSettingsPanelProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <SettingField label="Resolution">
          <select
            className={inputClass}
            value={settings.resolution}
            onChange={(event) =>
              onChange(
                "resolution",
                event.currentTarget.value as CaptionSettings["resolution"],
              )
            }
          >
            <option value="1920x1080">1920 × 1080</option>
            <option value="1080x1920">1080 × 1920</option>
          </select>
        </SettingField>
        <SettingField label="Frame rate">
          <select
            className={inputClass}
            value={settings.frameRate}
            onChange={(event) =>
              onChange("frameRate", Number(event.currentTarget.value) as 30 | 60)
            }
          >
            <option value={30}>30 FPS</option>
            <option value={60}>60 FPS</option>
          </select>
        </SettingField>
      </div>

      <div className="grid grid-cols-[1.4fr_1fr] gap-3">
        <SettingField label="Font family">
          <select
            className={inputClass}
            value={settings.fontFamily}
            onChange={(event) =>
              onChange(
                "fontFamily",
                event.currentTarget.value as CaptionSettings["fontFamily"],
              )
            }
          >
            {["Inter", "Roboto", "Poppins", "Montserrat", "Oswald"].map(
              (font) => (
                <option value={font} key={font}>
                  {font}
                </option>
              ),
            )}
          </select>
        </SettingField>
        <SettingField label="Weight">
          <select
            className={inputClass}
            value={settings.fontWeight}
            onChange={(event) =>
              onChange(
                "fontWeight",
                event.currentTarget.value as CaptionSettings["fontWeight"],
              )
            }
          >
            <option value="400">Regular</option>
            <option value="500">Medium</option>
            <option value="600">Semi-bold</option>
            <option value="700">Bold</option>
          </select>
        </SettingField>
      </div>

      <RangeField
        label="Font size"
        value={settings.fontSize}
        min={16}
        max={64}
        unit=" px"
        onChange={(value) => onChange("fontSize", value)}
      />

      <div className="grid grid-cols-3 gap-3">
        {(
          [
            ["textColor", "Text color"],
            ["activeWordColor", "Active text"],
            ["activeWordBackgroundColor", "Active background"],
          ] as const
        ).map(([key, label]) => (
          <SettingField key={key} label={label}>
            <input
              type="color"
              value={settings[key]}
              onChange={(event) => onChange(key, event.currentTarget.value)}
              aria-label={label}
              className="h-9 w-full cursor-pointer rounded-md border border-[#dfe2e6] bg-white p-1 dark:border-[#393d43] dark:bg-[#1c1e21]"
            />
          </SettingField>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <RangeField
          label="Background padding"
          value={settings.backgroundPadding}
          min={0}
          max={20}
          unit=" px"
          onChange={(value) => onChange("backgroundPadding", value)}
        />
        <RangeField
          label="Border radius"
          value={settings.backgroundRadius}
          min={0}
          max={20}
          unit=" px"
          onChange={(value) => onChange("backgroundRadius", value)}
        />
      </div>

      <div className="space-y-3">
        <SettingField label="Horizontal position">
          <div className="grid grid-cols-3 rounded-md border border-[#dfe2e6] p-1 dark:border-[#393d43]">
            {(
              [
                ["left", AlignLeft],
                ["center", AlignCenter],
                ["right", AlignRight],
              ] as const
            ).map(([position, Icon]) => (
              <button
                type="button"
                key={position}
                aria-label={position}
                aria-pressed={settings.horizontalPosition === position}
                onClick={() => onChange("horizontalPosition", position)}
                className={`flex h-7 items-center justify-center rounded text-xs capitalize ${
                  settings.horizontalPosition === position
                    ? "bg-[#eceef1] text-[#25282d] dark:bg-[#34383e] dark:text-white"
                    : "text-[#757a82] hover:text-[#25282d] dark:text-[#a3a8b0] dark:hover:text-white"
                }`}
              >
                <Icon aria-hidden="true" className="size-4" />
              </button>
            ))}
          </div>
        </SettingField>
        <SettingField label="Vertical position">
          <select
            className={inputClass}
            value={settings.verticalPosition}
            onChange={(event) =>
              onChange(
                "verticalPosition",
                event.currentTarget
                  .value as CaptionSettings["verticalPosition"],
              )
            }
          >
            <option value="top">Top</option>
            <option value="middle">Middle</option>
            <option value="bottom">Bottom</option>
          </select>
        </SettingField>
      </div>

      <RangeField
        label="Words per caption group"
        value={settings.wordsPerCaption}
        min={1}
        max={10}
        onChange={(value) => onChange("wordsPerCaption", value)}
      />
    </div>
  );
}
