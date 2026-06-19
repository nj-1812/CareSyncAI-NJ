import { PatientVitals, PredictiveAnalysis } from "./predictiveEngine";
import { ArtifactAnalysis } from "./falseAlarmFilter";

export interface CopilotRecommendation {
  priority: "HIGH" | "MEDIUM" | "LOW";
  urgency: "Immediate (STAT)" | "Urgent" | "Standard" | "Routine";
  reason: string;
  checklist: { id: string; text: string }[];
}

/**
 * Evaluates patient physiological state and artifact diagnosis to issue
 * highly actionable nurse-led supportive clinical instructions.
 * Strictly avoids diagnosing diseases, focusing on task-based workflow guidance.
 */
export function generateNurseActions(
  vitals: PatientVitals,
  predictions: PredictiveAnalysis,
  artifactAnalysis: ArtifactAnalysis | null | undefined
): CopilotRecommendation {
  const isHypoxic = vitals.spo2 < 93;
  const isTachycardic = vitals.heartRate > 110;
  const isBradycardic = vitals.heartRate < 50;
  const isHypotensive = vitals.systolic < 95;
  const isHypertensive = vitals.systolic > 170;
  const isTachypneic = vitals.respiratoryRate > 24;
  const isFebrile = vitals.temperature > 38.3;

  const isArtifact = artifactAnalysis?.isArtifact || false;

  // 1. Technical signal issue takes precedence to check connections first!
  if (isArtifact && artifactAnalysis) {
    return {
      priority: "MEDIUM",
      urgency: "Urgent",
      reason: `Patient is exhibiting irregular telemetry signals consistent with '${artifactAnalysis.rootCause}'. Workflow focuses on sensor validation to combat alarm fatigue before altering clinical interventions.`,
      checklist: [
        { id: "cop-art-1", text: "Visually check the sensor mounting area for patient sweat, shivering, or hair interference." },
        { id: "cop-art-2", text: artifactAnalysis.suggestedCorrection },
        { id: "cop-art-3", text: "Repeat SpO2 measurement on alternate hand or earlobe." },
        { id: "cop-art-4", text: "Perform manual pulse check to verify physical pulse correlation." },
        { id: "cop-art-5", text: "Confirm standard baseline alert limits are configured correctly on bedside monitor." }
      ]
    };
  }

  // 2. Critical physiological state
  if (predictions.severity === "Critical") {
    const reasons: string[] = [];
    const tasks = [
      { id: "cop-crit-1", text: "Escalate immediately to the on-duty resident or ICU team leader." },
      { id: "cop-crit-2", text: "Initiate continuous bedside manual observation and verify airway patency." },
      { id: "cop-crit-3", text: "Monitor vitals continuously every 5 minutes." }
    ];

    if (isHypoxic) {
      reasons.push("profound oxygen desaturation");
      tasks.push({ id: "cop-crit-o2", text: "Verify oxygen supply connection, check nasal cannula alignment, and expand O2 flow rate." });
      tasks.push({ id: "cop-crit-pos", text: "Reposition patient to high-Fowler's position (semi-upright) to maximize lung surface area." });
    }
    if (isHypotensive) {
      reasons.push("severe arterial hypotension indicating perfusion danger");
      tasks.push({ id: "cop-crit-bp", text: "Recheck BP using manual blood pressure cuff for confirmation." });
      tasks.push({ id: "cop-crit-iv", text: "Verify patency of existing bilateral IV access lines." });
    }
    if (isTachycardic || isBradycardic) {
      reasons.push(`unstable heart rhythm (${vitals.heartRate} bpm)`);
      tasks.push({ id: "cop-crit-ecg", text: "Acquire emergency 12-lead Electrocardiogram (ECG) trace." });
    }
    if (isTachypneic) {
      reasons.push(`extreme breathing rate (${vitals.respiratoryRate} rpm)`);
      tasks.push({ id: "cop-crit-vent", text: "Assess accessory muscle use, lung secretion density, and prepare suctioning set." });
    }

    const reasonSummary = reasons.length > 0 
      ? `Patient is demonstrating high-risk physiological deterioration featuring ${reasons.join(" and ")}.`
      : "Patient is demonstrating a high-risk decline across combined NEWS2 parameters.";

    return {
      priority: "HIGH",
      urgency: "Immediate (STAT)",
      reason: reasonSummary,
      checklist: tasks
    };
  }

  // 3. High physiological state
  if (predictions.severity === "High") {
    const tasks = [
      { id: "cop-high-1", text: "Notify the floor charge nurse of physiological trend drift." },
      { id: "cop-high-2", text: "Recheck BP and oxygen saturation manually." },
      { id: "cop-high-3", text: "Elevate monitoring interval to every 15-30 minutes." },
      { id: "cop-high-4", text: "Prepare patient's clinical file and charts for bedside registrar review." }
    ];

    if (isHypoxic) {
      tasks.push({ id: "cop-high-o2", text: "Verify high-flow nasal cannula parameters and reposition patient comfortably." });
    }
    if (isFebrile) {
      tasks.push({ id: "cop-high-fever", text: "Apply physical cooling blankets and assess skin temperature parameters." });
    }

    return {
      priority: "HIGH",
      urgency: "Urgent",
      reason: "Patient has elevated risk coefficients. Close surveillance is vital to stabilize trends.",
      checklist: tasks
    };
  }

  // 4. Medium physiological state
  if (predictions.severity === "Medium") {
    return {
      priority: "MEDIUM",
      urgency: "Standard",
      reason: "Vitals are drifting minorly from target thresholds. Standard clinical support scheduled.",
      checklist: [
        { id: "cop-med-1", text: "Reposition patient to encourage optimal circulatory return and posture comfort." },
        { id: "cop-med-2", text: "Monitor every 30-60 minutes." },
        { id: "cop-med-3", text: "Verify hydration intake levels against active input/output records." },
        { id: "cop-med-4", text: "Perform general chest auscultation check." }
      ]
    };
  }

  // 5. Low / Stable physiological state
  return {
    priority: "LOW",
    urgency: "Routine",
    reason: "Patient maintains an excellent baseline. General restorative support guidelines.",
    checklist: [
      { id: "cop-low-1", text: "Encourage soft physical progress and standard outpatient mobility guidelines." },
      { id: "cop-low-2", text: "Maintain standard ward vital rounds check (every 4 hours)." },
      { id: "cop-low-3", text: "Verify general dietary tolerance and compliance schedule." }
    ]
  };
}
