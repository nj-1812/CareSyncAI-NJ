/**
 * Shared clinical logic used by both the browser app and the serverless API
 * (see /api). Keep this file free of imports so it can be bundled anywhere.
 */

export interface Vitals {
  spo2: number;
  heartRate: number;
  systolic: number;
  diastolic: number;
  temperature: number;
  respiratoryRate: number;
}

export type VitalStatus = "normal" | "warning" | "critical";
export type RiskLevel = "Critical" | "High" | "Moderate" | "Low";
export type VitalKey = "spo2" | "heartRate" | "systolic" | "temperature" | "respiratoryRate";

export const RISK_RANK: Record<RiskLevel, number> = { Critical: 4, High: 3, Moderate: 2, Low: 1 };

// === VITAL THRESHOLDS (single source of truth) ===
export function classifySpO2(v: number): VitalStatus {
  if (v < 90) return "critical";
  if (v < 95) return "warning";
  return "normal";
}

export function classifyHeartRate(v: number): VitalStatus {
  if (v < 50 || v > 120) return "critical";
  if (v < 60 || v > 100) return "warning";
  return "normal";
}

export function classifySystolic(v: number): VitalStatus {
  if (v < 80 || v > 160) return "critical";
  if (v < 90 || v > 140) return "warning";
  return "normal";
}

export function classifyTemperature(v: number): VitalStatus {
  if (v < 35.5 || v > 38.5) return "critical";
  if (v <= 36.0 || v >= 37.6) return "warning";
  return "normal";
}

export function classifyRespiratoryRate(v: number): VitalStatus {
  if (v < 10 || v > 25) return "critical";
  if (v < 12 || v > 20) return "warning";
  return "normal";
}

export const VITAL_CLASSIFIERS: Record<VitalKey, (v: number) => VitalStatus> = {
  spo2: classifySpO2,
  heartRate: classifyHeartRate,
  systolic: classifySystolic,
  temperature: classifyTemperature,
  respiratoryRate: classifyRespiratoryRate
};

export const VITAL_LABELS: Record<VitalKey, { label: string; unit: string; normalLow: number; normalHigh: number }> = {
  spo2: { label: "SpO2", unit: "%", normalLow: 95, normalHigh: 100 },
  heartRate: { label: "Heart rate", unit: "bpm", normalLow: 60, normalHigh: 100 },
  systolic: { label: "Systolic BP", unit: "mmHg", normalLow: 90, normalHigh: 140 },
  temperature: { label: "Temperature", unit: "°C", normalLow: 36.1, normalHigh: 37.5 },
  respiratoryRate: { label: "Resp. rate", unit: "/min", normalLow: 12, normalHigh: 20 }
};

export function classifyAll(v: Vitals): Record<VitalKey, VitalStatus> {
  return {
    spo2: classifySpO2(v.spo2),
    heartRate: classifyHeartRate(v.heartRate),
    systolic: classifySystolic(v.systolic),
    temperature: classifyTemperature(v.temperature),
    respiratoryRate: classifyRespiratoryRate(v.respiratoryRate)
  };
}

/** Overall bedside risk from the five monitored vitals. */
export function overallRisk(v: Vitals): RiskLevel {
  const statuses = Object.values(classifyAll(v));
  const critical = statuses.filter(s => s === "critical").length;
  const warning = statuses.filter(s => s === "warning").length;
  if (v.spo2 <= 88 || critical >= 2) return "Critical";
  if (critical === 1 || warning >= 3) return "High";
  if (warning >= 1) return "Moderate";
  return "Low";
}

