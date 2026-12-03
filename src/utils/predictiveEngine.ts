/**
 * CareSync AI - Predictive Early Warning Engine
 * 
 * Implements clinical risk modeling inspired by the National Early Warning Score 2 (NEWS2),
 * augmented with customized rate-of-change trend calculations to forecast clinical deterioration,
 * sepsis risk, respiratory failure risk, and cardiac instability.
 */

export interface ExplanationModel {
  title: string;
  key: "deterioration" | "sepsis" | "respiratory" | "cardiac";
  score: number;
  confidence: number;
  severity: "Low" | "Medium" | "High" | "Critical";
  contributingFactors: {
    factor: string;
    text: string;
    triggered: boolean;
    impact: "high" | "medium" | "low" | "none";
  }[];
  trendSummary: string;
  actions: string[];
}

export interface PredictiveAnalysis {
  news2Score: number;
  overallRiskScore: number; // 0 - 100 Scale
  severity: "Low" | "Medium" | "High" | "Critical";
  confidence: number; // 0 - 100 % Based on data density and noise
  predictions: {
    clinicalDeterioration: number; // Probability 0-100%
    sepsisRisk: number; // Probability 0-100%
    respiratoryFailure: number; // Probability 0-100%
    cardiacInstability: number; // Probability 0-100%
  };
  clinicalFindings: string[];
  estimatedInterventionTime: string; // e.g. "30 Minutes", "2.5 Hours", etc.
  trends: {
    spo2Dir: "up" | "down" | "stable";
    heartRateDir: "up" | "down" | "stable";
    respiratoryRateDir: "up" | "down" | "stable";
    systolicBPDir: "up" | "down" | "stable";
    temperatureDir: "up" | "down" | "stable";
  };
  recommendations: string[];
  explanations: ExplanationModel[];
  rawExplanationJson: string;
}

export interface PatientVitals {
  spo2: number;
  heartRate: number;
  systolic: number;
  diastolic: number;
  temperature: number;
  respiratoryRate: number;
}

export interface PatientHistory {
  spo2: number[];
  heartRate: number[];
  systolic: number[];
  temperature: number[];
  respiratoryRate: number[];
}

/**
 * Helper to calculate linear regression slope on a slice of numbers.
 * Fast, precise method to evaluate rate-of-change.
 */
function calculateSlope(values: number[]): number {
  if (!values || values.length < 3) return 0;
  // Look at the trailing 10 points
  const subset = values.slice(-10);
  const n = subset.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += subset[i];
    sumXY += i * subset[i];
    sumXX += i * i;
  }
  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) return 0;
  return (n * sumXY - sumX * sumY) / denominator;
}

/**
 * Calculates NEWS2 Points for Respiration Rate (rpm)
 */
function getRespScore(rr: number): number {
  if (rr <= 8) return 3;
  if (rr >= 9 && rr <= 11) return 1;
  if (rr >= 12 && rr <= 20) return 0;
  if (rr >= 21 && rr <= 24) return 2;
  return 3; // rr >= 25
}

/**
 * Calculates NEWS2 Points for SpO2 (%)
 * Custom supports Standard (Scale 1) and Hypercapnic/COPD (Scale 2) parameters.
 */
function getSpO2Score(spo2: number, isCopd: boolean): number {
  if (isCopd) {
    // SpO2 Scale 2 (COPD Target: 88-92%)
    if (spo2 >= 97) return 3; // Hyper-oxygenation risk in COPD
    if (spo2 >= 95 && spo2 <= 96) return 2;
    if (spo2 >= 93 && spo2 <= 94) return 1;
    if (spo2 >= 88 && spo2 <= 92) return 0; // Ideal range for chronic retention
    if (spo2 >= 86 && spo2 <= 87) return 1;
    if (spo2 >= 84 && spo2 <= 85) return 2;
    return 3; // spo2 <= 83
  } else {
    // SpO2 Scale 1 (Standard)
    if (spo2 >= 96) return 0;
    if (spo2 >= 94 && spo2 <= 95) return 1;
    if (spo2 >= 92 && spo2 <= 93) return 2;
    return 3; // spo2 <= 91
  }
}

/**
 * Calculates NEWS2 Points for Systolic Blood Pressure (mmHg)
 */
