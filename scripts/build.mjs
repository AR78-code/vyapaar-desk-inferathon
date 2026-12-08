import { readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
const files = [
  "src/data.js",
  "src/grounding.js",
  "src/sie.js",
  "src/store.js",
  "src/agent.js",
  "src/assets.js",
  "worker/index.js",
];
const fixtures = {};
for (const name of await readdir("fixtures")) {
  if (!/\.(png|pdf)$/.test(name)) continue;
  fixtures[name] = {
    mime: name.endsWith(".pdf") ? "application/pdf" : "image/png",
    data: (await readFile("fixtures/" + name)).toString("base64"),
  };
}
const assets = {
  HTML: await readFile("public/index.html", "utf8"),
  CSS: await readFile("public/style.css", "utf8"),
  CLIENT: await readFile("public/app.js", "utf8"),
  FIXTURES: fixtures,
};
await writeFile(
  "src/assets.js",
  Object.entries(assets)
    .map(([k, v]) => "export const " + k + " = " + JSON.stringify(v) + ";")
    .join("\n") + "\n",
);
const sources = await Promise.all(files.map((f) => readFile(f, "utf8")));
const bundled = sources
  .map((s) =>
    s
      .replace(/^import\s+[^;]+?\s+from\s+['"][^'"]+['"];?\s*\n/gm, "")
      .replace(/^export (?!default)/gm, ""),
  )
  .join("\n");
await rm("dist", { recursive: true, force: true });
await mkdir("dist/server", { recursive: true });
await mkdir("dist/.openai", { recursive: true });
await writeFile("dist/server/index.js", bundled);
await writeFile(
  "dist/.openai/hosting.json",
  await readFile(".openai/hosting.json"),
);
console.log(
  "Built dependency-free Worker:",
  Buffer.byteLength(bundled),
  "bytes",
);
