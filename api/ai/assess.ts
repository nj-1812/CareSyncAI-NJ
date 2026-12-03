import {
  buildBedsideAssessment,
  isHandoverPatient,
  overallRisk,
  type BedsideAssessment,
  type RiskLevel
} from "../../src/shared/clinical.js";
import { callAnthropic, error, json, parseModelJson, readJson } from "../_lib/http.js";

const RISKS: RiskLevel[] = ["Critical", "High", "Moderate", "Low"];

export async function POST(request: Request): Promise<Response> {
  const body = await readJson<{ patient?: unknown }>(request);
  if (!body || !isHandoverPatient(body.patient)) {
    return error(400, "invalid_request", "Body must be { patient: { id, name, age, ward, admissionReason, trend, vitals } }.");
  }
  const p = body.patient;
  const v = p.vitals;

  const prompt = `You are an ICU clinical decision-support assistant. Assess this bedside snapshot.
Patient: ${p.name}, ${p.age}y, ward ${p.ward}. Admission: ${p.admissionReason}. Trend: ${p.trend}.
Vitals: SpO2 ${v.spo2}%, HR ${v.heartRate} bpm, BP ${v.systolic}/${v.diastolic} mmHg, Temp ${v.temperature}°C, RR ${v.respiratoryRate}/min.
Reply with JSON only: {"risk": "Critical"|"High"|"Moderate"|"Low", "assessment": "<max 2 sentences>", "interventions": ["<action>", "<action>", "<action>"]}`;

  const text = await callAnthropic(prompt, 600);
  const parsed = text ? parseModelJson<Partial<BedsideAssessment>>(text) : null;
  if (
    parsed &&
    typeof parsed.assessment === "string" &&
    Array.isArray(parsed.interventions) &&
    parsed.interventions.every(i => typeof i === "string")
  ) {
    return json({
      risk: RISKS.includes(parsed.risk as RiskLevel) ? parsed.risk : overallRisk(v),
      assessment: parsed.assessment,
      interventions: parsed.interventions.slice(0, 3),
      source: "anthropic"
    });
  }
  return json({ ...buildBedsideAssessment(p), source: "rules" });
}
