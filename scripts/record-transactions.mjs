import { loadLocalEnv } from "./env.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { analyze, approve } from "../src/agent.js";
import { SIE } from "../src/sie.js";
import { Store } from "../src/store.js";
import { localDB } from "./local-db.mjs";
loadLocalEnv();
const db = localDB(),
  store = new Store(db);
const before = await store.state();
try {
  const clean = await analyze(
    {
      customerId: "C002",
      text: "Please send 3 boxes of Maggi Masala 70g box of 12 and 10 packets of Tata Salt 1kg.",
    },
    before,
    new SIE(process.env),
  );
  await store.save(clean);
  const result = await approve(
    clean,
    await store.state(),
    new SIE(process.env),
  );
  await store.finalize(result.order, result.nextState, before.version);
  const repeated = await Promise.allSettled([
    store.finalize(result.order, result.nextState, before.version),
  ]);
  const approved = {
    at: new Date().toISOString(),
    draft: clean,
    order: await store.get(clean.id),
    audit: await store.audit(clean.id),
    stateBefore: before,
    stateAfter: await store.state(),
    duplicateApprovalBlocked: repeated[0].status === "rejected",
  };
  await writeFile(
    "docs/evidence/transaction.json",
    JSON.stringify(approved, null, 2) + "\n",
  );
  console.log(
    "Approval recorded; duplicate blocked:",
    approved.duplicateApprovalBlocked,
  );
  const unclear = await analyze(
    { customerId: "C001", text: "Parle G के 5 packet भेजना।" },
    await store.state(),
    new SIE(process.env),
  );
  await store.save(unclear);
  const revision = await analyze(
    {
      customerId: "C001",
      text: "Parle G 100g के 5 packet चाहिए।",
      parentId: unclear.id,
      context: unclear.sourceText,
    },
    await store.state(),
    new SIE(process.env),
  );
  if (revision.status !== "awaiting_approval")
    throw new Error(
      "Clarification did not resolve the order: " + revision.status,
    );
  await store.save(revision);
  const blocked = await Promise.allSettled([
    approve(
      await store.get(unclear.id),
      await store.state(),
      new SIE(process.env),
    ),
  ]);
  const clarified = {
    at: new Date().toISOString(),
    original: await store.get(unclear.id),
    revision: await store.get(revision.id),
    originalAudit: await store.audit(unclear.id),
    revisionAudit: await store.audit(revision.id),
    oldDraftApprovalBlocked: blocked[0].status === "rejected",
  };
  await writeFile(
    "docs/evidence/revision.json",
    JSON.stringify(clarified, null, 2) + "\n",
  );
  console.log(
    "Clarification recorded:",
    revision.status,
    "old approval blocked:",
    clarified.oldDraftApprovalBlocked,
  );
} finally {
  db.close();
}
