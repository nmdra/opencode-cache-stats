import type { Scope } from "./collect.ts";
import { DEFAULT_THRESHOLDS, type HitThresholds, type StatsView, VIEWS } from "./presentation.ts";

export type CacheStatsOptions = {
  sidebar: boolean;
  pollMs: number;
  debounceMs: number;
  thresholds: HitThresholds;
};

export const DEFAULT_OPTIONS: CacheStatsOptions = {
  sidebar: true,
  pollMs: 30_000,
  debounceMs: 750,
  thresholds: DEFAULT_THRESHOLDS,
};

function milliseconds(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

function threshold(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? value : fallback;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export type View = Exclude<StatsView, "help">;

export function parseView(value: unknown): View {
  return typeof value === "string" && (VIEWS as readonly string[]).includes(value) ? (value as View) : "summary";
}

export function parseScope(value: unknown): Scope {
  return value === "main" || value === "subagents" ? value : "all";
}

export function parseOptions(value: unknown): CacheStatsOptions {
  const raw = record(value);
  // Accept both `{ thresholds: { ... } }` and flat `{ excellent, good, fair }`.
  const limits = Object.keys(raw.thresholds ?? {}).length > 0 ? record(raw.thresholds) : raw;
  const excellent = threshold(limits.excellent, DEFAULT_OPTIONS.thresholds.excellent);
  const good = threshold(limits.good, DEFAULT_OPTIONS.thresholds.good);
  const fair = threshold(limits.fair, DEFAULT_OPTIONS.thresholds.fair);
  const thresholds = excellent > good && good > fair ? { excellent, good, fair } : DEFAULT_OPTIONS.thresholds;
  return {
    sidebar: raw.sidebar !== false,
    pollMs: milliseconds(raw.pollMs, DEFAULT_OPTIONS.pollMs),
    debounceMs: milliseconds(raw.debounceMs, DEFAULT_OPTIONS.debounceMs),
    thresholds,
  };
}
