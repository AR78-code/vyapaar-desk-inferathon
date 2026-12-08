# Validation evidence

15 deterministic tests pass (`node --test tests/*.test.mjs`), including simultaneous approvals, duplicate approvals, stale drafts, guard failure, partial allocation, credit holds and source-evidence rejection. The Worker build validates as ESM.

## Live SIE evaluation

All five required cases passed. Each case used real SIE calls with synthetic data; raw structured outputs and model traces are saved beside this report. These are functional checks on five designed cases, not an accuracy benchmark or production reliability estimate. Individual runtimes include network and model startup and will vary.

| Case | Result | Elapsed | Outcome |
| --- | --- | --- | --- |
| clean | Pass | 8.79 s | awaiting_approval |
| messy | Pass | 8.65 s | awaiting_approval |
| unclear | Pass | 5.63 s | needs_clarification |
| credit | Pass | 9.07 s | held |
| stock | Pass | 6.11 s | awaiting_approval |

Case evidence is in `docs/evidence/<case>.json`; the consolidated machine-readable result is `docs/evidence/latest-run.json`. The mixed-script alias regression was rerun separately after adding controlled Hindi/English token normalization. All five saved outputs pass source-grounding and quantity-conservation proof checks.

## Browser verification

- Text demo loaded, reviewed using live SIE and stopped at the approval dialog.
- Explicit approval created the confirmation and changed available credit from INR 9,000 to INR 8,288 for the INR 712 order.
- The confirmation was checked by Qwen3Guard before the ledger transaction.
- Mobile DOM checks at 390px showed a 390px document width and no overflowing elements.
- The generated purchase-order PDF was rendered and visually inspected; both order images were inspected or read through live OCR.

## Limits

The image demo uses machine-rendered mixed Hindi/English text. Handwriting quality is not benchmarked. OCR was observed to garble Hindi brand names; unresolved outputs correctly abstain, and the final credit-hold case uses clear Latin-script brand names in a Hindi order. No production WhatsApp, ERP or payment integration is claimed. The final demo video and organizer submission have not been created or sent.