/** Human readable description of each out-of-range vital, worst first. */
export function describeAbnormalVitals(v: Vitals): { key: VitalKey; status: VitalStatus; text: string }[] {
  const statuses = classifyAll(v);
  const out: { key: VitalKey; status: VitalStatus; text: string }[] = [];
  const push = (key: VitalKey, text: string) => {
    if (statuses[key] !== "normal") out.push({ key, status: statuses[key], text });
  };
  push("spo2", `SpO2 ${v.spo2}% (${v.spo2 < 90 ? "severe hypoxaemia" : "desaturation"})`);
  push("heartRate", `HR ${v.heartRate} bpm (${v.heartRate > 100 ? "tachycardia" : "bradycardia"})`);
  push("systolic", `BP ${v.systolic}/${v.diastolic} mmHg (${v.systolic < 90 ? "hypotension" : "hypertension"})`);
  push("respiratoryRate", `RR ${v.respiratoryRate}/min (${v.respiratoryRate > 20 ? "tachypnoea" : "bradypnoea"})`);
  push("temperature", `Temp ${v.temperature.toFixed(1)}°C (${v.temperature > 37.5 ? "pyrexia" : "hypothermia"})`);
  return out.sort((a, b) => (a.status === b.status ? 0 : a.status === "critical" ? -1 : 1));
}

export function formatVitalsLine(v: Vitals): string {
  return `SpO2 ${v.spo2}%, HR ${v.heartRate} bpm, BP ${v.systolic}/${v.diastolic} mmHg, RR ${v.respiratoryRate}/min, Temp ${v.temperature.toFixed(1)}°C`;
}

// === SHIFT HANDOVER ===

export interface HandoverPatient {
  id: string;
  name: string;
  age: number;
  ward: string;
  admissionReason: string;
  vitals: Vitals;
  trend: "improving" | "stable" | "deteriorating";
}

/** Three handover bullets for one patient, derived from the live vitals. */
export function buildPatientHandoverBullets(p: HandoverPatient): string[] {
  const risk = overallRisk(p.vitals);
  const abnormal = describeAbnormalVitals(p.vitals);
  const diagnosis = p.admissionReason.split(".")[0];

  const status =
    abnormal.length === 0
      ? `${p.name} (${p.age}y, ${p.ward}) — ${risk} risk. All monitored vitals within normal range (${formatVitalsLine(p.vitals)}).`
      : `${p.name} (${p.age}y, ${p.ward}) — ${risk} risk. Out of range: ${abnormal.map(a => a.text).join("; ")}.`;

  const trendLine =
    p.trend === "deteriorating"
      ? `Trend deteriorating on background of ${diagnosis.toLowerCase()}. Reassess at least every 15 minutes and escalate if any parameter worsens.`
      : p.trend === "improving"
        ? `Trend improving on background of ${diagnosis.toLowerCase()}. Continue current plan and observe for sustained recovery.`
        : `Trend stable on background of ${diagnosis.toLowerCase()}.`;

  let plan: string;
  if (risk === "Critical") {
    plan = "Action: senior/ICU review now, continuous monitoring, 1:1 nursing. Confirm escalation plan and resuscitation status.";
  } else if (risk === "High") {
    plan = "Action: medical review within 30 minutes and observations every 15–30 minutes.";
  } else if (risk === "Moderate") {
    plan = "Action: observations hourly; inform the responsible clinician if further parameters move out of range.";
  } else {
    plan = "Action: routine observations every 4 hours; continue current care plan.";
  }
  return [status, trendLine, plan];
}

