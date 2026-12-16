/** @jsxImportSource @opentui/solid */
import { usePlugin } from "@opencode/plugin/tui";
import type { RGBA, ScrollBoxRenderable } from "@opentui/core";
import { type JSX, useTerminalDimensions } from "@opentui/solid";
import { createEffect, createMemo, createSignal, Match, onCleanup, Show, Switch } from "solid-js";
import { type Collected, type Scope, type ScopeStats, type Sub, selectScope } from "./collect.ts";
import type { LiveState, LiveStats } from "./live.ts";
import type { View } from "./options.ts";
import {
  DEFAULT_THRESHOLDS,
  dialogLayout,
  formatCost,
  formatHit,
  formatNumber,
  formatSignedCost,
  type HitThresholds,
  hitLevel,
  nextView,
  progressBar,
  recentWindow,
  type StatsView,
  scrollLabel,
  trendGlyph,
  VIEWS,
} from "./presentation.ts";
import { estimateModelSavings, estimateSavings, type PricingIndex } from "./pricing.ts";
import { copyReport } from "./report.ts";
import { type Acc, hitPct, type RequestSample, sanitize, tokenTotal } from "./stats.ts";

type Theme = Record<"text" | "muted" | "border" | "accent" | "number" | "success" | "info" | "warning" | "error", RGBA>;
const SCOPES = ["all", "main", "subagents"] as const;
const VIEW_LABELS = { summary: "Summary", models: "Models", usage: "Usage", agents: "Agents" };
const SHORT_LABELS = { summary: "Sum", models: "Mod", usage: "Use", agents: "Agt" };
const SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";

function shortModel(model: string): string {
  return sanitize(model.slice(model.indexOf("/") + 1));
}
function share(part: number, total: number): string {
  return total > 0 ? `${((100 * part) / total).toFixed(1)}%` : "—";
}
function countLabel(value: number): string {
  return value > 99 ? "99+" : String(value);
}

