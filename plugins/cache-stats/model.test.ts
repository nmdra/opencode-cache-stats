import assert from "node:assert/strict";
import { test } from "node:test";
import { modelKey, parseModelKey, UNKNOWN_MODEL_KEY } from "./model.ts";

test("builds and parses model keys with a stable separator", () => {
  assert.equal(modelKey("acme", "model-a"), "acme/model-a");
  assert.deepEqual(parseModelKey("acme/model-a"), { providerID: "acme", modelID: "model-a" });
  assert.deepEqual(parseModelKey("acme/vendor/model-a"), { providerID: "acme", modelID: "vendor/model-a" });
  assert.deepEqual(parseModelKey(UNKNOWN_MODEL_KEY), { providerID: "unknown", modelID: "unknown" });
  assert.deepEqual(parseModelKey("model-only"), { providerID: "unknown", modelID: "model-only" });
});
