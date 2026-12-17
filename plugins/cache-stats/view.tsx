/** @jsxImportSource @opentui/solid */
import { usePlugin } from "@opencode/plugin/tui";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/solid";
import { createEffect, createMemo, createSignal, Match, onCleanup, Show, Switch } from "solid-js";
import type { Collected } from "./collect.ts";
import type { LiveState, LiveStats } from "./live.ts";
import type { View } from "./options.ts";
import {
  DEFAULT_THRESHOLDS,
  dialogLayout,
  footerHints,
  formatHit,
  type HitThresholds,
  hitLevel,
  nextView,
  type StatsView,
  scrollLabel,
  VIEWS,
} from "./presentation.ts";
import { copyReport } from "./report.ts";
import { hitPct } from "./stats.ts";
import { AgentsView } from "./view-agents.tsx";
import { HitBar, ViewTabs } from "./view-components.tsx";
import { HelpView } from "./view-help.tsx";
import { ModelsView } from "./view-models.tsx";
import { SummaryView } from "./view-summary.tsx";
import type { Theme } from "./view-theme.ts";
import { UsageView } from "./view-usage.tsx";

const SPINNER = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";

export function CacheStatsView(props: {
  stats: Collected;
  live: LiveStats;
  thresholds?: HitThresholds;
  initialView?: View;
  onPreferenceChange?: (next: { view: View }) => void;
}) {
  const thresholds = () => props.thresholds ?? DEFAULT_THRESHOLDS;
  const context = usePlugin();
  const dimensions = useTerminalDimensions();
  const layout = createMemo(() => dialogLayout(dimensions().width, dimensions().height));
  const [state, setState] = createSignal<LiveState>({ stats: props.stats, loading: false, stale: false });
  const stop = props.live.watch(props.stats.sessionID, (next) => setState(next), props.stats);
  onCleanup(stop);
  const [view, setView] = createSignal<StatsView>(props.initialView ?? "summary");
  const [scrollInfo, setScrollInfo] = createSignal("");
  let previousView: View = props.initialView ?? "summary";
  const snapshot = () => state().stats ?? props.stats;
  const acc = () => snapshot().acc;
  const hit = () => hitPct(acc());
  const missLabel = () => (hit() < 0 ? "no usage" : `${formatHit(100 - hit())} miss`);
  const barWidth = () =>
    Math.max(
      4,
      Math.min(
        12,
        layout().width - `${formatHit(hit())} ${hitLevel(hit(), thresholds()).word}`.length - missLabel().length - 17,
      ),
    );
  const models = createMemo(() =>
    [...snapshot().perModel].sort((a, b) => hitPct(b[1]) - hitPct(a[1]) || b[1].reqs - a[1].reqs),
  );
  const subs = createMemo(() => [...snapshot().subs].sort((a, b) => b.hit - a.hit || b.reqs - a.reqs));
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
  const emptyRefresh = () => {
    if (view() === "summary" || view() === "usage") return snapshot().acc.reqs === 0 ? refresh : undefined;
    if (view() === "models") return snapshot().perModel.size === 0 ? refresh : undefined;
    return undefined;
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
  const changeView = (next: StatsView) => {
    setView(next);
    resetScroll();
    if (next !== "help") props.onPreferenceChange?.({ view: next });
  };
  const toggleHelp = () => {
    if (view() === "help") changeView(previousView);
    else {
      previousView = view() as View;
      changeView("help");
    }
  };
  const moveScroll = (delta: number) => {
    scroll?.scrollBy(delta);
    syncScroll();
  };

  context.keymap.layer(() => ({
    mode: "modal",
    priority: 20,
    commands: [
      ...VIEWS.map((tab, index) => ({
        id: `cache-stats.view-${tab}`,
        title: `Show ${tab[0].toUpperCase()}${tab.slice(1)} view`,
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
        id: "cache-stats.empty-refresh",
        title: "Refresh empty cache stats view",
        bind: "enter",
        run: () => emptyRefresh()?.(),
      },
      {
        id: "cache-stats.copy-markdown",
        title: "Copy cache stats as Markdown",
        bind: "m",
        run: () => {
          copyReport(context, snapshot(), "markdown", state().stale);
        },
      },
      {
        id: "cache-stats.copy-json",
        title: "Copy cache stats as JSON",
        bind: "j",
        run: () => {
          copyReport(context, snapshot(), "json", state().stale);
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
            <b>{layout().compact ? "Stats" : "Cache Stats"}</b>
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
        <ViewTabs
          theme={theme}
          compact={layout().compact}
          tabCounts={layout().tabCounts}
          active={view()}
          modelCount={snapshot().perModel.size}
          agentCount={snapshot().subs.length}
          change={changeView}
        />
        <box flexDirection="row" gap={1}>
          <text fg={theme[hitLevel(hit(), thresholds()).color]} flexShrink={0}>
            <b>
              {formatHit(hit())} {hitLevel(hit(), thresholds()).word}
            </b>
          </text>
          <Show when={!layout().compact}>
            <Show when={layout().wide}>
              <text fg={theme.muted} flexGrow={1} minWidth={0} wrapMode="none" truncate>
                cache hit rate
              </text>
              <text flexShrink={0}>
                <HitBar theme={theme} hit={hit()} width={barWidth()} />
              </text>
            </Show>
            <Show when={!layout().wide}>
              <box flexGrow={1} />
            </Show>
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
                <SummaryView
                  theme={theme}
                  stats={snapshot()}
                  width={layout().bodyWidth}
                  twoColumns={layout().twoColumns}
                  pricing={snapshot().pricing}
                  thresholds={thresholds()}
                  refresh={refresh}
                />
              </Match>
              <Match when={view() === "models"}>
                <ModelsView
                  theme={theme}
                  models={models()}
                  width={layout().bodyWidth}
                  pricing={snapshot().pricing}
                  thresholds={thresholds()}
                  refresh={refresh}
                />
              </Match>
              <Match when={view() === "usage"}>
                <UsageView theme={theme} stats={snapshot()} pricing={snapshot().pricing} refresh={refresh} />
              </Match>
              <Match when={view() === "agents"}>
                <AgentsView theme={theme} subs={subs()} width={layout().bodyWidth} thresholds={thresholds()} />
              </Match>
              <Match when={view() === "help"}>
                <HelpView theme={theme} back={toggleHelp} thresholds={thresholds()} />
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
          {footerHints(view(), layout())}
        </text>
      </box>
    </Show>
  );
}
