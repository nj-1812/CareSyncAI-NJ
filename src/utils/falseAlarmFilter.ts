/**
 * CareSync AI - False Alarm Filter & Artifact Diagnosis Engine
 * 
 * Analyzes multi-parametric ICU physiological streams in real-time to identify
 * technical noise, cable disconnects, motion artifacts, and sensor displacements
 * before they trigger clinician fatigue or false distress alarms.
 */

export type ArtifactType =
  | "Motion artifact"
  | "Probe displacement"
  | "Cable disconnect"
  | "Sensor noise"
  | "Poor signal quality"
  | "Temporary patient movement";

export interface ArtifactAnalysis {
  isArtifact: boolean;
  confidence: number; // 0 to 100 percentage
  rootCause: ArtifactType | null;
  signalQualityScore: number; // 0 to 100 percentage
  suggestedCorrection: string;
  displayWarning: string;
  timestamp: string;
}

export interface PatientFields {
  spo2: number;
  heartRate: number;
  respiratoryRate: number;
  temperature: number;
  systolic: number;
  diastolic: number;
  history?: {
    spo2: number[];
    heartRate: number[];
    systolic: number[];
    temperature: number[];
    respiratoryRate: number[];
  };
  isNoiseDetected?: boolean;
  noiseReason?: string;
  artifactPreset?: ArtifactType | "None";
}

/**
 * Runs a heuristic multi-vital analysis comparing the current values against
 * historical rate-of-change and cross-channel physiological feasibility.
 */
export function analyzeFalseAlarm(
  vitals: {
    spo2: number;
    heartRate: number;
    respiratoryRate: number;
    temperature: number;
    systolic: number;
    diastolic: number;
  },
  history: {
    spo2: number[];
    heartRate: number[];
    systolic: number[];
    temperature: number[];
    respiratoryRate: number[];
  } | undefined,
  isNoiseDetected: boolean | undefined,
  noiseReason: string | undefined,
  artifactPreset?: ArtifactType | "None"
): ArtifactAnalysis {
  
  const timestamp = new Date().toLocaleTimeString("en-US", { hour12: false });
  
  // If the user has manually injected/preset an artifact type via simulation panel
  if (artifactPreset && artifactPreset !== "None") {
    return generatePresetArtifact(artifactPreset, timestamp, vitals);
  }

  // Also fall back to isNoiseDetected default flag from database simulation rows
  if (isNoiseDetected && noiseReason) {
    if (noiseReason.toLowerCase().includes("movement") || noiseReason.toLowerCase().includes("shivering")) {
      return generatePresetArtifact("Motion artifact", timestamp, vitals);
    }
    return generatePresetArtifact("Sensor noise", timestamp, vitals);
  }

  // Undergo automatic heuristic detection!
  let isArtifact = false;
  let confidence = 0;
  let rootCause: ArtifactType | null = null;
  let signalQualityScore = 100;
  let suggestedCorrection = "";

  const spo2 = vitals.spo2;
  const hr = vitals.heartRate;
  const rr = vitals.respiratoryRate;

  // Track historical gradients if they exist
  const prevSpO2 = history && history.spo2.length > 0 ? history.spo2[history.spo2.length - 1] : spo2;
  const prevHR = history && history.heartRate.length > 0 ? history.heartRate[history.heartRate.length - 1] : hr;

  const spO2DropRate = Math.abs(prevSpO2 - spo2);
  const hrChangeRate = Math.abs(prevHR - hr);

  // 1. Cable Disconnect Detection: 
  // Physiological impossibility e.g., SpO2 instantly dropping to < 10 or HR dropping instantly to 0 with normal respiration
  if (spo2 <= 15 || hr <= 10) {
    isArtifact = true;
    confidence = 98;
    rootCause = "Cable disconnect";
    signalQualityScore = 5;
    suggestedCorrection = `Verify the green physical catheter cables and ECG leads are snug on patient. Reconnect the central telemetry interface box.`;
  }
  // 2. Probe Displacement Detection:
  // Sudden catastrophic drop in SpO2 (e.g. from 98% to 75% in one step) while respiration, temp and heart rates are completely stable.
  else if (spO2DropRate >= 12 && spo2 < 86 && hrChangeRate < 8 && rr >= 12 && rr <= 20) {
    isArtifact = true;
    confidence = 92;
    rootCause = "Probe displacement";
    signalQualityScore = 18;
    suggestedCorrection = `Recheck the optical finger pulse oximeter probe alignment. Warm the patient's fingertip to address peripheral vasoconstriction block.`;
  }
  // 3. Motion Artifact:
  // Extreme sudden spike in heart rate (>35 bpm change) coinciding with a drop in SpO2 but normal blood pressure and respiration.
  else if (hrChangeRate >= 30 && spO2DropRate >= 5 && rr <= 22) {
    isArtifact = true;
    confidence = 88;
    rootCause = "Motion artifact";
    signalQualityScore = 25;
    suggestedCorrection = `Remind the patient to keep their arm still. Ensure the sensor tape is secure and not loose from sweat or friction.`;
  }
  // 4. Temporary Patient Movement:
  // Moderate physiological spikes with standard baseline history and high relative recovery rates.
  else if (hrChangeRate >= 15 && hrChangeRate < 30 && spO2DropRate >= 2 && spO2DropRate < 6) {
    isArtifact = true;
    confidence = 74;
    rootCause = "Temporary patient movement";
    signalQualityScore = 65;
    suggestedCorrection = `Verify vitals again in 15 seconds. Ensure patient is comfortable and adjusting position didn't stress sensor leads.`;
  }
  // 5. High-frequency Sensor Noise:
  // Vitals constantly flickering around extreme values with high variance.
  else if (isNoiseDetected) {
    isArtifact = true;
    confidence = 85;
    rootCause = "Sensor noise";
    signalQualityScore = 40;
    suggestedCorrection = `Clean patient contact skin area with low-residue prep tape. Replace single-use adhesive gel pads immediately.`;
  }

  if (isArtifact && rootCause) {
    return {
      isArtifact,
      confidence,
      rootCause,
      signalQualityScore,
      suggestedCorrection,
      displayWarning: "Likely sensor artifact detected. Please verify equipment.",
      timestamp
    };
  }

  return {
    isArtifact: false,
    confidence: 0,
    rootCause: null,
    signalQualityScore: 100,
    suggestedCorrection: "No technical interference registered. Normal signal signal locks.",
    displayWarning: "",
    timestamp
  };
}

