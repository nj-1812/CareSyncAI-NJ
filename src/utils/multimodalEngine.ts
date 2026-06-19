/**
 * CareSync AI - Multimodal Clinical Intelligence Engine
 * 
 * Fuses telemetry feeds (vitals, PPG) with computer vision streams 
 * (bedside motion tracking, bed exit dynamics, chest movement respiratory chest excursion)
 * to predict high-fidelity multi-system clinical risk syndromes.
 */

import { PatientVitals, PatientHistory, analyzePatientTrends } from "./predictiveEngine";

export type CameraMotionState = 
  | "stable" 
  | "restless" 
  | "thrashing" 
  | "attempting-exit" 
  | "lethargic-unresponsive";

export type BedExitState = 
  | "in-bed-recline" 
  | "sitting-edge" 
  | "exiting-bed" 
  | "bed-vacant";

export type ChestExpansionState = 
  | "normal-symmetric" 
  | "reduced-shallow" 
  | "exaggerated-labored" 
  | "asymmetric-splinting" 
  | "apneic-pause";

export type PpgSignalTrend = 
  | "stable-amplitude" 
  | "weak-dicrotic-notch" 
  | "irregular-arrhythmic" 
  | "vasoconstriction-clamp" 
  | "pulseless-flatline";

export interface MultimodalInputs {
  vitals: PatientVitals;
  cameraMotion: CameraMotionState;
  bedExit: BedExitState;
  chestMovement: ChestExpansionState;
  ppgTrend: PpgSignalTrend;
  admissionReason?: string;
  history?: PatientHistory;
}

export interface MultimodalAssessment {
  syndromeTitle: string; // e.g. "Acute Respiratory Distress (ARDS)", "Imminent Fall / Bed Exit Event", "Hyperdynamic Septic Shock"
  overallScore: number; // 0 - 100 unified multimodal index
  urgency: "Low" | "Medium" | "High" | "Critical";
  confidence: number; // calculated from correlation weights
  fusedTelemetryInsights: {
    factor: string;
    description: string;
    modality: "Vitals" | "Vision Camera" | "PPG Sensor";
    status: "critical" | "warning" | "stable";
  }[];
  contributingFactors: string[];
  recommendedActions: string[];
  hemodynamicSummary: string;
  visionSummary: string;
}

/**
 * Calculates a unified cross-modality index and clinical diagnostic syndrome.
 */
