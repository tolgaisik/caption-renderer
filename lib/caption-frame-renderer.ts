import type { CaptionSettings } from "@/lib/caption-settings";
import type { SrtEntry } from "@/lib/srt";

export type CaptionVisualState = {
  start: number;
  end: number;
  activeIndex: number;
};

const groupBackgroundColor = "rgba(12, 14, 18, 0.76)";
const sidePadding = 12;

export function computeVisualStates(
  entries: SrtEntry[],
  duration: number,
): CaptionVisualState[] {
  const timePoints = new Set<number>([0, duration]);
  for (const entry of entries) {
    for (const value of [entry.start, entry.end]) {
      if (Number.isFinite(value) && value >= 0 && value <= duration) {
        timePoints.add(value);
      }
    }
  }

  const sorted = [...timePoints].sort((a, b) => a - b);
  const states: CaptionVisualState[] = [];

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end - start < 0.0005) continue;

    const activeIndex = entries.findIndex(
      (entry) => start >= entry.start && start < entry.end,
    );

    const previous = states[states.length - 1];
    if (previous && previous.activeIndex === activeIndex) {
      previous.end = end;
    } else {
      states.push({ start, end, activeIndex });
    }
  }

  return states;
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

export type DrawCaptionFrameOptions = {
  width: number;
  height: number;
  entries: SrtEntry[];
  activeIndex: number;
  settings: CaptionSettings;
  scale: number;
};

export function drawCaptionFrame(
  context: CanvasRenderingContext2D,
  {
    width,
    height,
    entries,
    activeIndex,
    settings,
    scale,
  }: DrawCaptionFrameOptions,
) {
  context.clearRect(0, 0, width, height);
  if (activeIndex < 0 || activeIndex >= entries.length) return;

  const wordsPerCaption = Math.max(1, settings.wordsPerCaption);
  const groupStart = Math.floor(activeIndex / wordsPerCaption) * wordsPerCaption;
  const visible = entries.slice(groupStart, groupStart + wordsPerCaption);
  if (visible.length === 0) return;

  const fontSize = settings.fontSize * scale;
  const padding = settings.backgroundPadding * scale;
  const radius = settings.backgroundRadius * scale;
  const gapX = 0.3 * fontSize;
  const gapY = 4 * scale;
  const lineHeight = 1.25 * fontSize;
  const sideMargin = sidePadding * scale;
  const availableWidth = width - sideMargin * 2;

  context.font = `${settings.fontWeight} ${fontSize}px ${settings.fontFamily}, sans-serif`;
  context.textBaseline = "middle";
  context.textAlign = "left";

  const wordWidths = visible.map((entry) => context.measureText(entry.text).width);

  const lines: number[][] = [];
  let currentLine: number[] = [];
  let currentLineWidth = 0;
  for (let i = 0; i < visible.length; i += 1) {
    const wordWidth = wordWidths[i];
    const candidate =
      currentLineWidth + (currentLine.length > 0 ? gapX : 0) + wordWidth;
    if (currentLine.length > 0 && candidate > availableWidth) {
      lines.push(currentLine);
      currentLine = [i];
      currentLineWidth = wordWidth;
    } else {
      currentLine.push(i);
      currentLineWidth = candidate;
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);

  const lineWidths = lines.map((line) =>
    line.reduce(
      (total, wordIndex, position) =>
        total + wordWidths[wordIndex] + (position > 0 ? gapX : 0),
      0,
    ),
  );
  const maxLineWidth = Math.max(...lineWidths);
  const blockWidth = maxLineWidth + padding * 2;
  const blockHeight =
    lines.length * lineHeight + (lines.length - 1) * gapY + padding * 2;

  const blockX =
    settings.horizontalPosition === "left"
      ? sideMargin
      : settings.horizontalPosition === "right"
        ? width - sideMargin - blockWidth
        : (width - blockWidth) / 2;
  const blockY =
    settings.verticalPosition === "top"
      ? 0.12 * height
      : settings.verticalPosition === "middle"
        ? (height - blockHeight) / 2
        : height - 0.12 * height - blockHeight;

  roundedRectPath(context, blockX, blockY, blockWidth, blockHeight, radius);
  context.fillStyle = groupBackgroundColor;
  context.fill();

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const lineContentWidth = lineWidths[lineIndex];
    const lineTop = blockY + padding + lineIndex * (lineHeight + gapY);
    const textCenterY = lineTop + lineHeight / 2;
    let cursorX = blockX + padding + (maxLineWidth - lineContentWidth) / 2;

    for (const wordIndex of line) {
      const wordWidth = wordWidths[wordIndex];
      const isActive = groupStart + wordIndex === activeIndex;
      const inlinePadding = isActive ? 0.12 * fontSize : 0;

      if (isActive) {
        const wordRadius = Math.max(1, settings.backgroundRadius - 1) * scale;
        roundedRectPath(
          context,
          cursorX,
          lineTop,
          wordWidth + inlinePadding * 2,
          lineHeight,
          wordRadius,
        );
        context.fillStyle = settings.activeWordBackgroundColor;
        context.fill();
      }

      context.fillStyle = isActive
        ? settings.activeWordColor
        : settings.textColor;
      context.fillText(visible[wordIndex].text, cursorX + inlinePadding, textCenterY);
      cursorX += wordWidth + inlinePadding * 2 + gapX;
    }
  }
}
