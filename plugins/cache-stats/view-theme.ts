import type { RGBA } from "@opentui/core";

export type Theme = Record<
  "text" | "muted" | "border" | "accent" | "number" | "success" | "info" | "warning" | "error",
  RGBA
>;
