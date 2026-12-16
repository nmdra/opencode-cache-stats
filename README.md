# /cache-stats

`/cache-stats` is a lightweight CLI/TUI plugin for **OpenCode V2**. It shows cache statistics for the active session in a dialog, including statistics by model and subagent, token totals, recorded costs, and estimated cache savings.

This branch targets OpenCode **2.5.1** and is tested against **2.1.4** and **2.5.1**. For OpenCode V1, use the [`v1` branch](https://github.com/nmdra/opencode-cache-stats/tree/v1).

> To open the dialog, run `/cache-stats` or `cache-stats.show` inside a session.

The screenshots below show the V2 Summary, Models, and Usage views.

| Summary | Models | Usage |
|:---:|:---:|:---:|
| ![Summary view](assets/preview-summary-v2.jpeg) | ![Models view](assets/preview-models-v2.jpeg) | ![Usage view](assets/preview-usage-v2.jpeg) |

## What it shows

- The overall cache hit rate for the active session. A bar and a word (Excellent, Good, Fair, or Poor) show the level.
- A session summary: total requests, requests that read from the cache, model count, subagent count, total tokens, cache reads and writes, recorded cost, and estimated cache savings when model prices are available.
- Ranked statistics for each model, with cache hit bars, cache hit rates, cached-request ratios, token share, recorded cost, and estimated savings.
- Grouped totals for tokens, requests, and cost. The totals include percentages and averages per request.
- A ranked subagent list with the cache hit rate of each subagent and the model that each subagent used.
- Live refresh with **All / Main / Subagents** filters and a trend for the latest 25 recorded requests. Finalized message pages are cached, so refreshes do not re-read long histories.
- One-row view and scope navigation when space allows, view counts, quick keys **1**–**4**, and remembered view/scope preferences across dialog openings.
- Compaction tokens and cost in a separate section. Compaction does not change the request totals for assistant steps.
- A cache indicator with a mini hit bar in the sidebar, and Markdown/JSON reports that you can copy to the clipboard.

The plugin calculates the cache hit rate with this formula:

```
hit = cache read / (input + cache read)
```

A cache write is a one-time priming cost. The plugin excludes cache writes from the cache hit rate. The plugin also reports the number of API requests that read from the cache.

Estimated savings compare recorded cache reads and writes with the model's fresh-input price. The estimate is shown only for models that expose pricing and is labelled separately from recorded cost. Unpriced models are excluded.

Requests are assistant steps with recorded usage, not individual retry attempts. **All** includes the active session and all descendants, including history before compaction. The plugin reports compaction separately. It excludes title generation and other auxiliary calls. The open dialog refreshes at step boundaries. If a refresh fails, the dialog keeps the data from the last successful refresh and marks that data as stale.

The dialog opens on the last used view and scope, or on **Summary** with **All** scope the first time. Summary shows compact totals, a recent-request trend with spaces between the glyphs, and pricing coverage when some models have no price. Use **Tab** / **Shift+Tab** or **1**–**4** to switch between Summary, Models, Usage, and Agents. On full-width terminals the view tabs and scope filter share one row; narrower dialogs stack them. The scope filter, overall cached token hit rate, and status stay visible while you scroll. Empty scopes explain what to try next. The dialog does not show empty compaction sections or repeat accounting notes. Help contains these details.

Press **f** to change the scope. Press **r** or click the status line to refresh. Press **m** to copy Markdown or **j** to copy JSON. Press **h** to open help. Use Up/Down and Page Up/Page Down to scroll. Use Home/End to move to the first or last row. Press Escape to close the dialog. While a refresh runs, the status line shows a spinner.

Reports include the whole selected scope, not only the visible tab. Exports require terminal OSC 52 clipboard support. Exports include session metadata, but no prompts, tool outputs, or compaction summaries.

## Install

### From npm

Once the package is published, install it with OpenCode:

```sh
opencode plugin add opencode-cache-stats
```

### From this repository

Run the installer from the repository root:

```sh
sh scripts/install.sh
```

The script copies the runtime modules into `$XDG_CONFIG_HOME/opencode/plugins/cache-stats` (or `~/.config/opencode/plugins/cache-stats`). Then enable the plugin in the global `~/.config/opencode/cli.json`:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": ["./plugins/cache-stats"]
}
```

If `XDG_CONFIG_HOME` is set, use `$XDG_CONFIG_HOME/opencode` instead. OpenCode also finds this global plugin directory automatically. The explicit entry shows that the plugin is enabled. This local installation does not need a server plugin or npm installation.

See [`cli.json.example`](cli.json.example). Configuration changes reload automatically. If necessary, use `/reload`. Open a session. Then run `/cache-stats`.

The sidebar indicator is enabled by default. It uses totals for assistant steps in the selected session and its descendants. To disable the indicator, use an options entry in `cli.json`:

```json
{
  "plugins": [{ "package": "./plugins/cache-stats", "options": { "sidebar": false } }]
}
```

### Options

| Option | Default | Description |
| --- | ---: | --- |
| `sidebar` | `true` | Show the sidebar cache indicator. |
| `pollMs` | `30000` | Reconciliation interval while a view is open. Use `0` to disable polling. |
| `debounceMs` | `750` | Coalesce event bursts before refreshing. Use `0` for immediate refreshes. |
| `thresholds` | `{ "excellent": 90, "good": 70, "fair": 40 }` | Cache-hit boundaries used by the colors and labels. |

Options are validated; malformed values fall back to the defaults. Thresholds must be descending. You can also pass `excellent`, `good`, and `fair` directly on the options object.

## Development

Use Node.js 26.4 or newer. The OpenTUI development dependencies require this version or a newer version.

```sh
npm ci
npm test
npm run typecheck
npm run lint
npm run format:check
npm run pack:plugin
```

The plugin uses the client connected to the terminal, including connections to remote servers. It does not read the local OpenCode database or start a separate service.

## Documentation

- [index](docs/index.md) — overview
- [installation](docs/installation.md) — how to install the plugin
- [usage](docs/usage.md) — how to use the plugin
- [how-it-works](docs/how-it-works.md) — how the plugin collects data
- [colors](docs/colors.md) — how the plugin uses colors for the cache hit rate
- [troubleshooting](docs/troubleshooting.md) — how to fix common errors
- [changelog](CHANGELOG.md) — release history
