"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    n / 100,
  );
const names = {
  awaiting_approval: "Waits for human approval",
  needs_clarification: "Asks for clarification",
  held: "Held by business rules",
  approved: "Approved & recorded",
  superseded: "Replaced by revision",
  guard_blocked: "Guard withheld reply",
};
let data,
  currentId = "clean",
  detailTab = "decision";
function view(name) {
  $$(".view").forEach((el) => (el.hidden = el.id !== name + "-view"));
  $$("[data-view]").forEach((b) =>
    b.setAttribute("aria-selected", String(b.dataset.view === name)),
  );
  if (name === "transaction") renderTransactions();
  if (name === "evaluation") renderEvaluation();
}
function renderCases() {
  $("#case-list").innerHTML = data.demos
    .map(
      (d) =>
        `<button class="case-button ${d.id === currentId ? "selected" : ""}" data-case="${d.id}" aria-pressed="${d.id === currentId}"><span class="case-icon">${d.format === "text" ? "文" : d.format === "image" ? "▧" : "▤"}</span><span>${esc(d.title)}<small>${esc(d.subtitle)}</small></span></button>`,
    )
    .join("");
  renderCase();
}
function linesHTML(o) {
  return o.lines.length
    ? o.lines
        .map(
          (l) =>
            `<div class="line"><div class="line-top"><strong>${esc(l.name || l.reference)}</strong><span>${l.sku ? money(l.lineTotalPaise) : "Unresolved"}</span></div><div class="line-meta">${esc(l.sku || "No SKU selected")} · Requested ${esc(l.requestedQuantity ?? "?")} ${esc(l.unit || "unit missing")}${l.sku ? " · Allocated " + l.fulfilledQuantity : ""}</div><div class="quote">Source: “${esc(l.evidence)}”</div><div class="decision">${l.match.accepted ? "✓" : "?"} ${esc(l.match.reason)}</div><div class="line-meta">Quantity check: ${esc(l.match.quantityProof?.verified ? "verified from source" : l.match.quantityProof?.reason || "not recorded")} · SIE similarity ${l.match.similarity.toFixed(3)} (not a probability)</div>${l.backorderQuantity ? `<div class="line-meta">${l.backorderQuantity} units on proposed backorder</div>` : ""}</div>`,
        )
        .join("")
    : "<p>No order lines were found; no transaction was proposed.</p>";
}
function replyHTML(o) {
  return o.messages
    .map(
      (m) =>
        `<div class="reply"><div class="label">${m.kind === "confirmation" ? "CONFIRMATION" : "CUSTOMER REPLY"} · ${esc(m.language.toUpperCase())} · ${m.guard.passed ? "GUARD PASSED" : "WITHHELD"}</div><p lang="${m.language}">${esc(m.text || "Message withheld.")}</p><small>${esc(m.guard.model)} · ${esc(m.delivery)} · no real customer delivery</small></div>`,
    )
    .join("");
}
function renderCase() {
  const d = data.demos.find((d) => d.id === currentId),
    r = data.cases[currentId],
    o = r?.order;
  if (!o) {
    $("#case-detail").innerHTML =
      `<div class="padded"><h2>Evidence unavailable</h2><p>${esc(r?.error || "This run has not completed.")}</p></div>`;
    return;
  }
  let content = "";
  const tabs = [
    ["decision", "Decision"],
    ["source", "Original input"],
    ["trace", "SIE calls"],
    ["json", "Full JSON"],
  ];
  if (detailTab === "decision")
    content = `<div class="label">PRODUCTS, GROUNDED IN THE SOURCE</div>${linesHTML(o)}<div class="total"><span>Draft total · synthetic tax-inclusive prices</span><strong>${money(o.totalPaise)}</strong></div><div class="label">RULES THAT SHAPED THE DECISION</div>${o.reasons.map((r) => `<div class="rule ${r.severity === "block" ? "block" : ""}"><b>${esc(r.rule.replaceAll("_", " "))}</b>${esc(r.detail)}</div>`).join("")}${replyHTML(o)}`;
  if (detailTab === "source")
    content = `<div class="label">${esc(o.format.toUpperCase())} SOURCE${o.filename ? " · " + esc(o.filename) : ""}</div>${d.file ? `<div class="source-links"><a href="fixtures/${encodeURIComponent(d.file)}" target="_blank" rel="noopener">Open original ${esc(o.format)}</a><a href="fixtures/${encodeURIComponent(d.file)}" download>Download source file</a></div>${d.format === "image" ? `<img class="source-image" src="fixtures/${encodeURIComponent(d.file)}" alt="Synthetic customer order used in this recorded SIE run">` : ""}` : ""}<div class="label">${d.format === "text" ? "CUSTOMER MESSAGE" : "TEXT RETURNED BY SIE INPUT READER"}</div><div class="source" lang="${o.language}">${esc(o.sourceText)}</div><div class="rule"><b>CUSTOMER HISTORY</b>${esc(o.customerSnapshot.history)}</div>`;
  if (detailTab === "trace")
    content = `<div class="label">ACTUAL RECORDED SIE REQUESTS</div>${o.trace.map((t) => `<div class="trace"><div><strong>${esc(t.task)}</strong><code>${esc(t.model)}</code></div><span>${(t.ms / 1000).toFixed(2)}s · ${t.ok ? "OK" : "Failed"}</span></div>`).join("")}<p class="subtle">Recorded ${new Date(o.createdAt).toLocaleString()}. Timings include network and model startup. Reloading this viewer does not rerun inference.</p><div class="label">RAW GUARD RESULT</div><div class="source">${esc(o.messages.map((m) => m.guard.raw).join("\n\n"))}</div>`;
  if (detailTab === "json")
    content = `<a class="download" href="evidence/${currentId}.json" download>Download full evidence JSON</a><pre class="json">${esc(JSON.stringify(r, null, 2))}</pre>`;
  $("#case-detail").innerHTML =
    `<div class="case-head"><div><h2>${esc(d.title)}</h2><p>${esc(d.description)}</p></div><span class="badge ${o.status}">${esc(names[o.status])}</span></div><div class="case-body"><div class="detail-tabs" role="tablist" aria-label="Case detail">${tabs.map(([id, label]) => `<button role="tab" aria-selected="${id === detailTab}" class="${id === detailTab ? "active" : ""}" data-detail="${id}">${label}</button>`).join("")}</div>${content}</div>`;
}
function renderTransactions() {
  const t = data.transaction,
    r = data.revision;
  if (!t || !r) {
    $("#transaction-content").innerHTML =
      '<div class="card padded">Transaction evidence is not yet recorded.</div>';
    return;
  }
  const o = t.order,
    ledger = o.proof.ledger;
  $("#transaction-content").innerHTML =
    `<div class="section-intro"><h2>An approval changes the ledger. A revision replaces the draft.</h2><p>These are saved end-to-end runs using live SIE and an isolated synthetic database. No real order or payment was made.</p></div><div class="receipt-grid"><article class="card padded"><div class="eyebrow">APPROVED TRANSACTION</div><h2>${esc(o.transactionId)}</h2><span class="badge approved">${esc(names[o.status])}</span><p>${esc(o.customerName)} · ${money(o.totalPaise)}</p><table class="ledger"><thead><tr><th>SKU</th><th>Before</th><th>Allocated</th><th>After</th></tr></thead><tbody>${ledger.stock.map((s) => `<tr><td>${esc(s.sku)}</td><td>${s.before}</td><td>${s.allocated}</td><td>${s.after}</td></tr>`).join("")}</tbody></table><div class="rule"><b>CUSTOMER OUTSTANDING BALANCE</b>${money(ledger.beforeOutstandingPaise)} + ${money(ledger.addedPaise)} = ${money(ledger.afterOutstandingPaise)}</div><div class="rule"><b>DUPLICATE APPROVAL</b>${t.duplicateApprovalBlocked ? "Blocked. Repeating the approval did not consume stock or credit twice." : "Not verified."}</div>${replyHTML(o)}<a class="download" href="evidence/transaction.json" download>Download before/after transaction evidence</a></article><article class="card padded"><div class="eyebrow">CLARIFICATION & REVISION</div><h2>The earlier draft cannot be approved.</h2><div class="label">ORIGINAL INPUT</div><div class="quote">${esc(r.original.sourceText)}</div><p><span class="badge">${esc(names[r.original.status])}</span></p><div class="label">CUSTOMER CLARIFIES THE PACK</div><div class="source">${esc(r.revision.sourceText)}</div>${linesHTML(r.revision)}<div class="rule"><b>OLD DRAFT APPROVAL</b>${r.oldDraftApprovalBlocked ? "Blocked. Only the newer draft can be considered for approval." : "Not verified."}</div><div class="label">PERSISTENT AUDIT</div>${[...r.originalAudit, ...r.revisionAudit].map((a) => `<div class="audit-row">${esc(a.action)}<small>${esc(new Date(a.at).toLocaleString())}</small></div>`).join("")}<a class="download" href="evidence/revision.json" download>Download linked revision evidence</a></article></div>`;
}
function renderEvaluation() {
  const rows = data.extendedResults;
  $("#evaluation-content").innerHTML =
    `<div class="card"><div class="table-scroll"><table class="evaluation-table"><thead><tr><th>Result</th><th>Customer input</th><th>Expected / observed</th><th>Evidence</th></tr></thead><tbody>${rows.map((r) => `<tr><td><span class="badge ${r.passed ? "" : "held"}">${r.passed ? "PASS" : "FAIL"}</span></td><td>${esc(r.input)}${r.order ? `<details><summary>Inspect the decision</summary>${r.order.lines.map((l) => `<p><b>${esc(l.reference)}</b><br>${esc(l.sku || "No SKU")} · ${esc(l.match.reason)}</p>`).join("") || "<p>No order lines found.</p>"}</details>` : ""}</td><td>${esc(names[r.expected] || r.expected)}<br><span class="subtle">Observed: ${esc(names[r.order?.status] || r.error || "No output")}</span></td><td><a href="evidence/extended/${encodeURIComponent(r.id)}.json" target="_blank" rel="noopener">Full JSON</a><br><span class="subtle">${(r.ms / 1000).toFixed(2)}s</span></td></tr>`).join("")}</tbody></table></div></div><p class="subtle">${data.extended.passed}/${data.extended.total} recorded cases passed their declared checks. A pass for an unknown product means the agent declined to force a catalogue match. This is not a claim of general accuracy.</p>`;
}
document.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-view]");
  if (tab) view(tab.dataset.view);
  const c = e.target.closest("[data-case]");
  if (c) {
    currentId = c.dataset.case;
    detailTab = "decision";
    renderCases();
  }
  const detail = e.target.closest("[data-detail]");
  if (detail) {
    detailTab = detail.dataset.detail;
    renderCase();
  }
});
(async () => {
  try {
    const embedded = document.getElementById("evidence-data");
    if (embedded) {
      data = JSON.parse(embedded.textContent);
    } else {
      const r = await fetch("data.json");
      if (!r.ok) throw new Error("Evidence data could not be loaded.");
      data = await r.json();
    }
    $("#demo-score").textContent =
      data.summary.passed + " / " + data.summary.total;
    $("#extended-score").textContent =
      data.extended.passed + " / " + data.extended.total;
    $("#test-score").textContent = data.testCount;
    renderCases();
  } catch (e) {
    $("#error").hidden = false;
    $("#error").textContent =
      e.message +
      " The raw evidence remains available in the GitHub repository.";
  }
})();