/** Ward-level markdown handover, ordered by acuity (most unwell first). */
export function buildWardHandoverMarkdown(
  patients: HandoverPatient[],
  now: Date = new Date(),
  timeZone?: string
): string {
  const ranked = [...patients].sort((a, b) => {
    const diff = RISK_RANK[overallRisk(b.vitals)] - RISK_RANK[overallRisk(a.vitals)];
    if (diff !== 0) return diff;
    // Within a risk band, more abnormal parameters first, then deteriorating first, then bed order
    const abn = describeAbnormalVitals(b.vitals).length - describeAbnormalVitals(a.vitals).length;
    if (abn !== 0) return abn;
    const t = (x: HandoverPatient) => (x.trend === "deteriorating" ? 1 : 0);
    if (t(b) !== t(a)) return t(b) - t(a);
    return a.id.localeCompare(b.id);
  });

  const priority = ranked.filter(p => {
    const r = overallRisk(p.vitals);
    return r === "Critical" || r === "High";
  });
  const deteriorating = ranked.filter(p => p.trend === "deteriorating");
  const stable = ranked.filter(p => {
    const r = overallRisk(p.vitals);
    return r === "Low" || r === "Moderate";
  });

  let tz: string | undefined = timeZone;
  try {
    if (tz) new Intl.DateTimeFormat("en-US", { timeZone: tz });
  } catch {
    tz = undefined; // unknown zone: fall back to the runtime's zone
  }
  const stamp = now.toLocaleString("en-US", { hour12: false, timeZone: tz, timeZoneName: "short" });

  const lines: string[] = [];
  lines.push("### **CARESYNC AI — CLINICAL HANDOVER SUMMARY**");
  lines.push(`**Generated at:** ${stamp}  `);
  lines.push(
    `**Ward census:** ${patients.length} patient${patients.length === 1 ? "" : "s"} — ${ranked.filter(p => overallRisk(p.vitals) === "Critical").length} critical, ${ranked.filter(p => overallRisk(p.vitals) === "High").length} high, ${ranked.filter(p => overallRisk(p.vitals) === "Moderate").length} moderate, ${ranked.filter(p => overallRisk(p.vitals) === "Low").length} low risk.`
  );
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("### **1. PRIORITY PATIENTS (ordered by acuity)**");
  if (priority.length === 0) {
    lines.push("* No patients are currently at critical or high risk.");
  } else {
    priority.forEach((p, i) => {
      const risk = overallRisk(p.vitals);
      const abnormal = describeAbnormalVitals(p.vitals);
      lines.push(`* **[PRIORITY ${i + 1}] ${p.name} (${p.id}) — ${p.ward} — ${risk.toUpperCase()} risk**`);
      lines.push(`  * *Why:* ${abnormal.map(a => a.text).join("; ")}.`);
      lines.push(`  * *Admission:* ${p.admissionReason}`);
      lines.push(`  * *Trend:* ${p.trend}.`);
    });
  }
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("### **2. DETERIORATING TRENDS TO WATCH**");
  if (deteriorating.length === 0) {
    lines.push("* No patients currently show a deteriorating trend.");
  } else {
    deteriorating.forEach(p => {
      lines.push(`* **${p.name} (${p.id}, ${p.ward})** — ${formatVitalsLine(p.vitals)}.`);
    });
  }
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("### **3. STAFFING FOCUS (NEXT 2 HOURS)**");
  const crit = ranked.filter(p => overallRisk(p.vitals) === "Critical");
  const high = ranked.filter(p => overallRisk(p.vitals) === "High");
  lines.push(`* **1:1 nursing:** ${crit.length ? crit.map(p => p.name).join(", ") : "none required"}.`);
  lines.push(`* **Close observation (15–30 min):** ${high.length ? high.map(p => p.name).join(", ") : "none"}.`);
  lines.push(`* **Routine observations:** ${stable.length ? stable.map(p => p.name).join(", ") : "none"}.`);
  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("### **4. ALL PATIENTS**");
  lines.push("| Bed | Patient | Risk | Trend | Vitals |");
  lines.push("|---|---|---|---|---|");
  ranked.forEach(p => {
    lines.push(`| ${p.id} | ${p.name} | ${overallRisk(p.vitals)} | ${p.trend} | ${formatVitalsLine(p.vitals)} |`);
  });
  lines.push("");
  lines.push("*Generated from live bedside telemetry by the CareSync rules engine. Verify at the bedside before acting.*");
  return lines.join("\n");
}

// === SYMPTOM TRIAGE ===

export interface TriageRequest {
  symptoms: string[];
  age: number;
  existing_conditions: string[];
}

export interface TriageResult {
  predicted_conditions: string[];
  risk_level: "CRITICAL" | "URGENT" | "GUARDED" | "STABLE";
  risk_color: "red" | "orange" | "yellow" | "green";
  first_aid: string;
  recommended_specialist: string;
  confidence_score: number;
  matched_symptoms: string[];
  profile_symptom_count: number;
  risk_modifiers: string[];
}

