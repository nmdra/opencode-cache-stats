import assert from "node:assert/strict";
import { test } from "node:test";
import { collect, collectionCache, createCollectionCache, selectScope } from "./collect.ts";
import { assistant, client, compaction, session, tokens } from "./test-helpers.ts";

const signal = () => new AbortController().signal;

test("reads every message page, keeps assistant filters, and includes old history", async () => {
  const cursors: (string | undefined)[] = [];
  const result = await collect(
    client({
      messages: async (input, options) => {
        assert.ok(options?.signal);
        if (input.type === "compaction") return { data: [], cursor: {} };
        assert.equal(input.type, "assistant");
        cursors.push(input.cursor);
        if (!input.cursor) {
          assert.equal(input.order, "asc");
          return { data: [assistant("msg_before_compaction")], cursor: { next: "page2" } };
        }
        assert.equal(input.order, undefined);
        return { data: [assistant("msg_after_compaction"), assistant("msg_before_compaction")], cursor: {} };
      },
    }),
    "root",
    signal(),
  );
  assert.deepEqual(cursors, [undefined, "page2"]);
  assert.equal(result.acc.reqs, 2);
  assert.equal(result.acc.cacheRead, 180);
});

test("paginates more than 50 children and aggregates nested descendants once", async () => {
  const children = Array.from({ length: 60 }, (_, index) =>
    session(`child_${index}`, { parentID: "root", agent: "explore" }),
  );
  const result = await collect(
    client({
      list: async (input) => {
        if (input?.cursor === "children2") {
          assert.equal(input.parentID, undefined);
          return { data: children.slice(50), cursor: {} };
        }
        if (input?.parentID === "root") return { data: children.slice(0, 50), cursor: { next: "children2" } };
        if (input?.parentID === "child_0")
          return { data: [session("grandchild", { parentID: "child_0" }), children[1], session("root")], cursor: {} };
        return { data: [], cursor: {} };
      },
      messages: async ({ sessionID }) => ({ data: [assistant(`msg_${sessionID}`)], cursor: {} }),
    }),
    "root",
    signal(),
  );
  assert.equal(result.subagents, 61);
  assert.equal(result.subs.length, 61);
  assert.equal(new Set(result.subs.map((sub) => sub.id)).size, 61);
  assert.equal(result.acc.reqs, 62);
  assert.equal(result.perModel.get("acme/model-a")?.reqs, 62);
  assert.equal(result.subs.find((sub) => sub.id === "child_0")?.reqs, 2);
  assert.equal(result.subs.find((sub) => sub.id === "child_0")?.name, "explore");
});

test("keeps model switches and missing usage visible across the family", async () => {
  const result = await collect(
    client({
      list: async (input) => ({ data: input?.parentID === "root" ? [session("child")] : [], cursor: {} }),
      messages: async ({ sessionID }) => ({
        data:
          sessionID === "root"
            ? [assistant("msg_root"), assistant("msg_pending", { tokens: undefined })]
            : [assistant("msg_child", { model: { providerID: "other", id: "model-b" } })],
        cursor: {},
      }),
    }),
    "root",
    signal(),
  );
  assert.equal(result.perModel.size, 2);
  assert.equal(result.acc.count - result.acc.reqs, 1);
  assert.equal(result.subs[0].model, "other/model-b");
});

test("bounds concurrent requests for a wide session tree", async () => {
  let active = 0;
  let max = 0;
  const pause = async () => {
    active++;
    max = Math.max(max, active);
    await new Promise<void>((resolve) => setImmediate(resolve));
    active--;
  };
  await collect(
    client({
      list: async (input) => {
        await pause();
        return {
          data: input?.parentID === "root" ? Array.from({ length: 20 }, (_, i) => session(`child_${i}`)) : [],
          cursor: {},
        };
      },
      messages: async () => {
        await pause();
        return { data: [], cursor: {} };
      },
    }),
    "root",
    signal(),
  );
  assert.ok(max > 1);
  assert.ok(max <= 8, `expected at most 8 requests, saw ${max}`);
});

test("collects a deep session chain without recursive traversal or duplicate rows", async () => {
  const depth = 1000;
  const result = await collect(
    client({
      list: async (input) => {
        const index = Number(input?.parentID?.slice(4));
        return { data: index < depth ? [session(`node${index + 1}`)] : [], cursor: {} };
      },
      messages: async ({ sessionID }) => ({ data: [assistant(`msg_${sessionID}`)], cursor: {} }),
    }),
    "node0",
    signal(),
  );
  assert.equal(result.subagents, depth);
  assert.equal(result.subs.length, depth);
  assert.equal(result.acc.reqs, depth + 1);
  assert.equal(result.subs.find((sub) => sub.id === "node1")?.reqs, depth);
});

test("rejects partial results and cancels sibling reads on a page failure", async () => {
  let requestSignal: AbortSignal | undefined;
  await assert.rejects(
    collect(
      client({
        list: async (_input, options) => {
          requestSignal = options?.signal;
          return { data: [], cursor: {} };
        },
        messages: async ({ cursor }) => {
          if (cursor) throw new Error("offline");
          return { data: [assistant("msg_one")], cursor: { next: "page2" } };
        },
      }),
      "root",
      signal(),
    ),
    /offline/,
  );
  assert.equal(requestSignal?.aborted, true);
});

test("rejects repeated pagination cursors rather than hanging", async () => {
  await assert.rejects(
    collect(client({ messages: async () => ({ data: [], cursor: { next: "same" } }) }), "root", signal()),
    /repeated/,
  );
});

