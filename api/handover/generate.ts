import { buildPatientHandoverBullets, isHandoverPatient, type HandoverPatient } from "../../src/shared/clinical.js";
import { env, error, json, parseModelJson, readJson } from "../_lib/http.js";

/** Optional Gemini synthesis, enabled when AI_API_KEY is set. */
async function geminiBullets(p: HandoverPatient, drillMode: boolean): Promise<string[] | null> {
  const key = env("AI_API_KEY");
  if (!key) return null;
  const prompt = `You are a senior ICU nursing coordinator. Write exactly three concise, factual shift-handover bullets for this patient.
Only use the data given. Return a JSON array of 3 strings and nothing else.
Patient: ${p.name}, ${p.age}y, ward ${p.ward}. Admission: ${p.admissionReason}. Trend: ${p.trend}.
Emergency drill active: ${drillMode}.
Vitals: SpO2 ${p.vitals.spo2}%, HR ${p.vitals.heartRate} bpm, BP ${p.vitals.systolic}/${p.vitals.diastolic} mmHg, RR ${p.vitals.respiratoryRate}/min, Temp ${p.vitals.temperature}°C.`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env("GEMINI_MODEL") || "gemini-2.5-flash"}:generateContent`,
      {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = text ? parseModelJson<unknown>(text) : null;
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(b => typeof b === "string")) {
      return (parsed as string[]).slice(0, 3);
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: Request): Promise<Response> {
  const body = await readJson<{ patient?: unknown; drillMode?: unknown }>(request);
  if (!body || !isHandoverPatient(body.patient)) {
    return error(400, "invalid_request", "Body must be { patient: { id, name, age, ward, admissionReason, trend, vitals } }.");
  }
  const patient = body.patient;
  const drillMode = body.drillMode === true;

  const ai = await geminiBullets(patient, drillMode);
  return json({
    bullets: ai ?? buildPatientHandoverBullets(patient),
    source: ai ? "gemini" : "rules",
    timestamp: new Date().toISOString()
  });
}
