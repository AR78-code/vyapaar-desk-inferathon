import { loadLocalEnv } from "./env.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { DEMOS, initialState } from "../src/data.js";
import { SIE } from "../src/sie.js";
import { analyze } from "../src/agent.js";
loadLocalEnv();
const selected = process.argv.slice(2);
const cases = selected.length
  ? DEMOS.filter((d) => selected.includes(d.id))
  : DEMOS;
await mkdir("docs/evidence", { recursive: true });
const results = [];
for (const d of cases) {
  const input = { customerId: d.customerId, text: d.text };
  if (d.file)
    input.file = {
      name: d.file,
      mime: d.format === "pdf" ? "application/pdf" : "image/png",
      data: (await readFile("fixtures/" + d.file)).toString("base64"),
    };
  const start = Date.now();
  try {
    const order = await analyze(
      input,
      { version: 0, ...initialState() },
      new SIE(process.env),
    );
    const checks = {
      status: order.status === d.expected,
      language: order.language === d.language,
      guard: order.messages.every((m) => m.guard.passed),
      format: order.format === d.format,
    };
    if (d.id === "clean")
      checks.quantities =
        order.lines.length === 2 &&
        order.lines[0].requestedQuantity === 3 &&
        order.lines[1].requestedQuantity === 10;
    if (d.id === "messy")
      checks.messyMatch = order.lines.some(
        (l) => l.sku === "MAG-70-12" && l.requestedQuantity === 2,
      );
    if (d.id === "unclear") checks.noGuess = order.lines.some((l) => !l.sku);
    if (d.id === "credit") {
      checks.creditHold = order.reasons.some((r) => r.rule === "OVERDUE");
      checks.extractedProducts =
        order.lines.length === 2 &&
        order.lines.some(
          (l) => l.sku === "ASH-5KG" && l.requestedQuantity === 2,
        ) &&
        order.lines.some(
          (l) => l.sku === "TAT-1KG" && l.requestedQuantity === 10,
        );
    }
    if (d.id === "stock")
      checks.partial = order.lines.some(
        (l) =>
          l.requestedQuantity === 12 &&
          l.fulfilledQuantity === 8 &&
          l.backorderQuantity === 4,
      );
    const result = {
      id: d.id,
      passed: Object.values(checks).every(Boolean),
      checks,
      status: order.status,
      ms: Date.now() - start,
      order,
    };
    results.push(result);
    await writeFile(
      "docs/evidence/" + d.id + ".json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(
      d.id,
      JSON.stringify({
        passed: result.passed,
        checks,
        status: order.status,
        ms: result.ms,
        lines: order.lines.map((l) => ({
          reference: l.reference,
          sku: l.sku,
          quantity: l.requestedQuantity,
          match: l.match.reason,
        })),
      }),
    );
  } catch (e) {
    const result = {
      id: d.id,
      passed: false,
      error: e.message,
      ms: Date.now() - start,
    };
    results.push(result);
    await writeFile(
      "docs/evidence/" + d.id + ".json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(d.id, JSON.stringify(result));
  }
}
const allResults = [];
for (const d of DEMOS) {
  try {
    allResults.push(
      JSON.parse(await readFile("docs/evidence/" + d.id + ".json", "utf8")),
    );
  } catch {}
}
const summary = {
  at: new Date().toISOString(),
  requestedCases: cases.map((d) => d.id),
  passed: allResults.filter((r) => r.passed).length,
  total: allResults.length,
  results: allResults.map(({ order, ...r }) => r),
};
await writeFile(
  "docs/evidence/latest-run.json",
  JSON.stringify(summary, null, 2) + "\n",
);
console.log("Summary:", summary.passed + "/" + summary.total);
if (summary.passed !== summary.total) process.exitCode = 1;
