import { modelKey } from "./model.ts";

export type ModelCostLike = {
  tier?: { type: "context"; size: number };
  input: number;
  output: number;
  cache: { read: number; write: number };
};

export type PricingModel = {
  id: string;
  modelID?: string;
  providerID: string;
  cost?: readonly ModelCostLike[];
};

export type PricingClient = {
  list: (
    input?: { location?: { directory?: string } },
    options?: { signal?: AbortSignal },
  ) => Promise<{ data?: readonly PricingModel[] }>;
};

export type ModelPrice = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

export type PricingIndex = ReadonlyMap<string, ModelPrice>;

export type PricingCache = {
  value: PricingIndex;
  loadedAt: number;
  failedAt?: number;
};

export type Savings = {
  usd: number;
  pricedModels: number;
  totalModels: number;
};

export const PRICING_TTL_MS = 10 * 60_000;
export const PRICING_RETRY_MS = 60_000;

export function createPricingCache(): PricingCache {
  return { value: new Map(), loadedAt: 0 };
}

export function seedPricing(cache: PricingCache, value: PricingIndex, now = Date.now()): void {
  if (cache.loadedAt !== 0 || value.size === 0) return;
  cache.value = value;
  cache.loadedAt = now;
}

function price(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : 0;
}

function baseCost(costs: readonly ModelCostLike[] | undefined): ModelCostLike | undefined {
  if (!costs?.length) return undefined;
  return costs.find((cost) => !cost.tier) ?? costs[0];
}

export function pricingFromModels(models: readonly PricingModel[]): PricingIndex {
  const result = new Map<string, ModelPrice>();
  for (const model of models) {
    const cost = baseCost(model.cost);
    if (!cost) continue;
    const value: ModelPrice = {
      input: price(cost.input),
      output: price(cost.output),
      cacheRead: price(cost.cache?.read),
      cacheWrite: price(cost.cache?.write),
    };
    // The API has used both `id` and `modelID` for the message model key.
    for (const id of new Set([model.modelID, model.id])) {
      if (id) result.set(modelKey(model.providerID, id), value);
    }
  }
  return result;
}

export async function loadPricing(
  client: PricingClient | undefined,
  cache: PricingCache,
  signal: AbortSignal,
): Promise<PricingIndex> {
  if (!client) return cache.value;
  const now = Date.now();
  if (cache.loadedAt > 0 && now - cache.loadedAt < PRICING_TTL_MS) return cache.value;
  if (cache.failedAt !== undefined && now - cache.failedAt < PRICING_RETRY_MS) return cache.value;
  try {
    signal.throwIfAborted();
    const result = await client.list(undefined, { signal });
    signal.throwIfAborted();
    cache.value = pricingFromModels(result.data ?? []);
    cache.loadedAt = now;
    cache.failedAt = undefined;
  } catch {
    signal.throwIfAborted();
    // Pricing is optional. A failure must never hide otherwise valid usage.
    cache.failedAt = now;
  }
  return cache.value;
}

export function estimateModelSavings(
  acc: { cacheRead: number; cacheWrite: number },
  price: ModelPrice | undefined,
): number | undefined {
  if (!price) return undefined;
  return (acc.cacheRead * (price.input - price.cacheRead) + acc.cacheWrite * (price.input - price.cacheWrite)) / 1e6;
}

export function estimateSavings(
  perModel: ReadonlyMap<string, { cacheRead: number; cacheWrite: number }>,
  pricing: PricingIndex,
): Savings | null {
  let usd = 0;
  let pricedModels = 0;
  for (const [model, acc] of perModel) {
    const price = pricing.get(model);
    if (!price) continue;
    pricedModels++;
    usd += estimateModelSavings(acc, price) ?? 0;
  }
  if (pricedModels === 0) return null;
  return { usd, pricedModels, totalModels: perModel.size };
}
