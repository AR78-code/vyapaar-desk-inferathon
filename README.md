**Workflow:** A distributor’s order desk turns Hindi, Hinglish and English customer orders into checked transactions, replacing manual retyping and ledger lookups.
**Input:** Customer text, order images and PDF purchase orders; synthetic catalogue, stock, credit rules and payment history.
**Action:** Extract typed fields, resolve catalogue references, apply stock and credit rules, prepare guarded replies, and record a transaction only after human approval.
**Proof:** Five workflow cases and 25 additional live SIE cases, exact source evidence, matching candidates, policy explanations, structured JSON, persistent audit records and executable safety tests.

# Vyapaar Desk

A working Infer-a-Thon Track 1 submission. Every inference uses Superlinked SIE. WhatsApp delivery and business records are simulated; uploaded files are actually read by models rather than replaced with fixture answers.

Superlinked has permission to republish this project as an example.

**Validation:** 43 deterministic tests; 5/5 workflow cases and 25/25 additional designed live-SIE cases. [Scope and raw evidence](docs/VALIDATION.md). These are functional examples, not a representative accuracy benchmark.

## For judges: start here

**[Download the offline review bundle](https://github.com/AR78-code/vyapaar-desk-inferathon/releases/latest/download/vyapaar-desk-review.zip)** · **[Reviewer guide](docs/JUDGES.md)** · **[Run in Codespaces](https://codespaces.new/AR78-code/vyapaar-desk-inferathon)**

Download the GitHub release ZIP, unzip it, and open `index.html` directly. The viewer requires no server, sign-in or API key, and spends no credits. It shows **recorded live SIE runs**, original inputs, JSON outputs, guarded replies, approval receipts and the wider evaluation. It does not pretend to run fresh inference.

Every source file, fixture, saved result and test is in this public repository. The author's private hosted app is not needed for judging. Reviewers can run fresh orders in their own Codespace or on any Node 24 machine with their own SIE key. A `localhost` address in the development instructions refers to that reviewer's own running server, never to the author's Mac.

## Run the full app

Requires Node 24. No npm packages or npm installation required.

```sh
git clone https://github.com/AR78-code/vyapaar-desk-inferathon.git
cd vyapaar-desk-inferathon
cp .env.example .env
```

Enter your own US-region SIE key in `.env`, then run:

```sh
node scripts/dev.mjs
```

On your machine, open http://localhost:8787. In Codespaces, open forwarded port **8787** from the Ports panel. The development container is already configured. Both run independently of the author. The server keeps its SQLite data under ignored `.data/`. The key stays server-side.

## Run checks

```sh
node --test tests/*.test.mjs
node scripts/build.mjs
node scripts/validate-artifact.mjs
node scripts/evaluate.mjs
node scripts/evaluate-extended.mjs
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

Prices are synthetic, include tax, and have no delivery fee. `carton` is explicitly a synonym for one catalogue box for the two Maggi SKUs; other uncertain unit conversions are blocked. BGE similarity is a heuristic score, not a calibrated probability. Matching combines SIE vectors with source product identity, explicitly grounded aliases, exact weight/volume and case-count compatibility, and ambiguity checks. Quantities and units are independently checked against the source quote, including basic English/Hindi number words and Devanagari digits. Missing units or quantities require clarification. Unknown references are not forced to a SKU.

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

```mermaid
flowchart TD
  A[Text / image / PDF] --> B[SIE input reader and structured extraction]
  B --> C[Source identity, exact pack and quantity checks]
  C --> D[SIE multilingual catalogue ranking]
  D --> E[Deterministic stock and credit rules]
  E --> F[SIE outgoing message guard]
  F --> G{Clarify / hold / draft}
  G --> H[Human approval]
  H --> I[Recheck state and guard confirmation]
  I --> J[Atomic inventory, credit, order and audit commit]
```


- `src/data.js`: synthetic catalogue, customers and five demo inputs.
- `src/sie.js`: server-side SIE HTTP adapter and fail-closed guard parser.
- `src/agent.js`: extraction, matching, rules and approval workflow.
- `src/grounding.js`: source quantity checks, exact pack parsing, product identities and clarification evidence.
- `review/`: offline, no-key evidence viewer.
- `.devcontainer/`: reviewer-owned Codespaces setup.
- `.github/workflows/`: no-key Linux verification and review-bundle builds.
- `src/store.js`: persistence and transactional approval.
- `worker/index.js`: API, file validation, assets and request boundaries.
- `public/`: accessible browser interface.
- `scripts/dev.mjs`: loopback-only Node server and SQLite adapter.
- `scripts/build.mjs`: dependency-free Worker bundle, embedding frontend and fixture assets.
- `drizzle/`: hosted database migration.

## Scope and limitations

This is a hackathon prototype for synthetic data, not a production financial system. OCR/extraction can fail on poor handwriting, multi-page scans or unsupported layouts. Human reviewers should compare the extracted record to the source. Catalogue confidence thresholds are heuristics and need evaluation on a representative dataset. A global workspace version deliberately invalidates other drafts after any approval. A revision supersedes its previous draft. The guard addresses content safety; it does not guarantee business correctness. There is no real customer messaging, invoice issuing, payment processing, production authentication flow for public hosting, or automatic ERP sync. The offline evidence viewer contains no key and makes no inference calls. Fresh inference requires the reviewer’s own key. There is no dependency on the author’s live workspace.

## Licence

MIT. Fixture order documents and images are generated synthetic examples included under the same licence. Third-party model licences remain with their respective owners.

## Verification report

See [validation evidence](docs/VALIDATION.md), [optional recording script](docs/DEMO.md), and the five JSON files in `docs/evidence/`.
