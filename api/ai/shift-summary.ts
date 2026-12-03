import { buildWardHandoverMarkdown, isHandoverPatient, overallRisk, type HandoverPatient } from "../../src/shared/clinical.js";
import { callAnthropic, error, json, readJson } from "../_lib/http.js";

export async function POST(request: Request): Promise<Response> {
  const body = await readJson<{ patients?: unknown; timeZone?: unknown }>(request);
  if (!body || !Array.isArray(body.patients) || body.patients.length === 0 || body.patients.length > 100) {
    return error(400, "invalid_request", "Body must be { patients: HandoverPatient[] } with 1-100 patients.");
  }
  if (!body.patients.every(isHandoverPatient)) {
    return error(400, "invalid_request", "Every patient needs id, name, age, ward, admissionReason, trend and vitals.");
  }
  const patients = body.patients as HandoverPatient[];

  const snapshot = patients.map(p => ({ ...p, risk: overallRisk(p.vitals) }));
  const prompt = `You are a senior ICU nurse. Write a concise markdown shift handover for this ward snapshot:
${JSON.stringify(snapshot)}
Include: (1) priority patients ordered by acuity with the specific abnormal vitals that justify it, (2) deteriorating trends to watch,
(3) staffing focus for the next 2 hours. Use only the data given; do not invent results, procedures or names.`;

  const text = await callAnthropic(prompt, 1500);
  if (text) return json({ content: text, source: "anthropic" });
  const timeZone = typeof body.timeZone === "string" ? body.timeZone : undefined;
  return json({ content: buildWardHandoverMarkdown(patients, new Date(), timeZone), source: "rules" });
}
