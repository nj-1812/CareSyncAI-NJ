import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as triage from "../api/triage/analyze";
import * as handover from "../api/handover/generate";
import * as assess from "../api/ai/assess";
import * as summary from "../api/ai/shift-summary";
import * as notes from "../api/patients/[id]/notes";
import * as health from "../api/health";

const post = (url: string, body: unknown) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body)
  });

const patient = {
  id: "PT-004",
  name: "David Miller",
  age: 65,
  ward: "ICU-A",
  admissionReason: "Influenza with cardiogenic shock.",
  trend: "deteriorating",
  vitals: { spo2: 88, heartRate: 126, systolic: 76, diastolic: 48, temperature: 38.9, respiratoryRate: 27 }
};

const SECRET_ENV = ["ANTHROPIC_API_KEY", "AI_API_KEY", "KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
let saved: Record<string, string | undefined> = {};

beforeEach(() => {
  saved = Object.fromEntries(SECRET_ENV.map(k => [k, process.env[k]]));
  SECRET_ENV.forEach(k => delete process.env[k]);
});
afterEach(() => {
  SECRET_ENV.forEach(k => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])));
  vi.unstubAllGlobals();
});

describe("POST /api/triage/analyze", () => {
  it("returns a triage result", async () => {
    const res = await triage.POST(post("/api/triage/analyze", { symptoms: ["chest pain", "sweating"], age: 60, existing_conditions: [] }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.risk_level).toBe("CRITICAL");
  });
  it("rejects empty symptoms and bad JSON with 400", async () => {
    expect((await triage.POST(post("/api/triage/analyze", { symptoms: [], age: 60 }))).status).toBe(400);
    expect((await triage.POST(post("/api/triage/analyze", "{not json"))).status).toBe(400);
  });
});

describe("POST /api/handover/generate", () => {
  it("uses the rules engine without an AI key", async () => {
    const res = await handover.POST(post("/api/handover/generate", { patient }));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.source).toBe("rules");
    expect(data.bullets).toHaveLength(3);
    expect(data.bullets[0]).toContain("Critical risk");
  });
  it("validates the patient", async () => {
    const res = await handover.POST(post("/api/handover/generate", { patient: { id: "x" } }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/ai/assess", () => {
  it("falls back to rules without ANTHROPIC_API_KEY", async () => {
    const data = await (await assess.POST(post("/api/ai/assess", { patient }))).json();
    expect(data.source).toBe("rules");
    expect(data.risk).toBe("Critical");
  });
  it("uses the model reply when configured", async () => {
    process.env.ANTHROPIC_API_KEY = "test-key";
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          content: [{ type: "text", text: '```json\n{"risk":"High","assessment":"Model says so.","interventions":["a","b","c","d"]}\n```' }]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const data = await (await assess.POST(post("/api/ai/assess", { patient }))).json();
    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("test-key");
    expect(data).toMatchObject({ source: "anthropic", risk: "High", assessment: "Model says so." });
    expect(data.interventions).toHaveLength(3);
  });
  it("falls back when the model call fails", async () => {
    process.env.ANTHROPIC_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    const data = await (await assess.POST(post("/api/ai/assess", { patient }))).json();
    expect(data.source).toBe("rules");
  });
});

describe("POST /api/ai/shift-summary", () => {
  it("returns markdown ordered by acuity", async () => {
    const stable = { ...patient, id: "PT-001", name: "Stable Person", trend: "stable", vitals: { spo2: 98, heartRate: 72, systolic: 120, diastolic: 78, temperature: 36.8, respiratoryRate: 16 } };
    const data = await (await summary.POST(post("/api/ai/shift-summary", { patients: [stable, patient], timeZone: "Asia/Kolkata" }))).json();
    expect(data.source).toBe("rules");
    expect(data.content).toContain("[PRIORITY 1] David Miller");
    expect(data.content).toMatch(/GMT\+5:30|IST/);
  });
  it("rejects an empty ward", async () => {
    expect((await summary.POST(post("/api/ai/shift-summary", { patients: [] }))).status).toBe(400);
  });
});

describe("/api/patients/:id/notes", () => {
  it("answers 503 when no store is configured", async () => {
    const res = await notes.GET(new Request("http://localhost/api/patients/PT-001/notes"));
    expect(res.status).toBe(503);
  });
  it("rejects bad ids and empty notes", async () => {
    expect((await notes.GET(new Request("http://localhost/api/patients/..%2Fetc/notes"))).status).toBe(400);
    process.env.KV_REST_API_URL = "https://kv.example";
    process.env.KV_REST_API_TOKEN = "t";
    expect((await notes.POST(post("/api/patients/PT-001/notes", { note_text: "   " }))).status).toBe(400);
  });
  it("stores and lists notes through the REST store", async () => {
    process.env.KV_REST_API_URL = "https://kv.example";
    process.env.KV_REST_API_TOKEN = "t";
    const list: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const cmd = JSON.parse(String(init.body)) as (string | number)[];
        if (cmd[0] === "LPUSH") list.unshift(String(cmd[2]));
        const result = cmd[0] === "LRANGE" ? list : cmd[0] === "LPUSH" ? list.length : "OK";
        return new Response(JSON.stringify({ result }), { status: 200 });
      })
    );
    const created = await notes.POST(post("/api/patients/PT-001/notes", { note_text: "Resp shallow", author: "Nurse A" }));
    expect(created.status).toBe(201);
    const listed = await (await notes.GET(new Request("http://localhost/api/patients/PT-001/notes"))).json();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ patient_id: "PT-001", note_text: "Resp shallow", author: "Nurse A" });
  });
});

describe("GET /api/health", () => {
  it("reports configured services", async () => {
    const data = await health.GET().json();
    expect(data.services).toMatchObject({ triage: true, anthropic: false, notesStore: false });
  });
});
