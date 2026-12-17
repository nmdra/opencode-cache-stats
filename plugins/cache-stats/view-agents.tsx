/** @jsxImportSource @opentui/solid */
import { Show } from "solid-js";
import type { Sub } from "./collect.ts";
import { formatCost, formatHit, formatNumber, type HitThresholds, hitLevel } from "./presentation.ts";
import { Empty, HitBar, Metric, shortModel } from "./view-components.tsx";
import type { Theme } from "./view-theme.ts";

export function AgentsView(props: { theme: Theme; subs: Sub[]; width: number; thresholds: HitThresholds }) {
  return (
    <Show
      when={props.subs.length > 0}
      fallback={
        <Empty
          theme={props.theme}
          title="No subagents in this session tree"
          message="Subagents will appear here when they run."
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
                {sub.reqsWithCacheRead}/{sub.reqs} cache-read · {formatNumber(sub.tokens)} tok · {sub.id}
              </text>
            </box>
          </box>
        ))}
      </box>
    </Show>
  );
}
