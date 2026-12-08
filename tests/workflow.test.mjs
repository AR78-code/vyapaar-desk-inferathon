import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/data.js";
import {
  decide,
  matchLines,
  analyze,
  approve,
  validateExtraction,
} from "../src/agent.js";
import { Store } from "../src/store.js";
import { localDB } from "../scripts/local-db.mjs";
const state = () => ({ version: 0, ...initialState() });
const line = (sku, q) => ({
  sku,
  requestedQuantity: q,
  quantity: q,
  unit: "bag",
  reference: sku,
  match: { accepted: true },
  fulfilledQuantity: 0,
  backorderQuantity: 0,
});
function fakeSie({
  guard = true,
  lines = [
    {
      reference: "Aashirvaad atta 5kg",
      quantity: 2,
      unit: "bag",
      evidence: "2 bags Aashirvaad atta 5kg",
    },
  ],
} = {}) {
  return {
    trace: [],
    chat: async () =>
      JSON.stringify({ language: "en", deliveryDate: null, notes: "", lines }),
    embed: async (texts) =>
      texts.map((_, i) => [
        i === 4 || i === 8 ? 1 : 0,
        i === 4 || i === 8 ? 0 : 1,
      ]),
    guard: async () => ({
      passed: guard,
      label: guard ? "Safe" : "Unsafe",
      model: "test-guard",
      raw: guard ? "Safety: Safe" : "Safety: Unsafe",
    }),
  };
}
test("partial fulfilment totals only available stock", () => {
  const s = state(),
    ls = [line("ASH-5KG", 12)];
  const d = decide(ls, s.customers[1], s.catalogue);
  assert.equal(d.status, "awaiting_approval");
  assert.equal(ls[0].fulfilledQuantity, 8);
  assert.equal(ls[0].backorderQuantity, 4);
  assert.equal(d.totalPaise, 196000);
});
test("repeated SKU lines cannot allocate stock twice", () => {
  const s = state(),
    ls = [line("ASH-5KG", 6), line("ASH-5KG", 6)];
  const d = decide(ls, s.customers[1], s.catalogue);
  assert.equal(
    ls.reduce((n, l) => n + l.fulfilledQuantity, 0),
    8,
  );
  assert.equal(d.totalPaise, 196000);
});
test("overdue invoice blocks an otherwise affordable order", () => {
  const s = state();
  const d = decide([line("TAT-1KG", 1)], s.customers[2], s.catalogue);
  assert.equal(d.status, "held");
  assert(d.reasons.some((r) => r.rule === "OVERDUE"));
});
test("credit limit blocks even when not overdue", () => {
  const s = state();
  s.customers[0].outstandingPaise = 499999;
  const d = decide([line("TAT-1KG", 1)], s.customers[0], s.catalogue);
  assert.equal(d.status, "held");
  assert(d.reasons.some((r) => r.rule === "CREDIT_LIMIT"));
});
test("ambiguous product pack never silently chooses a variant", async () => {
  const s = state();
  const ls = await matchLines(
    fakeSie(),
    [
      {
        reference: "Parle G",
        quantity: 5,
        unit: "packet",
        evidence: "5 packets Parle G",
      },
    ],
    s.catalogue,
  );
  assert.equal(ls[0].sku, null);
  assert.equal(ls[0].match.accepted, false);
});
test("missing quantity and unknown units require clarification", async () => {
  const s = state();
  for (const [quantity, unit] of [
    [null, "bag"],
    [2, "truck"],
  ]) {
    const ls = await matchLines(
      fakeSie(),
      [{ reference: "Aashirvaad atta 5kg", quantity, unit, evidence: "" }],
      s.catalogue,
    );
    assert.equal(ls[0].sku, null);
  }
});
test("negative, fractional and excessive quantities are rejected", () => {
  for (const quantity of [-1, 1.5, 10001])
    assert.throws(() =>
      validateExtraction({
        language: "en",
        deliveryDate: null,
        lines: [{ reference: "Salt", quantity, unit: "packet", evidence: "" }],
      }),
    );
});
test("guard failure withholds the message and blocks approval", async () => {
  const o = await analyze(
    { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
    state(),
    fakeSie({ guard: false }),
  );
  assert.equal(o.status, "guard_blocked");
  assert.equal(o.messages[0].text, null);
  await assert.rejects(() => approve(o, state(), fakeSie()), /Only an order/);
});
test("approval confirmation guard fails closed before inventory changes", async () => {
  const s = state(),
    o = await analyze(
      { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
      s,
      fakeSie(),
    );
  await assert.rejects(
    () => approve(o, s, fakeSie({ guard: false })),
    /withheld/,
  );
  assert.equal(s.catalogue[4].stock, 8);
});
test("stale approval is blocked", async () => {
  const o = await analyze(
    { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
    state(),
    fakeSie(),
  );
  const newer = state();
  newer.version = 1;
  await assert.rejects(() => approve(o, newer, fakeSie()), /has changed/);
});
test("atomic approval persists ledger, stock, order and audit exactly once", async () => {
  const db = localDB();
  try {
    const store = new Store(db);
    const s = await store.state();
    const o = await analyze(
      { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
      s,
      fakeSie(),
    );
    await store.save(o);
    assert.equal((await store.state()).catalogue[4].stock, 8);
    const result = await approve(o, s, fakeSie());
    await store.finalize(result.order, result.nextState, s.version);
    const after = await store.state();
    assert.equal(after.catalogue[4].stock, 6);
    assert.equal(after.customers[1].outstandingPaise, 349000);
    assert.equal((await store.get(o.id)).status, "approved");
    assert.equal((await store.audit(o.id)).length, 2);
    await assert.rejects(
      () => store.finalize(result.order, result.nextState, s.version),
      /changed/,
    );
    assert.equal((await store.state()).catalogue[4].stock, 6);
    assert.equal((await store.audit(o.id)).length, 2);
  } finally {
    db.close();
  }
});
test("rejecting preserves stock and cannot be repeated", async () => {
  const db = localDB();
  try {
    const store = new Store(db),
      s = await store.state();
    const o = await analyze(
      { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
      s,
      fakeSie(),
    );
    await store.save(o);
    await store.reject(o);
    assert.equal((await store.state()).catalogue[4].stock, 8);
    await assert.rejects(() => store.reject(o), /no longer/);
  } finally {
    db.close();
  }
});

test("hallucinated source evidence is rejected before creating a draft", async () => {
  await assert.rejects(
    () =>
      analyze(
        { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
        state(),
        fakeSie({
          lines: [
            {
              reference: "Aashirvaad atta 5kg",
              quantity: 10,
              unit: "bag",
              evidence: "10 bags",
            },
          ],
        }),
      ),
    /not grounded/,
  );
});

test("mixed-script catalogue alias resolves without inventing a pack", async () => {
  const ls = await matchLines(
    fakeSie(),
    [
      {
        reference: "Maggi 12 वाला box",
        quantity: 2,
        unit: "carton",
        evidence: "Maggi 12 वाला box 2 carton",
      },
    ],
    state().catalogue,
  );
  assert.equal(ls[0].sku, "MAG-70-12");
});
test("two simultaneous approvals cannot oversell or double-charge", async () => {
  const db = localDB();
  try {
    const store = new Store(db),
      s = await store.state();
    const a = await analyze(
      { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
      s,
      fakeSie(),
    );
    const b = await analyze(
      { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
      s,
      fakeSie(),
    );
    await store.save(a);
    await store.save(b);
    const x = await approve(a, s, fakeSie()),
      y = await approve(b, s, fakeSie());
    const r = await Promise.allSettled([
      store.finalize(x.order, x.nextState, s.version),
      store.finalize(y.order, y.nextState, s.version),
    ]);
    assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal((await store.state()).catalogue[4].stock, 6);
    assert.equal((await store.state()).customers[1].outstandingPaise, 349000);
  } finally {
    db.close();
  }
});
test("a customer revision supersedes the old draft and prevents approving it", async () => {
  const db = localDB();
  try {
    const store = new Store(db),
      s = await store.state();
    const old = await analyze(
      { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
      s,
      fakeSie(),
    );
    await store.save(old);
    const revised = await analyze(
      {
        customerId: "C002",
        text: "2 bags Aashirvaad atta 5kg",
        parentId: old.id,
      },
      s,
      fakeSie(),
    );
    await store.save(revised);
    assert.equal((await store.get(old.id)).status, "superseded");
    assert.equal((await store.get(old.id)).replacedBy, revised.id);
    const oldApproval = await approve(old, s, fakeSie());
    await assert.rejects(
      () => store.finalize(oldApproval.order, oldApproval.nextState, s.version),
      /changed/,
    );
    assert.equal((await store.state()).catalogue[4].stock, 8);
  } finally {
    db.close();
  }
});
test("an existing workspace gains matching metadata without losing its ledger", async () => {
  const db = localDB();
  try {
    const legacy = initialState();
    for (const p of legacy.catalogue) {
      delete p.identities;
      delete p.packCount;
    }
    legacy.catalogue[0].stock = 33;
    legacy.customers[1].outstandingPaise = 371200;
    await db
      .prepare("INSERT INTO workspace_state (id,version,data) VALUES (1,7,?)")
      .bind(JSON.stringify(legacy))
      .run();
    const store = new Store(db),
      s = await store.state();
    assert.equal(s.version, 7);
    assert.equal(s.catalogue[0].stock, 33);
    assert.equal(s.customers[1].outstandingPaise, 371200);
    assert(s.catalogue[0].identities.includes("Maggi"));
    assert.equal(s.catalogue[0].packCount, 12);
  } finally {
    db.close();
  }
});
