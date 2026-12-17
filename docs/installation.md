# Install the V2 plugin

This branch targets OpenCode **2.5.1** and is tested against **2.1.4** and **2.5.1**. For OpenCode V1, use the [`v1` branch](https://github.com/nmdra/opencode-cache-stats/tree/v1). That branch contains the original single-file plugin and its installation instructions.

## 1. Install the plugin

### From npm

Once the package is published, install it with OpenCode:

```sh
opencode plugin add opencode-cache-stats
```

OpenCode installs the package and loads its `./tui` export.

### From this repository

On Linux or macOS, run the installer from the root of this repository:

```sh
sh scripts/install.sh
```

The installer copies the runtime modules and `package.json` into `$XDG_CONFIG_HOME/opencode/plugins/cache-stats` (or `~/.config/opencode/plugins/cache-stats`). Keep the whole directory together. V2 loads plugin directories; it does not load a configured path to an individual TSX file.

OpenCode supplies the plugin and OpenTUI runtime imports. You do not need to run npm install in the copied directory.

## 2. Enable the CLI plugin

If you used `opencode plugin add`, OpenCode records the package automatically. For a manual installation, edit the global `~/.config/opencode/cli.json` (or `$XDG_CONFIG_HOME/opencode/cli.json`). Keep the existing settings and plugin entries:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": ["./plugins/cache-stats"]
}
```

See `cli.json.example`. OpenCode also finds the global `plugins/` directory automatically. Do not register this terminal-only plugin in `opencode.json` or in the old `tui.json`.

V2 CLI configuration is global. There is no project-local `cli.json`. This CLI-only plugin remains available when your terminal connects to a remote server.

## 3. Configure optional behavior

The sidebar indicator is enabled by default. To disable it, use the object form:

```json
{
  "plugins": [
    {
      "package": "./plugins/cache-stats",
      "options": {
        "sidebar": false,
        "pollMs": 30000,
        "debounceMs": 750,
        "thresholds": { "excellent": 90, "good": 70, "fair": 40 }
      }
    }
  ]
}
```

- `pollMs`: reconciliation interval while a dialog or sidebar watches a session. Use `0` to disable polling.
- `debounceMs`: event coalescing delay. Use `0` for immediate refreshes.
- `thresholds`: cache-hit boundaries for the labels and colors. Values must be descending and greater than zero.

Malformed options fall back to the defaults.

## 4. Load and test

Configuration changes reload automatically. If necessary, use `/reload`. Open a session. Then run `/cache-stats`. You can also select **Cache stats** in the command palette (`cache-stats.show`).

If you replace an old installation, confirm that you no longer need its files or registration for V1. Then remove the old `tui.json` registration and `tui-plugins/cache-stats.tsx`. V1 code does not run in V2.

See [troubleshooting](troubleshooting.md) if the dialog does not appear.
