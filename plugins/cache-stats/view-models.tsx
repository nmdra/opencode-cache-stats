/** @jsxImportSource @opentui/solid */
import { Show } from "solid-js";
import { formatCost, formatHit, formatNumber, formatSignedCost, type HitThresholds, hitLevel } from "./presentation.ts";
import { estimateModelSavings, type PricingIndex } from "./pricing.ts";
import { type Acc, hitPct, sanitize, tokenTotal } from "./stats.ts";
import { EMPTY_REFRESH_LABEL, Empty, HitBar, Metric, shortModel } from "./view-components.tsx";
import type { Theme } from "./view-theme.ts";

export function ModelsView(props: {
  theme: Theme;
  models: [string, Acc][];
  width: number;
  pricing: PricingIndex;
  thresholds: HitThresholds;
  refresh: () => void;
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
          message="Models appear after an assistant step records tokens. Try refreshing."
          action={props.refresh}
          actionLabel={EMPTY_REFRESH_LABEL}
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
                  label={`${sanitize(model.split("/")[0])} · ${acc.reqsWithCacheRead}/${acc.reqs} cache-read`}
                  value={formatCost(acc.cost)}
                />
                <box flexDirection="row" gap={1}>
                  <text fg={props.theme.muted} flexGrow={1} minWidth={0} wrapMode="none" truncate>
                    {formatNumber(tokenTotal(acc))} tok · {sharePct.toFixed(1)}% of total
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