function getSystolicScore(sbp: number): number {
  if (sbp <= 90) return 3;
  if (sbp >= 91 && sbp <= 100) return 2;
  if (sbp >= 101 && sbp <= 110) return 1;
  if (sbp >= 111 && sbp <= 219) return 0;
  return 3; // sbp >= 220
}

/**
 * Calculates NEWS2 Points for Heart Rate (Pulse bpm)
 */
function getHeartRateScore(hr: number): number {
  if (hr <= 40) return 3;
  if (hr >= 41 && hr <= 50) return 1;
  if (hr >= 51 && hr <= 90) return 0;
  if (hr >= 91 && hr <= 110) return 1;
  if (hr >= 111 && hr <= 130) return 2;
  return 3; // hr >= 131
}

/**
 * Calculates NEWS2 Points for Temperature (C)
 */
function getTempScore(temp: number): number {
  if (temp <= 35.0) return 3;
  if (temp >= 35.1 && temp <= 36.0) return 1;
  if (temp >= 36.1 && temp <= 38.0) return 0;
  if (temp >= 38.1 && temp <= 39.0) return 1;
  return 2; // temp >= 39.1
}

/**
 * Expert clinical logic to analyze real-time vitals and historical trends.
 * Generates an end-to-end medical prediction packet.
 */
