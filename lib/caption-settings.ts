export type CaptionSettings = {
  resolution: "1920x1080" | "1080x1920";
  frameRate: 30 | 60;
  fontFamily: "Inter" | "Roboto" | "Poppins" | "Montserrat" | "Oswald";
  fontWeight: "400" | "500" | "600" | "700";
  fontSize: number;
  textColor: string;
  activeWordColor: string;
  activeWordBackgroundColor: string;
  backgroundPadding: number;
  backgroundRadius: number;
  horizontalPosition: "left" | "center" | "right";
  verticalPosition: "top" | "middle" | "bottom";
  wordsPerCaption: number;
};

export const initialCaptionSettings: CaptionSettings = {
  resolution: "1920x1080",
  frameRate: 30,
  fontFamily: "Inter",
  fontWeight: "600",
  fontSize: 28,
  textColor: "#ffffff",
  activeWordColor: "#ffffff",
  activeWordBackgroundColor: "#2563eb",
  backgroundPadding: 8,
  backgroundRadius: 5,
  horizontalPosition: "center",
  verticalPosition: "bottom",
  wordsPerCaption: 5,
};
