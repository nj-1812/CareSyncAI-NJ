import { env, error, json, readJson } from "../../_lib/http.js";

/**
 * Shared bedside notes.
 *
 * Notes are stored in a Redis-compatible REST store (Upstash / Vercel KV). Configure either
 * KV_REST_API_URL + KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
 * Without a store the endpoint answers 503 and the app keeps notes in the browser instead.
 */

interface StoredNote {
  id: string;
  patient_id: string;
  note_text: string;
  author: string;
  timestamp: string;
}

const PATIENT_ID = /^[A-Z]{2}-\d{3}$/;
const MAX_NOTES = 200;

function store() {
  const url = env("KV_REST_API_URL") || env("UPSTASH_REDIS_REST_URL");
  const token = env("KV_REST_API_TOKEN") || env("UPSTASH_REDIS_REST_TOKEN");
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

async function redis(cmd: (string | number)[]): Promise<unknown> {
  const s = store();
  if (!s) throw new Error("store_not_configured");
  const res = await fetch(s.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${s.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd)
  });
  if (!res.ok) throw new Error(`store_http_${res.status}`);
  const data = (await res.json()) as { result?: unknown; error?: string };
  if (data.error) throw new Error(data.error);
  return data.result;
}

function patientIdFrom(request: Request): string | null {
  const parts = new URL(request.url).pathname.split("/").filter(Boolean);
  // /api/patients/:id/notes
  const id = decodeURIComponent(parts[2] || "");
  return PATIENT_ID.test(id) ? id : null;
}

const notConfigured = () =>
  error(503, "notes_store_not_configured", "No shared notes store is configured on this deployment.");

export async function GET(request: Request): Promise<Response> {
  const id = patientIdFrom(request);
  if (!id) return error(400, "invalid_patient_id", "Patient id must look like PT-001.");
  if (!store()) return notConfigured();
  try {
    const raw = (await redis(["LRANGE", `caresync:notes:${id}`, 0, MAX_NOTES - 1])) as string[] | null;
    const notes: StoredNote[] = [];
    for (const item of raw || []) {
      try {
        notes.push(JSON.parse(item) as StoredNote);
      } catch {
        /* skip corrupt entries */
      }
    }
    return json(notes);
  } catch (e) {
    console.error("[api/notes] read failed", e);
    return error(502, "notes_store_error", "Could not read notes from the store.");
  }
}

export async function POST(request: Request): Promise<Response> {
  const id = patientIdFrom(request);
  if (!id) return error(400, "invalid_patient_id", "Patient id must look like PT-001.");
  const body = await readJson<{ note_text?: unknown; author?: unknown }>(request);
  const text = typeof body?.note_text === "string" ? body.note_text.trim() : "";
  const author = typeof body?.author === "string" && body.author.trim() ? body.author.trim().slice(0, 60) : "Staff";
  if (!text) return error(400, "invalid_request", "note_text is required.");
  if (text.length > 1000) return error(400, "invalid_request", "note_text must be 1000 characters or fewer.");
  if (!store()) return notConfigured();

  const note: StoredNote = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    patient_id: id,
    note_text: text,
    author,
    timestamp: new Date().toISOString()
  };
  try {
    await redis(["LPUSH", `caresync:notes:${id}`, JSON.stringify(note)]);
    await redis(["LTRIM", `caresync:notes:${id}`, 0, MAX_NOTES - 1]);
    return json(note, 201);
  } catch (e) {
    console.error("[api/notes] write failed", e);
    return error(502, "notes_store_error", "Could not save the note.");
  }
}
