import { loadLocalEnv } from "./env.mjs";
import http from "node:http";
import { localDB } from "./local-db.mjs";
import { mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
loadLocalEnv();
if (!process.env.SIE_API_KEY) {
  console.error(
    "Missing SIE_API_KEY. Copy .env.example to .env and set your own key, then run: node scripts/dev.mjs",
  );
  process.exit(1);
}
const build = spawnSync(process.execPath, ["scripts/build.mjs"], {
  stdio: "inherit",
});
if (build.status !== 0) process.exit(build.status || 1);
const worker = (await import("../dist/server/index.js")).default;
mkdirSync(".data", { recursive: true });
const db = localDB(".data/orders.sqlite");
const port = Number(process.env.PORT || 8787);
const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 7_100_000) {
        res.writeHead(413);
        res.end("Upload too large");
        return;
      }
      chunks.push(chunk);
    }
    const forwarded =
      process.env.CODESPACES === "true" &&
      process.env.CODESPACE_NAME &&
      process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
    const origin = forwarded
      ? "https://" +
        process.env.CODESPACE_NAME +
        "-" +
        port +
        "." +
        process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
      : "http://" + (req.headers.host || "localhost:" + port);
    const request = new Request(origin + req.url, {
      method: req.method,
      headers: req.headers,
      ...(!["GET", "HEAD"].includes(req.method)
        ? { body: Buffer.concat(chunks) }
        : {}),
    });
    const response = await worker.fetch(request, { ...process.env, DB: db });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error("Request error:", e.message);
    res.writeHead(500);
    res.end("Server error");
  }
});
server.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log(`Vyapaar Desk: http://localhost:${port}`),
);