export function evaluateMultimodalIntelligence(
  inputs: MultimodalInputs
): MultimodalAssessment {
  const { vitals, cameraMotion, bedExit, chestMovement, ppgTrend, admissionReason = "", history } = inputs;
  
  // Base analysis from news2/trends
  const trendAnalysis = analyzePatientTrends(vitals, history, admissionReason);
  
  const factors: string[] = [];
  const fusedInsights: MultimodalAssessment["fusedTelemetryInsights"] = [];

  // Initialize weights & risk variables
  let baseScore = trendAnalysis.overallRiskScore;
  let multiplier = 1.0;
  
  // --- MODALITY 1: VITALS ATTRIBUTIONS ---
  fusedInsights.push({
    modality: "Vitals",
    factor: `Heart Rate & SpO₂ (${vitals.heartRate} bpm, ${vitals.spo2}%)`,
    description: `${vitals.spo2 < 93 ? "Critical arterial desaturation" : "Stable oxygenation"} paired with ${vitals.heartRate > 100 ? "tachycardia response" : "regular ventricular pacing"}.`,
    status: (vitals.spo2 < 92 || vitals.heartRate > 115) ? "critical" : (vitals.spo2 < 95 || vitals.heartRate > 95) ? "warning" : "stable"
  });

  // --- MODALITY 2: COMPUTER VISION CAMERA ATTRIBUTIONS ---
  // A. Camera Motion State
  let motionImpact = 0;
  let motionDesc = "";
  if (cameraMotion === "thrashing") {
    motionImpact = 15;
    multiplier += 0.15;
    motionDesc = "High amplitude patient motor thrashing detected; indicates acute patient delirium, severe physical distress, or convulsing posture.";
    factors.push("Camera tracking indicates high-vibration thrashing.");
  } else if (cameraMotion === "restless") {
    motionImpact = 8;
    multiplier += 0.05;
    motionDesc = "Frequent continuous tossing and restlessness captured. Correlates with elevated cortisol and physiological decompensation discomfort.";
    factors.push("Patient exhibits restlessness / repetitive shift posture on camera.");
  } else if (cameraMotion === "attempting-exit") {
    motionImpact = 25;
    multiplier += 0.25;
    motionDesc = "CRITICAL: Physical posture matches clinical bed exit predictive vectors. Elevated orthopedic fall risk.";
    factors.push("Camera identifies active upright bed-exit sequence.");
  } else if (cameraMotion === "lethargic-unresponsive") {
    motionImpact = 12;
    multiplier += 0.10;
    motionDesc = "Warning: Subnormal motor dynamics. Patient completely silent and unresponsive to environment over extreme surveillance interval.";
    factors.push("Patient is lethargic / unresponsive to environment under lens.");
  } else {
    motionDesc = "Stable bed positioning. Motor patterns correspond to normal resting state.";
  }
  
  fusedInsights.push({
    modality: "Vision Camera",
    factor: `Motor Motion tracking (${cameraMotion.toUpperCase()})`,
    description: motionDesc,
    status: (cameraMotion === "attempting-exit" || cameraMotion === "thrashing") ? "critical" : (cameraMotion === "restless" || cameraMotion === "lethargic-unresponsive") ? "warning" : "stable"
  });

  // B. Bed Exit State
  let bedExitImpact = 0;
  let exitDesc = "";
  if (bedExit === "exiting-bed") {
    bedExitImpact = 30;
    multiplier += 0.30;
    exitDesc = "ALERT: Body mass center has crossed protective guard rail coordinates. Assist staff needed at box.";
    factors.push("Postural vector confirms guard boundary breach (Exiting Bed).");
  } else if (bedExit === "sitting-edge") {
    bedExitImpact = 15;
    multiplier += 0.15;
    exitDesc = "Posture change: Patient sits on the mattress partition edge. Suspicious of exit attempt.";
    factors.push("Patient sitting on mattress perimeter.");
  } else if (bedExit === "bed-vacant") {
    bedExitImpact = 5;
    exitDesc = "Surveillance report: Bed mattress is fully vacant.";
    factors.push("Vision grid tracks empty bedding system.");
  } else {
    exitDesc = "Patient reclined safely in bed focal center.";
  }

  fusedInsights.push({
    modality: "Vision Camera",
    factor: `Bed Rail Proximity (${bedExit.toUpperCase()})`,
    description: exitDesc,
    status: (bedExit === "exiting-bed") ? "critical" : (bedExit === "sitting-edge") ? "warning" : "stable"
  });

  // C. Chest Movement Excursion
  let chestImpact = 0;
  let chestDesc = "";
  if (chestMovement === "apneic-pause") {
    chestImpact = 35;
    multiplier += 0.35;
    chestDesc = "CRITICAL LIMIT: Chest movement ceased entirely. High asphyxiation / respiratory arrest concern.";
    factors.push("Vision: Apneic pause (no chest excursions registered).");
  } else if (chestMovement === "exaggerated-labored") {
    chestImpact = 20;
    multiplier += 0.20;
    chestDesc = "Heuristic expansion: Extremely deep, heavy accessory muscle retractions detected in throat and intercostals.";
    factors.push("Vision: Labored / exaggerated deep accessory respiration.");
  } else if (chestMovement === "reduced-shallow") {
    chestImpact = 15;
    multiplier += 0.15;
    chestDesc = "Hypoventilation drift: Chest movement amplitude depressed. High retention danger.";
    factors.push("Vision: Reduced / shallow chest expansion depth.");
  } else if (chestMovement === "asymmetric-splinting") {
    chestImpact = 15;
    multiplier += 0.15;
    chestDesc = "Splinting pattern: Left/Right lung excursion is uneven. High risk of unilateral atelectasis or pneumothorax.";
    factors.push("Vision: Asymmetric hemithorax chest movement expansion.");
  } else {
    chestDesc = "Symmetric normal diaphragmatic expansion cycle.";
  }

  fusedInsights.push({
    modality: "Vision Camera",
    factor: `Respiratory Excursion (${chestMovement.toUpperCase()})`,
    description: chestDesc,
    status: (chestMovement === "apneic-pause" || chestMovement === "exaggerated-labored") ? "critical" : (chestMovement === "reduced-shallow" || chestMovement === "asymmetric-splinting") ? "warning" : "stable"
  });

  // --- MODALITY 3: PPG SIGNAL DATA ---
  let ppgImpact = 0;
  let ppgDesc = "";
  if (ppgTrend === "pulseless-flatline") {
    ppgImpact = 40;
    multiplier += 0.40;
    ppgDesc = "CRITICAL ALERT: Photoplethysmogram amplitude flatlined. Verify probe connection or cardiac output immediately.";
    factors.push("PPG Sensor detects flatline pulse feedback.");
  } else if (ppgTrend === "irregular-arrhythmic") {
    ppgImpact = 15;
    multiplier += 0.15;
    ppgDesc = "Telemetry: Pulse-to-pulse waveform interval exhibits extreme variability. Suspicion of atrial fibrillation.";
    factors.push("PPG analysis identifies irregular dicrotic rate rhythm.");
  } else if (ppgTrend === "weak-dicrotic-notch") {
    ppgImpact = 10;
    multiplier += 0.10;
    ppgDesc = "Perfusion loss: Dicrotic notch dampening and weak pulse amplitude detected (suspect low systemic output).";
    factors.push("PPG wave displays diminished stroke output notch.");
  } else if (ppgTrend === "vasoconstriction-clamp") {
    ppgImpact = 8;
    ppgDesc = "Sympathetic drive: Peripheral capillary contraction cycle is clamped. Correlates with impending cold shock.";
    factors.push("PPG Wave shows systemic microvascular constriction clamp.");
  } else {
    ppgDesc = "Excellent pulse envelope integrity with healthy dicrotic waveform.";
  }

  fusedInsights.push({
    modality: "PPG Sensor",
    factor: `PPG Shape Analytics (${ppgTrend.toUpperCase()})`,
    description: ppgDesc,
    status: (ppgTrend === "pulseless-flatline") ? "critical" : (ppgTrend === "irregular-arrhythmic" || ppgTrend === "weak-dicrotic-notch") ? "warning" : "stable"
  });

  // Combined score mathematics
  const extraAggregate = motionImpact + bedExitImpact + chestImpact + ppgImpact;
  let fusedScore = Math.min(100, Math.round((baseScore * 0.4) + (extraAggregate * 0.6) * multiplier));
  
  // Enforce floor of 5 if stable, ceiling of 100
  fusedScore = Math.max(8, Math.min(100, fusedScore));

  // Determine Syndrome Profile & Name
  let syndromeTitle = "Optimal Cardiorespiratory Function";
  let urgency: "Low" | "Medium" | "High" | "Critical" = "Low";
  let actions: string[] = [];

  // Syndrome Classification Matrix
  if (vitals.spo2 < 93 && (chestMovement === "reduced-shallow" || chestMovement === "exaggerated-labored")) {
    syndromeTitle = "Acute Respiratory Distress Syndrome (ARDS) Risk";
    urgency = "Critical";
    actions = [
      "Secure emergency oxygen mask immediately and set O2 titration to 10-15 L/min.",
      "Call respiratory therapist for urgent ABG diagnostics and bedside CPAP deployment.",
      "Notify attending pulmonary critical care registrar.",
      "Verify camera surveillance line is free of structural obstructions."
    ];
  } else if (bedExit === "exiting-bed" || cameraMotion === "attempting-exit") {
    syndromeTitle = "High Severity Patient Fall / Bed Exit Event";
    urgency = "Critical";
    actions = [
      "Deploy floor nursing team to bed quadrant instantly to intercept physical exit.",
      "Activate bed rail vibration warnings and audio bedside staff verbal call system.",
      "Assess cognitive orientation and verify pharmacologic sedative schedule.",
      "Review orthostatic vitals parameters as soon as the patient is safely reclined."
    ];
  } else if (ppgTrend === "pulseless-flatline" && vitals.heartRate < 45) {
    syndromeTitle = "Imminent Ventricular Asphyxia / Cardiovascular Shock";
    urgency = "Critical";
    actions = [
      "Trigger ward emergency blue alert protocol instantly.",
      "Verify oximetry probe and ECG electrode contacts physically.",
      "Prepare crash cart, defibrillator paddles, and emergency subcutaneous Epinephrine.",
      "Establish active central lines resuscitations parameters."
    ];
  } else if (vitals.temperature > 38.3 && vitals.heartRate > 95 && (cameraMotion === "restless" || ppgTrend === "vasoconstriction-clamp")) {
    syndromeTitle = "Hyperdynamic Septic Shock Pathway (SIRS)";
    urgency = "High";
    actions = [
      "Notify attending practitioner on-call regarding infectious multi-system drift.",
      "Execute STAT clinical sepsis order sets (blood cultures x2, serum lactate level).",
      "Infuse 30 mL/kg isotonic crystalloid fluids for microvascular shock support.",
      "Introduce continuous arterial pulse and cardiac tracking telemetry."
    ];
  } else if (vitals.spo2 < 95 || vitals.respiratoryRate > 22 || chestMovement === "reduced-shallow" || ppgTrend === "weak-dicrotic-notch") {
    syndromeTitle = "Mild to Moderate Cardiorespiratory Decompensation";
    urgency = "Medium";
    actions = [
      "Increase vital parameters scanning frequency (every 30 to 60 minutes).",
      "Verify nasal cannula oxygen line placement and oxygen delivery rates.",
      "Reposition patient back to high semi-Fowler's posture (30-45 degrees) to optimize lung volume.",
      "Review baseline cardiology medications schedule with senior nurse on shift."
    ];
  } else if (cameraMotion === "restless" || bedExit === "sitting-edge") {
    syndromeTitle = "Agitation / Guarded Bed Safety Hazard";
    urgency = "Medium";
    actions = [
      "Conduct visual inspect of bedding straps, lines, and peripheral ports status.",
      "Perform interactive delirium screening (CAM-ICU/RASS score appraisal).",
      "Engage verbal de-escalation guidelines and reduce ambient sound pollution.",
      "Increase frequency of falls surveillance inspections."
    ];
  } else {
    // Normal / Low severity
    if (fusedScore >= 45) {
      syndromeTitle = "Guarded Physiological Drift Index";
      urgency = "Medium";
      actions = [
        "Observe patient closely on continuous ward telemetry feed.",
        "Assess hemodynamic response parameters at early clinical rounds interval.",
        "Ensure standard oxygenation ventilation posture is maintained."
      ];
    } else {
      syndromeTitle = "Balanced Cardiorespiratory & Vision Homeostasis";
      urgency = "Low";
      actions = [
        "Maintain standard 4-6 hour visual rounds tracking metrics.",
        "Observe standard baseline pharmacological guidelines.",
        "Continue passive computer vision camera fall-guard surveillance."
      ];
    }
  }

  // Ensure high urgency has critical escalation overrides
  if (fusedScore >= 75) {
    urgency = "Critical";
  } else if (fusedScore >= 45 && urgency === "Low") {
    urgency = "Medium";
  }

  // Calculate confidence based on modality convergence
  // High confidence if multiple modalities are reporting critical matching states
  let confidence = 86; // baseline
  const anomaliesCount = fusedInsights.filter(i => i.status !== "stable").length;
  if (anomaliesCount >= 3) {
    confidence += 10; // highly aligned system signals
  } else if (anomaliesCount === 0) {
    confidence += 8; // stable signal alignment
  } else {
    confidence += 3;
  }
  confidence = Math.max(78, Math.min(99, confidence));

  const hemodynamicSummary = `Vitals track a NEWS2 score of ${trendAnalysis.news2Score} with a ${trendAnalysis.trends.spo2Dir} oxygen trend. The photoplethysmogram shows a ${ppgTrend} envelope waveform.`;
  const visionSummary = `Thermal visual scanning reports respiratory chest expansion depth is ${chestMovement}, combined with a postural safety index of ${bedExit} and motor drift evaluated as ${cameraMotion}.`;

  return {
    syndromeTitle,
    overallScore: fusedScore,
    urgency,
    confidence,
    fusedTelemetryInsights: fusedInsights,
    contributingFactors: factors,
    recommendedActions: actions,
    hemodynamicSummary,
    visionSummary
  };
}

