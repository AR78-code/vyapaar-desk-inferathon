import { Script } from "node:vm";
import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
const html = await readFile("site/index.html", "utf8");
assert(
  !/<script[^>]+src=/.test(html),
  "Offline HTML must not load external JavaScript",
);
assert(
  !/<link[^>]+rel="stylesheet"/.test(html),
  "Offline HTML must not load external CSS",
);
assert(
  !html.includes("http://localhost"),
  "Offline artifact must not point to the author’s local server",
);
const embedded = html.match(
  /<script type="application\/json" id="evidence-data">([\s\S]*?)<\/script>/,
)?.[1];
assert(embedded, "Offline evidence must be embedded in the HTML");
const executable = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.equal(executable.length, 1, "Exactly one executable viewer script is required");
assert.equal(executable[0], await readFile("review/app.js", "utf8"), "Embedding must preserve the JavaScript source byte-for-byte, including dollar signs");
new Script(executable[0], {filename: "offline-viewer.js"});
const d = JSON.parse(embedded);
assert.equal(d.summary.total, 5);
assert.equal(d.extendedResults.length, 25);
for (const c of d.demos) {
  assert(d.cases[c.id].order);
  await access("site/evidence/" + c.id + ".json");
  if (c.file) await access("site/fixtures/" + c.file);
}
for (const c of d.extendedResults)
  await access("site/evidence/extended/" + c.id + ".json");
for (const p of ["transaction.json", "revision.json", "test-results.json"])
  await access("site/evidence/" + p);
assert(d.transaction.duplicateApprovalBlocked);
assert(d.revision.oldDraftApprovalBlocked);
assert.equal(d.revision.revision.status, "awaiting_approval");
assert(
  !html.includes("SIE_API_KEY="),
  "Offline HTML must not contain an environment assignment",
);
console.log(
  "Offline bundle integrity verified: embedded data, inline assets, all source/evidence files, no localhost dependency.",
);