interface TriageProfile {
  conditions: string[];
  symptoms: string[];
  risk_level: TriageResult["risk_level"];
  risk_color: TriageResult["risk_color"];
  first_aid: string;
  specialist: string;
}

export const TRIAGE_KNOWLEDGE_BASE: TriageProfile[] = [
  {
    conditions: ["Acute Myocardial Infarction (Heart Attack)", "Angina"],
    symptoms: ["chest pain", "left arm pain", "shortness of breath", "sweating", "nausea", "chest tightness"],
    risk_level: "CRITICAL",
    risk_color: "red",
    first_aid:
      "Call emergency services (108/112/911) immediately. Sit the person down and keep them calm. If they are not allergic and have not been told to avoid it, they may chew one adult aspirin (300–325 mg). Do not let them drive to hospital.",
    specialist: "Cardiologist (Heart Specialist)"
  },
  {
    conditions: ["Acute Ischemic Stroke"],
    symptoms: ["facial drooping", "arm weakness", "slurred speech", "sudden headache", "confusion"],
    risk_level: "CRITICAL",
    risk_color: "red",
    first_aid:
      "Call emergency services immediately. Note the exact time symptoms started. Keep the person still; if drowsy or vomiting, place them on their side. Do NOT give food, drink or aspirin.",
    specialist: "Neurologist (Brain & Nerve Specialist)"
  },
  {
    conditions: ["Acute Asthma Exacerbation", "Pulmonary Embolism"],
    symptoms: ["shortness of breath", "wheezing", "chest tightness", "coughing"],
    risk_level: "URGENT",
    risk_color: "orange",
    first_aid:
      "Sit upright. Use a reliever inhaler (salbutamol/albuterol) as prescribed. Loosen tight clothing. If breathing does not improve within 5 minutes, or lips turn blue, call emergency services.",
    specialist: "Pulmonologist (Lung Specialist)"
  },
  {
    conditions: ["Gastroenteritis", "Food Poisoning"],
    symptoms: ["vomiting", "diarrhea", "stomach cramps", "fever", "nausea"],
    risk_level: "GUARDED",
    risk_color: "yellow",
    first_aid:
      "Sip oral rehydration solution or water in small amounts. Avoid solid food for a few hours and rest. Seek care if unable to keep fluids down, if there is blood in stool, or signs of dehydration.",
    specialist: "Gastroenterologist (Digestive System Specialist)"
  },
  {
    conditions: ["Migraine Headache"],
    symptoms: ["headache", "sensitivity to light", "nausea", "blurred vision"],
    risk_level: "GUARDED",
    risk_color: "yellow",
    first_aid:
      "Rest in a dark, quiet room. Apply a cool compress to the forehead or neck and sip water. Seek urgent care if this is the worst headache of their life or comes with weakness or confusion.",
    specialist: "Neurologist"
  }
];

const RISK_ORDER: TriageResult["risk_level"][] = ["STABLE", "GUARDED", "URGENT", "CRITICAL"];
const RISK_COLOR: Record<TriageResult["risk_level"], TriageResult["risk_color"]> = {
  STABLE: "green",
  GUARDED: "yellow",
  URGENT: "orange",
  CRITICAL: "red"
};

export class TriageValidationError extends Error {}

