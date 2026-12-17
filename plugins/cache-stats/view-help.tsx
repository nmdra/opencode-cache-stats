/** @jsxImportSource @opentui/solid */
import { hitLevel } from "./presentation.ts";
import { Metric, Section } from "./view-components.tsx";
import type { ViewPresentation } from "./view-theme.ts";

export function HelpView(props: { presentation: ViewPresentation; back: () => void }) {
  const theme = () => props.presentation.theme;
  const thresholds = () => props.presentation.thresholds;
  return (
    <box flexDirection="column" gap={0}>
      <text fg={theme().accent}>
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
        <Metric theme={theme()} label={label} value={value} />
      ))}
      <Section theme={theme()} title="Reading the numbers">
        <text fg={theme().muted}>Totals include this session and all subagents.</text>
        <text fg={theme().muted}>Hit = cache read / (fresh input + cache read).</text>
        <text fg={theme().muted}>Bar: green = cache hit; red = cache miss.</text>
        <text fg={theme().muted}>Trend: taller glyph = higher hit; · means n/a.</text>
        <text fg={theme().muted}>Requests count recorded steps, not retries.</text>
        <text fg={theme().muted}>Recorded cost is provider usage; estimated savings use current model prices.</text>
        <text fg={theme().muted}>Savings exclude unpriced models and can be negative.</text>
        <text fg={theme().muted}>Missing usage is excluded, not counted as zero.</text>
        <text fg={theme().muted}>Compaction is separate; other auxiliary calls excluded.</text>
      </Section>
      <Section theme={theme()} title="Cache hit levels">
        {(
          [
            [thresholds().excellent, `${thresholds().excellent}% and above`],
            [thresholds().good, `${thresholds().good}% – below ${thresholds().excellent}%`],
            [thresholds().fair, `${thresholds().fair}% – below ${thresholds().good}%`],
            [0, `Below ${thresholds().fair}%`],
          ] as const
        ).map(([hit, label]) => (
          <Metric
            theme={theme()}
            label={label}
            value={hitLevel(hit, thresholds()).word}
            color={theme()[hitLevel(hit, thresholds()).color]}
          />
        ))}
      </Section>
      <Section theme={theme()} title="Reports">
        <text fg={theme().muted}>Copies the entire session tree, not just this view.</text>
        <text fg={theme().muted}>Includes session IDs and titles, never message text.</text>
        <text fg={theme().muted}>The terminal must allow OSC 52 clipboard writes.</text>
      </Section>
      <text fg={theme().accent} marginTop={1} onMouseUp={props.back}>
        ← Back to statistics (h)
      </text>
    </box>
  );
}
