# Use the plugin

Open a session. Run `/cache-stats` or select **Cache stats** in the command palette (`cache-stats.show`). The dialog is centered and at most 60 columns wide. It opens on the last used view, or on **Summary** the first time. The dialog refreshes while open.

## Controls

| Control | Action |
| --- | --- |
| Tab / Shift+Tab, or Right / Left | Open the next / previous view |
| `1` – `4` | Jump to Summary, Models, Usage, or Agents |
| Click a view label | Open Summary, Models, Usage, or Agents |
| `r` or click the status line | Refresh immediately |
| `Enter` in an empty view | Refresh the empty view |
| `m` / `j` | Copy Markdown / JSON for the whole session tree |
| `h` or click Help | Open help / return to the previous view |
| Up/Down, Page Up/Page Down | Scroll the active view |
| Home / End | Move to the first / last row |
| Escape or click `esc` | Close the dialog |

When you change a view, the body returns to the top. The plugin remembers the last view across dialog openings and TUI restarts. Live updates keep the active view. The header, cache hit rate, and footer stay visible when you scroll the body. When scrolling is necessary, an indicator shows the row range. The Agents tab shows the subagent count when it is nonzero. The footer lists the most useful keys for the current width, and Help lists all of them.

## Views

### Summary

The header shows `Cache Stats | session title` on one line. It shortens long titles to leave space for Help and Escape. The main metrics are requests, cache-read requests, models, subagents, tokens, cache reads, cache writes, recorded cost, and estimated cache savings. These metrics use two compact columns when space is available. If some models have no price, a coverage line states how many models contributed to the savings estimate. The header bar uses green for cache hits and red for cache misses. The miss percentage appears next to the bar. Partial cells show small miss fractions. If usage is unavailable, the bar uses neutral colors. If the model catalog has no prices, the estimated savings line is omitted.

**Recent 25** shows up to 25 recorded assistant requests, from oldest to newest. A taller glyph means a higher cache hit rate. A dot means `n/a`. The percentage for the displayed samples is token-weighted. It is not an average of request percentages.

The summary fits without scrolling at normal terminal sizes. On narrow terminals, the metrics appear in a single column. The trend shows fewer samples and recalculates its percentage for the visible samples. If compaction is recorded, a separate line shows its step count and cost. Usage contains the full compaction details. Empty states explain when the session tree has no usage and offer to refresh with `r` or `Enter`.

### Models

Each model card is ranked by cache hit rate. It shows the model name, provider, cache hit rate, cache-read ratio, tokens and their share of total usage, recorded cost, and estimated savings when the model is priced. A header line states how many models have pricing. The dialog shortens long names to fit the available terminal cells. The numbers stay on the screen. Models are sorted by cache hit rate, then request count. On narrow terminals, the dialog does not show the small progress line. It always shows the numeric rate. Empty states explain that models appear after a step records tokens and offer to refresh with `r` or `Enter`.

### Usage

The view shows detailed token counts and shares first. It then shows counts of cache-read requests and requests without cache reads, averages per request, and recorded USD costs. The averages cover fresh input, cache reads, cache writes, output, total tokens, and cost. The **Share** column gives a percentage of total tokens. It does not use the cache hit rate denominator. **Cache-read requests** is a different measure from the cache hit rate in the header.

If compaction messages exist, a separate section shows the step count, steps without recorded usage, tokens, and cost. Otherwise, the view does not show this section. The combined cost includes assistant usage and recorded compaction usage. It excludes title generation and other auxiliary calls. Help explains accounting limits and how retries are counted. The main views do not repeat these details. When the session tree has no recorded usage, the view explains that usage appears after an assistant step records tokens and offers to refresh with `r` or `Enter`.

Costs do not use an approximation marker. Small nonzero amounts keep extra precision. Amounts below the display threshold show `<$0.00001`, not zero.

The **Recorded cost** section also shows **Est. cache savings** when pricing is available. The estimate compares cache reads and writes with the model's fresh-input price. It is separate from recorded provider cost, excludes unpriced models, and can be negative when cache writes cost more than the input they replace.

### Agents

Each subagent card is ranked by cache hit rate and shows its name, session ID, dominant model, cache hit rate, cache-read ratio, tokens, and cost. Each row includes that subagent's descendants. Rows can overlap. Do not add all rows to calculate the overall total. If the session tree has no subagents, the view explains that subagents appear when they run and offers to refresh with `r` or `Enter`.

## Data status

Totals include the selected session and every descendant, each counted once. Requests are assistant steps with recorded tokens, not individual retry attempts. Assistant totals exclude compaction. The plugin excludes missing usage. It does not treat missing usage as zero.

The status line shows the time of the last successful update, a spinner while refreshing, or the refresh/retry state. After a failed refresh, it shows **Stale**. Steps without usage remain excluded. The dialog does not show a notice for these steps. Help and exported reports explain the accounting. Press **r** or click the status line to retry. Empty views show guidance instead of many zero values.

Live refreshes reuse cached finalized pages. The first read of a long session reads its full history; later refreshes normally read only the newest page for each message type. `pollMs` controls the reconciliation interval and `debounceMs` controls event coalescing. Both are configurable in `cli.json`; `pollMs: 0` disables polling.

## Sidebar and reports

When OpenCode's sidebar is visible, **Cache** shows assistant usage for the selected session and its descendants. A mini hit bar uses green for cache reads and red for misses, and a second line shows request and token totals. Click **Cache** to open the dialog. To disable the indicator, use the plugin option `sidebar: false` in `cli.json`.

Reports include the whole session tree, not only the active view. They contain session titles/IDs and usage figures, but no prompts, compaction summaries, or tool output. To copy a report, the terminal must support OSC 52. A success toast confirms that the clipboard sequence was queued. It does not confirm that the terminal accepted the sequence. A clipboard failure does not close the dialog.

## Small terminals

The dialog adjusts to the terminal width and height. On narrow terminals, the plugin name shortens to `Stats`, the Help control changes to `?`, and tab labels shorten. Tab counts are hidden at the smallest supported widths so the row fits. The session title shares the header row with the plugin name. The dialog shortens the title to fit the available space. If the terminal has fewer than 28 columns or fewer than 12 rows, the dialog asks you to resize the terminal. It does not show an unusable layout. Press Escape to close the dialog.
