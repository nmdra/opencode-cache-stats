/** @jsxImportSource @opentui/solid */
import type { HitThresholds } from "./presentation.ts";
import { hitLevel } from "./presentation.ts";
import { Metric, Section } from "./view-components.tsx";
import type { Theme } from "./view-theme.ts";

export function HelpView(props: { theme: Theme; back: () => void; thresholds: HitThresholds }) {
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
          ["Refresh", "r"],
          ["Refresh empty view", "Enter"],
          ["Copy Markdown / JSON", "m / j"],
          ["Scroll / page", "↑↓ / PgUp PgDn"],
          ["First / last row", "Home / End"],
          ["Help / return", "h"],
          ["Close", "Esc"],
        ] as const
      ).map(([label, value]) => (
        <Metric theme={props.theme} label={label} value={value} />
      ))}
      <Section theme={props.theme} title="Reading the numbers">
        <text fg={props.theme.muted}>Totals include this session and all subagents.</text>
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
        <text fg={props.theme.muted}>Copies the entire session tree, not just this view.</text>
        <text fg={props.theme.muted}>Includes session IDs and titles, never message text.</text>
        <text fg={props.theme.muted}>The terminal must allow OSC 52 clipboard writes.</text>
      </Section>
      <text fg={props.theme.accent} marginTop={1} onMouseUp={props.back}>
        ← Back to statistics (h)
      </text>
    </box>
  );
}