function generatePresetArtifact(
  preset: ArtifactType,
  timestamp: string,
  vitals: { spo2: number; heartRate: number }
): ArtifactAnalysis {
  switch (preset) {
    case "Motion artifact":
      return {
        isArtifact: true,
        confidence: 94,
        rootCause: "Motion artifact",
        signalQualityScore: 22,
        suggestedCorrection: "Secure the sensor wrist mount and instruct patient to rest the monitored arm flat on bedside cushions.",
        displayWarning: "Likely sensor artifact detected. Please verify equipment.",
        timestamp
      };
    case "Probe displacement":
      return {
        isArtifact: true,
        confidence: 96,
        rootCause: "Probe displacement",
        signalQualityScore: 12,
        suggestedCorrection: "Reposition the optical clip sensor on the index or middle finger. Verify probe light emitter is unobstructed.",
        displayWarning: "Likely sensor artifact detected. Please verify equipment.",
        timestamp
      };
    case "Cable disconnect":
      return {
        isArtifact: true,
        confidence: 99,
        rootCause: "Cable disconnect",
        signalQualityScore: 2,
        suggestedCorrection: "Verify core lead wiring connections at both the central telemetry adapter port and patient skin interfaces.",
        displayWarning: "Likely sensor artifact detected. Please verify equipment.",
        timestamp
      };
    case "Sensor noise":
      return {
        isArtifact: true,
        confidence: 89,
        rootCause: "Sensor noise",
        signalQualityScore: 35,
        suggestedCorrection: "Wipe down skin oils near electrode patches and replace expiring adhesive sensors with high density gel variants.",
        displayWarning: "Likely sensor artifact detected. Please verify equipment.",
        timestamp
      };
    case "Poor signal quality":
      return {
        isArtifact: true,
        confidence: 85,
        rootCause: "Poor signal quality",
        signalQualityScore: 42,
        suggestedCorrection: "Verify peripheral limb perfusion. If vasoconstriction exists, adjust clip sensor to patient's ear lobe.",
        displayWarning: "Likely sensor artifact detected. Please verify equipment.",
        timestamp
      };
    case "Temporary patient movement":
      return {
        isArtifact: true,
        confidence: 78,
        rootCause: "Temporary patient movement",
        signalQualityScore: 58,
        suggestedCorrection: "Avoid adjusting baseline limits. Allow frame simulation engine to buffer transient telemetry changes.",
        displayWarning: "Likely sensor artifact detected. Please verify equipment.",
        timestamp
      };
  }
}
