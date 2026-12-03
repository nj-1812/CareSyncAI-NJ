import { describe, expect, it } from "vitest";
import {
  analyzeSymptoms,
  buildBedsideAssessment,
  buildPatientHandoverBullets,
  buildWardHandoverMarkdown,
  classifyHeartRate,
  classifyRespiratoryRate,
  classifySpO2,
  classifySystolic,
  classifyTemperature,
  describeAbnormalVitals,
  overallRisk,
  TriageValidationError,
  type HandoverPatient,
  type Vitals
} from "../src/shared/clinical";

const normal: Vitals = { spo2: 98, heartRate: 75, systolic: 120, diastolic: 78, temperature: 36.8, respiratoryRate: 16 };
const shock: Vitals = { spo2: 86, heartRate: 128, systolic: 76, diastolic: 46, temperature: 38.9, respiratoryRate: 28 };

const patient = (id: string, vitals: Vitals, trend: HandoverPatient["trend"] = "stable"): HandoverPatient => ({
  id,
  name: `Patient ${id}`,
  age: 60,
  ward: "ICU-A",
  admissionReason: "Community acquired pneumonia. Extra detail.",
  trend,
  vitals
});

describe("vital thresholds", () => {
  it("classifies boundaries consistently", () => {
    expect(classifySpO2(95)).toBe("normal");
    expect(classifySpO2(94)).toBe("warning");
    expect(classifySpO2(89)).toBe("critical");
    expect(classifyHeartRate(100)).toBe("normal");
    expect(classifyHeartRate(101)).toBe("warning");
    expect(classifyHeartRate(121)).toBe("critical");
    expect(classifyHeartRate(59)).toBe("warning");
    expect(classifySystolic(90)).toBe("normal");
    expect(classifySystolic(89)).toBe("warning");
    expect(classifySystolic(79)).toBe("critical");
    expect(classifyTemperature(37.5)).toBe("normal");
    expect(classifyTemperature(37.6)).toBe("warning");
    expect(classifyTemperature(38.6)).toBe("critical");
    expect(classifyRespiratoryRate(20)).toBe("normal");
    expect(classifyRespiratoryRate(21)).toBe("warning");
    expect(classifyRespiratoryRate(26)).toBe("critical");
  });

  it("derives overall risk", () => {
    expect(overallRisk(normal)).toBe("Low");
    expect(overallRisk({ ...normal, respiratoryRate: 22 })).toBe("Moderate");
    expect(overallRisk({ ...normal, respiratoryRate: 27 })).toBe("High");
    expect(overallRisk(shock)).toBe("Critical");
    expect(overallRisk({ ...normal, spo2: 88 })).toBe("Critical");
  });

  it("describes abnormal vitals with direction, worst first", () => {
    const d = describeAbnormalVitals({ ...normal, systolic: 76, temperature: 37.8 });
    expect(d[0].status).toBe("critical");
    expect(d[0].text).toContain("hypotension");
    expect(d[1].text).toContain("pyrexia");
    expect(describeAbnormalVitals(normal)).toHaveLength(0);
  });
});

describe("handover", () => {
  it("orders priority patients by acuity, not bed number", () => {
    const md = buildWardHandoverMarkdown(
      [patient("PT-001", { ...normal, respiratoryRate: 27 }), patient("PT-002", normal), patient("PT-003", shock)],
      new Date("2026-01-01T10:00:00Z"),
      "UTC"
    );
    const p1 = md.indexOf("[PRIORITY 1] Patient PT-003");
    const p2 = md.indexOf("[PRIORITY 2] Patient PT-001");
    expect(p1).toBeGreaterThan(-1);
    expect(p2).toBeGreaterThan(p1);
    expect(md).not.toContain("[PRIORITY 3]");
    expect(md).toContain("3 patients — 1 critical, 1 high, 0 moderate, 1 low risk");
    expect(md).toMatch(/1\/1\/2026, 10:00:00 UTC/);
  });

  it("gives a per-patient justification that matches the data", () => {
    const md = buildWardHandoverMarkdown([patient("PT-001", shock)]);
    expect(md).toContain("SpO2 86% (severe hypoxaemia)");
    expect(md).toContain("1 patient —");
  });

  it("does not call a stable patient unstable", () => {
    const bullets = buildPatientHandoverBullets(patient("PT-009", normal));
    expect(bullets).toHaveLength(3);
    expect(bullets[0]).toContain("All monitored vitals within normal range");
    expect(bullets[2]).toContain("routine observations");
  });

  it("falls back to the runtime zone for an invalid time zone", () => {
    expect(() => buildWardHandoverMarkdown([patient("PT-001", normal)], new Date(), "Not/AZone")).not.toThrow();
  });
});

describe("bedside assessment", () => {
  it("targets the most dangerous abnormality first", () => {
    expect(buildBedsideAssessment({ name: "A", admissionReason: "X.", vitals: shock }).assessment).toContain("hypoxaemia");
    expect(
      buildBedsideAssessment({ name: "A", admissionReason: "X.", vitals: { ...normal, systolic: 75 } }).assessment
    ).toContain("hypotensive");
    const stable = buildBedsideAssessment({ name: "A", admissionReason: "X.", vitals: normal });
    expect(stable.risk).toBe("Low");
    expect(stable.interventions).toHaveLength(3);
  });
});

describe("symptom triage", () => {
  it("matches a stroke presentation and reports matched symptoms", () => {
    const r = analyzeSymptoms({ symptoms: ["Facial Drooping", "Arm Weakness", "Slurred Speech"], age: 70, existing_conditions: [] });
    expect(r.predicted_conditions).toContain("Acute Ischemic Stroke");
    expect(r.risk_level).toBe("CRITICAL");
    expect(r.matched_symptoms).toEqual(["facial drooping", "arm weakness", "slurred speech"]);
    expect(r.profile_symptom_count).toBe(5);
    expect(r.confidence_score).toBeLessThanOrEqual(95);
  });

  it("escalates urgency for age and comorbidities on non-critical profiles", () => {
    const base = analyzeSymptoms({ symptoms: ["vomiting", "diarrhea"], age: 30, existing_conditions: [] });
    const risky = analyzeSymptoms({ symptoms: ["vomiting", "diarrhea"], age: 80, existing_conditions: ["Diabetes"] });
    expect(base.risk_level).toBe("GUARDED");
    expect(risky.risk_level).toBe("URGENT");
  });

  it("deduplicates and normalises symptoms", () => {
    const r = analyzeSymptoms({ symptoms: [" Wheezing ", "wheezing", "COUGHING"], age: 40, existing_conditions: [] });
    expect(r.matched_symptoms).toEqual(["wheezing", "coughing"]);
  });

  it("returns an undifferentiated result for unknown symptoms", () => {
    const r = analyzeSymptoms({ symptoms: ["itchy elbow"], age: 40, existing_conditions: [] });
    expect(r.matched_symptoms).toHaveLength(0);
    expect(r.risk_level).toBe("STABLE");
  });

  it("rejects invalid input", () => {
    expect(() => analyzeSymptoms({ symptoms: [], age: 40, existing_conditions: [] })).toThrow(TriageValidationError);
    expect(() => analyzeSymptoms({ symptoms: ["  "], age: 40, existing_conditions: [] })).toThrow(TriageValidationError);
    expect(() => analyzeSymptoms({ symptoms: ["fever"], age: -1, existing_conditions: [] })).toThrow(TriageValidationError);
    // @ts-expect-error deliberately malformed
    expect(() => analyzeSymptoms({ symptoms: "fever", age: 40 })).toThrow(TriageValidationError);
  });
});
