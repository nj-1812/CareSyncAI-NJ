// Small helpers shared by the serverless API routes in /api.
// Files and folders that start with "_" are not exposed as routes by Vercel.

export function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

export function error(status: number, code: string, message: string): Response {
  return json({ error: code, message }, status);
}

const MAX_BODY_BYTES = 64 * 1024;

/** Parses a JSON body with a size limit. Returns null when the body is missing or invalid. */
export async function readJson<T = unknown>(request: Request): Promise<T | null> {
  const length = Number(request.headers.get("content-length") || "0");
  if (length > MAX_BODY_BYTES) return null;
  try {
    const text = await request.text();
    if (!text || text.length > MAX_BODY_BYTES) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function env(name: string): string | undefined {
  const value = typeof process !== "undefined" ? process.env[name] : undefined;
  if (!value || value.startsWith("MY_")) return undefined; // ignore .env.example placeholders
  return value;
}

/** Calls the Anthropic Messages API when ANTHROPIC_API_KEY is configured. Returns null otherwise. */
export async function callAnthropic(prompt: string, maxTokens = 1200): Promise<string | null> {
  const key = env("ANTHROPIC_API_KEY");
  if (!key) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: env("ANTHROPIC_MODEL") || "claude-sonnet-5-5",
        max_tokens: maxTokens,
        messages: [{ role: "user", content: prompt }]
      })
    });
    if (!res.ok) {
      console.error(`[api] Anthropic returned HTTP ${res.status}`);
      return null;
    }
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = data.content?.find(c => c.type === "text")?.text;
    return text && text.trim() ? text : null;
  } catch (e) {
    console.error("[api] Anthropic request failed", e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Extracts the first JSON object/array from a model reply (handles ```json fences). */
export function parseModelJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.search(/[[{]/);
  if (start < 0) return null;
  try {
    return JSON.parse(candidate.slice(start)) as T;
  } catch {
    return null;
  }
}
