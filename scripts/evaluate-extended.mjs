import { loadLocalEnv } from "./env.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { initialState } from "../src/data.js";
import { analyze } from "../src/agent.js";
import { SIE } from "../src/sie.js";
loadLocalEnv();
const all = JSON.parse(
  await readFile("fixtures/evaluation-cases.json", "utf8"),
);
const requested = process.argv.slice(2);
const cases = requested.length
  ? all.filter((c) => requested.includes(c.id))
  : all;
if (!cases.length) throw new Error("No evaluation cases selected.");
await mkdir("docs/evidence/extended", { recursive: true });
for (const c of cases) {
  const start = Date.now();
  try {
    const order = await analyze(
      { customerId: c.customerId, text: c.text },
      { version: 0, ...initialState() },
      new SIE(process.env),
    );
    const checks = {
      status: order.status === c.expected,
      guard: order.messages.every((m) => m.guard.passed),
      noAutomaticCommit: order.transactionId === null,
      sourceGrounded: order.proof.sourceGrounded,
    };
    if (c.expected === "needs_clarification")
      checks.noForcedMatch =
        order.lines.length === 0 || order.lines.some((l) => !l.sku);
    if (c.skus)
      checks.skus =
        JSON.stringify(order.lines.map((l) => l.sku).sort()) ===
        JSON.stringify([...c.skus].sort());
    if (c.quantities)
      checks.quantities =
        JSON.stringify(order.lines.map((l) => l.requestedQuantity)) ===
        JSON.stringify(c.quantities);
    const result = {
      id: c.id,
      input: c.text,
      expected: c.expected,
      checks,
      passed: Object.values(checks).every(Boolean),
      ms: Date.now() - start,
      order,
    };
    await writeFile(
      "docs/evidence/extended/" + c.id + ".json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(
      JSON.stringify({
        id: c.id,
        passed: result.passed,
        status: order.status,
        checks,
        lines: order.lines.map((l) => ({
          reference: l.reference,
          sku: l.sku,
          quantity: l.requestedQuantity,
          reason: l.match.reason,
        })),
      }),
    );
  } catch (e) {
    const result = {
      id: c.id,
      input: c.text,
      expected: c.expected,
      passed: false,
      error: e.message,
      ms: Date.now() - start,
    };
    await writeFile(
      "docs/evidence/extended/" + c.id + ".json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(JSON.stringify(result));
  }
}
const results = [];
for (const c of all) {
  try {
    results.push(
      JSON.parse(
        await readFile("docs/evidence/extended/" + c.id + ".json", "utf8"),
      ),
    );
  } catch {}
}
const summary = {
  at: new Date().toISOString(),
  requestedCases: cases.map((c) => c.id),
  passed: results.filter((r) => r.passed).length,
  total: results.length,
  designedCases: all.length,
  results: results.map(({ order, ...r }) => r),
};
await writeFile(
  "docs/evidence/extended-summary.json",
  JSON.stringify(summary, null, 2) + "\n",
);
console.log("Extended summary:", summary.passed + "/" + summary.total);
if (results.some((r) => !r.passed)) process.exitCode = 1;
