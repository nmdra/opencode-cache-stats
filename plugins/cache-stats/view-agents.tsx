/** @jsxImportSource @opentui/solid */
import { createMemo, Show } from "solid-js";
import type { Collected } from "./collect.ts";
import { formatCost, formatHit, formatNumber, hitLevel } from "./presentation.ts";
import { EMPTY_REFRESH_LABEL, Empty, HitBar, Metric, shortModel } from "./view-components.tsx";
import { viewHasData } from "./view-state.ts";
import type { ViewPresentation } from "./view-theme.ts";

export function AgentsView(props: {
  presentation: ViewPresentation;
  stats: Collected;
  width: number;
  refresh: () => void;
}) {
  const theme = () => props.presentation.theme;
  const subs = createMemo(() => [...props.stats.subs].sort((a, b) => b.hit - a.hit || b.reqs - a.reqs));
  return (
    <Show
      when={viewHasData("agents", props.stats)}
      fallback={
        <Empty
          theme={theme()}
          title="No subagents in this session tree"
          message="Subagents will appear here when they run."
          action={props.refresh}
          actionLabel={EMPTY_REFRESH_LABEL}
        />
      }
    >
      <box flexDirection="column" gap={1}>
        <text fg={theme().muted}>Subtree totals; nested rows overlap.</text>
        {subs().map((sub, index) => (
          <box flexDirection="column" gap={0}>
            <box flexDirection="row" gap={1}>
              <text fg={theme().muted} width={3} flexShrink={0}>
                {`${index + 1}.`}
              </text>
              <text fg={theme().text} flexGrow={1} minWidth={0} flexShrink={1} wrapMode="none" truncate>
                <b>{sub.name}</b>
              </text>
              <text fg={theme()[hitLevel(sub.hit, props.presentation.thresholds).color]} flexShrink={0}>
                <b>{formatHit(sub.hit)}</b>
              </text>
              <Show when={props.width >= 42}>
                <text flexShrink={0}>
                  <HitBar theme={theme()} hit={sub.hit} width={8} />
                </text>
              </Show>
            </box>
            <box flexDirection="column" paddingLeft={3}>
              <Metric
                theme={theme()}
                label={sub.model ? shortModel(sub.model) : "No model usage"}
                value={formatCost(sub.cost)}
              />
              <text fg={theme().muted} wrapMode="none" truncate>
                {sub.reqsWithCacheRead}/{sub.reqs} cache-read · {formatNumber(sub.tokens)} tok · {sub.id}
              </text>
            </box>
          </box>
        ))}
      </box>
    </Show>
  );
}
