# opencode-cache-stats

An OpenCode V2 CLI/TUI plugin that shows cache hit rates, token usage, recorded cost, and estimated cache savings for the active session and its subagents.

## Install

```sh
opencode plugin add opencode-cache-stats
```

Open the dialog with `/cache-stats` or the `cache-stats.show` command.

## Options

```json
{
  "plugins": [
    {
      "package": "opencode-cache-stats",
      "options": {
        "sidebar": true,
        "pollMs": 30000,
        "debounceMs": 750,
        "thresholds": { "excellent": 90, "good": 70, "fair": 40 }
      }
    }
  ]
}
```

See the [repository documentation](https://github.com/nmdra/opencode-cache-stats#readme) for the full usage, accounting, and troubleshooting notes.

## License

MIT
