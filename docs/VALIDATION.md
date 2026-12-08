# Validation evidence

## Deterministic verification

**43 tests pass, 0 fail.** Run `node --test tests/*.test.mjs` with Node 24. Tests cover unknown identities, incompatible sizes, case-count constraints, fabricated quantities, Hindi number words/digits, multi-item evidence, clarification, guard failures, duplicate and simultaneous approvals, stale drafts, supersession and atomic ledger accounting.

`node scripts/replay-evidence.mjs` independently checks all saved source quotes, accepted quantities and pack compatibility, recalculates draft totals and business-rule outcomes, and verifies the approval/revision receipts. It uses no API key and makes no inference calls.

## Live SIE evidence

**Five workflow cases passed.** Each record contains actual SIE model traces and synthetic source input. The table consolidates the latest saved run for each case; targeted reruns were used after regressions were fixed. It is not a single-shot benchmark.

| Case | Result | Elapsed | Outcome |
| --- | --- | --- | --- |
| clean | Pass | 13.67 s | awaiting_approval |
| messy | Pass | 13.52 s | awaiting_approval |
| unclear | Pass | 7.25 s | needs_clarification |
| credit | Pass | 9.67 s | held |
| stock | Pass | 9.88 s | awaiting_approval |

**25/25 additional designed cases passed.** Inputs are in `fixtures/evaluation-cases.json`, raw outputs in `docs/evidence/extended/`, and the consolidated report in `docs/evidence/extended-summary.json`. The first extended run passed 23/25; omitted case-count constraints and incomplete quantity evidence were fixed and the two cases rerun. The passing report aggregates these latest records.

These 30 designed functional examples are not a representative accuracy or reliability benchmark. Timings include network and model startup. Live extraction remains probabilistic and can require clarification even on a valid order.

## End-to-end transaction evidence

`docs/evidence/transaction.json` records a live-SIE-backed INR 712 approval, guarded confirmation, before/after inventory and credit, persistent audit, and a duplicate approval being blocked. `docs/evidence/revision.json` records a Hindi clarification resolving Parle-G 100g, its linked draft, supersession of the old draft and an attempted old-draft approval being blocked. Both use an isolated synthetic database and make no real purchase or customer delivery.

## Browser and portable-review checks

- The full app was exercised through input selection, live SIE review, explicit approval and ledger update.
- The evidence viewer was checked for case navigation, original input access, model traces, all 25 wider-evaluation rows, approval receipts and clarification audit.
- The downloadable viewer embeds JSON, CSS and JavaScript in `index.html`. Its source documents and JSON files are bundled. `node scripts/validate-review.mjs` verifies embedded data, linked artifacts and absence of localhost dependencies.
- Browser automation permits HTTP(S) only, so opening `file://` directly could not be automated. The viewer was tested over loopback HTTP; its file-based operation is supported by embedded assets and the bundle integrity check, not a recorded file-protocol browser test.
- The purchase-order PDF was rendered and visually inspected. The original full-app mobile DOM check at 390px showed no horizontal overflow.

## Review scope

Judges can inspect all source, fixtures, raw records, CI logs and the offline release bundle on GitHub. No private hosted app, author computer, personal key, video or external deployment is required. Fresh live inference in a reviewer-owned Codespace or clone requires that reviewer's SIE key and credits; no such calls run in CI or the offline viewer.

## Limitations

Images use machine-rendered mixed Hindi/English text; handwriting is not benchmarked. OCR can garble names; unsupported matches must abstain. The small catalogue uses explicit identities and aliases and basic quantity syntax; complex discounts, units, order cancellations and production catalogue coverage are outside the demonstrated scope. A content-safety guard is not a business-correctness verifier. No live WhatsApp, ERP or payment integration is claimed.

## Offline viewer packaging regression (v1.1.1)

The v1.1.0 inline bundle did not start because JavaScript replacement-string processing changed `$$` into `$`, creating a duplicate declaration. The HTML builder now uses replacement callbacks, preserving source bytes. The bundle validator compares the embedded executable script to `review/app.js` and compiles it with Node's JavaScript parser. Browser checks on the packaged inline page verified all five case buttons, four main navigation tabs, detail tabs, 25 evaluation rows and six architecture steps. Direct `file://` browser automation remains unavailable; the packaged page was exercised over loopback HTTP using its embedded data and inline assets.
