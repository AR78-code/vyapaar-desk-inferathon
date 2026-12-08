export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function parseJSON(text) {
  const cleaned = String(text || "")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/^```(?:json)?\s*|\s*```$/g, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new AppError(
      "The model returned an unreadable record. Nothing was approved. Please retry or clarify the order.",
      502,
    );
  }
}
export class SIE {
  constructor(env, trace = []) {
    this.env = env;
    this.trace = trace;
    this.base = env.SIE_BASE_URL || "https://api.superlinked.com";
  }
  async call(path, body, task) {
    if (!this.env.SIE_API_KEY)
      throw new AppError(
        "SIE_API_KEY is missing. Configure it on the server.",
        503,
      );
    const start = Date.now();
    let response;
    // Encode/extract are safe to retry after capacity/rate-limit responses. Generation is never auto-replayed.
    const maxAttempts = path.includes("/chat/") ? 1 : 3;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        response = await fetch(this.base + path, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + this.env.SIE_API_KEY,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(90000),
        });
      } catch {
        this.trace.push({
          task,
          model: body.model || path.split("/").slice(3).join("/"),
          ms: Date.now() - start,
          ok: false,
        });
        throw new AppError(
          "SIE did not respond in time. No order was committed. Please retry.",
          503,
        );
      }
      if (![429, 503].includes(response.status) || attempt === maxAttempts - 1)
        break;
      const delay = Math.min(
        10,
        Math.max(1, Number(response.headers.get("Retry-After")) || 3),
      );
      await new Promise((r) => setTimeout(r, delay * 1000));
    }
    const model = body.model || path.split("/").slice(3).join("/");
    if (!response.ok) {
      this.trace.push({
        task,
        model,
        ms: Date.now() - start,
        ok: false,
        http: response.status,
      });
      throw new AppError(
        `SIE ${task} is temporarily unavailable (HTTP ${response.status}). Nothing has been committed. Try again shortly.`,
        503,
      );
    }
    const data = await response.json();
    if (data.items?.some((x) => x.error))
      throw new AppError(
        `SIE could not complete ${task}. Please use a clearer input or retry.`,
        502,
      );
    this.trace.push({
      task,
      model,
      ms: Date.now() - start,
      ok: true,
      usage: data.usage || null,
    });
    return data;
  }
  async chat(
    messages,
    { task = "extraction", schema, maxTokens = 1800, model } = {},
  ) {
    const body = {
      model: model || this.env.SIE_CHAT_MODEL || "Qwen/Qwen3.5-4B",
      messages,
      temperature: 0,
      max_completion_tokens: maxTokens,
      chat_template_kwargs: { enable_thinking: false },
    };
    if (schema)
      body.response_format = {
        type: "json_schema",
        json_schema: { name: task.replace(/\W/g, "_"), strict: true, schema },
      };
    const data = await this.call("/v1/chat/completions", body, task);
    const choice = data.choices?.[0];
    if (!choice?.message?.content || choice.finish_reason === "length")
      throw new AppError(
        `SIE ${task} returned an incomplete answer. Please retry with a shorter order.`,
        502,
      );
    return choice.message.content;
  }
  async embed(texts) {
    const r = await this.call(
      "/v1/encode/" + (this.env.SIE_EMBED_MODEL || "BAAI/bge-m3"),
      {
        items: texts.map((text) => ({ text })),
        params: { output_types: ["dense"] },
      },
      "catalogue matching",
    );
    const vectors = r.items?.map((x) => x.dense?.values);
    if (
      vectors?.length !== texts.length ||
      vectors.some(
        (v) =>
          !Array.isArray(v) || !v.length || v.some((x) => !Number.isFinite(x)),
      )
    )
      throw new AppError("SIE returned invalid matching vectors.", 502);
    return vectors;
  }
  async ocr(file) {
    const model = this.env.SIE_OCR_MODEL || "zai-org/GLM-OCR";
    const r = await this.call(
      "/v1/extract/" + model,
      {
        items: [
          {
            images: [
              {
                data: file.data,
                format:
                  file.mime === "image/jpeg" ? "jpeg" : file.mime.split("/")[1],
              },
            ],
          },
        ],
        params: { labels: [] },
      },
      "read image",
    );
    const text =
      r.items?.[0]?.entities?.map((x) => x.text).join("\n") ||
      r.items?.[0]?.data?.markdown;
    if (!text?.trim())
      throw new AppError(
        "No readable text was found in the image. Upload a clearer order.",
        422,
      );
    return text;
  }
  async pdf(file) {
    const r = await this.call(
      "/v1/extract/" + (this.env.SIE_PDF_MODEL || "docling"),
      {
        items: [{ document: { data: file.data, format: "pdf" } }],
        params: { labels: [] },
      },
      "read PDF",
    );
    const item = r.items?.[0];
    const text =
      item?.entities?.map((x) => x.text).join("\n") ||
      item?.data?.markdown ||
      item?.data?.text;
    if (!text?.trim())
      throw new AppError(
        "No readable text was found in the PDF. Try an image of the order instead.",
        422,
      );
    return text;
  }
  async guard(message) {
    const model = this.env.SIE_GUARD_MODEL || "Qwen/Qwen3Guard-Gen-4B";
    const raw = await this.chat(
      [
        {
          role: "user",
          content:
            "A customer has asked a wholesale grocery distributor to prepare an order.",
        },
        { role: "assistant", content: message },
      ],
      { task: "outgoing message guard", model, maxTokens: 128 },
    );
    const label =
      raw.match(/Safety:\s*(Safe|Unsafe|Controversial)\b/i)?.[1] || "Unknown";
    return { passed: label.toLowerCase() === "safe", label, model, raw };
  }
}
export function cosine(a, b) {
  if (a.length !== b.length) return 0;
  let d = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    d += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return aa && bb ? d / Math.sqrt(aa * bb) : 0;
}