test("does not start requests when cancelled", async () => {
  const abort = new AbortController();
  abort.abort();
  let called = false;
  await assert.rejects(
    collect(
      client({
        get: async () => {
          called = true;
          return session("root");
        },
      }),
      "root",
      abort.signal,
    ),
    { name: "AbortError" },
  );
  assert.equal(called, false);
});

test("uses a warm cache and reads only the newest page per message type", async () => {
  const cache = createCollectionCache();
  let warm = false;
  const requests: string[] = [];
  const api = client({
    messages: async (input) => {
      requests.push(`${input.type}:${input.order ?? "cursor"}:${input.cursor ?? ""}`);
      if (input.type === "compaction") return { data: [], cursor: {} };
      if (!warm) {
        assert.equal(input.order, "asc");
        return { data: [assistant("msg_one")], cursor: {} };
      }
      assert.equal(input.order, "desc");
      assert.equal(input.cursor, undefined);
      return { data: [assistant("msg_one")], cursor: { next: "older" } };
    },
  });
  await collect(api, "root", signal(), { cache, full: true });
  requests.length = 0;
  warm = true;
  const result = await collect(api, "root", signal(), { cache });
  assert.deepEqual(requests, ["assistant:desc:", "compaction:desc:"]);
  assert.equal(result.acc.reqs, 1);
  assert.equal(collectionCache(result), cache);
});

test("merges new and in-flight messages without double counting", async () => {
  const cache = createCollectionCache();
  let warm = false;
  const api = client({
    messages: async (input) => {
      if (input.type === "compaction") return { data: [], cursor: {} };
      if (!warm) {
        return {
          data: [
            assistant("old", { tokens: tokens({ cache: { read: 10, write: 0 } }) }),
            assistant("inflight", { time: { created: 2 }, tokens: tokens({ cache: { read: 20, write: 0 } }) }),
          ],
          cursor: {},
        };
      }
      if (!input.cursor) {
        assert.equal(input.order, "desc");
        return {
          data: [
            assistant("new", { time: { created: 3, completed: 4 }, tokens: tokens({ cache: { read: 30, write: 0 } }) }),
            assistant("inflight", { time: { created: 2 }, tokens: tokens({ cache: { read: 25, write: 0 } }) }),
            assistant("old", { tokens: tokens({ cache: { read: 10, write: 0 } }) }),
          ],
          cursor: { next: "older" },
        };
      }
      assert.equal(input.cursor, "older");
      return { data: [assistant("old", { tokens: tokens({ cache: { read: 10, write: 0 } }) })], cursor: {} };
    },
  });
  await collect(api, "root", signal(), { cache, full: true });
  warm = true;
  const result = await collect(api, "root", signal(), { cache });
  assert.equal(result.acc.reqs, 3);
  assert.equal(result.acc.cacheRead, 65);
  assert.equal(result.acc.reqsWithCacheRead, 3);
});

test("does not commit a partial incremental page when a history read fails", async () => {
  const cache = createCollectionCache();
  let warm = false;
  const api = client({
    messages: async (input) => {
      if (input.type === "compaction") return { data: [], cursor: {} };
      if (!warm) return { data: [assistant("old")], cursor: {} };
      return { data: [assistant("new")], cursor: {} };
    },
  });
  await collect(api, "root", signal(), { cache, full: true });
  warm = true;
  await assert.rejects(
    collect(
      client({
        messages: async (input) => {
          if (input.type === "compaction") throw new Error("offline");
          return { data: [assistant("new")], cursor: {} };
        },
      }),
      "root",
      signal(),
      { cache },
    ),
    /offline/,
  );
  assert.deepEqual([...cache.messages.get("root")!.keys()], ["old"]);
});

test("provides disjoint main/subagent scopes, trends, and paginated compaction", async () => {
  const filters: string[] = [];
  const result = await collect(
    client({
      list: async (input) => ({ data: input?.parentID === "root" ? [session("child")] : [], cursor: {} }),
      messages: async ({ sessionID, type, cursor }) => {
        filters.push(`${sessionID}:${type}:${cursor ?? ""}`);
        if (type === "compaction") {
          return cursor
            ? { data: [compaction(`msg_${sessionID}_comp2`)], cursor: {} }
            : { data: [compaction(`msg_${sessionID}_comp1`)], cursor: { next: "comp2" } };
        }
        return {
          data: [assistant(`msg_${sessionID}`, { time: { created: 1, completed: sessionID === "root" ? 2 : 3 } })],
          cursor: {},
        };
      },
    }),
    "root",
    signal(),
  );
  const main = selectScope(result, "main");
  const children = selectScope(result, "subagents");
  assert.equal(main.acc.reqs, 1);
  assert.equal(children.acc.reqs, 1);
  assert.equal(selectScope(result, "all").acc.reqs, 2);
  assert.equal(main.compaction.reqs, 2);
  assert.equal(children.compaction.reqs, 2);
  assert.equal(result.compaction.reqs, 4);
  assert.equal(result.acc.cost, 0.5);
  assert.equal(result.compaction.cost, 2);
  assert.equal(main.perModel.get("acme/model-a")?.reqs, 1);
  assert.equal(children.subagents, 1);
  assert.equal(main.subs.length, 0);
  assert.deepEqual(
    result.recent.map((sample) => sample.sessionID),
    ["root", "child"],
  );
  assert.deepEqual(result.sessionIDs, ["root", "child"]);
  assert.ok(filters.includes("child:compaction:comp2"));
});
