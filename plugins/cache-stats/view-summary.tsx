/** @jsxImportSource @opentui/solid */
import { createMemo, Show } from "solid-js";
import type { Collected } from "./collect.ts";
import { formatCost, formatNumber, formatSignedCost, type HitThresholds } from "./presentation.ts";
import { estimateSavings, type PricingIndex } from "./pricing.ts";
import { tokenTotal } from "./stats.ts";
import { EMPTY_REFRESH_LABEL, Empty, Metric, RecentTrend } from "./view-components.tsx";
import type { Theme } from "./view-theme.ts";

export function SummaryView(props: {
  theme: Theme;
  stats: Collected;
  width: number;
  twoColumns: boolean;
  pricing: PricingIndex;
  thresholds: HitThresholds;
  refresh: () => void;
}) {
  const acc = () => props.stats.acc;
  const savings = createMemo(() => estimateSavings(props.stats.perModel, props.pricing));
  const coverage = createMemo(() => {
    const value = savings();
    if (!value || value.pricedModels >= value.totalModels) return undefined;
    return `Savings priced for ${value.pricedModels} of ${value.totalModels} models`;
  });
  const compactionSteps = () => `${props.stats.compaction.count} step${props.stats.compaction.count === 1 ? "" : "s"}`;
  return (
    <Show
      when={acc().reqs > 0}
      fallback={
        <Empty
          theme={props.theme}
          title={acc().count > 0 ? "Waiting for recorded usage" : "No assistant usage yet"}
          message={
            acc().count > 0
              ? "Streaming or failed steps may not report tokens yet."
              : "Run a request; this view will update automatically."
          }
          action={props.refresh}
          actionLabel={EMPTY_REFRESH_LABEL}
        />
      }
    >
      <box flexDirection="column" gap={0}>
        <text fg={props.theme.muted}>Assistant usage</text>
        <box flexDirection={props.twoColumns ? "row" : "column"} gap={props.twoColumns ? 3 : 0}>
          <box
            flexDirection="column"
            flexGrow={props.twoColumns ? 1 : 0}
            flexBasis={props.twoColumns ? 0 : undefined}
            minWidth={0}
          >
            <Metric theme={props.theme} label="Requests" value={String(acc().reqs)} />
            <Metric
              theme={props.theme}
              label="Cache-read requests"
              value={`${acc().reqsWithCacheRead}/${acc().reqs}`}
            />
            <Metric theme={props.theme} label="Models" value={String(props.stats.perModel.size)} />
            <Metric theme={props.theme} label="Subagents" value={String(props.stats.subagents)} />
          </box>
          <box
            flexDirection="column"
            flexGrow={props.twoColumns ? 1 : 0}
            flexBasis={props.twoColumns ? 0 : undefined}
            minWidth={0}
          >
            <Metric
              theme={props.theme}
              label="Tokens"
              value={formatNumber(tokenTotal(acc()))}
              color={props.theme.number}
            />
            <Metric
              theme={props.theme}
              label="Cache read"
              value={formatNumber(acc().cacheRead)}
              color={props.theme.info}
            />
            <Metric
              theme={props.theme}
              label="Cache write"
              value={formatNumber(acc().cacheWrite)}
              color={props.theme.warning}
            />
            <Metric theme={props.theme} label="Cost" value={formatCost(acc().cost)} />
            <Show when={savings()}>
              <Metric
                theme={props.theme}
                label="Est. savings"
                value={formatSignedCost(savings()!.usd)}
                color={savings()!.usd >= 0 ? props.theme.success : props.theme.warning}
              />
            </Show>
          </box>
        </box>
        <Show when={coverage()}>
          <text fg={props.theme.muted}>{coverage()}</text>
        </Show>
        <RecentTrend
          theme={props.theme}
          samples={props.stats.recent}
          width={props.width}
          thresholds={props.thresholds}
        />
        <Show when={props.stats.compaction.count > 0}>
          <box marginTop={1}>
            <Metric
              theme={props.theme}
              label={`Compaction · ${compactionSteps()} (separate)`}
              value={formatCost(props.stats.compaction.cost)}
            />
          </box>
        </Show>
      </box>
    </Show>
  );
}