/**
 * Generates initial synthetic state variables matching a target profile
 * for cases where patient objects do not have rich runtime simulation keys.
 */
export function getInitialMultimodalState(patientId: string): MultimodalInputs {
  // Hash patientId to have stable diverse baselines for each clinical block
  const numId = patientId.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  
  const cameraStateMap: CameraMotionState[] = ["stable", "restless", "thrashing", "attempting-exit", "lethargic-unresponsive"];
  const bedStateMap: BedExitState[] = ["in-bed-recline", "sitting-edge", "exiting-bed", "in-bed-recline"];
  const chestStateMap: ChestExpansionState[] = ["normal-symmetric", "reduced-shallow", "exaggerated-labored", "asymmetric-splinting"];
  const ppgStateMap: PpgSignalTrend[] = ["stable-amplitude", "weak-dicrotic-notch", "irregular-arrhythmic", "vasoconstriction-clamp"];

  const cameraMotion = cameraStateMap[numId % cameraStateMap.length];
  const bedExit = bedStateMap[(numId >> 1) % bedStateMap.length];
  const chestMovement = chestStateMap[(numId >> 2) % chestStateMap.length];
  const ppgTrend = ppgStateMap[(numId >> 3) % ppgStateMap.length];

  // Base vitals placeholders if missing
  const vitals = {
    spo2: 95 - (numId % 6), // ranges 89 - 95
    heartRate: 72 + (numId % 50), // ranges 72 - 122
    systolic: 120 - (numId % 35),
    diastolic: 80 - (numId % 15),
    temperature: 36.5 + (numId % 30) / 10, // ranges 36.5 - 39.5
    respiratoryRate: 14 + (numId % 12) // ranges 14 - 26
  };

  return {
    vitals,
    cameraMotion,
    bedExit,
    chestMovement,
    ppgTrend
  };
}
