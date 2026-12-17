# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.0] - 2026-12-17

### Added

- Single-row view navigation on full-width dialogs, optional subagent count, and **1**–**4** quick keys.
- Remembered view preferences across dialog openings and TUI restarts.
- Richer Summary metrics: cache-read requests, cache writes, and savings pricing coverage.
- Ranked model and subagent cards with cache-read ratios, token share, and compact metadata.
- Contextual empty states with **Enter** / **r** refresh, a live refresh spinner, and a wider footer key summary.
- A mini cache hit bar and request/token totals in the sidebar indicator.

### Changed

- Totals always cover the selected session and all descendants. The scope filter, its shortcut, and its preference have been removed.
- JSON reports use version 2 and no longer include scope metadata.
- Expanded the Usage view with cache-write and total-token averages and clearer compaction details.
- Help now documents reading the numbers, hit levels, report behavior, session-tree accounting, and scrolling.
- Updated the dialog header to `Cache Stats` and documented the new navigation behavior.
- Standardized cache-read, cache-hit, and session-tree terminology across the dialog, Help, docs, and reports.

### Fixed

- Summary fits its full two-column content, including pricing coverage and compaction, without clipping.
- Compact header, tabs, and footer hints stay within the dialog at every supported width; tab counts hide where they would overflow.
- Empty views, including Agents, can refresh with **Enter** as well as **r**.
- Forked sessions refresh the parent tree when `session.forked` arrives.
- Hit thresholds reject `fair: 0` so the Poor level remains reachable.
- Paginated child-session requests keep their parent filter on every page.

### Removed

- Dialog scope selector, `f` shortcut, scope preference, and report scope metadata.

## [2.1.0] - 2026-12-16

### Added

- Estimated cache savings from model pricing, shown in Summary, Models, Usage, and Markdown/JSON reports with explicit pricing coverage.
- Incremental live refresh: finalized message pages are cached, and later refreshes read only the newest page per message type.
- `pollMs`, `debounceMs`, and cache-hit threshold options.
- CI matrix for the minimum supported OpenCode client (2.1.4) and the latest tested client (2.5.1).
- Dependabot updates, a tagged npm release workflow, and an install script.
- Biome lint and format checks.
- Tests for cache reuse, partial-read failure, pricing, options, and malformed usage.

### Changed

- Target OpenCode 2.5.1 and OpenTUI 0.9.18.
- Raise the OpenTUI peer floor to 0.8.0.
- Read model prices once per ten minutes and ignore pricing failures without hiding usage.
- Reports include estimated savings per model and in total.
- Sidebar and dialog colors honor configurable cache-hit thresholds.
- The plugin package is publishable to npm and uses a runtime-only file list.

### Fixed

- Assistant usage no longer crashes when a message lacks model metadata or token cache fields.
- A reconnect or committed revert invalidates cached pages before reconciliation.
- A failed incremental read does not commit a partial page.

## [2.0.0] - 2026-10-25

### Added

- OpenCode V2 CLI/TUI plugin with Summary, Models, Usage, and Agents views.
- All/Main/Subagents scopes, recent-request trends, sidebar indicator, and Markdown/JSON clipboard reports.
- Separate compaction accounting and live refresh at step boundaries.