/** Deterministic symptom-to-profile matcher. Throws TriageValidationError on bad input. */
export function analyzeSymptoms(req: TriageRequest): TriageResult {
  if (!req || !Array.isArray(req.symptoms)) throw new TriageValidationError("symptoms must be an array of strings.");
  const symptoms = Array.from(
    new Set(req.symptoms.filter(s => typeof s === "string").map(s => s.toLowerCase().trim()).filter(Boolean))
  );
  if (symptoms.length === 0) throw new TriageValidationError("Symptom list cannot be empty.");
  const age = Number(req.age);
  if (!Number.isFinite(age) || age < 0 || age > 120) throw new TriageValidationError("age must be between 0 and 120.");
  const conditions = Array.isArray(req.existing_conditions) ? req.existing_conditions.filter(c => typeof c === "string") : [];

  let best: TriageProfile | null = null;
  let bestOverlap: string[] = [];
  let bestScore = 0;
  for (const profile of TRIAGE_KNOWLEDGE_BASE) {
    const overlap = symptoms.filter(s => profile.symptoms.includes(s));
    // Score = share of the profile covered, with a small bonus for absolute overlap so
    // larger matches win ties. Earlier (more severe) profiles win exact ties.
    const score = overlap.length === 0 ? 0 : overlap.length / profile.symptoms.length + overlap.length * 0.01;
    if (score > bestScore) {
      best = profile;
      bestOverlap = overlap;
      bestScore = score;
    }
  }

  const modifiers: string[] = [];
  if (age >= 65) modifiers.push("Age 65+");
  if (age <= 5) modifiers.push("Age 5 or under");
  for (const c of conditions) modifiers.push(c);

  if (!best) {
    let level: TriageResult["risk_level"] = "STABLE";
    if (modifiers.length >= 2) level = "GUARDED";
    return {
      predicted_conditions: ["No specific profile matched — undifferentiated illness"],
      risk_level: level,
      risk_color: RISK_COLOR[level],
      first_aid:
        "Monitor temperature and symptoms, rest and keep well hydrated. Seek medical review if symptoms worsen or new symptoms appear.",
      recommended_specialist: "General Physician / Family Medicine",
      confidence_score: 30,
      matched_symptoms: [],
      profile_symptom_count: 0,
      risk_modifiers: modifiers
    };
  }

  // Confidence: how well the reported symptoms explain the profile and vice versa.
  const coverage = bestOverlap.length / best.symptoms.length;
  const precision = bestOverlap.length / symptoms.length;
  let confidence = 100 * (0.6 * coverage + 0.4 * precision);
  confidence = Math.max(20, Math.min(95, Math.round(confidence * 10) / 10));

  // Age and comorbidities raise the urgency of non-critical presentations by one step.
  let level = best.risk_level;
  if (level !== "CRITICAL" && modifiers.length >= 2) {
    level = RISK_ORDER[Math.min(RISK_ORDER.length - 1, RISK_ORDER.indexOf(level) + 1)];
  }

  return {
    predicted_conditions: best.conditions,
    risk_level: level,
    risk_color: RISK_COLOR[level],
    first_aid: best.first_aid,
    recommended_specialist: best.specialist,
    confidence_score: confidence,
    matched_symptoms: bestOverlap,
    profile_symptom_count: best.symptoms.length,
    risk_modifiers: modifiers
  };
}

// === SMALL VALIDATION HELPERS (used by API handlers) ===

export function isVitals(x: unknown): x is Vitals {
  if (!x || typeof x !== "object") return false;
  const v = x as Record<string, unknown>;
  return ["spo2", "heartRate", "systolic", "diastolic", "temperature", "respiratoryRate"].every(
    k => typeof v[k] === "number" && Number.isFinite(v[k] as number)
  );
}

export function isHandoverPatient(x: unknown): x is HandoverPatient {
  if (!x || typeof x !== "object") return false;
  const p = x as Record<string, unknown>;
  return (
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    typeof p.age === "number" &&
    typeof p.ward === "string" &&
    typeof p.admissionReason === "string" &&
    (p.trend === "improving" || p.trend === "stable" || p.trend === "deteriorating") &&
    isVitals(p.vitals)
  );
}

// === BEDSIDE ASSESSMENT (rules engine) ===

export interface BedsideAssessment {
  risk: RiskLevel;
  assessment: string;
  interventions: string[];
}

