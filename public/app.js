"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n / 100);
const statusText = {
  awaiting_approval: "Awaiting approval",
  needs_clarification: "Needs clarification",
  held: "On hold",
  guard_blocked: "Guard withheld reply",
  approved: "Approved & recorded",
  rejected: "Rejected",
  superseded: "Replaced by revision",
};
let state,
  orders = [],
  demos = [],
  current = null,
  audit = [],
  format = "text",
  file = null,
  busy = false,
  parentId = null,
  activeTab = "decision",
  previewURL = null;
async function api(path, body) {
  const r = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || "Request failed.");
  return d;
}
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").hidden = false;
  setTimeout(() => ($("#toast").hidden = true), 5500);
}
function changeView(name) {
  $$(".view").forEach((v) => (v.hidden = v.id !== name + "-view"));
  $$("[data-view]").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === name),
  );
  $("#view-name").textContent = {
    desk: "Order desk",
    catalogue: "Catalogue & credit",
    proof: "Demo & evidence",
  }[name];
  if (name === "catalogue") renderCatalogue();
  if (name === "proof") renderProof();
}
function changeFormat(value) {
  format = value;
  $$("[data-format]").forEach((b) =>
    b.setAttribute("aria-selected", String(b.dataset.format === value)),
  );
  $("#text-input").hidden = value !== "text";
  $("#file-input").hidden = value === "text";
  $("#order-file").accept =
    value === "pdf" ? "application/pdf" : "image/png,image/jpeg,image/webp";
  $("#file-label").textContent = file?.name || "Choose an order file";
}
function customerNote() {
  const c = state.customers.find((c) => c.id === $("#customer").value);
  $("#customer-note").textContent = c
    ? `${c.city} · ${money(c.creditLimitPaise - c.outstandingPaise)} available credit${c.overdueDays ? " · " + c.overdueDays + " days overdue" : ""}`
    : "";
}
function renderStats() {
  $("#stat-total").textContent = orders.length;
  $("#stat-pending").textContent = orders.filter(
    (o) => o.status === "awaiting_approval",
  ).length;
  $("#stat-attention").textContent = orders.filter((o) =>
    ["held", "needs_clarification", "guard_blocked"].includes(o.status),
  ).length;
  $("#queue-count").textContent = orders.filter(
    (o) => o.status === "awaiting_approval",
  ).length;
  $("#history").innerHTML = orders.length
    ? orders
        .slice(0, 12)
        .map(
          (o) =>
            `<button class="history-item" data-order="${escape(o.id)}">${escape(o.customerName)}<small>${escape(statusText[o.status])} · ${money(o.totalPaise)}</small></button>`,
        )
        .join("")
    : '<p class="muted">Your orders will appear here.</p>';
}
function renderDemos() {
  $("#demo-list").innerHTML = demos
    .map(
      (d) =>
        `<button type="button" class="demo-case" data-demo="${d.id}"><span class="case-icon">${d.format === "text" ? "文" : d.format === "image" ? "▧" : "▤"}</span><span class="case-name">${escape(d.title)}<small>${escape(d.subtitle)}</small></span><span class="case-tag">${d.format.toUpperCase()}</span></button>`,
    )
    .join("");
}
async function setFile(f) {
  if (f.size > 5 * 1024 * 1024)
    throw new Error("Please choose a file smaller than 5 MB.");
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(f);
  });
  const mime = f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "");
  if (
    !["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(mime)
  )
    throw new Error("Choose a PNG, JPEG, WebP or PDF.");
  file = { name: f.name, mime, data };
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = URL.createObjectURL(f);
  changeFormat(mime === "application/pdf" ? "pdf" : "image");
  $("#file-preview").innerHTML =
    mime === "application/pdf"
      ? `<a href="${previewURL}" target="_blank" rel="noopener">Preview purchase order PDF</a>`
      : `<img src="${previewURL}" alt="Uploaded order preview">`;
}
async function loadDemo(id) {
  if (busy) return;
  const d = demos.find((x) => x.id === id);
  parentId = null;
  $("#revision-note").hidden = true;
  $("#customer").value = d.customerId;
  customerNote();
  file = null;
  $("#file-preview").innerHTML = "";
  $("#order-text").value = d.text || "";
  changeFormat(d.format);
  if (d.file) {
    try {
      const response = await fetch("/fixtures/" + d.file);
      await setFile(
        new File([await response.blob()], d.file, {
          type: d.format === "pdf" ? "application/pdf" : "image/png",
        }),
      );
    } catch (e) {
      toast(e.message);
      return;
    }
  }
  $$(".demo-case").forEach((b) =>
    b.classList.toggle("selected", b.dataset.demo === id),
  );
  $("#char-count").textContent = $("#order-text").value.length + " characters";
  changeView("desk");
  toast(d.description);
  $("#analyze-button").focus();
}
function setBusy(value) {
  busy = value;
  $("#analyze-button").disabled = value;
  $("#customer").disabled = value;
  $$("[data-demo],[data-format],[data-action]").forEach(
    (b) => (b.disabled = value),
  );
  $("#new-order").disabled = value;
  $("#order-file").disabled = value;
}
async function submitOrder(event) {
  event?.preventDefault();
  if (busy) return;
  const text = $("#order-text").value.trim();
  if (format === "text" && !text) {
    toast("Paste a customer order first.");
    return;
  }
  if (format !== "text" && !file) {
    toast("Choose a file first.");
    return;
  }
  setBusy(true);
  $("#empty-result").hidden = true;
  $("#order-result").hidden = true;
  $("#loading-result").hidden = false;
  let seconds = 0;
  const timer = setInterval(() => {
    $("#loading-copy").textContent =
      ++seconds < 20
        ? "SIE is extracting the order and checking the catalogue."
        : `Live SIE inference is still running (${seconds}s). Cold models may need a little longer.`;
  }, 1000);
  try {
    const d = await api("analyze", {
      customerId: $("#customer").value,
      ...(format === "text" ? { text } : { file }),
      ...(parentId ? { parentId } : {}),
    });
    current = d.order;
    audit = d.audit;
    if (current.parentId) {
      orders = orders.map((o) =>
        o.id === current.parentId ? { ...o, status: "superseded" } : o,
      );
    }
    orders.unshift(current);
    parentId = null;
    activeTab = "decision";
    renderStats();
    renderResult();
    toast("Order reviewed. " + statusText[current.status] + ".");
  } catch (e) {
    $("#order-result").hidden = false;
    $("#order-result").innerHTML =
      `<div class="result-body"><div class="error-banner"><strong>Review paused</strong><br>${escape(e.message)}</div><p class="muted">Your input is preserved. No inventory or credit has changed.</p></div>`;
  } finally {
    clearInterval(timer);
    $("#loading-result").hidden = true;
    setBusy(false);
  }
}
function renderResult() {
  const o = current;
  if (!o) return;
  $("#empty-result").hidden = true;
  $("#loading-result").hidden = true;
  $("#order-result").hidden = false;
  const tabs = [
    ["decision", "Order & decision"],
    ["source", "Source"],
    ["trace", "SIE & audit"],
    ["json", "JSON"],
  ];
  let body = "";
  if (activeTab === "decision") {
    body = `<div class="section-label">EXTRACTED & MATCHED ITEMS</div>${o.lines.length ? o.lines.map((l) => `<div class="line-item"><div class="line-top"><strong>${escape(l.name || l.reference)}</strong><span class="line-price">${l.sku ? money(l.lineTotalPaise) : "Unresolved"}</span></div><div class="line-meta">${l.sku ? escape(l.sku) + " · " : ""}Requested ${escape(l.requestedQuantity ?? "?")} ${escape(l.unit || "unit not given")}${l.sku ? " · " + money(l.unitPricePaise) + " / " + escape(state.catalogue.find((p) => p.sku === l.sku)?.unit || "unit") : ""}</div><div class="match-note ${l.match.accepted ? "" : "uncertain"}">${l.match.accepted ? "✓" : "?"} ${escape(l.match.reason)}</div><div class="source-evidence">Source: “${escape(l.evidence)}”</div><div class="line-meta">${l.match.quantityProof?.verified ? "✓ Quantity verified against the source" : escape(l.match.quantityProof?.reason || "Quantity needs verification")}</div><div class="line-meta">SIE similarity ${l.match.similarity.toFixed(3)} · heuristic match score, not a probability</div>${l.backorderQuantity ? `<p class="backorder">${l.fulfilledQuantity} available · ${l.backorderQuantity} on proposed backorder</p>` : ""}${!l.match.accepted && l.match.candidates.length ? `<div class="line-meta">Options: ${l.match.candidates.map((c) => escape(c.name)).join(" / ")}</div>` : ""}</div>`).join("") : '<div class="rule block">No product lines found. Ask the customer for an order.</div>'}<div class="total-line"><span>Draft total${o.partial ? " · available stock only" : ""}</span><strong>${money(o.totalPaise)}</strong></div><div class="money-note">INR · catalogue demo prices · tax included · no delivery fee</div><div class="section-label">VERIFIABLE CHECKS</div><div class="rule">✓ Source quote checked · ${o.proof?.quantitiesVerified ? "✓ Quantities verified" : "Quantity clarification required"} · ✓ Allocation arithmetic checked${o.proof?.humanApproved ? " · ✓ Human-approved ledger commit" : " · ✓ No ledger changes before approval"}</div><div class="section-label spaced">BUSINESS RULES</div>${o.reasons.map((r) => `<div class="rule ${r.severity === "block" ? "block" : ""}"><b>${escape(r.rule.replaceAll("_", " "))}</b>${escape(r.detail)}</div>`).join("")}${o.messages.map((m) => `<div class="message-box"><div class="message-header"><span>${m.kind === "confirmation" ? "CONFIRMATION" : "CUSTOMER REPLY"} · ${m.language === "hi" ? "हिंदी" : "ENGLISH"}</span><span>${m.guard.passed ? "✓ GUARDED" : "WITHHELD"}</span></div><p lang="${m.language}">${m.text ? escape(m.text) : "The guard withheld this message. No customer reply was sent."}</p><div class="message-foot">${m.guard.passed ? "Simulated outbox · not sent to WhatsApp" : "Delivery blocked"} · ${escape(m.guard.model)}</div></div>`).join("")}`;
  } else if (activeTab === "source")
    body = `<div class="section-label">${escape(o.format.toUpperCase())} INPUT${o.filename ? " · " + escape(o.filename) : ""}</div><div class="source-text" lang="${o.language}">${escape(o.sourceText)}</div><div class="rule"><b>DELIVERY DATE</b>${escape(o.deliveryDate || "Not specified — no date assumed.")}</div><div class="rule"><b>CUSTOMER HISTORY</b>${escape(o.customerSnapshot.history)}</div>${o.notes ? `<div class="rule"><b>EXTRACTED NOTES</b>${escape(o.notes)}</div>` : ""}`;
  else if (activeTab === "trace")
    body = `<div class="section-label">LIVE SUPERLINKED INFERENCE</div>${o.trace.map((t) => `<div class="trace-item"><div><strong>${escape(t.task)}</strong><code>${escape(t.model)}</code></div><span class="trace-time">${(t.ms / 1000).toFixed(2)}s · ${t.ok ? "OK" : "Failed"}</span></div>`).join("")}<div class="rule">Recorded inference time: ${(o.elapsedMs / 1000).toFixed(2)}s. Timings include network and cold starts.</div><div class="section-label spaced">PERSISTENT AUDIT LOG</div>${audit.map((a) => `<div class="trace-item"><div><strong>${escape(a.action)}</strong><code>${escape(new Date(a.at).toLocaleString())}</code></div></div>`).join("")}<div class="rule"><b>GUARD RESULTS</b>${o.messages.map((m) => escape(m.guard.raw)).join("<br>")}</div>`;
  else
    body = `<div class="download-row"><button class="button secondary" data-action="download">Download JSON</button><button class="button secondary" data-action="copy">Copy JSON</button></div><pre class="json">${escape(JSON.stringify(o, null, 2))}</pre>`;
  let actions = "";
  if (o.status === "awaiting_approval")
    actions = `<p>Nothing has been placed. Approving reserves the available stock and adds ${money(o.totalPaise)} to this customer’s demo balance.</p><div class="action-buttons"><button class="button secondary" data-action="revise">Revise</button><button class="button danger" data-action="reject">Reject</button><button class="button primary" data-action="approve">Review & approve</button></div>`;
  else if (["needs_clarification", "held", "guard_blocked"].includes(o.status))
    actions = `<p>${o.status === "needs_clarification" ? "Continue with the customer’s clarification. The agent will re-check the complete order." : "You can revise this draft. Credit and stock rules still apply."}</p><form class="clarify-form" id="clarify-form"><label for="clarification">Customer clarification or revised order</label><textarea id="clarification" rows="2" placeholder="e.g. Parle-G 100g, 5 packets"></textarea><button class="button secondary full" type="submit">Re-check with clarification</button></form>`;
  else
    actions = `<p>${o.status === "approved" ? `Recorded as ${escape(o.transactionId)}. Inventory and customer credit are updated. Customer delivery is simulated.` : o.status === "superseded" ? "Replaced by a newer revision. This draft cannot be approved." : "Rejected by a person. Inventory and credit were not changed."}</p><button class="button secondary full" data-action="download">Download order JSON</button>`;
  $("#order-result").innerHTML =
    `<div class="result-top"><div class="result-topline"><span class="order-id">ORDER ${escape(o.id.slice(0, 8).toUpperCase())}</span><span class="status ${o.status}">${escape(statusText[o.status])}</span></div><div class="result-title"><div><h2>${escape(o.customerName)}</h2><p>${o.language === "hi" ? "Hindi / Hinglish" : "English"} · ${escape(o.format.toUpperCase())} input${o.deliveryDate ? " · " + escape(o.deliveryDate) : ""}</p></div><span class="shield">${o.status === "approved" ? "✓" : "✧"}</span></div></div><div class="result-tabs" role="tablist" aria-label="Order details">${tabs.map(([id, label]) => `<button role="tab" aria-selected="${activeTab === id}" class="${activeTab === id ? "active" : ""}" data-result-tab="${id}">${label}</button>`).join("")}</div><div class="result-body">${body}</div><div class="action-area">${actions}</div>`;
  $("#clarify-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#clarification").value.trim();
    if (!v) {
      toast("Enter a clarification first.");
      return;
    }
    parentId = o.id;
    $("#customer").value = o.customerId;
    customerNote();
    file = null;
    changeFormat("text");
    $("#order-text").value = v;
    $("#revision-note").textContent =
      "Revising order " +
      o.id.slice(0, 8) +
      ". The original source and this clarification will be reviewed together.";
    $("#revision-note").hidden = false;
    submitOrder();
  });
}
async function perform(action) {
  if (!current || busy) return;
  if (action === "download") {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(current, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "vyapaar-order-" + current.id.slice(0, 8) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
    return;
  }
  if (action === "copy") {
    try {
      await navigator.clipboard.writeText(JSON.stringify(current, null, 2));
      toast("Order JSON copied.");
    } catch {
      toast("Use Download JSON to save the record.");
    }
    return;
  }
  if (action === "revise") {
    parentId = current.id;
    $("#customer").value = current.customerId;
    customerNote();
    file = null;
    changeFormat("text");
    $("#order-text").value = "";
    $("#revision-note").textContent =
      "Revising order " +
      current.id.slice(0, 8) +
      ". Enter the customer’s correction. The earlier draft will be superseded.";
    $("#revision-note").hidden = false;
    $("#order-text").focus();
    return;
  }
  if (action === "approve") {
    $("#approval-summary").textContent =
      current.customerName +
      " · " +
      money(current.totalPaise) +
      (current.partial ? " · partial fulfilment" : "");
    $("#approval-dialog").showModal();
    return;
  }
  if (
    action === "reject" &&
    !confirm("Reject this draft? Stock and credit will stay unchanged.")
  )
    return;
  await commit(action);
}
async function commit(action) {
  setBusy(true);
  const pendingButton = $("[data-action=approve]");
  if (pendingButton && action === "approve")
    pendingButton.textContent = "Guarding confirmation…";
  try {
    const d = await api("orders/" + current.id + "/" + action, {
      confirm: true,
    });
    current = d.order;
    state = d.state;
    audit = d.audit;
    orders = orders.map((o) => (o.id === current.id ? current : o));
    renderStats();
    renderResult();
    customerNote();
    toast(
      action === "approve"
        ? "Order recorded. Stock and credit updated."
        : "Draft rejected.",
    );
  } catch (e) {
    toast(e.message);
    renderResult();
  } finally {
    setBusy(false);
  }
}
function newOrder() {
  if (busy) return;
  current = null;
  parentId = null;
  file = null;
  $("#order-file").value = "";
  $("#order-text").value = "";
  $("#file-preview").innerHTML = "";
  $("#revision-note").hidden = true;
  $("#order-result").hidden = true;
  $("#empty-result").hidden = false;
  changeFormat("text");
  changeView("desk");
  $$(".demo-case").forEach((b) => b.classList.remove("selected"));
  $("#order-text").focus();
}
function renderCatalogue() {
  $("#catalogue-content").innerHTML =
    `<section class="card table-card"><h2>Product catalogue</h2><table class="data-table"><thead><tr><th>Product / SKU</th><th>Unit price</th><th>Available</th><th>Known references</th></tr></thead><tbody>${state.catalogue.map((p) => `<tr><td>${escape(p.name)}<small>${escape(p.sku)}</small></td><td>${money(p.pricePaise)}</td><td>${p.stock} ${p.unit}${p.stock === 1 ? "" : "s"}</td><td>${escape(p.aliases.slice(0, 2).join(" · "))}</td></tr>`).join("")}</tbody></table></section><section class="card table-card"><h2>Customer credit & history</h2><table class="data-table"><thead><tr><th>Customer</th><th>Credit limit</th><th>Outstanding</th><th>Overdue</th><th>History</th></tr></thead><tbody>${state.customers.map((c) => `<tr><td>${escape(c.name)}<small>${escape(c.city)} · ${c.id}</small></td><td>${money(c.creditLimitPaise)}</td><td>${money(c.outstandingPaise)}</td><td>${c.overdueDays} days</td><td>${escape(c.history)}</td></tr>`).join("")}</tbody></table></section><div class="callout">Policy: hold orders when an invoice is over 14 days overdue or the credit limit would be exceeded. Partial stock requires approval. Unknown pack sizes or units require clarification. Prices include tax in this synthetic catalogue.</div>`;
}
function renderProof() {
  const coverage = demos
    .map((d) => {
      const matching = orders.filter(
        (o) =>
          o.customerId === d.customerId &&
          o.format === d.format &&
          o.language === d.language,
      );
      const done = matching.some(
        (o) =>
          (o.status === d.expected ||
            (d.expected === "awaiting_approval" && o.status === "approved")) &&
          (d.id !== "messy" || o.sourceText.includes("12 वाला")) &&
          (d.id !== "clean" || o.sourceText.includes("3 boxes")),
      );
      return `<div class="coverage-row"><span>${escape(d.title)}<small class="muted"> · ${d.format} / ${d.language}</small></span><span class="tag">${done ? "Observed" : "Ready to run"}</span></div>`;
    })
    .join("");
  $("#proof-content").innerHTML =
    `<div class="proof-grid"><section class="card proof-card"><h2>The workflow</h2><p><b>Workflow:</b> A distributor’s staff manually retypes mixed-language messages and purchase orders into a stock ledger.</p><p><b>Input:</b> Hindi, Hinglish or English text; order photos; PDF purchase orders.</p><p><b>Action:</b> Extract typed fields, resolve SKUs, check stock and credit, create a guarded reply and a draft transaction.</p><p><b>Proof:</b> Original source, match candidates, business-rule explanations, real SIE traces, JSON and persistent approval audit.</p></section><section class="card proof-card"><h2>Five required demo cases</h2>${coverage}<p>Choose a case on the order desk and press Review order. Demo buttons load real source files; they do not return prewritten model results.</p></section><section class="card proof-card"><h2>What SIE does</h2><ol><li><b>GLM-OCR / Docling</b> reads uploaded images and PDFs.</li><li><b>Qwen3.5-4B</b> extracts a schema-constrained order record.</li><li><b>BGE-M3</b> matches multilingual product references to the catalogue.</li><li><b>Qwen3Guard-Gen-4B</b> checks every customer-facing message. Uncertain or unsafe output is withheld.</li></ol><p>Every inference is live. There is no silent mock-model fallback.</p></section><section class="card proof-card"><h2>Approval is a real boundary</h2><p>A draft cannot change stock or credit. Approval re-checks the rules, runs the message guard, then atomically commits the transaction. Stale or repeated approvals are blocked.</p><p>WhatsApp and ERP delivery are simulated. No message is sent to a real customer and no real payment is made.</p><p>All records and business identities in this workspace are synthetic.</p></section></div>`;
}
$$("[data-view]").forEach((b) =>
  b.addEventListener("click", () => changeView(b.dataset.view)),
);
$$("[data-format]").forEach((b) =>
  b.addEventListener("click", () => {
    file = null;
    $("#file-preview").innerHTML = "";
    $("#order-file").value = "";
    changeFormat(b.dataset.format);
  }),
);
$("#order-form").addEventListener("submit", submitOrder);
$("#new-order").addEventListener("click", newOrder);
$("#customer").addEventListener("change", customerNote);
$("#order-text").addEventListener(
  "input",
  () =>
    ($("#char-count").textContent =
      $("#order-text").value.length + " characters"),
);
$("#order-file").addEventListener("change", async (e) => {
  if (e.target.files[0])
    try {
      await setFile(e.target.files[0]);
    } catch (err) {
      toast(err.message);
    }
});
$("#approval-dialog").addEventListener("close", () => {
  if ($("#approval-dialog").returnValue === "approve") commit("approve");
});
document.addEventListener("click", async (e) => {
  const demo = e.target.closest("[data-demo]");
  if (demo) loadDemo(demo.dataset.demo);
  const tab = e.target.closest("[data-result-tab]");
  if (tab) {
    activeTab = tab.dataset.resultTab;
    renderResult();
  }
  const action = e.target.closest("[data-action]");
  if (action) perform(action.dataset.action);
  const history = e.target.closest("[data-order]");
  if (history && !busy) {
    try {
      const d = await api("orders/" + history.dataset.order);
      current = d.order;
      audit = d.audit;
      activeTab = "decision";
      renderResult();
      changeView("desk");
    } catch (err) {
      toast(err.message);
    }
  }
});
(async () => {
  try {
    const d = await api("bootstrap");
    state = d.state;
    orders = d.orders;
    demos = d.demos;
    $("#connection").textContent = d.sieConfigured
      ? "SIE connected"
      : "SIE key missing";
    $("#customer").innerHTML = state.customers
      .map((c) => `<option value="${c.id}">${escape(c.name)}</option>`)
      .join("");
    customerNote();
    renderDemos();
    renderStats();
  } catch (e) {
    $("#connection").textContent = "Connection unavailable";
    toast(e.message);
    $("#analyze-button").disabled = true;
  }
})();
