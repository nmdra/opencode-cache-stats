/** @jsxImportSource @opentui/solid */
import { createMemo, Show } from "solid-js";
import type { Collected } from "./collect.ts";
import { formatCost, formatNumber, formatSignedCost } from "./presentation.ts";
import { estimateSavings, type PricingIndex } from "./pricing.ts";
import { tokenTotal } from "./stats.ts";
import { EMPTY_REFRESH_LABEL, Empty, Metric, Section, share, TokenRows } from "./view-components.tsx";
import type { Theme } from "./view-theme.ts";

export function UsageView(props: { theme: Theme; stats: Collected; pricing: PricingIndex; refresh: () => void }) {
  const acc = () => props.stats.acc;
  const compaction = () => props.stats.compaction;
  const savings = createMemo(() => estimateSavings(props.stats.perModel, props.pricing));
  const pricingDetail = () => {
    const value = savings();
    return value ? `· USD · ${value.pricedModels}/${value.totalModels} priced` : "· USD";
  };
  return (
    <Show
      when={acc().reqs > 0}
      fallback={
        <Empty
          theme={props.theme}
          title="No recorded usage yet"
          message="Usage appears after an assistant step records tokens. Try refreshing."
          action={props.refresh}
          actionLabel={EMPTY_REFRESH_LABEL}
        />
      }
    >
      <box flexDirection="column" gap={0}>
        <Metric
          theme={props.theme}
          label="Assistant tokens"
          value="Count"
          suffix="Share"
          labelColor={props.theme.accent}
          color={props.theme.muted}
        />
        <TokenRows theme={props.theme} acc={acc()} />
        <Section theme={props.theme} title="Requests">
          <Metric
            theme={props.theme}
            label="Cache-read requests"
            value={`${acc().reqsWithCacheRead}/${acc().reqs}`}
            suffix={share(acc().reqsWithCacheRead, acc().reqs)}
          />
          <Metric
            theme={props.theme}
            label="Requests without cache reads"
            value={String(acc().reqs - acc().reqsWithCacheRead)}
          />
        </Section>
        <Show when={acc().reqs > 0}>
          <Section theme={props.theme} title="Average / request">
            <Metric theme={props.theme} label="Fresh input" value={formatNumber(acc().input / acc().reqs)} />
            <Metric theme={props.theme} label="Cache read" value={formatNumber(acc().cacheRead / acc().reqs)} />
            <Metric theme={props.theme} label="Cache write" value={formatNumber(acc().cacheWrite / acc().reqs)} />
            <Metric theme={props.theme} label="Output" value={formatNumber(acc().output / acc().reqs)} />
            <Metric theme={props.theme} label="Total tokens" value={formatNumber(tokenTotal(acc()) / acc().reqs)} />
            <Metric theme={props.theme} label="Cost" value={formatCost(acc().cost / acc().reqs)} />
          </Section>
        </Show>
        <Section theme={props.theme} title="Recorded cost" detail={pricingDetail()}>
          <Metric theme={props.theme} label="Assistant" value={formatCost(acc().cost)} />
          <Show when={compaction().count > 0}>
            <Metric theme={props.theme} label="Compaction" value={formatCost(compaction().cost)} />
            <Metric theme={props.theme} label="Combined" value={formatCost(acc().cost + compaction().cost)} />
          </Show>
          <Show when={savings()}>
            <Metric
              theme={props.theme}
              label="Est. cache savings"
              value={formatSignedCost(savings()!.usd)}
              color={savings()!.usd >= 0 ? props.theme.success : props.theme.warning}
            />
          </Show>
        </Section>
        <Show when={compaction().count > 0}>
          <Section theme={props.theme} title="Compaction" detail={`· ${compaction().reqs} recorded steps`}>
            <Metric theme={props.theme} label="Token type" value="Count" suffix="Share" color={props.theme.muted} />
            <TokenRows theme={props.theme} acc={compaction()} />
          </Section>
        </Show>
      </box>
    </Show>
  );
}
