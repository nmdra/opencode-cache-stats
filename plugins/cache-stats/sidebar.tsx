/** @jsxImportSource @opentui/solid */
import { usePlugin } from "@opencode/plugin/tui";
import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import type { LiveState, LiveStats } from "./live.ts";
import {
  DEFAULT_THRESHOLDS,
  formatHit,
  formatNumber,
  type HitThresholds,
  hitLevel,
  progressBar,
} from "./presentation.ts";
import { hitPct, tokenTotal } from "./stats.ts";
import { Bar } from "./view-components.tsx";

export function CacheStatsSidebar(props: { sessionID: string; live: LiveStats; thresholds?: HitThresholds }) {
  const context = usePlugin();
  const [state, setState] = createSignal<LiveState>({ loading: true, stale: false });
  createEffect(() => {
    const stop = props.live.watch(props.sessionID, (next) => setState(next));
    onCleanup(stop);
  });
  const hit = () => (state().stats ? hitPct(state().stats!.acc) : -1);
  const thresholds = () => props.thresholds ?? DEFAULT_THRESHOLDS;
  const color = () => {
    const muted = context.theme.text.muted;
    if (state().stale) return context.theme.text.feedback.warning.base;
    const feedback = context.theme.text.feedback;
    const colors = {
      success: feedback.success.base,
      info: feedback.info.base,
      warning: feedback.warning.base,
      error: feedback.error.base,
      muted,
    };
    return colors[hitLevel(hit(), thresholds()).color];
  };
  const bar = () => progressBar(hit(), 5);
  return (
    <box flexDirection="column" paddingTop={1} onMouseUp={() => context.keymap.dispatch("cache-stats.show")}>
      <box flexDirection="row" gap={1}>
        <text fg={context.theme.text.base} flexShrink={0}>
          <b>Cache</b>
        </text>
        <text fg={color()} flexShrink={0}>
          <b>{state().stats ? formatHit(hit()) : state().stale ? "unavailable" : "loading…"}</b>
        </text>
        <Show when={state().stats}>
          <text wrapMode="none">
            <Bar
              bar={bar()}
              success={context.theme.text.feedback.success.base}
              error={context.theme.text.feedback.error.base}
              muted={context.theme.text.muted}
            />
          </text>
        </Show>
        <Show when={state().stale && state().stats}>
          <text fg={context.theme.text.feedback.warning.base} flexShrink={0}>
            stale
          </text>
        </Show>
      </box>
      <text fg={context.theme.text.muted} wrapMode="none" truncate>
        {state().stats
          ? `${state().stats!.acc.reqs} reqs · ${formatNumber(tokenTotal(state().stats!.acc))} tok`
          : state().stale
            ? "Unavailable · click to open"
            : "Reading session…"}
      </text>
    </box>
  );
}
