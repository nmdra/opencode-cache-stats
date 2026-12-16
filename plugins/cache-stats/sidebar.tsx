/** @jsxImportSource @opentui/solid */
import { usePlugin } from "@opencode/plugin/tui";
import type { RGBA } from "@opentui/core";
import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import type { LiveState, LiveStats } from "./live.ts";
import { DEFAULT_THRESHOLDS, formatHit, formatNumber, type HitThresholds, progressBar } from "./presentation.ts";
import { hitPct, tokenTotal } from "./stats.ts";

function MiniBar(props: { filled: ReturnType<typeof progressBar>; success: RGBA; error: RGBA; muted: RGBA }) {
  return (
    <text wrapMode="none">
      <span style={{ fg: props.success }}>{props.filled.filled}</span>
      <Show when={props.filled.partial}>
        <span style={{ fg: props.success, bg: props.error }}>{props.filled.partial}</span>
      </Show>
      <span style={{ fg: props.filled.unknown ? props.muted : props.error }}>{props.filled.empty}</span>
    </text>
  );
}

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
    const feedback = context.theme.text.feedback;
    return state().stale
      ? feedback.warning.base
      : hit() >= thresholds().excellent
        ? feedback.success.base
        : hit() >= thresholds().good
          ? feedback.info.base
          : hit() >= thresholds().fair
            ? feedback.warning.base
            : hit() >= 0
              ? feedback.error.base
              : context.theme.text.muted;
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
          <MiniBar
            filled={bar()}
            success={context.theme.text.feedback.success.base}
            error={context.theme.text.feedback.error.base}
            muted={context.theme.text.muted}
          />
        </Show>
        <Show when={state().stale && state().stats}>
          <text fg={context.theme.text.feedback.warning.base} flexShrink={0}>
            stale
          </text>
        </Show>
      </box>
      <text fg={context.theme.text.muted} wrapMode="none" truncate>
        {state().stats
          ? `All · ${state().stats!.acc.reqs} reqs · ${formatNumber(tokenTotal(state().stats!.acc))} tok`
          : state().stale
            ? "Unavailable · click to open"
            : "Reading session…"}
      </text>
    </box>
  );
}
