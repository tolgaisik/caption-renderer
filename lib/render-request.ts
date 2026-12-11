import type { FontWeight, RenderRequest } from "@/lib/api";
import type { CaptionSettings } from "@/lib/caption-settings";

const horizontalPositionToX: Record<
  CaptionSettings["horizontalPosition"],
  number
> = {
  left: 0,
  center: 0.5,
  right: 1,
};

const verticalPositionToY: Record<
  CaptionSettings["verticalPosition"],
  number
> = {
  top: 0,
  middle: 0.5,
  bottom: 1,
};

function toApiFontWeight(weight: CaptionSettings["fontWeight"]): FontWeight {
  // The renderer API accepts 400 | 500 | 600; the app also offers 700.
  const numeric = Number(weight);
  return (numeric === 700 ? 600 : numeric) as FontWeight;
}

export function buildRenderRequest(
  settings: CaptionSettings,
  srtContent: string,
  audioDurationMs?: number,
): RenderRequest {
  const [width, height] = settings.resolution.split("x").map(Number);

  return {
    srtContent,
    audioDurationMs,
    width: width as 1920 | 1080,
    height: height as 1080 | 1920,
    fps: settings.frameRate,
    fontFamily: settings.fontFamily,
    fontWeight: toApiFontWeight(settings.fontWeight),
    fontSize: settings.fontSize,
    textColor: settings.textColor,
    activeTextColor: settings.activeWordColor,
    activeBgColor: settings.activeWordBackgroundColor,
    bgPaddingX: settings.backgroundPadding,
    bgPaddingY: settings.backgroundPadding,
    bgBorderRadius: settings.backgroundRadius,
    positionX: horizontalPositionToX[settings.horizontalPosition],
    positionY: verticalPositionToY[settings.verticalPosition],
    wordsPerGroup: settings.wordsPerCaption,
    outputFormat: "mov",
  };
}
