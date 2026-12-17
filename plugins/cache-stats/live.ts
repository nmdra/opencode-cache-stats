import type { OpenCodeEvent } from "@opencode/client";
import type { Plugin } from "@opencode/plugin/tui";
import {
  type Collected,
  type CollectionCache,
  type CollectionClient,
  collect,
  collectionCache,
  createCollectionCache,
} from "./collect.ts";
import { createPricingCache } from "./pricing.ts";

export type LiveState = {
  stats?: Collected;
  loading: boolean;
  stale: boolean;
};

type Listener = (state: LiveState) => void;
type Entry = {
  sessionID: string;
  state: LiveState;
  listeners: Set<Listener>;
  cache: CollectionCache;
  abort?: AbortController;
  task?: Promise<void>;
  timer?: ReturnType<typeof setTimeout>;
  poll?: ReturnType<typeof setInterval>;
  dirty: boolean;
  active: boolean;
};

// Refresh at step boundaries, not for every streamed text/tool delta.
export function affectedSessions(event: OpenCodeEvent): string[] | undefined {
  switch (event.type) {
    case "server.connected":
      return [];
    case "session.created":
    case "session.forked":
      return [event.data.sessionID, ...(event.data.parentID ? [event.data.parentID] : [])];
    case "session.step.ended":
    case "session.step.failed":
    case "session.compaction.ended":
    case "session.compaction.failed":
    case "session.usage.updated":
    case "session.renamed":
    case "session.deleted":
    case "session.revert.committed":
      return [event.data.sessionID];
    default:
      return undefined;
  }
}

export function createLiveStats(
  client: CollectionClient,
  data: Pick<Plugin.Context["data"], "listen">,
  options: { debounceMs?: number; pollMs?: number } = {},
) {
  const entries = new Map<string, Entry>();
  const pricing = createPricingCache();
  const delay = options.debounceMs ?? 750;
  const pollMs = options.pollMs ?? 30_000;
  let disposed = false;
  const emit = (entry: Entry) =>
    entry.listeners.forEach((listener) => {
      listener(entry.state);
    });

  const schedule = (entry: Entry) => {
    if (!entry.active) return;
    if (entry.task) {
      entry.dirty = true;
      return;
    }
    if (entry.timer) return;
    entry.timer = setTimeout(() => {
      entry.timer = undefined;
      void refresh(entry);
    }, delay);
  };

  const refresh = (entry: Entry): Promise<void> => {
    if (!entry.active) return Promise.resolve();
    if (entry.task) return entry.task;
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = undefined;
    entry.dirty = false;
    const abort = new AbortController();
    entry.abort = abort;
    entry.state = { ...entry.state, loading: true };
    emit(entry);
    entry.task = (async () => {
      try {
        const stats = await collect(client, entry.sessionID, abort.signal, { cache: entry.cache, pricing });
        if (!entry.active || abort.signal.aborted) return;
        entry.state = { stats, loading: false, stale: false };
      } catch {
        if (!entry.active || abort.signal.aborted) return;
        // Preserve a visibly stale snapshot rather than zeroing or hiding failure.
        entry.state = { ...entry.state, loading: false, stale: true };
      } finally {
        entry.task = undefined;
        entry.abort = undefined;
        if (entry.active) {
          emit(entry);
          if (entry.dirty) schedule(entry);
        }
      }
    })();
    return entry.task;
  };

  const stopEntry = (entry: Entry) => {
    entry.active = false;
    entry.abort?.abort();
    if (entry.timer) clearTimeout(entry.timer);
    if (entry.poll) clearInterval(entry.poll);
    entries.delete(entry.sessionID);
  };

  const stopEvents = data.listen(({ details }) => {
    const affected = affectedSessions(details);
    if (!affected) return;
    for (const entry of entries.values()) {
      const family = entry.state.stats?.sessionIDs ?? [entry.sessionID];
      if (affected.length > 0 && !affected.some((id) => family.includes(id))) continue;
      // Reconnect and history-changing events invalidate cached pages; the
      // next collection then reconciles against the server instead of reusing
      // a snapshot that may no longer be complete.
      if (details.type === "server.connected") entry.cache.messages.clear();
      if (details.type === "session.deleted" || details.type === "session.revert.committed") {
        entry.cache.messages.delete(details.data.sessionID);
      }
      schedule(entry);
    }
  });

  return {
    watch(sessionID: string, listener: Listener, initial?: Collected, initialCache?: CollectionCache): () => void {
      if (disposed) return () => {};
      if (pricing.loadedAt === 0 && initial && initial.pricing.size > 0) {
        pricing.value = initial.pricing;
        pricing.loadedAt = Date.now();
      }
      const cache = initialCache ?? (initial ? collectionCache(initial) : undefined);
      let entry = entries.get(sessionID);
      if (!entry) {
        entry = {
          sessionID,
          state: { stats: initial, loading: false, stale: false },
          listeners: new Set(),
          cache: cache ?? createCollectionCache(),
          dirty: false,
          active: true,
        };
        entries.set(sessionID, entry);
        if (pollMs > 0)
          entry.poll = setInterval(() => {
            void refresh(entry!);
          }, pollMs);
      } else if (initial && (!entry.state.stats || initial.updatedAt >= entry.state.stats.updatedAt)) {
        if (cache && entry.cache.messages.size === 0) entry.cache = cache;
        entry.state = { stats: initial, loading: !!entry.task, stale: false };
        emit(entry);
      }
      entry.listeners.add(listener);
      listener(entry.state);
      if (!entry.state.stats && !entry.task) void refresh(entry);
      const watched = entry;
      let watching = true;
      return () => {
        if (!watching) return;
        watching = false;
        watched.listeners.delete(listener);
        if (watched.listeners.size === 0) stopEntry(watched);
      };
    },
    refresh(sessionID: string): Promise<void> {
      const entry = entries.get(sessionID);
      return entry ? refresh(entry) : Promise.resolve();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopEvents();
      for (const entry of entries.values()) stopEntry(entry);
    },
  };
}

export type LiveStats = ReturnType<typeof createLiveStats>;
