import { hitPct, mergeAcc, newAcc, RECENT_LIMIT, type RequestSample } from "./stats.ts";

export const VIEWS = ["summary", "models", "usage", "agents"] as const;
export type StatsView = (typeof VIEWS)[number] | "help";

const VIEW_LABELS = { summary: "Summary", models: "Models", usage: "Usage", agents: "Agents" } as const;
const SHORT_LABELS = { summary: "Sum", models: "Mod", usage: "Use", agents: "Agt" } as const;

export function nextView(view: StatsView, direction = 1): StatsView {
  const index = (VIEWS as readonly StatsView[]).indexOf(view);
  if (index < 0) return direction < 0 ? VIEWS[VIEWS.length - 1] : VIEWS[0];
  return VIEWS[(index + direction + VIEWS.length) % VIEWS.length];
}

export function summaryRows(twoColumns: boolean, hasCoverage: boolean, hasCompaction: boolean): number {
  const metrics = twoColumns ? 5 : 9;
  return 1 + metrics + (hasCoverage ? 1 : 0) + 4 + (hasCompaction ? 2 : 0);
}

export const SUMMARY_TWO_COLUMN_ROWS = summaryRows(true, true, true);

export function dialogLayout(columns: number, rows: number) {
  const width = Math.max(0, Math.min(60, Math.floor(columns) - 2) - 2);
  return {
    width,
    bodyWidth: Math.max(0, width - 2),
    bodyHeight: Math.max(1, Math.min(SUMMARY_TWO_COLUMN_ROWS, Math.floor(rows) - 11)),
    compact: width < 38,
    twoColumns: width >= 40,
    wide: width >= 50,
    tabCounts: width >= 25,
    supported: columns >= 28 && rows >= 12,
  };
}

export function countLabel(value: number): string {
  return value > 99 ? "99+" : String(value);
}

export function viewTabLabels(
  compact: boolean,
  active: StatsView,
  modelCount: number,
  agentCount: number,
  tabCounts = true,
): { view: (typeof VIEWS)[number]; label: string }[] {
  return VIEWS.map((view) => {
    const base = compact ? SHORT_LABELS[view] : VIEW_LABELS[view];
    const count = tabCounts ? (view === "models" ? modelCount : view === "agents" ? agentCount : 0) : 0;
    const suffix = count > 0 ? ` ${countLabel(count)}` : "";
    return { view, label: `${active === view ? `[${base}]` : base}${suffix}` };
  });
}

export function tabStripWidth(labels: readonly string[]): number {
  return labels.reduce((total, label) => total + label.length, 0) + Math.max(0, labels.length - 1);
}

export function footerHints(view: StatsView, layout: ReturnType<typeof dialogLayout>): string {
  if (view === "help") {
    if (layout.compact) return "↑↓ scroll · h back · esc";
    if (!layout.wide) return "↑↓ scroll · h back · esc close";
    return "↑↓ scroll · 1–4 jump · h back · esc close";
  }
  if (layout.compact) return "1–4 · r · m/j";
  if (!layout.wide) return "Tab / 1–4 view · r · m/j";
  return "Tab / 1–4 view · r refresh · m/j copy";
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value > 0 && value < 1) return value < 0.01 ? "<0.01" : value.toFixed(2);
  const rounded = Math.round(value);
  if (rounded >= 999_950) return `${(rounded / 1e6).toFixed(2)}M`;
  if (rounded >= 1_000) return `${(rounded / 1e3).toFixed(1)}K`;
  return String(rounded);
}

export function formatCost(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value === 0) return "$0.00";
  if (value < 0.00001) return "<$0.00001";
  if (value < 0.01) return `$${value.toFixed(5)}`;
  if (value < 1) return `$${value.toFixed(4)}`;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatSignedCost(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value < 0 ? `-${formatCost(-value)}` : formatCost(value);
}

export function formatHit(value: number): string {
  return value < 0 ? "n/a" : `${value.toFixed(1)}%`;
}

export type HitThresholds = {
  excellent: number;
  good: number;
  fair: number;
};

export const DEFAULT_THRESHOLDS: HitThresholds = Object.freeze({ excellent: 90, good: 70, fair: 40 });

export function hitLevel(hit: number, thresholds: HitThresholds = DEFAULT_THRESHOLDS) {
  if (hit < 0) return { color: "muted", word: "No rate" } as const;
  if (hit >= thresholds.excellent) return { color: "success", word: "Excellent" } as const;
  if (hit >= thresholds.good) return { color: "info", word: "Good" } as const;
  if (hit >= thresholds.fair) return { color: "warning", word: "Fair" } as const;
  return { color: "error", word: "Poor" } as const;
}

export function progressBar(hit: number, width = 12) {
  const size = Math.max(0, Math.floor(width));
  if (!Number.isFinite(hit) || hit < 0) {
    return { filled: "", partial: "", empty: "·".repeat(size), unknown: true };
  }
  const rate = Math.min(100, hit);
  // Eighth-cell precision keeps small misses visible without coloring an entire
  // cell red. The partial green glyph is rendered on a red miss background.
  const maximum = size * 8;
  let units = Math.round((rate * maximum) / 100);
  if (rate > 0 && rate < 100 && maximum > 0) units = Math.max(1, Math.min(maximum - 1, units));
  const full = Math.floor(units / 8);
  const fraction = units % 8;
  return {
    filled: "█".repeat(full),
    partial: fraction ? "▏▎▍▌▋▊▉"[fraction - 1] : "",
    empty: "█".repeat(size - full - (fraction ? 1 : 0)),
    unknown: false,
  };
}

export function recentWindow(samples: readonly RequestSample[], width: number) {
  // A blank cell between glyphs prevents a high-hit trend becoming a solid slab.
  const count = Math.max(1, Math.min(RECENT_LIMIT, Math.floor((width + 1) / 2)));
  const visible = samples.slice(-count);
  const acc = newAcc();
  for (const sample of visible) mergeAcc(acc, sample.usage);
  return { samples: visible, hit: hitPct(acc) };
}

export function trendGlyph(hit: number): string {
  return hit < 0 ? "·" : "▁▂▃▄▅▆▇█"[Math.min(7, Math.max(0, Math.floor((hit * 8) / 100)))];
}

export function scrollLabel(top: number, height: number, total: number): string {
  const viewport = Math.max(0, Math.floor(height));
  const rows = Math.max(0, Math.ceil(total));
  if (viewport === 0 || rows <= viewport) return "";
  const start = Math.max(0, Math.min(Math.floor(top), rows - viewport));
  return `↑↓ ${start + 1}–${Math.min(rows, start + viewport)}/${rows}`;
}
