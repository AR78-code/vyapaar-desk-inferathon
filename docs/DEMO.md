# Recording script

Aim for 4–5 minutes. Keep the SIE key and console credentials out of the recording.

1. Explain the workflow: a distributor receives mixed-language orders and manually retypes them into a ledger. Open the catalogue to show actual pack variants, stock and credit history.
2. Load **The everyday order**, review it and show the structured fields and price. Point out that stock has not changed. Approve the draft, then show the updated inventory and recorded confirmation.
3. Load **Maggi 12 wala box**. Show the original Hindi/Hinglish text and the correct `MAG-70-12` match. Explain that 12 is pack size while 2 is requested quantity. Show the SIE model trace.
4. Load **Which Parle-G?**. Preview the source image, review it and show the clarification instead of a guessed SKU. Enter `Parle-G 100g के 5 packet चाहिए।` to resolve it. Show the new linked draft.
5. Load **A relationship, a credit rule**. Show the photographed order, Hindi response and the overdue payment hold. There must be no approval button for the held order.
6. Load **Only eight bags left**. Preview the PDF, show requested 12 / available 8 / backorder 4 and approval requirement. This case assumes no earlier approved atta orders; use a clean demo workspace for recording.
7. Show JSON download, the audit trail and live guard results. Explain that customer delivery is simulated and all business records are synthetic.
8. Close with measured evaluation results from `docs/evidence/latest-run.json`, the public repository URL and the limitations.

Run `node scripts/evaluate.mjs` before recording. It tests a fresh in-memory business state and does not consume inventory in the app. Never report a failed evaluation as passed. If models are cold, warm the required cases before recording.

# Optional presentation material

The user confirmed that only the GitHub repository is compulsory in the submission form. This recording script is optional. The source, fixtures, saved evidence and offline reviewer bundle are the primary review materials. No video or external hosted app is needed to inspect them.

# Why this is more than an order parser

The evidence is part of the transaction: each line retains an exact source quote, catalogue candidates and similarity, and requested/allocated/backordered quantity accounting. A source quote that cannot be found in the input stops the workflow. A global version comparison prevents approving a draft against stale stock or credit. Confirmation moderation runs before the atomic ledger commit; failed moderation cannot leave an approved order with an unguarded customer message. JSON exports include the before/after ledger proof for approved orders.
