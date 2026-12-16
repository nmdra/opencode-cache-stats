/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui";
import { createEffect } from "solid-js";
import { setupCacheStats } from "./controller.ts";
import { createLiveStats } from "./live.ts";
import { parseOptions, parseScope, parseView, type View } from "./options.ts";
import { CacheStatsSidebar } from "./sidebar.tsx";
import { CacheStatsView } from "./view.tsx";

export default Plugin.define({
  id: "nmdra.cache-stats",
  setup(context) {
    const options = parseOptions(context.options);
    const live = createLiveStats(context.client, context.data, {
      debounceMs: options.debounceMs,
      pollMs: options.pollMs,
    });
    // Remember the last view and scope across dialog openings and TUI restarts.
    const [preferences, updatePreferences] = context.storage.store("nmdra.cache-stats.preferences", {
      initial: { view: parseView(undefined), scope: parseScope(undefined) },
    });
    const savePreferences = (next: { view: View; scope: ReturnType<typeof parseScope> }) => {
      void updatePreferences((draft) => {
        draft.view = next.view;
        draft.scope = next.scope;
      }).catch(() => {});
    };
    const controller = setupCacheStats(context, (stats) => (
      <CacheStatsView
        stats={stats}
        live={live}
        thresholds={options.thresholds}
        initialView={parseView(preferences.view)}
        initialScope={parseScope(preferences.scope)}
        onPreferenceChange={savePreferences}
      />
    ));
    if (options.sidebar) {
      context.ui.slot({
        append: "sidebar.content",
        render: (input) => (
          <CacheStatsSidebar sessionID={input.sessionID} live={live} thresholds={options.thresholds} />
        ),
      });
    }
    let previousSession: string | undefined;
    createEffect(() => {
      const route = context.ui.router.current();
      const sessionID = route.type === "session" ? route.sessionID : undefined;
      if (previousSession !== sessionID) controller.cancel();
      previousSession = sessionID;
    });
    return () => {
      controller.dispose();
      live.dispose();
    };
  },
});
