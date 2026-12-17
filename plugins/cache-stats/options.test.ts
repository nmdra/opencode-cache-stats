import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_OPTIONS, parseOptions, parseView } from "./options.ts";
import { DEFAULT_THRESHOLDS } from "./presentation.ts";

test("uses defaults when plugin options are absent or malformed", () => {
  assert.deepEqual(parseOptions(undefined), DEFAULT_OPTIONS);
  assert.deepEqual(parseOptions(null), DEFAULT_OPTIONS);
  assert.deepEqual(parseOptions({ pollMs: -1, debounceMs: Number.NaN, thresholds: "nope" }), DEFAULT_OPTIONS);
});

test("parses live refresh and sidebar options", () => {
  const options = parseOptions({ sidebar: false, pollMs: 0, debounceMs: 100.9 });
  assert.equal(options.sidebar, false);
  assert.equal(options.pollMs, 0);
  assert.equal(options.debounceMs, 100);
});

test("accepts nested or flat hit thresholds and rejects non-descending limits", () => {
  const nested = parseOptions({ thresholds: { excellent: 95, good: 80, fair: 50 } });
  assert.deepEqual(nested.thresholds, { excellent: 95, good: 80, fair: 50 });
  const flat = parseOptions({ excellent: 96, good: 81, fair: 51 });
  assert.deepEqual(flat.thresholds, { excellent: 96, good: 81, fair: 51 });
  assert.deepEqual(parseOptions({ thresholds: { excellent: 80, good: 90, fair: 50 } }).thresholds, DEFAULT_THRESHOLDS);
  assert.deepEqual(parseOptions({ thresholds: { excellent: 101, good: 80, fair: 50 } }).thresholds, {
    excellent: 90,
    good: 80,
    fair: 50,
  });
  assert.deepEqual(parseOptions({ thresholds: { excellent: 90, good: 70, fair: 0 } }).thresholds, DEFAULT_THRESHOLDS);
  assert.deepEqual(parseOptions({ excellent: 90, good: 70, fair: 0 }).thresholds, DEFAULT_THRESHOLDS);
});

test("validates remembered view preferences", () => {
  assert.equal(parseView("models"), "models");
  assert.equal(parseView("help"), "summary");
  assert.equal(parseView("nope"), "summary");
  assert.equal(parseView(undefined), "summary");
});
