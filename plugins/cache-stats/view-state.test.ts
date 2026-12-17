import assert from "node:assert/strict";
import { test } from "node:test";
import { newAcc } from "./stats.ts";
import { viewHasData } from "./view-state.ts";

const base = { acc: newAcc(), perModel: new Map(), subs: [] };

test("reports empty state consistently for every view", () => {
  assert.equal(viewHasData("summary", base), false);
  assert.equal(viewHasData("usage", base), false);
  assert.equal(viewHasData("models", base), false);
  assert.equal(viewHasData("agents", base), false);
  assert.equal(viewHasData("help", base), true);

  const hasUsage = { ...base, acc: { ...newAcc(), reqs: 1 } };
  assert.equal(viewHasData("summary", hasUsage), true);
  assert.equal(viewHasData("usage", hasUsage), true);
  assert.equal(viewHasData("models", hasUsage), false);

  assert.equal(viewHasData("models", { ...base, perModel: new Map([["acme/model-a", newAcc()]]) }), true);
  assert.equal(
    viewHasData("agents", {
      ...base,
      subs: [{ id: "child", name: "explore", hit: 90, reqs: 1, reqsWithCacheRead: 1, tokens: 100, cost: 0 }],
    }),
    true,
  );
});
