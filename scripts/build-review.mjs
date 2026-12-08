import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { DEMOS } from "../src/data.js";
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
const cases = {};
for (const d of DEMOS)
  cases[d.id] = await read("docs/evidence/" + d.id + ".json");
const summary = await read("docs/evidence/latest-run.json");
const extended = await read("docs/evidence/extended-summary.json");
const extendedResults = [];
for (const c of await read("fixtures/evaluation-cases.json")) {
  try {
    extendedResults.push(
      await read("docs/evidence/extended/" + c.id + ".json"),
    );
  } catch {}
}
const data = {
  demos: DEMOS,
  cases,
  summary,
  extended,
  extendedResults,
  testCount: (await read("docs/evidence/test-results.json")).passed,
  transaction: await read("docs/evidence/transaction.json"),
  revision: await read("docs/evidence/revision.json"),
};
await rm("site", { recursive: true, force: true });
await mkdir("site", { recursive: true });
await cp("review", "site", { recursive: true });
await cp("fixtures", "site/fixtures", { recursive: true });
await cp("docs/evidence", "site/evidence", { recursive: true });
const originalHTML = await readFile("review/index.html", "utf8");
const css = await readFile("review/style.css", "utf8");
const client = await readFile("review/app.js", "utf8");
const html = originalHTML
  .replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*>/g,
    () => "<style>" + css + "</style>",
  )
  .replace('<script src="app.js" defer></script>', "")
  .replace("</body>", () => "<script>" + client + "</script></body>");
const embedded = JSON.stringify(data).replaceAll("<", "\\u003c");
await writeFile(
  "site/index.html",
  html.replace(
    "</head>",
    () => '<script type="application/json" id="evidence-data">' +
      embedded +
      "</script></head>",
  ),
);
await writeFile("site/data.json", JSON.stringify(data));
await cp("LICENSE", "site/LICENSE");
await writeFile(
  "site/START-HERE.txt",
  "Open index.html directly in a browser. No server or API key is needed. This viewer shows recorded live SIE results, not fresh inference. All data is synthetic. Source: https://github.com/AR78-code/vyapaar-desk-inferathon\n",
);
console.log(
  "Built offline review bundle. Open site/index.html directly; no server, API key or live inference is needed.",
);