export function analyzePatientTrends(
  vitals: PatientVitals,
  history?: PatientHistory,
  admissionReason: string = ""
): PredictiveAnalysis {
  const isCopd = admissionReason.toLowerCase().includes("copd") || 
                 admissionReason.toLowerCase().includes("respiratory failure") ||
                 admissionReason.toLowerCase().includes("bronchial");

  const spo2 = vitals.spo2;
  const hr = vitals.heartRate;
  const sbp = vitals.systolic;
  const rr = vitals.respiratoryRate;
  const temp = vitals.temperature;

  // 1. Calculate base NEWS2 components
  const rrPoints = getRespScore(rr);
  const spo2Points = getSpO2Score(spo2, isCopd);
  const sbpPoints = getSystolicScore(sbp);
  const hrPoints = getHeartRateScore(hr);
  const tempPoints = getTempScore(temp);

  // Consciousness simulation: ACVPU (0 or 3 points)
  // Simulated if unavailable, based on severe hypoxia or severe shock
  const isUnconsciousOrConfused = spo2 < 82 || (sbp < 80 && hr > 130);
  const acvpuPoints = isUnconsciousOrConfused ? 3 : 0;

  // Supplemental Oxygen simulation: assume yes if patient is admitted for COPD/Pneumonia and SpO2 is assisted
  const isSuppOxygen = isCopd && (spo2 < 95);
  const oxygenPoints = isSuppOxygen ? 2 : 0;

  const news2Score = rrPoints + spo2Points + sbpPoints + hrPoints + tempPoints + acvpuPoints + oxygenPoints;

  // 2. Trend assessment (rate of change slopes)
  const spo2Slope = history ? calculateSlope(history.spo2) : 0;
  const hrSlope = history ? calculateSlope(history.heartRate) : 0;
  const rrSlope = history ? calculateSlope(history.respiratoryRate) : 0;
  const sbpSlope = history ? calculateSlope(history.systolic) : 0;
  const tempSlope = history ? calculateSlope(history.temperature) : 0;

  // Directions
  const spo2Dir = spo2Slope < -0.1 ? "down" : spo2Slope > 0.1 ? "up" : ("stable" as const);
  const heartRateDir = hrSlope < -0.6 ? "down" : hrSlope > 0.6 ? "up" : ("stable" as const);
  const respiratoryRateDir = rrSlope < -0.15 ? "down" : rrSlope > 0.15 ? "up" : ("stable" as const);
  const systolicBPDir = sbpSlope < -0.8 ? "down" : sbpSlope > 0.8 ? "up" : ("stable" as const);
  const temperatureDir = tempSlope < -0.04 ? "down" : tempSlope > 0.04 ? "up" : ("stable" as const);

  // 3. Clinical Findings Generator
  const clinicalFindings: string[] = [];
  if (news2Score >= 7) clinicalFindings.push("Immediate clinical response required (NEWS2 ≥ 7 status).");
  if (spo2 < 92) clinicalFindings.push(`Hypoxia detected (${spo2}% SpO2) - oxygen desat alert.`);
  if (rr > 24) clinicalFindings.push(`Tachypneic respiratory rate detected (${rr} rpm) showing severe work of breathing.`);
  if (hr > 110) clinicalFindings.push(`Significant tachycardia present (${hr} bpm) indicating physiological strain.`);
  if (sbp < 90) clinicalFindings.push(`Hypotension episode detected (${sbp} mmHg) - potential shock hazard.`);
  if (temp > 38.5) clinicalFindings.push(`Hyperthermia / spiking pyrexia (${temp}°C) indicating active systemic response.`);

  // Slope-based warnings
  if (spo2Dir === "down" && spo2Points > 0) {
    clinicalFindings.push("Desaturation slope detected; SpO2 is drifting downward.");
  }
  if (heartRateDir === "up" && systolicBPDir === "down") {
    clinicalFindings.push("Physiological warning: Inverse cardiovascular response (HR rising + BP dropping).");
  }
  if (respiratoryRateDir === "up" && spo2Dir === "down") {
    clinicalFindings.push("Severe respiratory drift: Breathing rate is rising while oxygenation collapses.");
  }

  // 4. Score Predictions (0 - 100%)
  // Sepsis Risk (SIRS criteria mapped with trend velocity)
  let sepsisRisk = 0;
  const hasFever = temp > 38.0 || temp < 36.0;
  const hasTachycardia = hr > 90;
  const hasTachypnea = rr > 20;
  if (hasFever) sepsisRisk += 25;
  if (hasTachycardia) sepsisRisk += 25;
  if (hasTachypnea) sepsisRisk += 25;
  if (sbp < 100) sepsisRisk += 15;
  if (tempSlope > 0.05) sepsisRisk += 10; // Rising temperature trend
  
  // Respiratory Failure Risk
  let respRisk = 0;
  if (spo2 < 93) respRisk += 35;
  else if (spo2 < 96) respRisk += 15;
  if (rr > 22) respRisk += 30;
  else if (rr > 18) respRisk += 10;
  if (spo2Dir === "down") respRisk += 20;
  if (respiratoryRateDir === "up") respRisk += 15;

  // Cardiac Instability Risk
  let cardiacRisk = 0;
  if (hr > 110 || hr < 50) cardiacRisk += 30;
  if (sbp < 95 || sbp > 170) cardiacRisk += 30;
  const shockIndex = hr / sbp;
  if (shockIndex > 0.9) cardiacRisk += 20;
  if (systolicBPDir === "down") cardiacRisk += 10;
  if (heartRateDir === "up") cardiacRisk += 10;

  // Overall Clinical Deterioration
  // Mapped directly using NEWS2 score and rate of drift
  let deteriorationRisk = Math.min(100, Math.round((news2Score / 15) * 85));
  if (spo2Dir === "down") deteriorationRisk += 10;
  if (systolicBPDir === "down") deteriorationRisk += 10;
  if (respiratoryRateDir === "up") deteriorationRisk += 5;
  
  // Clean bounds [5, 99] for visualization
  const clip = (val: number) => Math.max(8, Math.min(98, Math.round(val)));
  
  const finalSepsis = clip(sepsisRisk);
  const finalResp = clip(respRisk);
  const finalCardiac = clip(cardiacRisk);
  const finalDeterioration = clip(deteriorationRisk);

  // 5. Overall Risk Score
  let overallRiskScore = Math.round(
    (finalDeterioration * 0.45) + 
    (finalResp * 0.20) + 
    (finalCardiac * 0.20) + 
    (finalSepsis * 0.15)
  );

  // 6. Severity Categories
  let severity: "Low" | "Medium" | "High" | "Critical" = "Low";
  if (overallRiskScore >= 75 || news2Score >= 7) {
    severity = "Critical";
  } else if (overallRiskScore >= 45 || news2Score >= 5) {
    severity = "High";
  } else if (overallRiskScore >= 20 || news2Score >= 3) {
    severity = "Medium";
  }
  // Keep the 0-100 index consistent with the severity band when NEWS2 alone sets the band
  // (e.g. NEWS2 >= 7 is Critical even if the weighted sub-risks are lower).
  const bandFloor = { Critical: 75, High: 45, Medium: 20, Low: 0 }[severity];
  overallRiskScore = Math.max(overallRiskScore, bandFloor);

  // 7. Estimated Time Until Intervention
  let estimatedInterventionTime = "Stable (shift monitoring)";
  if (severity === "Critical") {
    estimatedInterventionTime = "15 - 30 Minutes";
  } else if (severity === "High") {
    estimatedInterventionTime = "1 - 2 Hours";
  } else if (severity === "Medium") {
    estimatedInterventionTime = "4 - 6 Hours";
  }

  // 8. Confidence estimation
  // Based on historical data density and variance
  let confidence = 94; // Base value
  if (history && history.spo2.length > 0) {
    const dataPoints = history.spo2.length;
    if (dataPoints > 15) confidence += 4;
    else if (dataPoints < 5) confidence -= 5;
  } else {
    confidence -= 10; // lower confidence if no trail
  }
  // Standardize confidence range [75, 98]%
  confidence = Math.max(75, Math.min(98, confidence));

  // 9. Recommendations
  const recommendations: string[] = [];
  if (severity === "Critical") {
    recommendations.push("Initiate Rapid Response Team (RRT) protocol immediately.");
    recommendations.push("Continuous cardiorespiratory monitoring & bedside clinician stand-by");
    recommendations.push("Ensure patent airway and supplemental high-flow O2 setup.");
  } else if (severity === "High") {
    recommendations.push("Request urgent clinical review by senior registrar/physician.");
    recommendations.push("Increase vital check frequency to every 30-60 minutes.");
    recommendations.push("Prepare IV access and order stat sepsis workspace screens.");
  } else if (severity === "Medium") {
    recommendations.push("Notify ward charge nurse of physiological drift baseline.");
    recommendations.push("Observe vital indicators closely on telemetry feed.");
    recommendations.push("Assess hydration, airway compliance, and medication schedule.");
  } else {
    recommendations.push("Routine observation schedule maintained (every 4-6 hours).");
    recommendations.push("Promote mobility and standard physical pulmonary support care.");
  }

  if (clinicalFindings.length === 0) {
    clinicalFindings.push("All vitals optimal. Normal hemodynamics within target margins.");
  }

  // 10. Explainable AI Explanations Generator
  const explanations: ExplanationModel[] = [
    {
      title: "Sepsis Shock Path Risk",
      key: "sepsis",
      score: finalSepsis,
      confidence,
      severity: finalSepsis >= 75 ? "Critical" : finalSepsis >= 45 ? "High" : finalSepsis >= 20 ? "Medium" : "Low",
      contributingFactors: [
        {
          factor: "Abnormal Core Temperature",
          text: `Temperature of ${temp}°C is ${hasFever ? "outside standard homeostatic bounds (<36°C or >38°C)" : "within target bounds"}`,
          triggered: hasFever,
          impact: hasFever ? "high" : "none"
        },
        {
          factor: "Tachycardic Pulse rate",
          text: `Pulse rate of ${hr} bpm is ${hasTachycardia ? "elevated above SIRS threshold (>90 bpm)" : "within physiological limits"}`,
          triggered: hasTachycardia,
          impact: hasTachycardia ? "medium" : "none"
        },
        {
          factor: "Tachypneic Respiration",
          text: `Respiratory frequency of ${rr} rpm is ${hasTachypnea ? "accelerate (SIRS >20 rpm)" : "within stable limits"}`,
          triggered: hasTachypnea,
          impact: hasTachypnea ? "medium" : "none"
        },
        {
          factor: "Systemic Hypotension",
          text: `Systolic BP of ${sbp} mmHg is ${sbp < 100 ? "depressed (<100 mmHg), indicative of early vascular hypoperfusion/shock" : "stable"}`,
          triggered: sbp < 100,
          impact: sbp < 100 ? "high" : "none"
        },
        {
          factor: "Pyrexia Rising Velocity",
          text: `Temperature trend is ${tempSlope > 0.05 ? "rising rapidly (active systemic flare)" : "stable or falling"}`,
          triggered: tempSlope > 0.05,
          impact: tempSlope > 0.05 ? "medium" : "none"
        }
      ],
      trendSummary: `Core temperature is ${temperatureDir}, Pulse rate is ${heartRateDir}, and Respiration rate is ${respiratoryRateDir}.`,
      actions: [
        "Notify attending medical practitioner immediately regarding Sepsis Risk.",
        "Obtain blood cultures from modern peripheral and central venous sites (2-set minimum).",
        "Sepsis screening: order arterial lactate level, liver function tests, and complete blood count.",
        "Initiate wide-spectrum intravenous antibiotic infusion within the golden hour."
      ]
    },
    {
      title: "Respiratory Failure Risk",
      key: "respiratory",
      score: finalResp,
      confidence,
      severity: finalResp >= 75 ? "Critical" : finalResp >= 45 ? "High" : finalResp >= 20 ? "Medium" : "Low",
      contributingFactors: [
        {
          factor: "Oxygen Saturation Drop",
          text: `Pulse oximetry desaturation at ${spo2}% SpO2 ${spo2 < 93 ? "(severe hypoxemia <93%)" : spo2 < 96 ? "(mild hypoxia <96%)" : "(normal >96%)"}`,
          triggered: spo2 < 96,
          impact: spo2 < 93 ? "high" : spo2 < 96 ? "medium" : "none"
        },
        {
          factor: "Tachypneic Workload",
          text: `Respiratory rate of ${rr} rpm is ${rr > 22 ? "clinically critical (>22 rpm)" : rr > 18 ? "guardedly high (>18 rpm)" : "normal"}`,
          triggered: rr > 18,
          impact: rr > 22 ? "high" : rr > 18 ? "medium" : "none"
        },
        {
          factor: "Oxygen Desat Trend",
          text: `Saturation curve shows ${spo2Dir === "down" ? "consistent slide/decline (desaturation shift)" : "stable ventilation"}`,
          triggered: spo2Dir === "down",
          impact: spo2Dir === "down" ? "high" : "none"
        },
        {
          factor: "Ventilation Rate Velocity",
          text: `Work of breathing is ${respiratoryRateDir === "up" ? "climbing rapidly (respiratory exhaustion danger)" : "stable"}`,
          triggered: respiratoryRateDir === "up",
          impact: respiratoryRateDir === "up" ? "medium" : "none"
        }
      ],
      trendSummary: `Oxygenation vector is pointing ${spo2Dir} combined with a ${respiratoryRateDir} respiratory velocity.`,
      actions: [
        "Re-assess airway patency and administer high-flow oxygen protocol immediately.",
        "Request vital arterial blood gas (ABG) panel to confirm pO2 and metabolic retention.",
        "Prepare non-invasive positive pressure ventilator (BiPAP/CPAP) support guidelines.",
        "Coordinate bedside evaluation with expert respiratory therapists."
      ]
    },
    {
      title: "Cardiac Instability Risk",
      key: "cardiac",
      score: finalCardiac,
      confidence,
      severity: finalCardiac >= 75 ? "Critical" : finalCardiac >= 45 ? "High" : finalCardiac >= 15 ? "Medium" : "Low",
      contributingFactors: [
        {
          factor: "Arrythmia / Tach-brady alert",
          text: `Heart rate is ${hr} bpm ${hr > 110 ? "(extreme tachycardia >110 bpm)" : hr < 50 ? "(bradycardic heart rate <50 bpm)" : "(normal range)"}`,
          triggered: hr > 110 || hr < 50,
          impact: hr > 110 || hr < 50 ? "high" : "none"
        },
        {
          factor: "Abnormal Arterial Pressure",
          text: `Systolic BP of ${sbp} mmHg ${sbp < 95 ? "(cardiovascular shock shock threshold <95 mmHg)" : sbp > 170 ? "(severe hypertension >170 mmHg)" : "(normal)"}`,
          triggered: sbp < 95 || sbp > 170,
          impact: sbp < 95 || sbp > 170 ? "high" : "none"
        },
        {
          factor: "Elevated Shock Index",
          text: `Shock coefficient of ${shockIndex.toFixed(2)} ${shockIndex > 0.9 ? "(concerning compensatory indicator >0.9)" : "(balanced <0.9)"}`,
          triggered: shockIndex > 0.9,
          impact: shockIndex > 0.9 ? "high" : "none"
        },
        {
          factor: "Inverse Cardiovascular Coupling",
          text: `Hemodynamic balance: ${heartRateDir === "up" && systolicBPDir === "down" ? "unstable (heart rate rising while blood pressure falls)" : "stable correlation"}`,
          triggered: heartRateDir === "up" && systolicBPDir === "down",
          impact: heartRateDir === "up" && systolicBPDir === "down" ? "high" : "none"
        }
      ],
      trendSummary: `Pulse performance trend is ${heartRateDir} in contrast with a ${systolicBPDir} systolic blood pressure trend.`,
      actions: [
        "Obtain priority 12-lead Electrocardiogram (ECG) and connect to continuous telemetry tracker.",
        "Increase checking of serum electrolytes (K+ and Mg++) & cardiac Troponins.",
        "Assess peripheral perfusion index and ensure bilateral intravenous lines have been established.",
        "Ensure fluid resuscitation parameters match central venous compliance thresholds."
      ]
    },
    {
      title: "Physiological Drift (Clinical Deterioration)",
      key: "deterioration",
      score: finalDeterioration,
      confidence,
      severity: finalDeterioration >= 75 ? "Critical" : finalDeterioration >= 45 ? "High" : finalDeterioration >= 20 ? "Medium" : "Low",
      contributingFactors: [
        {
          factor: "High NEWS2 Threshold",
          text: `Aggregate NEWS2 score is ${news2Score} points ${news2Score >= 7 ? "(critical deterioration status ≥7)" : "stable"}`,
          triggered: news2Score >= 7,
          impact: news2Score >= 7 ? "high" : "none"
        },
        {
          factor: "Declining Oxygenation Trend",
          text: `Primary SpO2 trend is ${spo2Dir === "down" ? "drifting downward (hypoxic shift)" : "stable"}`,
          triggered: spo2Dir === "down",
          impact: spo2Dir === "down" ? "high" : "none"
        },
        {
          factor: "Vascular Outflow Slide",
          text: `Systemic BP trend is ${systolicBPDir === "down" ? "sliding downward (perfusion compromise)" : "stable"}`,
          triggered: systolicBPDir === "down",
          impact: systolicBPDir === "down" ? "high" : "none"
        },
        {
          factor: "Work of Breathing Drift",
          text: `Respiratory trend is ${respiratoryRateDir === "up" ? "drifting upward (exertional compensation)" : "stable"}`,
          triggered: respiratoryRateDir === "up",
          impact: respiratoryRateDir === "up" ? "medium" : "none"
        }
      ],
      trendSummary: `Unified multi-system evaluation tracks a general ${severity} clinical deterioration risk.`,
      actions: [
        "Elevate frequency of bedside observation scans to continuous visual/telemetry assessment.",
        "Alert ward supervisor and direct registrar for comprehensive bedside assessment.",
        "Clarify target life-support bounds, therapeutic goals and clinical directives."
      ]
    }
  ];

  const rawExplanationJson = JSON.stringify(explanations, null, 2);

  return {
    news2Score,
    overallRiskScore,
    severity,
    confidence,
    predictions: {
      clinicalDeterioration: finalDeterioration,
      sepsisRisk: finalSepsis,
      respiratoryFailure: finalResp,
      cardiacInstability: finalCardiac
    },
    clinicalFindings,
    estimatedInterventionTime,
    trends: {
      spo2Dir,
      heartRateDir,
      respiratoryRateDir,
      systolicBPDir,
      temperatureDir
    },
    recommendations,
    explanations,
    rawExplanationJson
  };
}

/**
 * Generates synthetic history-augmented vitals structure for patients 
 * where historical arrays are shallow or static.
 */
export function generateSyntheticHistory(baseValue: number, length = 20, driftPct = 0.05): number[] {
  const result: number[] = [];
  let current = baseValue;
  for (let i = 0; i < length; i++) {
    const drift = current * driftPct * (Math.random() - 0.52); // slight downward bias for realism
    current += drift;
    result.push(Math.round(current * 10) / 10);
  }
  return result;
}
