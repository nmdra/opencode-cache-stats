import type { RGBA } from "@opentui/core";
import type { HitThresholds } from "./presentation.ts";

export type Theme = Record<
  "text" | "muted" | "border" | "accent" | "number" | "success" | "info" | "warning" | "error",
  RGBA
>;

export type ViewPresentation = {
  theme: Theme;
  thresholds: HitThresholds;
};
