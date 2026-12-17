import assert from "node:assert/strict";
import { test } from "node:test";
import { collect } from "./collect.ts";
import { createPricingCache } from "./pricing.ts";
import { buildReport, copyReport, markdownReport } from "./report.ts";
import { assistant, client, compaction, session } from "./test-helpers.ts";

async function fixture() {
  return collect(
    client({
      get: async ({ sessionID }) => session(sessionID, { title: "title | <unsafe> `quoted`" }),
      list: async (input) => ({ data: input?.parentID === "root" ? [session("child")] : [], cursor: {} }),
      messages: async ({ sessionID, type }) => ({
        data:
          type === "compaction"
            ? [compaction(`msg_comp_${sessionID}`)]
            : [
                assistant(`msg_${sessionID}`, {
                  content: [{ type: "text", text: "PRIVATE MESSAGE BODY" }],
                }),
              ],
        cursor: {},
      }),
    }),
    "root",
    new AbortController().signal,
  );
}

test("exports plain JSON with models, trends, and separate compaction", async () => {
  const stats = await fixture();
  const result = buildReport(stats, true);
  assert.equal(result.assistant.reqs, 2);
  assert.equal(result.version, 2);
  assert.equal(result.compaction.reqs, 2);
  assert.equal(result.models[0].reqs, 2);
  assert.deepEqual(
    result.recent.map((sample) => sample.sessionID),
    ["child", "root"],
  );
  assert.equal(result.recordedCost, 1.5);
  assert.equal(result.stale, true);
  assert.equal(result.subagents.length, 1);
  assert.ok(!("scope" in result));
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(result)));
  assert.ok(!JSON.stringify(result).includes("PRIVATE MESSAGE BODY"));
  assert.ok(!JSON.stringify(result).includes("private summary"));
});

test("escapes Markdown metadata and identifies stale snapshots and overlapping subagents", async () => {
  const stats = await fixture();
  const text = markdownReport(stats, true);
  assert.ok(text.includes("title \\| &lt;unsafe&gt; \\`quoted\\`"));
  assert.ok(text.includes("STALE: refresh failed"));
  assert.ok(text.includes("rows may overlap"));
  assert.ok(text.includes("| Recorded steps | 2 | 2 |"));
  assert.ok(!text.includes("Scope:"));
  assert.ok(!text.includes("PRIVATE MESSAGE BODY"));
});

test("includes estimated cache savings when model pricing is available", async () => {
  const pricing = createPricingCache();
  const stats = await collect(
    client({
      model: {
        list: async () => ({
          data: [
            {
              id: "model-a",
              modelID: "model-a",
              providerID: "acme",
              cost: [{ input: 2, output: 10, cache: { read: 0.2, write: 2.5 } }],
            },
          ],
        }),
      },
      messages: async ({ type }) => ({ data: type === "compaction" ? [] : [assistant("msg_one")], cursor: {} }),
    }),
    "root",
    new AbortController().signal,
    { pricing },
  );
  const report = buildReport(stats);
  assert.equal(report.estimatedSavings?.pricedModels, 1);
  assert.ok(Math.abs((report.assistant.estimatedSavings ?? 0) - 0.0001595) < 1e-12);
  assert.ok(Math.abs((report.models[0].estimatedSavings ?? 0) - 0.0001595) < 1e-12);
  const text = markdownReport(stats);
  assert.ok(text.includes("Estimated cache savings (USD)"));
  assert.ok(text.includes("0.00016"));
});

test("represents undefined rates as JSON null and Markdown n/a", async () => {
  const stats = await collect(
    client({ messages: async () => ({ data: [], cursor: {} }) }),
    "root",
    new AbortController().signal,
  );
  assert.equal(buildReport(stats).assistant.hitPercent, null);
  assert.ok(markdownReport(stats).includes("| Cache hit | n/a | n/a |"));
});

test("reports clipboard dispatch accurately and handles unsupported or throwing terminals", async () => {
  const stats = await fixture();
  let text = "",
    variant = "";
  const context = {
    renderer: {
      copyToClipboardOSC52: (value: string) => {
        text = value;
        return true;
      },
    },
    ui: {
      toast: {
        show: (options: { variant?: string }) => {
          variant = options.variant ?? "";
        },
      },
    },
  };
  assert.equal(copyReport(context, stats, "json"), true);
  assert.equal(JSON.parse(text).session.id, "root");
  assert.equal(variant, "success");
  context.renderer.copyToClipboardOSC52 = () => false;
  assert.equal(copyReport(context, stats, "markdown"), false);
  assert.equal(variant, "error");
  context.renderer.copyToClipboardOSC52 = () => {
    throw new Error("inactive terminal");
  };
  assert.equal(copyReport(context, stats, "json"), false);
});

test("rejects oversized reports before writing to the terminal clipboard", async () => {
  const stats = await fixture();
  stats.title = "x".repeat(256 * 1024);
  let copied = false;
  const context = {
    renderer: {
      copyToClipboardOSC52: () => {
        copied = true;
        return true;
      },
    },
    ui: { toast: { show() {} } },
  };
  assert.equal(copyReport(context, stats, "json"), false);
  assert.equal(copied, false);
});
