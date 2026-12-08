# Start here: review without the author's computer

Everything needed to inspect this entry is public in this repository. Nothing below needs the author's Mac, personal account, private hosted Site or API key.

## No installation, no key, no credits

Download the [offline evidence viewer](https://github.com/AR78-code/vyapaar-desk-inferathon/releases/latest/download/vyapaar-desk-review.zip) from the GitHub release, unzip it, then double-click `index.html`. It works directly from files; no localhost server or installation is needed. It presents recorded live SIE outputs; it is clearly labelled as a replay, not fresh inference.

- Explore all five cases: source text, original PNG/PDF, extracted records, match decisions, customer replies, exact SIE model calls and JSON downloads.
- Inspect a real recorded human-approval flow, before/after stock and credit, the guarded confirmation, and a duplicate approval being blocked.
- Inspect a clarification, its linked revision and the superseded draft that can no longer be approved.
- Inspect 25 additional designed cases, including unknown products, incompatible pack sizes, missing units, Hindi digits and attempts to bypass credit rules.

All records, source files and checks are also directly browsable on GitHub:

| Material | Location |
| --- | --- |
| Five live demo records | [docs/evidence](evidence/) |
| Wider evaluation inputs | [fixtures/evaluation-cases.json](../fixtures/evaluation-cases.json) |
| Wider evaluation outputs | [docs/evidence/extended](evidence/extended/) |
| Approval receipt | [transaction.json](evidence/transaction.json) |
| Clarification and supersession | [revision.json](evidence/revision.json) |
| Original input images and PDF | [fixtures](../fixtures/) |
| Test source | [tests](../tests/) |
| Validation scope and limitations | [VALIDATION.md](VALIDATION.md) |

## Run the checks without an API key

With Node 24:

```sh
git clone https://github.com/AR78-code/vyapaar-desk-inferathon.git
cd vyapaar-desk-inferathon
node --test tests/*.test.mjs
node scripts/replay-evidence.mjs
node scripts/build.mjs
node scripts/validate-artifact.mjs
node scripts/build-review.mjs
```

There are no npm dependencies to install. The repository's public GitHub Actions runs these checks on Linux. Saved-evidence checks verify recorded artifacts; they do not replay live inference.

## Run fresh orders in Codespaces

1. Open [Codespaces for this repository](https://codespaces.new/AR78-code/vyapaar-desk-inferathon). This uses the reviewer's GitHub account and any applicable Codespaces allowance/billing.
2. The supplied development container configures Node 24 and runs the offline checks. The configuration is included for convenience; an actual reviewer-owned Codespace is not provisioned by this project.
3. Copy `.env.example` to `.env` inside the repository and enter **your own** US-region `SIE_API_KEY` from the Superlinked console.
4. Run `node scripts/dev.mjs`.
5. Open the forwarded port **8787** from the Codespaces Ports panel. That URL points to the reviewer's cloud development container, not the author's computer. Keep the port private.
6. Select the five example inputs or enter a new order. All fresh model calls use the reviewer's key and credits.

A normal clone on any Node 24 machine works as well. In that case, the local server's `localhost:8787` means the reviewer's own machine. It is not a link required to access this submission. Stop the server with Ctrl+C.

## Reproduce live evaluation

After saving your key in `.env`:

```sh
node scripts/evaluate.mjs
node scripts/evaluate-extended.mjs
node scripts/record-transactions.mjs
```

These commands make billable SIE requests and replace the corresponding saved evidence in your checkout. They never send WhatsApp messages or make real purchases. The offline viewer and GitHub Actions make no live model requests and use no API credits.

## What to assess

The model is not allowed to authorize substitutions by similarity alone. Source product identity, exact pack compatibility and independently parsed quantity/unit evidence constrain every accepted line. Business rules and atomic approval operate outside the model. Uncertain inputs require clarification, unsafe/unknown guard results are withheld, and an older draft cannot be approved after a revision replaces it.

The catalogue and language rules are deliberately small and explicit. This entry demonstrates the transaction boundary and evidence trail; it does not claim production-scale matching or representative accuracy.
