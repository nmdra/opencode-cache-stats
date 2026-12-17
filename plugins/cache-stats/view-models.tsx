/** @jsxImportSource @opentui/solid */
import { createMemo, Show } from "solid-js";
import type { Collected } from "./collect.ts";
import { parseModelKey } from "./model.ts";
import { formatCost, formatHit, formatNumber, formatSignedCost, hitLevel } from "./presentation.ts";
import { estimateModelSavings, type PricingIndex } from "./pricing.ts";
import { hitPct, sanitize, tokenTotal } from "./stats.ts";
import { EMPTY_REFRESH_LABEL, Empty, HitBar, Metric, savingsColor, shortModel } from "./view-components.tsx";
import { viewHasData } from "./view-state.ts";
import type { ViewPresentation } from "./view-theme.ts";

export function ModelsView(props: {
  presentation: ViewPresentation;
  stats: Collected;
  width: number;
  pricing: PricingIndex;
  refresh: () => void;
}) {
  const theme = () => props.presentation.theme;
  const models = createMemo(() =>
    [...props.stats.perModel].sort((a, b) => hitPct(b[1]) - hitPct(a[1]) || b[1].reqs - a[1].reqs),
  );
  const totalTokens = () => models().reduce((sum, [, acc]) => sum + tokenTotal(acc), 0);
  const priced = () => models().filter(([model]) => props.pricing.has(model)).length;
  const pricingNote = () => {
    if (models().length === 0) return "";
    if (priced() === models().length) return "all models priced";
    if (priced() === 0) return "no model pricing";
    return `${priced()}/${models().length} models priced`;
  };
  return (
    <Show
      when={viewHasData("models", props.stats)}
      fallback={
        <Empty
          theme={theme()}
          title="No models with recorded usage"
          message="Models appear after an assistant step records tokens. Try refreshing."
          action={props.refresh}
          actionLabel={EMPTY_REFRESH_LABEL}
        />
      }
    >
      <box flexDirection="column" gap={1}>
        <text fg={theme().muted}>Ranked by cache hit · {pricingNote()}</text>
        {models().map(([model, acc], index) => {
          const savings = estimateModelSavings(acc, props.pricing.get(model));
          const sharePct = totalTokens() > 0 ? (100 * tokenTotal(acc)) / totalTokens() : 0;
          return (
            <box flexDirection="column" gap={0}>
              <box flexDirection="row" gap={1}>
                <text fg={theme().muted} width={3} flexShrink={0}>
                  {`${index + 1}.`}
                </text>
                <text fg={theme().text} flexGrow={1} flexShrink={1} minWidth={0} wrapMode="none" truncate>
                  <b>{shortModel(model)}</b>
                </text>
                <text fg={theme()[hitLevel(hitPct(acc), props.presentation.thresholds).color]} flexShrink={0}>
                  <b>{formatHit(hitPct(acc))}</b>
                </text>
                <Show when={props.width >= 42}>
                  <text flexShrink={0}>
                    <HitBar theme={theme()} hit={hitPct(acc)} width={8} />
                  </text>
                </Show>
              </box>
              <box flexDirection="column" paddingLeft={3}>
                <Metric
                  theme={theme()}
                  label={`${sanitize(parseModelKey(model).providerID)} · ${acc.reqsWithCacheRead}/${acc.reqs} cache-read`}
                  value={formatCost(acc.cost)}
                />
                <box flexDirection="row" gap={1}>
                  <text fg={theme().muted} flexGrow={1} minWidth={0} wrapMode="none" truncate>
                    {formatNumber(tokenTotal(acc))} tok · {sharePct.toFixed(1)}% of total
                  </text>
                  <Show when={savings !== undefined}>
                    <text fg={savingsColor(theme(), savings!)} flexShrink={0} wrapMode="none">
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
