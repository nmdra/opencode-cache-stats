/** @jsxImportSource @opentui/solid */
import type { RGBA } from "@opentui/core";
import type { JSX } from "@opentui/solid";
import { createMemo, Show } from "solid-js";
import { parseModelKey } from "./model.ts";
import type { View } from "./options.ts";
import {
  formatHit,
  formatNumber,
  formatSignedCost,
  hitLevel,
  progressBar,
  recentWindow,
  type StatsView,
  trendGlyph,
  viewTabLabels,
} from "./presentation.ts";
import { type Acc, hitPct, type RequestSample, sanitize, tokenTotal } from "./stats.ts";
import type { Theme, ViewPresentation } from "./view-theme.ts";

export const EMPTY_REFRESH_LABEL = "Refresh now (r / Enter)";

export function shortModel(model: string): string {
  return sanitize(parseModelKey(model).modelID);
}

export function share(part: number, total: number): string {
  return total > 0 ? `${((100 * part) / total).toFixed(1)}%` : "—";
}

export function Metric(props: {
  theme: Theme;
  label: string;
  value: string;
  color?: RGBA;
  labelColor?: RGBA;
  suffix?: string;
}) {
  return (
    <box flexDirection="row" gap={1} width="100%">
      <text
        fg={props.labelColor ?? props.theme.muted}
        flexGrow={1}
        flexShrink={1}
        minWidth={0}
        wrapMode="none"
        truncate
      >
        {props.label}
      </text>
      <text fg={props.color ?? props.theme.text} flexShrink={0} wrapMode="none">
        <b>{props.value}</b>
      </text>
      <Show when={props.suffix !== undefined}>
        <text fg={props.theme.muted} width={7} textAlign="right" flexShrink={0} wrapMode="none">
          {props.suffix}
        </text>
      </Show>
    </box>
  );
}

export function Section(props: { theme: Theme; title: string; detail?: string; children: JSX.Element }) {
  return (
    <box flexDirection="column" gap={0} marginTop={1}>
      <box flexDirection="row" gap={1}>
        <text fg={props.theme.accent} flexShrink={0}>
          <b>{props.title}</b>
        </text>
        <text fg={props.theme.muted} minWidth={0} flexShrink={1} wrapMode="none" truncate>
          {props.detail}
        </text>
      </box>
      {props.children}
    </box>
  );
}

export function Bar(props: { bar: ReturnType<typeof progressBar>; success: RGBA; error: RGBA; muted: RGBA }) {
  return (
    <>
      <span style={{ fg: props.success }}>{props.bar.filled}</span>
      <Show when={props.bar.partial}>
        <span style={{ fg: props.success, bg: props.error }}>{props.bar.partial}</span>
      </Show>
      <span style={{ fg: props.bar.unknown ? props.muted : props.error }}>{props.bar.empty}</span>
    </>
  );
}

export function HitBar(props: { theme: Theme; hit: number; width?: number }) {
  const bar = () => progressBar(props.hit, props.width);
  return <Bar bar={bar()} success={props.theme.success} error={props.theme.error} muted={props.theme.muted} />;
}

export function savingsColor(theme: Theme, usd: number): RGBA {
  return usd >= 0 ? theme.success : theme.warning;
}

export function SavingsMetric(props: { theme: Theme; label: string; usd: number }) {
  return (
    <Metric
      theme={props.theme}
      label={props.label}
      value={formatSignedCost(props.usd)}
      color={savingsColor(props.theme, props.usd)}
    />
  );
}

export function Empty(props: {
  theme: Theme;
  title: string;
  message: string;
  action?: () => void;
  actionLabel?: string;
}) {
  return (
    <box flexDirection="column" gap={1} paddingTop={1}>
      <text fg={props.theme.text}>
        <b>{props.title}</b>
      </text>
      <text fg={props.theme.muted}>{props.message}</text>
      <Show when={props.action}>
        <text fg={props.theme.accent} onMouseUp={() => props.action?.()}>
          {props.actionLabel}
        </text>
      </Show>
    </box>
  );
}

export function ViewTabs(props: {
  theme: Theme;
  compact: boolean;
  tabCounts: boolean;
  active: StatsView;
  agentCount: number;
  change: (view: View) => void;
}) {
  const tabs = () => viewTabLabels(props.compact, props.active, props.agentCount, props.tabCounts);
  return (
    <box flexDirection="row" gap={1} flexShrink={0}>
      {tabs().map(({ view, label }) => (
        <text
          fg={props.active === view ? props.theme.accent : props.theme.muted}
          flexShrink={0}
          onMouseUp={() => props.change(view)}
          wrapMode="none"
        >
          {label}
        </text>
      ))}
    </box>
  );
}

export function RecentTrend(props: { presentation: ViewPresentation; samples: RequestSample[]; width: number }) {
  const recent = createMemo(() => recentWindow(props.samples, props.width));
  const theme = () => props.presentation.theme;
  const thresholds = () => props.presentation.thresholds;
  return (
    <Section
      theme={theme()}
      title={`Recent ${recent().samples.length}`}
      detail={`· ${formatHit(recent().hit)} cache hit`}
    >
      <text wrapMode="none">
        {recent().samples.map((sample, index) => (
          <span style={{ fg: theme()[hitLevel(hitPct(sample.usage), thresholds()).color] }}>
            {index > 0 ? " " : ""}
            {trendGlyph(hitPct(sample.usage))}
          </span>
        ))}
      </text>
      <box flexDirection="row" justifyContent="space-between">
        <text fg={theme().muted}>oldest</text>
        <text fg={theme().muted}>newest</text>
      </box>
    </Section>
  );
}

export function TokenRows(props: { theme: Theme; acc: Acc }) {
  return (
    <>
      {(
        [
          ["Fresh input", "input", "number"],
          ["Cache read", "cacheRead", "info"],
          ["Cache write", "cacheWrite", "warning"],
          ["Output", "output", "number"],
          ["Reasoning", "reasoning", "number"],
        ] as const
      ).map(([label, key, color]) => (
        <Metric
          theme={props.theme}
          label={label}
          value={formatNumber(props.acc[key])}
          color={props.theme[color]}
          suffix={share(props.acc[key], tokenTotal(props.acc))}
        />
      ))}
      <Metric
        theme={props.theme}
        label="Total tokens"
        value={formatNumber(tokenTotal(props.acc))}
        suffix={share(tokenTotal(props.acc), tokenTotal(props.acc))}
      />
    </>
  );
}
