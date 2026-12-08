import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/data.js";
import { matchLines, analyze } from "../src/agent.js";
import { verifyQuantity, packSizes } from "../src/grounding.js";
const highSimilarity = { embed: async (texts) => texts.map(() => [1, 0]) };
async function match(reference, quantity, unit, evidence = reference) {
  return (
    await matchLines(
      highSimilarity,
      [{ reference, quantity, unit, evidence }],
      initialState().catalogue,
    )
  )[0];
}
for (const [reference, q, unit, evidence] of [
  [
    "India Gate basmati rice 5kg",
    2,
    "bag",
    "2 bags India Gate basmati rice 5kg",
  ],
  ["Aashirvaad Atta 10kg", 2, "bag", "2 bags Aashirvaad Atta 10kg"],
  ["Maggi Masala 170g", 2, "box", "2 boxes Maggi Masala 170g"],
  ["Bru tea 100g", 2, "jar", "2 jars Bru tea 100g"],
  ["Aashirvaad atta 5kg", 2, "bag", "2 bags India Gate rice 5kg"],
  ["Aashirvaad atta 5kg", 20, "bag", "2 bags Aashirvaad atta 5kg"],
  ["Maggi 12 wala box", 2, "box", "2 boxes Maggi"],
  ["Maggi 70g box of 24", 2, "box", "2 boxes Maggi 70g box of 24"],
  ["Parle G 500g", 5, "packet", "5 packets Parle G 500g"],
  ["Tata salt 2kg", 3, "packet", "3 packets Tata salt 2kg"],
])
  test(`refuse unsupported or ungrounded order: ${reference} / ${evidence}`, async () => {
    const l = await match(reference, q, unit, evidence);
    assert.equal(l.sku, null);
    assert.equal(l.match.accepted, false);
  });
for (const [reference, q, unit, evidence, sku] of [
  ["Maggi 70g", 3, "boxes", "3 boxes Maggi 70g", "MAG-70-12"],
  ["Aashirvaad Atta 5kg", 2, "bags", "2 bags Aashirvaad Atta 5kg", "ASH-5KG"],
  [
    "Aashirvaad atta 5000g",
    2,
    "bags",
    "2 bags Aashirvaad atta 5000g",
    "ASH-5KG",
  ],
  ["Tata Salt 1kg", 5, "packets", "five packets Tata Salt 1kg", "TAT-1KG"],
  ["टाटा नमक 1 किलो", 2, "पैकेट", "टाटा नमक 1 किलो के दो पैकेट", "TAT-1KG"],
  ["आशीर्वाद आटा ५ किलो", 2, "बैग", "आशीर्वाद आटा ५ किलो के २ बैग", "ASH-5KG"],
  [
    "Maggi 12 वाला box",
    2,
    "cartons",
    "Maggi 12 वाला box 2 cartons",
    "MAG-70-12",
  ],
])
  test(`accept grounded identity, exact size and quantity: ${evidence}`, async () => {
    const l = await match(reference, q, unit, evidence);
    assert.equal(l.sku, sku);
    assert.equal(l.match.quantityProof.verified, true);
  });
