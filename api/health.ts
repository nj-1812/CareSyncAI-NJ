import { env, json } from "./_lib/http.js";

/** Reports which optional server capabilities are configured on this deployment. */
export function GET(): Response {
  return json({
    ok: true,
    services: {
      triage: true,
      handover: true,
      anthropic: Boolean(env("ANTHROPIC_API_KEY")),
      gemini: Boolean(env("AI_API_KEY")),
      notesStore: Boolean(
        (env("KV_REST_API_URL") && env("KV_REST_API_TOKEN")) ||
          (env("UPSTASH_REDIS_REST_URL") && env("UPSTASH_REDIS_REST_TOKEN"))
      )
    },
    time: new Date().toISOString()
  });
}