/** Rule-based bedside assessment targeting the most severe abnormality first. */
export function buildBedsideAssessment(p: { name: string; admissionReason: string; vitals: Vitals }): BedsideAssessment {
  const { name, vitals: v, admissionReason } = p;
  const risk = overallRisk(v);
  const s = classifyAll(v);
  const diagnosis = admissionReason.split(".")[0].toLowerCase();
  let assessment: string;
  let interventions: string[];

  if (s.spo2 === "critical") {
    assessment = `${name} has severe hypoxaemia (SpO2 ${v.spo2}%) on a background of ${diagnosis}. Oxygen therapy needs urgent escalation and airway review.`;
    interventions = [
      "Increase oxygen delivery (e.g. non-rebreather mask) or review ventilator FiO2/PEEP.",
      "Obtain an arterial blood gas and check airway patency.",
      "Call the ICU/respiratory team; prepare for advanced airway support if SpO2 does not recover."
    ];
  } else if (s.systolic === "critical" && v.systolic < 80) {
    assessment = `${name} is hypotensive (BP ${v.systolic}/${v.diastolic} mmHg), suggesting shock and risk of organ hypoperfusion.`;
    interventions = [
      "Lie the patient flat and confirm patent large-bore IV access.",
      "Give a fluid bolus if clinically appropriate and review vasopressor requirement with the medical team.",
      "Check lactate, urine output and an arterial line trace if present."
    ];
  } else if (s.heartRate === "critical") {
    const tachy = v.heartRate > 120;
    assessment = tachy
      ? `${name} has marked tachycardia (HR ${v.heartRate} bpm), increasing myocardial oxygen demand. Rhythm needs identifying.`
      : `${name} has marked bradycardia (HR ${v.heartRate} bpm). Check perfusion and conscious level.`;
    interventions = tachy
      ? [
          "Record a 12-lead ECG to identify the rhythm.",
          "Check electrolytes (K+, Mg2+), fluid balance, pain and temperature.",
          "Escalate to the medical team for rate/rhythm control if the patient is compromised."
        ]
      : [
          "Record a 12-lead ECG and review medications (beta-blockers, digoxin).",
          "Assess blood pressure and conscious level.",
          "Have atropine and external pacing available if the patient is compromised."
        ];
  } else if (s.respiratoryRate === "critical") {
    assessment = `${name} has a critical respiratory rate (${v.respiratoryRate}/min), indicating significant respiratory distress or compensation for acidosis.`;
    interventions = [
      "Auscultate the chest and check work of breathing.",
      "Confirm oxygen delivery and check an arterial blood gas.",
      "Request a portable chest X-ray and medical review."
    ];
  } else if (s.temperature === "critical") {
    const hot = v.temperature > 38.5;
    assessment = hot
      ? `${name} has a high fever (${v.temperature.toFixed(1)}°C). Screen for sepsis.`
      : `${name} is hypothermic (${v.temperature.toFixed(1)}°C). Rewarm and look for a cause.`;
    interventions = hot
      ? [
          "Complete a sepsis screen: blood cultures, lactate, full blood count.",
          "Give antipyretics as prescribed and review fluid balance.",
          "Escalate if heart rate, blood pressure or mental state change."
        ]
      : [
          "Start active rewarming and monitor core temperature.",
          "Check blood glucose and consider sepsis as a cause.",
          "Inform the medical team."
        ];
  } else if (risk === "High" || risk === "Moderate") {
    const abnormal = describeAbnormalVitals(v).map(a => a.text).join("; ");
    assessment = `${name} has out-of-range observations (${abnormal}) on a background of ${diagnosis}. Closer monitoring is needed.`;
    interventions = [
      "Repeat a full set of observations and check sensor placement.",
      risk === "High" ? "Request medical review within 30 minutes." : "Increase observation frequency to hourly.",
      "Review fluid balance, pain and medication chart."
    ];
  } else {
    assessment = `${name} is stable; all monitored vitals are within normal range. Continue the current plan for ${diagnosis}.`;
    interventions = [
      "Continue routine observations every 4 hours.",
      "Confirm monitoring sensors are secure and traces are clean.",
      "Review comfort, mobility and discharge or step-down readiness."
    ];
  }
  return { risk, assessment, interventions };
}
