/** @jsxImportSource @opentui/solid */
import { createMemo, Show } from "solid-js";
import type { Collected } from "./collect.ts";
import { formatCost, formatNumber } from "./presentation.ts";
import { estimateSavings, type PricingIndex } from "./pricing.ts";
import { tokenTotal } from "./stats.ts";
import { EMPTY_REFRESH_LABEL, Empty, Metric, RecentTrend, SavingsMetric } from "./view-components.tsx";
import { viewHasData } from "./view-state.ts";
import type { ViewPresentation } from "./view-theme.ts";

export function SummaryView(props: {
  presentation: ViewPresentation;
  stats: Collected;
  width: number;
  twoColumns: boolean;
  pricing: PricingIndex;
  refresh: () => void;
}) {
  const theme = () => props.presentation.theme;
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
      when={viewHasData("summary", props.stats)}
      fallback={
        <Empty
          theme={theme()}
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
        <text fg={theme().muted}>Assistant usage</text>
        <box flexDirection={props.twoColumns ? "row" : "column"} gap={props.twoColumns ? 3 : 0}>
          <box
            flexDirection="column"
            flexGrow={props.twoColumns ? 1 : 0}
            flexBasis={props.twoColumns ? 0 : undefined}
            minWidth={0}
          >
            <Metric theme={theme()} label="Requests" value={String(acc().reqs)} />
            <Metric theme={theme()} label="Cache-read requests" value={`${acc().reqsWithCacheRead}/${acc().reqs}`} />
            <Metric theme={theme()} label="Models" value={String(props.stats.perModel.size)} />
            <Metric theme={theme()} label="Subagents" value={String(props.stats.subagents)} />
          </box>
          <box
            flexDirection="column"
            flexGrow={props.twoColumns ? 1 : 0}
            flexBasis={props.twoColumns ? 0 : undefined}
            minWidth={0}
          >
            <Metric theme={theme()} label="Tokens" value={formatNumber(tokenTotal(acc()))} color={theme().number} />
            <Metric theme={theme()} label="Cache read" value={formatNumber(acc().cacheRead)} color={theme().info} />
            <Metric
              theme={theme()}
              label="Cache write"
              value={formatNumber(acc().cacheWrite)}
              color={theme().warning}
            />
            <Metric theme={theme()} label="Cost" value={formatCost(acc().cost)} />
            <Show when={savings()}>
              <SavingsMetric theme={theme()} label="Est. savings" usd={savings()!.usd} />
            </Show>
          </box>
        </box>
        <Show when={coverage()}>
          <text fg={theme().muted}>{coverage()}</text>
        </Show>
        <RecentTrend presentation={props.presentation} samples={props.stats.recent} width={props.width} />
        <Show when={props.stats.compaction.count > 0}>
          <box marginTop={1}>
            <Metric
              theme={theme()}
              label={`Compaction · ${compactionSteps()} (separate)`}
              value={formatCost(props.stats.compaction.cost)}
            />
          </box>
        </Show>
      </box>
    </Show>
  );
}
