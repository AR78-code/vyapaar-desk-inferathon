import { DEMOS } from "../src/data.js";
import { SIE, AppError } from "../src/sie.js";
import { Store } from "../src/store.js";
import { analyze, approve } from "../src/agent.js";
import { HTML, CSS, CLIENT, FIXTURES } from "../src/assets.js";
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
function asset(body, type) {
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com",
      "Referrer-Policy": "same-origin",
    },
  });
}
function validateFile(f) {
  if (
    !f ||
    !["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(
      f.mime,
    ) ||
    typeof f.data !== "string" ||
    f.data.length > 7_000_000 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(f.data)
  )
    throw new AppError("Upload a PNG, JPG, WebP or PDF under 5 MB.");
  let bytes;
  try {
    bytes = atob(f.data.slice(0, 80));
  } catch {
    throw new AppError("The upload is not valid base64.");
  }
  const valid =
    f.mime === "application/pdf"
      ? bytes.startsWith("%PDF-")
      : f.mime === "image/png"
        ? bytes.startsWith("\x89PNG\r\n\x1a\n")
        : f.mime === "image/jpeg"
          ? bytes.startsWith("\xff\xd8\xff")
          : bytes.startsWith("RIFF") && bytes.slice(8, 12) === "WEBP";
  if (!valid) throw new AppError("The file content does not match its type.");
  f.name = String(f.name || "order").slice(0, 120);
  return f;
}
const inFlight = new Set();
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (request.method === "GET" && path === "/")
        return asset(HTML, "text/html; charset=utf-8");
      if (request.method === "GET" && path === "/style.css")
        return asset(CSS, "text/css; charset=utf-8");
      if (request.method === "GET" && path === "/app.js")
        return asset(CLIENT, "text/javascript; charset=utf-8");
      if (request.method === "GET" && path.startsWith("/fixtures/")) {
        const f = FIXTURES[path.split("/").at(-1)];
        if (!f) throw new AppError("File not found.", 404);
        return asset(
          Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)),
          f.mime,
        );
      }
      if (!path.startsWith("/api/")) return json({ error: "Not found" }, 404);
      if (request.method !== "GET") {
        const origin = request.headers.get("Origin");
        if (origin && origin !== url.origin)
          throw new AppError("Cross-origin requests are not allowed.", 403);
        if (
          !request.headers.get("Content-Type")?.startsWith("application/json")
        )
          throw new AppError("JSON is required.", 415);
        if (Number(request.headers.get("Content-Length")) > 7_100_000)
          throw new AppError("Upload is too large.", 413);
      }
      const store = new Store(env.DB);
      if (request.method === "GET" && path === "/api/bootstrap")
        return json({
          state: await store.state(),
          orders: await store.list(),
          demos: DEMOS,
          sieConfigured: !!env.SIE_API_KEY,
          mode: "Synthetic business · live SIE · simulated outbox",
        });
      if (request.method === "GET" && /^\/api\/orders\/[^/]+$/.test(path)) {
        const id = path.split("/").at(-1);
        return json({
          order: await store.get(id),
          audit: await store.audit(id),
        });
      }
      if (request.method === "POST" && path === "/api/analyze") {
        const raw = await request.text();
        if (raw.length > 7_100_000)
          throw new AppError("Upload is too large.", 413);
        let input;
        try {
          input = JSON.parse(raw);
        } catch {
          throw new AppError("Invalid JSON.");
        }
        if (
          typeof input.customerId !== "string" ||
          (input.text !== undefined && typeof input.text !== "string")
        )
          throw new AppError("Invalid order input.");
        if (input.file) validateFile(input.file);
        const key = request.headers.get("oai-authenticated-user-id") || "local";
        if (inFlight.has(key))
          throw new AppError(
            "An order is already being analyzed. Please wait.",
            429,
          );
        inFlight.add(key);
        try {
          if (input.parentId) {
            const previous = await store.get(input.parentId);
            if (
              previous.customerId !== input.customerId ||
              ![
                "needs_clarification",
                "awaiting_approval",
                "held",
                "guard_blocked",
              ].includes(previous.status)
            )
              throw new AppError("This order cannot be revised.", 409);
            input.context = previous.sourceText;
          } else delete input.context;
          const order = await analyze(input, await store.state(), new SIE(env));
          await store.save(order);
          return json({ order, audit: await store.audit(order.id) }, 201);
        } finally {
          inFlight.delete(key);
        }
      }
      const action = path.match(/^\/api\/orders\/([^/]+)\/(approve|reject)$/);
      if (request.method === "POST" && action) {
        const order = await store.get(action[1]);
        if (action[2] === "reject")
          return json({
            order: await store.reject(order),
            state: await store.state(),
            audit: await store.audit(order.id),
          });
        const body = await request.json();
        if (body.confirm !== true)
          throw new AppError("Explicit human confirmation is required.", 400);
        const state = await store.state();
        const result = await approve(order, state, new SIE(env));
        await store.finalize(result.order, result.nextState, state.version);
        return json({
          order: result.order,
          state: await store.state(),
          audit: await store.audit(order.id),
        });
      }
      return json({ error: "Not found" }, 404);
    } catch (e) {
      return json(
        {
          error:
            e instanceof AppError
              ? e.message
              : "The request could not be completed. Nothing has been approved.",
          ...(e instanceof AppError ? {} : { code: "INTERNAL_ERROR" }),
        },
        e.status || 500,
      );
    }
  },
};
