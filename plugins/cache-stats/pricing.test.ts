import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPricingCache,
  estimateModelSavings,
  estimateSavings,
  loadPricing,
  type PricingClient,
  type PricingModel,
  pricingFromModels,
  seedPricing,
} from "./pricing.ts";

const signal = () => new AbortController().signal;

const model = (overrides: Partial<PricingModel> = {}): PricingModel => ({
  id: "model-a",
  modelID: "model-a",
  providerID: "acme",
  cost: [{ input: 2, output: 10, cache: { read: 0.2, write: 2.5 } }],
  ...overrides,
});

test("maps provider/model ids and prefers the base pricing tier", () => {
  const pricing = pricingFromModels([
    model({
      id: "alias",
      cost: [
        { tier: { type: "context", size: 200_000 }, input: 4, output: 20, cache: { read: 0.4, write: 5 } },
        { input: 2, output: 10, cache: { read: 0.2, write: 2.5 } },
      ],
    }),
    model({
      id: "tiered",
      modelID: "tiered",
      cost: [{ tier: { type: "context", size: 100_000 }, input: 1, output: 5, cache: { read: 0.1, write: 1.25 } }],
    }),
    model({ id: "free", modelID: "free", cost: [] }),
  ]);
  assert.deepEqual(pricing.get("acme/model-a"), { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 });
  assert.deepEqual(pricing.get("acme/alias"), pricing.get("acme/model-a"));
  assert.equal(pricing.get("acme/tiered")?.input, 1);
  assert.equal(pricing.has("acme/free"), false);
});

test("estimates cache savings against fresh-input pricing", () => {
  const price = pricingFromModels([model()]).get("acme/model-a");
  assert.ok(price);
  const saved = estimateModelSavings({ cacheRead: 90, cacheWrite: 5 }, price);
  assert.ok(saved !== undefined);
  assert.ok(Math.abs(saved - 0.0001595) < 1e-12);
  assert.equal(estimateModelSavings({ cacheRead: 90, cacheWrite: 5 }, undefined), undefined);
});

test("sums only priced models and reports coverage", () => {
  const pricing = pricingFromModels([model()]);
  const savings = estimateSavings(
    new Map([
      ["acme/model-a", { cacheRead: 90, cacheWrite: 5 }],
      ["other/unknown", { cacheRead: 1_000, cacheWrite: 100 }],
    ]),
    pricing,
  );
  assert.ok(savings);
  assert.equal(savings.pricedModels, 1);
  assert.equal(savings.totalModels, 2);
  assert.ok(Math.abs(savings.usd - 0.0001595) < 1e-12);
  assert.equal(estimateSavings(new Map([["other/unknown", { cacheRead: 1, cacheWrite: 0 }]]), pricing), null);
});

test("loads pricing once per TTL and keeps statistics working after a price failure", async () => {
  const cache = createPricingCache();
  let calls = 0;
  const good: PricingClient = {
    list: async () => {
      calls++;
      return { data: [model()] };
    },
  };
  await loadPricing(good, cache, signal());
  assert.equal(calls, 1);
  assert.equal(cache.value.size, 1);
  await loadPricing(good, cache, signal());
  assert.equal(calls, 1);

  const failed = createPricingCache();
  const bad: PricingClient = {
    list: async () => {
      throw new Error("offline");
    },
  };
  assert.equal((await loadPricing(bad, failed, signal())).size, 0);
  assert.notEqual(failed.failedAt, undefined);
  failed.failedAt = undefined;
  assert.equal((await loadPricing(good, failed, signal())).size, 1);
});

test("does not call the model API after cancellation", async () => {
  const abort = new AbortController();
  abort.abort();
  let called = false;
  const client: PricingClient = {
    list: async () => {
      called = true;
      return { data: [] };
    },
  };
  await assert.rejects(loadPricing(client, createPricingCache(), abort.signal), { name: "AbortError" });
  assert.equal(called, false);
});

test("seeds an empty pricing cache from an initial snapshot without overwriting loaded prices", () => {
  const initial = pricingFromModels([model()]);
  const replacement = pricingFromModels([model({ id: "model-b", modelID: "model-b", cost: [] })]);
  const cache = createPricingCache();
  seedPricing(cache, new Map(), 10);
  assert.equal(cache.loadedAt, 0);
  seedPricing(cache, initial, 20);
  assert.equal(cache.value, initial);
  assert.equal(cache.loadedAt, 20);
  seedPricing(cache, replacement, 30);
  assert.equal(cache.value, initial);
  assert.equal(cache.loadedAt, 20);
});
