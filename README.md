**Workflow:** A distributor’s order desk turns Hindi, Hinglish and English customer orders into checked transactions, replacing manual retyping and ledger lookups.
**Input:** Customer text, order images and PDF purchase orders; synthetic catalogue, stock, credit rules and payment history.
**Action:** Extract typed fields, resolve catalogue references, apply stock and credit rules, prepare guarded replies, and record a transaction only after human approval.
**Proof:** Five live SIE cases, exact source evidence, matching candidates, policy explanations, structured JSON, persistent audit records and executable safety tests.

# Vyapaar Desk

A working Infer-a-Thon Track 1 submission. Every inference uses Superlinked SIE. WhatsApp delivery and business records are simulated; uploaded files are actually read by models rather than replaced with fixture answers.

Superlinked has permission to republish this project as an example.

## Run locally

Requires Node.js 22.13+ (Node 24 recommended). No npm packages or npm installation required.

1. Copy `.env.example` to `../.env` (the parent project directory), or set `SIE_API_KEY` in the shell. Use a US-region key from the Superlinked console.
2. From this directory:

```sh
node --env-file=../.env scripts/dev.mjs
```

Open http://localhost:8787. Keep the terminal open. The local database is `.data/orders.sqlite`, ignored by Git. The server binds only to loopback.

If you exported the variables in your shell, use `node scripts/dev.mjs` instead.

## Run checks

```sh
node --test tests/*.test.mjs
node scripts/build.mjs
node scripts/validate-artifact.mjs
node --env-file=../.env scripts/evaluate.mjs
```

The evaluation makes billable SIE calls using synthetic data and writes results to `docs/evidence/`. Pass case IDs (`clean messy unclear credit stock`) to run a subset. Cold models may take a minute or return a capacity error. Live evaluation must succeed before recording the final demo.

## Demo

Select each built-in case, then press **Review order**. The buttons load inputs; they do not inject expected model outputs. Review **Source**, **SIE & audit**, and **JSON**. Human approval happens in a confirmation dialog.

| Case | Format | Language | Expected behavior |
| --- | --- | --- | --- |
| Everyday order | Text | English | Match Maggi and salt, price draft, wait for approval |
| Maggi 12 wala box | Text | Hindi/Hinglish | Resolve colloquial reference to MAG-70-12, preserve quantity 2 |
| Which Parle-G? | PNG image | Hindi | Ask which pack size; do not guess 100g or 250g |
| Credit rule | PNG image | Hindi | Read items, hold because invoice is 24 days overdue |
| Eight bags left | PDF | English | Propose 8 of 12 bags and show 4 backordered; wait for approval |

Prices are synthetic, include tax, and have no delivery fee. `carton` is explicitly a synonym for one catalogue box for the two Maggi SKUs; other uncertain unit conversions are blocked. BGE similarity is a heuristic score, not a calibrated probability. Matching combines SIE vectors with explicit aliases, pack evidence and ambiguity checks. Missing units or quantities require clarification. Unknown references are not forced to a SKU.

## SIE integration

| Job | Default model | Endpoint |
| --- | --- | --- |
| Read order images | `zai-org/GLM-OCR` | `/v1/extract/:model` |
| Read PDF documents | `docling` | `/v1/extract/:model` |
| Extract structured order | `Qwen/Qwen3.5-4B` | `/v1/chat/completions` |
| Match multilingual references | `BAAI/bge-m3` | `/v1/encode/:model` |
| Guard every outgoing message | `Qwen/Qwen3Guard-Gen-4B` | `/v1/chat/completions` |

See `.env.example` for overrides. No key enters browser JavaScript. No silent mock inference fallback exists. Generation requests are not automatically replayed after ambiguous failures. Encode/extract honor short retry delays for capacity/rate limiting; longer cold starts surface as actionable errors.

## Transaction boundaries

- Every extracted line must quote an exact source substring. Extraction cannot set prices, SKUs, approval status, stock or credit. Server code controls those values.
- A draft does not reserve stock or increase outstanding credit.
- Credit holds cannot be overridden by an approval button.
- Every customer-facing draft and confirmation is checked by the dedicated guard model. Any unsafe, controversial, unparseable or failed guard result is withheld.
- Guard moderation is supplemented by deterministic business rules; the guard does not replace accounting checks.
- Approval rechecks the state version and business rules, guards the confirmation, then commits inventory, credit, order and audit in one database transaction.
- SQL compare-and-swap and status checks prevent stale and repeated approvals from changing the ledger twice.
- No live WhatsApp, ERP, bank or payment integration exists. The simulated outbox is part of the JSON record.
- Local SQLite and hosted Cloudflare D1 persist orders across reloads. Hosted deployment remains private to the owner unless explicitly changed.

## Existing product and differentiation

Closest comparable product: [Bizom WhatsApp Ordering Bot](https://bizom.com/whatsapp-ordering-bot/), which supports retailer ordering and integrates with its SFA and distributor management system. [Bizom Order Management](https://bizom.com/order-management/) also covers stock visibility and order processing.

Vyapaar Desk demonstrates an independently inspectable, open-source workflow for mixed-language free text, photographed orders and PDFs, with explicit refusal to guess pack sizes, per-message SIE guard traces, and an auditable human-approval boundary. The cited product pages do not establish an equivalent end-to-end evidence bundle; this is a difference in this prototype's demonstrated scope, not a claim that Bizom lacks undisclosed capabilities. This prototype does not match Bizom's production integrations, scale or operational maturity.

## Architecture

`Browser → Worker API → input reader → structured extraction → catalogue matcher → deterministic rules → outgoing guard → draft → human approval → guarded confirmation → atomic ledger commit`

- `src/data.js`: synthetic catalogue, customers and five demo inputs.
- `src/sie.js`: server-side SIE HTTP adapter and fail-closed guard parser.
- `src/agent.js`: extraction, matching, rules and approval workflow.
- `src/store.js`: persistence and transactional approval.
- `worker/index.js`: API, file validation, assets and request boundaries.
- `public/`: accessible browser interface.
- `scripts/dev.mjs`: loopback-only Node server and SQLite adapter.
- `scripts/build.mjs`: dependency-free Worker bundle, embedding frontend and fixture assets.
- `drizzle/`: hosted database migration.

## Scope and limitations

This is a hackathon prototype for synthetic data, not a production financial system. OCR/extraction can fail on poor handwriting, multi-page scans or unsupported layouts. Human reviewers should compare the extracted record to the source. Catalogue confidence thresholds are heuristics and need evaluation on a representative dataset. A global workspace version deliberately invalidates other drafts after any approval. The guard addresses content safety; it does not guarantee business correctness. There is no real customer messaging, invoice issuing, payment processing, production authentication flow for public hosting, or automatic ERP sync. Keep hosting private while the server uses your API key.

## Licence

MIT. Fixture order documents and images are generated synthetic examples included under the same licence. Third-party model licences remain with their respective owners.

## Verification report

See [validation evidence](docs/VALIDATION.md), [recording script and submission checklist](docs/DEMO.md), and the five JSON files in `docs/evidence/`.
