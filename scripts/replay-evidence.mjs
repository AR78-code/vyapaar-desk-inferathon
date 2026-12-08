import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { DEMOS, initialState } from "../src/data.js";
import { verifyQuantity, productEvidence } from "../src/grounding.js";
import { decide } from "../src/agent.js";
const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const norm = (s) =>
  s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
function checkOrder(o) {
  assert(o.proof.sourceGrounded);
  assert(o.proof.quantityConserved);
  assert(o.proof.integerMoney);
  assert(o.messages.every((m) => m.guard.passed && m.text));
  for (const l of o.lines) {
    assert(
      norm(o.sourceText).includes(norm(l.evidence)),
      "Evidence quote must be present in the saved source",
    );
    if (!l.sku) continue;
    assert(
      verifyQuantity(l).verified,
      "Accepted quantity must agree with source",
    );
    const p = initialState().catalogue.find((p) => p.sku === l.sku);
    assert(p);
    const e = productEvidence(l, p);
    assert(
      e.identity && e.packCompatible && e.caseCompatible,
      "Accepted identity and pack must agree with source",
    );
    assert.equal(
      l.requestedQuantity,
      l.fulfilledQuantity + l.backorderQuantity,
    );
    assert.equal(l.lineTotalPaise, l.fulfilledQuantity * p.pricePaise);
  }
  assert.equal(
    o.totalPaise,
    o.lines.reduce((n, l) => n + l.lineTotalPaise, 0),
  );
  if (o.status !== "approved" && o.status !== "superseded") {
    const s = initialState();
    const decision = decide(
      structuredClone(o.lines),
      s.customers.find((c) => c.id === o.customerId),
      s.catalogue,
    );
    assert.equal(decision.status, o.status);
    assert.equal(decision.totalPaise, o.totalPaise);
  }
}
for (const d of DEMOS) {
  const saved = await read("docs/evidence/" + d.id + ".json");
  assert(saved.passed);
  assert.equal(saved.order.status, d.expected);
  checkOrder(saved.order);
  console.log(d.id + ": saved source, quantities, packs and rules verified");
}
const extra = await read("fixtures/evaluation-cases.json");
for (const c of extra) {
  const saved = await read("docs/evidence/extended/" + c.id + ".json");
  assert(saved.passed, c.id + ": evaluation failed");
  assert.equal(saved.order.status, c.expected);
  checkOrder(saved.order);
}
console.log(extra.length + " additional saved results independently checked");
const t = await read("docs/evidence/transaction.json");
checkOrder(t.order);
assert.equal(t.order.status, "approved");
assert(t.duplicateApprovalBlocked);
const ledger = t.order.proof.ledger;
assert.equal(
  ledger.beforeOutstandingPaise + ledger.addedPaise,
  ledger.afterOutstandingPaise,
);
for (const p of ledger.stock) assert.equal(p.before - p.allocated, p.after);
assert.equal(t.audit.filter((a) => a.action === "order.approved").length, 1);
console.log("Approval receipt: ledger arithmetic, guard and audit verified");
const r = await read("docs/evidence/revision.json");
checkOrder(r.revision);
assert.equal(r.original.status, "superseded");
assert.equal(r.revision.parentId, r.original.id);
assert.equal(r.original.replacedBy, r.revision.id);
assert.equal(r.revision.status, "awaiting_approval");
assert(r.oldDraftApprovalBlocked);
console.log(
  "Revision receipt: linked replacement and old-draft block verified",
);