function Metric(props: {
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

function Section(props: { theme: Theme; title: string; detail?: string; children: JSX.Element }) {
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

function HitBar(props: { theme: Theme; hit: number; width?: number }) {
  const bar = () => progressBar(props.hit, props.width);
  return (
    <>
      <span style={{ fg: props.theme.success }}>{bar().filled}</span>
      <Show when={bar().partial}>
        <span style={{ fg: props.theme.success, bg: props.theme.error }}>{bar().partial}</span>
      </Show>
      <span style={{ fg: bar().unknown ? props.theme.muted : props.theme.error }}>{bar().empty}</span>
    </>
  );
}

function Empty(props: { theme: Theme; title: string; message: string; action?: () => void; actionLabel?: string }) {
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

function ViewTabs(props: {
  theme: Theme;
  compact: boolean;
  active: StatsView;
  modelCount: number;
  agentCount: number;
  change: (view: View) => void;
}) {
  const label = (tab: View) => {
    const base = props.compact ? SHORT_LABELS[tab] : VIEW_LABELS[tab];
    const count = tab === "models" ? props.modelCount : tab === "agents" ? props.agentCount : 0;
    const suffix = count > 0 ? ` ${countLabel(count)}` : "";
    return `${props.active === tab ? `[${base}]` : base}${suffix}`;
  };
  return (
    <box flexDirection="row" gap={1} flexShrink={0}>
      {VIEWS.map((tab) => (
        <text
          fg={props.active === tab ? props.theme.accent : props.theme.muted}
          flexShrink={0}
          onMouseUp={() => props.change(tab)}
          wrapMode="none"
        >
          {label(tab)}
        </text>
      ))}
    </box>
  );
}

function ScopeChips(props: {
  theme: Theme;
  compact: boolean;
  active: Scope;
  showLabel: boolean;
  change: (scope: Scope) => void;
}) {
  const label = (value: Scope) => {
    const base = value === "subagents" ? (props.compact ? "Subs" : "Subagents") : value === "main" ? "Main" : "All";
    return props.active === value ? `[${base}]` : base;
  };
  return (
    <box flexDirection="row" gap={1} flexShrink={0}>
      <Show when={props.showLabel}>
        <text fg={props.theme.muted} flexShrink={0}>
          Scope
        </text>
      </Show>
      {SCOPES.map((value) => (
        <text
          fg={props.active === value ? props.theme.accent : props.theme.muted}
          flexShrink={0}
          onMouseUp={() => props.change(value)}
          wrapMode="none"
        >
          {label(value)}
        </text>
      ))}
    </box>
  );
}

function RecentTrend(props: { theme: Theme; samples: RequestSample[]; width: number; thresholds: HitThresholds }) {
  const recent = createMemo(() => recentWindow(props.samples, props.width));
  return (
    <Section
      theme={props.theme}
      title={`Recent ${recent().samples.length}`}
      detail={`· ${formatHit(recent().hit)} cached token hit`}
    >
      <text wrapMode="none">
        {recent().samples.map((sample, index) => (
          <span style={{ fg: props.theme[hitLevel(hitPct(sample.usage), props.thresholds).color] }}>
            {index > 0 ? " " : ""}
            {trendGlyph(hitPct(sample.usage))}
          </span>
        ))}
      </text>
      <box flexDirection="row" justifyContent="space-between">
        <text fg={props.theme.muted}>oldest</text>
        <text fg={props.theme.muted}>newest</text>
      </box>
    </Section>
  );
}

function Summary(props: {
  theme: Theme;
  stats: ScopeStats;
  width: number;
  twoColumns: boolean;
  scope: Scope;
  pricing: PricingIndex;
  thresholds: HitThresholds;
  refresh: () => void;
  showAll?: () => void;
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
          title={acc().count > 0 ? "Waiting for recorded usage" : "No assistant usage in this scope"}
          message={
            props.scope === "subagents" && props.stats.subagents === 0
              ? "No subagents have run. Main and All may have usage."
              : acc().count > 0
                ? "Streaming or failed steps may not report tokens yet."
                : "Run a request; this view will update automatically."
          }
          action={props.showAll ?? props.refresh}
          actionLabel={props.showAll ? "Show All scope →" : "Refresh now (r)"}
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
            <Metric theme={props.theme} label="Requests cached" value={`${acc().reqsWithCacheRead}/${acc().reqs}`} />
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

function TokenRows(props: { theme: Theme; acc: Acc }) {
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

function Usage(props: {
  theme: Theme;
  stats: ScopeStats;
  pricing: PricingIndex;
  refresh: () => void;
  showAll?: () => void;
}) {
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
          title="No recorded usage in this scope"
          message="Usage appears after an assistant step records tokens. Choose another scope or refresh."
          action={props.showAll ?? props.refresh}
          actionLabel={props.showAll ? "Show All scope →" : "Refresh now (r)"}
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
            label="Requests with cache reads"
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

function Models(props: {
  theme: Theme;
  models: [string, Acc][];
  width: number;
  scope: Scope;
  pricing: PricingIndex;
  thresholds: HitThresholds;
  showAll?: () => void;
}) {
  const totalTokens = () => props.models.reduce((sum, [, acc]) => sum + tokenTotal(acc), 0);
  const priced = () => props.models.filter(([model]) => props.pricing.has(model)).length;
  const pricingNote = () => {
    if (props.models.length === 0) return "";
    if (priced() === props.models.length) return "all models priced";
    if (priced() === 0) return "no model pricing";
    return `${priced()}/${props.models.length} models priced`;
  };
  return (
    <Show
      when={props.models.length > 0}
      fallback={
        <Empty
          theme={props.theme}
          title="No models with recorded usage"
          message={
            props.scope === "main"
              ? "Main may be idle while subagents used models. Choose All or Subagents."
              : "Choose another scope or wait for an assistant step to finish."
          }
          action={props.showAll}
          actionLabel="Show All scope →"
        />
      }
    >
      <box flexDirection="column" gap={1}>
        <text fg={props.theme.muted}>Ranked by cache hit · {pricingNote()}</text>
        {props.models.map(([model, acc], index) => {
          const savings = estimateModelSavings(acc, props.pricing.get(model));
          const sharePct = totalTokens() > 0 ? (100 * tokenTotal(acc)) / totalTokens() : 0;
          return (
            <box flexDirection="column" gap={0}>
              <box flexDirection="row" gap={1}>
                <text fg={props.theme.muted} width={3} flexShrink={0}>
                  {`${index + 1}.`}
                </text>
                <text fg={props.theme.text} flexGrow={1} flexShrink={1} minWidth={0} wrapMode="none" truncate>
                  <b>{shortModel(model)}</b>
                </text>
                <text fg={props.theme[hitLevel(hitPct(acc), props.thresholds).color]} flexShrink={0}>
                  <b>{formatHit(hitPct(acc))}</b>
                </text>
                <Show when={props.width >= 42}>
                  <text flexShrink={0}>
                    <HitBar theme={props.theme} hit={hitPct(acc)} width={8} />
                  </text>
                </Show>
              </box>
              <box flexDirection="column" paddingLeft={3}>
                <Metric
                  theme={props.theme}
                  label={`${sanitize(model.split("/")[0])} · ${acc.reqsWithCacheRead}/${acc.reqs} cached`}
                  value={formatCost(acc.cost)}
                />
                <box flexDirection="row" gap={1}>
                  <text fg={props.theme.muted} flexGrow={1} minWidth={0} wrapMode="none" truncate>
                    {formatNumber(tokenTotal(acc))} tok · {sharePct.toFixed(1)}% of scope
                  </text>
                  <Show when={savings !== undefined}>
                    <text fg={savings! >= 0 ? props.theme.success : props.theme.warning} flexShrink={0} wrapMode="none">
                      est. {formatSignedCost(savings!)}
                    </text>
                  </Show>
                </box>
              </box>
            </box>
          );
        })}
      </box>
    </Show>
  );
}

function Agents(props: {
  theme: Theme;
  subs: Sub[];
  scope: Scope;
  width: number;
  showAll: () => void;
  thresholds: HitThresholds;
}) {
  return (
    <Show
      when={props.subs.length > 0}
      fallback={
        <Empty
          theme={props.theme}
          title={props.scope === "main" ? "Main excludes subagents" : "No subagents in this session tree"}
          message={
            props.scope === "main"
              ? "Select All or Subagents to inspect their usage."
              : "Subagents will appear here when they run."
          }
          action={props.scope === "main" ? props.showAll : undefined}
          actionLabel="Show All scope →"
        />
      }
    >
      <box flexDirection="column" gap={1}>
        <text fg={props.theme.muted}>Subtree totals; nested rows overlap.</text>
        {props.subs.map((sub, index) => (
          <box flexDirection="column" gap={0}>
            <box flexDirection="row" gap={1}>
              <text fg={props.theme.muted} width={3} flexShrink={0}>
                {`${index + 1}.`}
              </text>
              <text fg={props.theme.text} flexGrow={1} minWidth={0} flexShrink={1} wrapMode="none" truncate>
                <b>{sub.name}</b>
              </text>
              <text fg={props.theme[hitLevel(sub.hit, props.thresholds).color]} flexShrink={0}>
                <b>{formatHit(sub.hit)}</b>
              </text>
              <Show when={props.width >= 42}>
                <text flexShrink={0}>
                  <HitBar theme={props.theme} hit={sub.hit} width={8} />
                </text>
              </Show>
            </box>
            <box flexDirection="column" paddingLeft={3}>
              <Metric
                theme={props.theme}
                label={sub.model ? shortModel(sub.model) : "No model usage"}
                value={formatCost(sub.cost)}
              />
              <text fg={props.theme.muted} wrapMode="none" truncate>
                {sub.reqsWithCacheRead}/{sub.reqs} cached · {formatNumber(sub.tokens)} tok · {sub.id}
              </text>
            </box>
          </box>
        ))}
      </box>
    </Show>
  );
}

function Help(props: { theme: Theme; back: () => void; thresholds: HitThresholds }) {
  return (
    <box flexDirection="column" gap={0}>
      <text fg={props.theme.accent}>
        <b>Controls</b>
      </text>
      {(
        [
          ["Next / previous view", "Tab / Shift+Tab"],
          ["Jump to view", "1 – 4"],
          ["Views also support", "← / →"],
          ["Cycle scope", "f"],
          ["Refresh", "r"],
          ["Copy Markdown / JSON", "m / j"],
          ["Scroll / page", "↑↓ / PgUp PgDn"],
          ["First / last row", "Home / End"],
          ["Help / return", "h"],
          ["Close", "Esc"],
        ] as const
      ).map(([label, value]) => (
        <Metric theme={props.theme} label={label} value={value} />
      ))}
      <Section theme={props.theme} title="Scopes">
        <text fg={props.theme.muted}>All: this session plus every subagent.</text>
        <text fg={props.theme.muted}>Main: this session only.</text>
        <text fg={props.theme.muted}>Subagents: descendants only, excluding this session.</text>
      </Section>
      <Section theme={props.theme} title="Reading the numbers">
        <text fg={props.theme.muted}>Hit = cache read / (fresh input + cache read).</text>
        <text fg={props.theme.muted}>Bar: green = cache hit; red = cache miss.</text>
        <text fg={props.theme.muted}>Trend: taller glyph = higher hit; · means n/a.</text>
        <text fg={props.theme.muted}>Requests count recorded steps, not retries.</text>
        <text fg={props.theme.muted}>Recorded cost is provider usage; estimated savings use current model prices.</text>
        <text fg={props.theme.muted}>Savings exclude unpriced models and can be negative.</text>
        <text fg={props.theme.muted}>Missing usage is excluded, not counted as zero.</text>
        <text fg={props.theme.muted}>Compaction is separate; other auxiliary calls excluded.</text>
      </Section>
      <Section theme={props.theme} title="Cache hit levels">
        {(
          [
            [props.thresholds.excellent, `${props.thresholds.excellent}% and above`],
            [props.thresholds.good, `${props.thresholds.good}% – below ${props.thresholds.excellent}%`],
            [props.thresholds.fair, `${props.thresholds.fair}% – below ${props.thresholds.good}%`],
            [0, `Below ${props.thresholds.fair}%`],
          ] as const
        ).map(([hit, label]) => (
          <Metric
            theme={props.theme}
            label={label}
            value={hitLevel(hit, props.thresholds).word}
            color={props.theme[hitLevel(hit, props.thresholds).color]}
          />
        ))}
      </Section>
      <Section theme={props.theme} title="Reports">
        <text fg={props.theme.muted}>Copies the entire selected scope, not just this view.</text>
        <text fg={props.theme.muted}>Includes session IDs and titles, never message text.</text>
        <text fg={props.theme.muted}>The terminal must allow OSC 52 clipboard writes.</text>
      </Section>
      <text fg={props.theme.accent} marginTop={1} onMouseUp={props.back}>
        ← Back to statistics (h)
      </text>
    </box>
  );
}

export function CacheStatsView(props: {
  stats: Collected;
  live: LiveStats;
  thresholds?: HitThresholds;
  initialView?: View;
  initialScope?: Scope;
  onPreferenceChange?: (next: { view: View; scope: Scope }) => void;
}) {
  const thresholds = () => props.thresholds ?? DEFAULT_THRESHOLDS;
  const context = usePlugin();
  const dimensions = useTerminalDimensions();
  const layout = createMemo(() => dialogLayout(dimensions().width, dimensions().height));
  const [state, setState] = createSignal<LiveState>({ stats: props.stats, loading: false, stale: false });
  const stop = props.live.watch(props.stats.sessionID, (next) => setState(next), props.stats);
  onCleanup(stop);
  const [scope, setScope] = createSignal<Scope>(props.initialScope ?? "all");
  const [view, setView] = createSignal<StatsView>(props.initialView ?? "summary");
  const [scrollInfo, setScrollInfo] = createSignal("");
  let previousView: View = props.initialView ?? "summary";
  const snapshot = () => state().stats ?? props.stats;
  const selected = createMemo(() => selectScope(snapshot(), scope()));
  const acc = () => selected().acc;
  const hit = () => hitPct(acc());
  const missLabel = () => (hit() < 0 ? "no usage" : `${formatHit(100 - hit())} miss`);
  const barWidth = () =>
    Math.max(
      4,
      Math.min(
        12,
        layout().width - `${formatHit(hit())} ${hitLevel(hit(), thresholds()).word}`.length - missLabel().length - 19,
      ),
    );
  const models = createMemo(() =>
    [...selected().perModel].sort((a, b) => hitPct(b[1]) - hitPct(a[1]) || b[1].reqs - a[1].reqs),
  );
  const subs = createMemo(() => [...selected().subs].sort((a, b) => b.hit - a.hit || b.reqs - a.reqs));
  const [frame, setFrame] = createSignal(0);
  createEffect(() => {
    if (!state().loading) return;
    const timer = setInterval(() => setFrame((value) => (value + 1) % SPINNER.length), 120);
    onCleanup(() => clearInterval(timer));
  });
  const spinner = () => SPINNER.charAt(frame() % SPINNER.length);
  const refresh = () => {
    void props.live.refresh(snapshot().sessionID);
  };
  const theme: Theme = {
    get text() {
      return context.theme.text.base;
    },
    get muted() {
      return context.theme.text.muted;
    },
    get border() {
      return context.theme.border.base;
    },
    get accent() {
      return context.theme.text.action.primary.base;
    },
    get number() {
      return context.theme.syntax.number;
    },
    get success() {
      return context.theme.text.feedback.success.base;
    },
    get info() {
      return context.theme.text.feedback.info.base;
    },
    get warning() {
      return context.theme.text.feedback.warning.base;
    },
    get error() {
      return context.theme.text.feedback.error.base;
    },
  };
  let scroll: ScrollBoxRenderable | undefined;
  const syncScroll = () => {
    if (!scroll || scroll.isDestroyed) return;
    setScrollInfo(scrollLabel(scroll.scrollTop, scroll.viewport.height, scroll.scrollHeight));
  };
  // Observe our content wrapper, not ScrollBox's internal size callback:
  // overriding that callback prevents OpenTUI from recalculating scroll ranges.
  const deferScroll = () => queueMicrotask(syncScroll);
  const resetScroll = () => {
    scroll?.scrollTo(0);
    syncScroll();
  };
  const changeScope = (next: Scope) => {
    if (next === scope()) return;
    setScope(next);
    resetScroll();
    props.onPreferenceChange?.({
      view: view() === "help" ? previousView : (view() as View),
      scope: next,
    });
  };
  const changeView = (next: StatsView) => {
    setView(next);
    resetScroll();
    if (next !== "help") props.onPreferenceChange?.({ view: next, scope: scope() });
  };
  const toggleHelp = () => {
    if (view() === "help") changeView(previousView);
    else {
      previousView = view() as View;
      changeView("help");
    }
  };
  const allScopeForUsage = () => (scope() !== "all" && snapshot().acc.reqs > 0 ? () => changeScope("all") : undefined);
  const allScopeForModels = () =>
    scope() !== "all" && snapshot().perModel.size > 0 ? () => changeScope("all") : undefined;
  const moveScroll = (delta: number) => {
    scroll?.scrollBy(delta);
    syncScroll();
  };

  context.keymap.layer(() => ({
    mode: "modal",
    priority: 20,
    commands: [
      {
        id: "cache-stats.filter",
        title: "Cycle cache stats scope",
        bind: "f",
        run: () => changeScope(SCOPES[(SCOPES.indexOf(scope()) + 1) % SCOPES.length]),
      },
      ...VIEWS.map((tab, index) => ({
        id: `cache-stats.view-${tab}`,
        title: `Show ${VIEW_LABELS[tab]} view`,
        bind: String(index + 1),
        run: () => changeView(tab),
      })),
      {
        id: "cache-stats.view-next",
        title: "Next cache stats view",
        bind: "tab,right",
        run: () => changeView(nextView(view())),
      },
      {
        id: "cache-stats.view-previous",
        title: "Previous cache stats view",
        bind: "shift+tab,left",
        run: () => changeView(nextView(view(), -1)),
      },
      { id: "cache-stats.help", title: "Cache stats help", bind: "h,?,shift+?", run: toggleHelp },
      {
        id: "cache-stats.refresh",
        title: "Refresh cache stats",
        bind: "r",
        run: refresh,
      },
      {
        id: "cache-stats.copy-markdown",
        title: "Copy cache stats as Markdown",
        bind: "m",
        run: () => {
          copyReport(context, snapshot(), scope(), "markdown", state().stale);
        },
      },
      {
        id: "cache-stats.copy-json",
        title: "Copy cache stats as JSON",
        bind: "j",
        run: () => {
          copyReport(context, snapshot(), scope(), "json", state().stale);
        },
      },
      { id: "cache-stats.scroll-up", bind: "up", run: () => moveScroll(-1) },
      { id: "cache-stats.scroll-down", bind: "down", run: () => moveScroll(1) },
      { id: "cache-stats.page-up", bind: "pageup", run: () => moveScroll(-Math.max(1, layout().bodyHeight - 1)) },
      { id: "cache-stats.page-down", bind: "pagedown", run: () => moveScroll(Math.max(1, layout().bodyHeight - 1)) },
      { id: "cache-stats.first", bind: "home", run: resetScroll },
      {
        id: "cache-stats.last",
        bind: "end",
        run: () => {
          scroll?.scrollTo(scroll.scrollHeight);
          syncScroll();
        },
      },
    ],
  }));

  const status = () => {
    if (state().loading) return `${spinner()} ${state().stale ? "Retrying…" : "Refreshing…"}`;
    if (state().stale) return "Stale · r to retry";
    const time = new Date(snapshot().updatedAt).toLocaleTimeString("en-GB", { hour12: false });
    return `Live ${time}`;
  };
  const statusColor = () => (state().loading ? theme.info : state().stale ? theme.warning : theme.muted);
  const footer = () =>
    view() === "help"
      ? "1–4 jump · h back · esc close"
      : layout().compact
        ? "1–4 · f scope · r · m/j"
        : "Tab / 1–4 view · f scope · r refresh · m/j copy";

  return (
    <Show
      when={layout().supported}
      fallback={
        <box flexDirection="column" padding={1}>
          <text fg={theme.accent}>
            <b>Cache stats</b>
          </text>
          <text fg={theme.muted}>
            Resize to at least 28 × 12 (now {dimensions().width} × {dimensions().height}).
          </text>
          <text fg={theme.muted}>Esc to close</text>
        </box>
      }
    >
      <box flexDirection="column" width="100%" paddingLeft={1} paddingRight={1} paddingBottom={1} gap={0}>
        <box flexDirection="row" gap={1}>
          <text fg={theme.accent} flexShrink={0}>
            <b>Cache Stats</b>
          </text>
          <text fg={theme.muted} flexShrink={0}>
            |
          </text>
          <text fg={theme.muted} flexGrow={1} flexShrink={1} minWidth={0} wrapMode="none" truncate>
            {snapshot().title}
          </text>
          <text fg={theme.muted} flexShrink={0} onMouseUp={toggleHelp}>
            {layout().compact ? "?" : view() === "help" ? "h back" : "h help"}
          </text>
          <text fg={theme.muted} flexShrink={0} onMouseUp={() => context.ui.dialog.clear()}>
            esc
          </text>
        </box>
        <Show
          when={layout().singleNav}
          fallback={
            <>
              <ViewTabs
                theme={theme}
                compact={layout().compact}
                active={view()}
                modelCount={selected().perModel.size}
                agentCount={selected().subs.length}
                change={changeView}
              />
              <ScopeChips theme={theme} compact={layout().compact} active={scope()} showLabel change={changeScope} />
            </>
          }
        >
          <box flexDirection="row" gap={1}>
            <ViewTabs
              theme={theme}
              compact={layout().compact}
              active={view()}
              modelCount={selected().perModel.size}
              agentCount={selected().subs.length}
              change={changeView}
            />
            <box flexGrow={1} />
            <ScopeChips
              theme={theme}
              compact={layout().compact}
              active={scope()}
              showLabel={false}
              change={changeScope}
            />
          </box>
        </Show>
        <box flexDirection="row" gap={1}>
          <text fg={theme[hitLevel(hit(), thresholds()).color]} flexShrink={0}>
            <b>
              {formatHit(hit())} {hitLevel(hit(), thresholds()).word}
            </b>
          </text>
          <Show when={!layout().compact}>
            <text fg={theme.muted} flexGrow={1} minWidth={0} wrapMode="none" truncate>
              cached token hit
            </text>
            <text flexShrink={0}>
              <HitBar theme={theme} hit={hit()} width={barWidth()} />
            </text>
            <text fg={hit() < 0 ? theme.muted : theme.error} flexShrink={0}>
              {missLabel()}
            </text>
          </Show>
        </box>
        <text fg={theme.border} wrapMode="none">
          {"─".repeat(layout().width)}
        </text>
        <scrollbox
          height={layout().bodyHeight}
          scrollY
          scrollX={false}
          scrollbarOptions={{ trackOptions: { backgroundColor: theme.border } }}
          viewportOptions={{ paddingRight: 1 }}
          onSizeChange={deferScroll}
          onMouseScroll={deferScroll}
          onMouseUp={deferScroll}
          ref={(value) => {
            scroll = value;
          }}
        >
          <box flexDirection="column" width="100%" flexShrink={0} onSizeChange={deferScroll}>
            <Switch>
              <Match when={view() === "summary"}>
                <Summary
                  theme={theme}
                  stats={selected()}
                  scope={scope()}
                  width={layout().bodyWidth}
                  twoColumns={layout().twoColumns}
                  pricing={snapshot().pricing}
                  thresholds={thresholds()}
                  refresh={refresh}
                  showAll={allScopeForUsage()}
                />
              </Match>
              <Match when={view() === "models"}>
                <Models
                  theme={theme}
                  models={models()}
                  width={layout().bodyWidth}
                  scope={scope()}
                  pricing={snapshot().pricing}
                  thresholds={thresholds()}
                  showAll={allScopeForModels()}
                />
              </Match>
              <Match when={view() === "usage"}>
                <Usage
                  theme={theme}
                  stats={selected()}
                  pricing={snapshot().pricing}
                  refresh={refresh}
                  showAll={allScopeForUsage()}
                />
              </Match>
              <Match when={view() === "agents"}>
                <Agents
                  theme={theme}
                  subs={subs()}
                  scope={scope()}
                  width={layout().bodyWidth}
                  showAll={() => changeScope("all")}
                  thresholds={thresholds()}
                />
              </Match>
              <Match when={view() === "help"}>
                <Help theme={theme} back={toggleHelp} thresholds={thresholds()} />
              </Match>
            </Switch>
          </box>
        </scrollbox>
        <box flexDirection="row" gap={1}>
          <text
            fg={statusColor()}
            flexGrow={1}
            flexShrink={1}
            minWidth={0}
            wrapMode="none"
            truncate
            onMouseUp={refresh}
          >
            {status()}
          </text>
          <Show when={!layout().compact}>
            <text fg={theme.muted} flexShrink={0}>
              {scrollInfo()}
            </text>
          </Show>
        </box>
        <text fg={theme.muted} wrapMode="none" truncate>
          {footer()}
        </text>
      </box>
    </Show>
  );
}