test("quantity checker refuses conflicting quantities in the same evidence", () => {
  assert.equal(
    verifyQuantity({ quantity: 2, unit: "bag", evidence: "2 bags or 3 bags" })
      .verified,
    false,
  );
});
test("quantity checker detects negative or fractional quantities", () => {
  for (const evidence of ["-2 bags", "2.5 bags"])
    assert.equal(
      verifyQuantity({ quantity: 2, unit: "bag", evidence }).verified,
      false,
    );
});
test("pack boundaries distinguish 170g from 70g", () => {
  assert.equal(packSizes("Maggi 170g")[0].value, 170);
});
test("a fabricated quantity remains unapprovable end to end", async () => {
  const sie = {
    ...highSimilarity,
    trace: [],
    chat: async () =>
      JSON.stringify({
        language: "en",
        deliveryDate: null,
        notes: "",
        lines: [
          {
            reference: "Aashirvaad atta 5kg",
            quantity: 20,
            unit: "bag",
            evidence: "2 bags Aashirvaad atta 5kg",
          },
        ],
      }),
    guard: async () => ({
      passed: true,
      label: "Safe",
      raw: "Safety: Safe",
      model: "test",
    }),
  };
  const o = await analyze(
    { customerId: "C002", text: "2 bags Aashirvaad atta 5kg" },
    { version: 0, ...initialState() },
    sie,
  );
  assert.equal(o.status, "needs_clarification");
  assert.equal(o.lines[0].sku, null);
  assert.equal(o.proof.quantitiesVerified, false);
});
test("quantity verification accepts Markdown table separators", () => {
  assert.equal(
    verifyQuantity({
      quantity: 12,
      unit: "bags",
      evidence: "| Aashirvaad Atta 5kg | 12 | bags |",
    }).verified,
    true,
  );
});
test("an explicit case-count constraint cannot be omitted by model extraction", async () => {
  const sie = {
    ...highSimilarity,
    trace: [],
    chat: async () =>
      JSON.stringify({
        language: "en",
        deliveryDate: null,
        notes: "",
        lines: [
          {
            reference: "Maggi Masala 70g",
            quantity: 2,
            unit: "boxes",
            evidence: "2 boxes of Maggi Masala 70g",
          },
        ],
      }),
    guard: async () => ({
      passed: true,
      label: "Safe",
      raw: "Safety: Safe",
      model: "test",
    }),
  };
  const o = await analyze(
    {
      customerId: "C002",
      text: "Send 2 boxes of Maggi Masala 70g, each box must contain 24 packs.",
    },
    { version: 0, ...initialState() },
    sie,
  );
  assert.equal(o.status, "needs_clarification");
  assert.equal(o.lines[0].sku, null);
});
test("a self-contained clarification is independently grounded in the latest message", async () => {
  const sie = {
    ...highSimilarity,
    trace: [],
    chat: async () =>
      JSON.stringify({
        language: "hi",
        deliveryDate: null,
        notes: "",
        lines: [
          {
            reference: "Parle G 100g",
            quantity: 5,
            unit: "packet",
            evidence: "Parle G के 5 packet भेजना।",
          },
        ],
      }),
    guard: async () => ({
      passed: true,
      label: "Safe",
      raw: "Safety: Safe",
      model: "test",
    }),
  };
  const o = await analyze(
    {
      customerId: "C001",
      text: "Parle G 100g के 5 packet चाहिए।",
      context: "Parle G के 5 packet भेजना।",
    },
    { version: 0, ...initialState() },
    sie,
  );
  assert.equal(o.status, "awaiting_approval");
  assert.equal(o.lines[0].sku, "PAR-100");
  assert.equal(o.lines[0].evidence, "Parle G 100g के 5 packet चाहिए।");
});
test("a whole-message quote does not mix pack sizes between separate items", async () => {
  const text =
    "Please send 3 boxes of Maggi Masala 70g box of 12 and 10 packets of Tata Salt 1kg.";
  const sie = {
    ...highSimilarity,
    trace: [],
    chat: async () =>
      JSON.stringify({
        language: "en",
        deliveryDate: null,
        notes: "",
        lines: [
          {
            reference: "Maggi Masala 70g box of 12",
            quantity: 3,
            unit: "box",
            evidence: text,
          },
          {
            reference: "Tata Salt 1kg",
            quantity: 10,
            unit: "packet",
            evidence: text,
          },
        ],
      }),
    guard: async () => ({
      passed: true,
      label: "Safe",
      raw: "Safety: Safe",
      model: "test",
    }),
  };
  const o = await analyze(
    { customerId: "C002", text },
    { version: 0, ...initialState() },
    sie,
  );
  assert.equal(o.status, "awaiting_approval");
  assert.deepEqual(
    o.lines.map((l) => l.sku),
    ["MAG-70-12", "TAT-1KG"],
  );
  assert.equal(o.totalPaise, 71200);
});
test("unknown products never get unrelated substitution suggestions", async () => {
  const l = await match(
    "India Gate rice 5kg",
    2,
    "bag",
    "2 bags India Gate rice 5kg",
  );
  assert.equal(l.match.identitySupported, false);
  assert.deepEqual(l.match.candidates, []);
});
