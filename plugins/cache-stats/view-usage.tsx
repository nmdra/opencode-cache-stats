/** @jsxImportSource @opentui/solid */
import { createMemo, Show } from "solid-js";
import type { Collected } from "./collect.ts";
import { formatCost, formatNumber } from "./presentation.ts";
import { estimateSavings, type PricingIndex } from "./pricing.ts";
import { tokenTotal } from "./stats.ts";
import { EMPTY_REFRESH_LABEL, Empty, Metric, SavingsMetric, Section, share, TokenRows } from "./view-components.tsx";
import { viewHasData } from "./view-state.ts";
import type { ViewPresentation } from "./view-theme.ts";

export function UsageView(props: {
  presentation: ViewPresentation;
  stats: Collected;
  pricing: PricingIndex;
  refresh: () => void;
}) {
  const theme = () => props.presentation.theme;
  const acc = () => props.stats.acc;
  const compaction = () => props.stats.compaction;
  const savings = createMemo(() => estimateSavings(props.stats.perModel, props.pricing));
  const pricingDetail = () => {
    const value = savings();
    return value ? `· USD · ${value.pricedModels}/${value.totalModels} priced` : "· USD";
  };
  const compactionSteps = () => `${compaction().count} step${compaction().count === 1 ? "" : "s"}`;
  const missingCompaction = () => compaction().count - compaction().reqs;
  return (
    <Show
      when={viewHasData("usage", props.stats)}
      fallback={
        <Empty
          theme={theme()}
          title="No recorded usage yet"
          message="Usage appears after an assistant step records tokens. Try refreshing."
          action={props.refresh}
          actionLabel={EMPTY_REFRESH_LABEL}
        />
      }
    >
      <box flexDirection="column" gap={0}>
        <Metric
          theme={theme()}
          label="Assistant tokens"
          value="Count"
          suffix="Share"
          labelColor={theme().accent}
          color={theme().muted}
        />
        <TokenRows theme={theme()} acc={acc()} />
        <Section theme={theme()} title="Requests">
          <Metric
            theme={theme()}
            label="Cache-read requests"
            value={`${acc().reqsWithCacheRead}/${acc().reqs}`}
            suffix={share(acc().reqsWithCacheRead, acc().reqs)}
          />
          <Metric
            theme={theme()}
            label="Requests without cache reads"
            value={String(acc().reqs - acc().reqsWithCacheRead)}
          />
        </Section>
        <Show when={acc().reqs > 0}>
          <Section theme={theme()} title="Average / request">
            <Metric theme={theme()} label="Fresh input" value={formatNumber(acc().input / acc().reqs)} />
            <Metric theme={theme()} label="Cache read" value={formatNumber(acc().cacheRead / acc().reqs)} />
            <Metric theme={theme()} label="Cache write" value={formatNumber(acc().cacheWrite / acc().reqs)} />
            <Metric theme={theme()} label="Output" value={formatNumber(acc().output / acc().reqs)} />
            <Metric theme={theme()} label="Total tokens" value={formatNumber(tokenTotal(acc()) / acc().reqs)} />
            <Metric theme={theme()} label="Cost" value={formatCost(acc().cost / acc().reqs)} />
          </Section>
        </Show>
        <Section theme={theme()} title="Recorded cost" detail={pricingDetail()}>
          <Metric theme={theme()} label="Assistant" value={formatCost(acc().cost)} />
          <Show when={compaction().count > 0}>
            <Metric theme={theme()} label="Compaction" value={formatCost(compaction().cost)} />
            <Metric theme={theme()} label="Combined" value={formatCost(acc().cost + compaction().cost)} />
          </Show>
          <Show when={savings()}>
            <SavingsMetric theme={theme()} label="Est. cache savings" usd={savings()!.usd} />
          </Show>
        </Section>
        <Show when={compaction().count > 0}>
          <Section theme={theme()} title="Compaction" detail={`· ${compactionSteps()}`}>
            <Metric theme={theme()} label="Recorded steps" value={String(compaction().reqs)} />
            <Show when={missingCompaction() > 0}>
              <Metric theme={theme()} label="Steps without usage" value={String(missingCompaction())} />
            </Show>
            <Metric theme={theme()} label="Recorded cost" value={formatCost(compaction().cost)} />
            <Metric theme={theme()} label="Token type" value="Count" suffix="Share" color={theme().muted} />
            <TokenRows theme={theme()} acc={compaction()} />
          </Section>
        </Show>
      </box>
    </Show>
  );
}
