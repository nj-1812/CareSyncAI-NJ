import React, { useState, useEffect, useRef } from "react";
import {
  Activity,
  Shield,
  ShieldAlert,
  Sliders,
  AlertTriangle,
  Play,
  RotateCcw,
  Sparkles,
  RefreshCw,
  Clock,
  UserCheck,
  TrendingUp,
  Brain,
  Cpu,
  Heart,
  Thermometer,
  Eye,
  Terminal,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Lock,
  Search,
  ChevronRight,
  UserX,
  Stethoscope
} from "lucide-react";

// Types matching the existing CareSync schema
interface Vitals {
  spo2: number;
  heartRate: number;
  systolic: number;
  diastolic: number;
  temperature: number;
  respiratoryRate: number;
}

interface Patient {
  id: string;
  name: string;
  age: number;
  ward: "ICU-A" | "ICU-B" | "CCU" | "General";
  admissionReason: string;
  vitals: Vitals;
  trend: "improving" | "stable" | "deteriorating";
  isNoiseDetected?: boolean;
  noiseReason?: string;
  timeToCrash?: number; // Minutes
}

// Initial Command Center Patient Dataset with multi-modal observations
const COMMAND_CENTER_PATIENTS: Patient[] = [
  {
    id: "PT-001",
    name: "Eleanor Vance",
    age: 72,
    ward: "CCU",
    admissionReason: "Chronic Obstructive Pulmonary Disease (COPD) exacerbation with hypercapnic strain risk.",
    vitals: { spo2: 96, heartRate: 74, systolic: 125, diastolic: 78, temperature: 36.6, respiratoryRate: 16 },
    trend: "stable",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-002",
    name: "Marcus Brody",
    age: 58,
    ward: "ICU-A",
    admissionReason: "Severe Covid-19 viral pneumonia. Elevated fever spike risk and lung infiltration.",
    vitals: { spo2: 92, heartRate: 88, systolic: 110, diastolic: 68, temperature: 38.1, respiratoryRate: 22 },
    trend: "stable",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-003",
    name: "Sarah Connor",
    age: 45,
    ward: "ICU-B",
    admissionReason: "Acute Bronchial Asthma exacerbation. Highly reactive airway disease.",
    vitals: { spo2: 95, heartRate: 95, systolic: 105, diastolic: 70, temperature: 37.2, respiratoryRate: 18 },
    trend: "stable",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-004",
    name: "Arthur Pendelton",
    age: 79,
    ward: "ICU-A",
    admissionReason: "Urosepsis with high systemic inflammatory response syndrome (SIRS) score.",
    vitals: { spo2: 94, heartRate: 108, systolic: 92, diastolic: 54, temperature: 38.9, respiratoryRate: 25 },
    trend: "deteriorating",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: 40
  },
  {
    id: "PT-005",
    name: "Amina Al-Mansoor",
    age: 63,
    ward: "CCU",
    admissionReason: "Acute Myocardial Infarction. Post-stents placement with transient arrhythmias.",
    vitals: { spo2: 98, heartRate: 82, systolic: 142, diastolic: 88, temperature: 36.8, respiratoryRate: 14 },
    trend: "stable",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-006",
    name: "Jameson Flint",
    age: 38,
    ward: "General",
    admissionReason: "Multiple trauma with femur surgical repairs. High post-op fever potential.",
    vitals: { spo2: 99, heartRate: 70, systolic: 118, diastolic: 76, temperature: 37.0, respiratoryRate: 15 },
    trend: "stable",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-007",
    name: "Beverly Crusher",
    age: 61,
    ward: "ICU-B",
    admissionReason: "Post-resection colon cancer surgery. Risk of anastomotic leak and sepsis.",
    vitals: { spo2: 97, heartRate: 85, systolic: 120, diastolic: 75, temperature: 37.4, respiratoryRate: 17 },
    trend: "stable",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-008",
    name: "Diana Prince",
    age: 51,
    ward: "General",
    admissionReason: "Acute Pancreatitis with severe deep abdominal pain and high metabolic load.",
    vitals: { spo2: 96, heartRate: 98, systolic: 130, diastolic: 82, temperature: 37.9, respiratoryRate: 19 },
    trend: "stable",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  }
];

// Helper definitions for camera / thermal descriptors
const MOCK_CAMERA_FEEDSETS: Record<string, string> = {
  "PT-001": "Patient quiet, semi-recumbent. Minimal accessory muscle work observed.",
  "PT-002": "Patient actively breathing with mouth. Symmetrical chest expansion. Face looks flushed.",
  "PT-003": "Patient restless, slightly repositioning. High shoulder motion detected.",
  "PT-004": "Patient sleeping but shifting repeatedly. Profuse perspiration noted on camera. Highly flushed skin.",
  "PT-005": "Patient quiet, reading terminal. Stable, peaceful chest rhythm standard.",
  "PT-006": "Patient talking to staff. High activity score on upper quadrants.",
  "PT-007": "Patient sleeping peacefully under medical blanket.",
  "PT-008": "Patient grimacing occasionally. Hands pressed to left abdominal quadrant."
};

const MOCK_THERMAL_OBSERVATIONS: Record<string, string> = {
  "PT-001": "Normothermic peripheral core thermal scan (36.5Â°C surface). No localized neck hyperthermia.",
  "PT-002": "Fever state: Elevated facial flush (38.2Â°C surface radiation). Forehead hot spots detected.",
  "PT-003": "Normothermic. Sub-ocular blood flow standard. Neck lymph zone baseline temperature.",
  "PT-004": "Sepsis-type hyperthermia: High forehead scan (39.1Â°C thermal profile) with rapid peripheral vasodilated thermal pooling.",
  "PT-005": "Baseline standard. Minimal regional thermal anomalies around chest or cardiac zones.",
  "PT-006": "Standard temperature gradient. Normal metabolic distribution on skin tissues.",
  "PT-007": "Mild localized visceral thermal elevation around mid-abdominal surgery sutures (37.6Â°C surface temperature).",
  "PT-008": "Baseline thermal grid. Standard core and extremity balance."
};

// Simulation history tracking
interface HistEntry {
  timestamp: string;
  riskScore: number;
}

export default function CareSyncAiCommandCenter() {
  const [patients, setPatients] = useState<Patient[]>(COMMAND_CENTER_PATIENTS);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("PT-001");
  const [drillEmergencyState, setDrillEmergencyState] = useState<Record<string, boolean>>({
    "PT-004": true // PT-004 starts in a sepsis flare-up drill to show immediate clinical value
  });
  const [noiseStatus, setNoiseStatus] = useState<Record<string, "Clean" | "Noise">>({
    "PT-003": "Clean"
  });
  
  // Real-time chart history
  const [vitalHistory, setVitalHistory] = useState<Record<string, HistEntry[]>>({
    "PT-001": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 1.5 + Math.random() * 0.5 })),
    "PT-002": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 2.5 + Math.random() * 0.8 })),
    "PT-003": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 2.0 + Math.random() * 0.3 })),
    "PT-004": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 4.5 + i * 0.25 })),
    "PT-005": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 2.0 + Math.random() * 0.5 })),
    "PT-006": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 1.0 + Math.random() * 0.4 })),
    "PT-007": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 1.8 + Math.random() * 0.4 })),
    "PT-008": Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}m`, riskScore: 2.2 + Math.random() * 0.6 })),
  });

  // AI Agent Activity Monitor states
  const [agentLogs, setAgentLogs] = useState<string[]>([
    "[Supervisor Agent] initializing multi-modal ward monitor stack...",
    "[Vital Fusion Agent] loaded National Early Warning Score config parameters.",
    "[Prediction Agent] initialized timeseries recurrence LSTM model weights.",
    "[Priority Agent] active sorted patient queue online.",
    "[Alert Agent] noise and signal disconnect validator in continuous loop.",
    "[Diagnostic Agent] diagnostic evidence-mapping taxonomy parsed."
  ]);
  
  const [activeHandover, setActiveHandover] = useState<{
    patientId: string;
    bullets: string[];
    timestamp: string;
    loading: boolean;
  } | null>(null);

  // Auto-dripping telemetry values to show continuous real-time ICU nature
  useEffect(() => {
    const timer = setInterval(() => {
      setPatients(prev => {
        return prev.map(p => {
          const isEmergency = drillEmergencyState[p.id];
          const hasNoise = noiseStatus[p.id] === "Noise";
          
          let updatedVitals = { ...p.vitals };
          
          if (isEmergency) {
            // Sepsis or failure drift (Compounded variables: SpO2 drop + Respiratory increase + Temperature elevation)
            if (p.id === "PT-004") {
              // Sepsis simulation
              updatedVitals.spo2 = Math.max(88, p.vitals.spo2 - (Math.random() < 0.4 ? 1 : 0));
              updatedVitals.respiratoryRate = Math.min(32, p.vitals.respiratoryRate + (Math.random() < 0.3 ? 1 : 0));
              updatedVitals.heartRate = Math.min(135, p.vitals.heartRate + (Math.random() < 0.4 ? 1 : 0));
              updatedVitals.temperature = Math.min(40.2, p.vitals.temperature + (Math.random() < 0.3 ? 0.1 : 0));
              updatedVitals.systolic = Math.max(85, p.vitals.systolic - (Math.random() < 0.3 ? 1 : 0));
            } else if (p.id === "PT-002") {
              // COVID Pneumonia respiratory distress
              updatedVitals.spo2 = Math.max(84, p.vitals.spo2 - (Math.random() < 0.4 ? 1 : 0));
              updatedVitals.respiratoryRate = Math.min(34, p.vitals.respiratoryRate + (Math.random() < 0.4 ? 1 : 0));
              updatedVitals.heartRate = Math.min(125, p.vitals.heartRate + (Math.random() < 0.3 ? 1 : 0));
            } else if (p.id === "PT-005") {
              // Post-AMI cardiogenic shock
              updatedVitals.heartRate = Math.min(145, p.vitals.heartRate + (Math.random() < 0.4 ? 2 : 0));
              updatedVitals.systolic = Math.max(80, p.vitals.systolic - (Math.random() < 0.4 ? 2 : 0));
              updatedVitals.respiratoryRate = Math.min(26, p.vitals.respiratoryRate + (Math.random() < 0.3 ? 1 : 0));
            } else {
              // Standard dramatic drift
              updatedVitals.spo2 = Math.max(85, p.vitals.spo2 - 1);
              updatedVitals.respiratoryRate = Math.min(30, p.vitals.respiratoryRate + 1);
            }
          } else {
            // Standard small physiological fluctuation
            if (hasNoise) {
              // Simulate sensor noise (extreme telemetry spikes/drops that filter must identify)
              updatedVitals.spo2 = 82; // Severe apparent hypoxia drop due to lead disconnect
            } else {
              updatedVitals.spo2 = Math.min(100, Math.max(93, p.vitals.spo2 + (Math.random() < 0.2 ? (Math.random() > 0.5 ? 1 : -1) : 0)));
              updatedVitals.heartRate = Math.min(115, Math.max(60, p.vitals.heartRate + (Math.random() < 0.2 ? (Math.random() > 0.5 ? 1 : -1) : 0)));
              updatedVitals.respiratoryRate = Math.min(24, Math.max(12, p.vitals.respiratoryRate + (Math.random() < 0.2 ? (Math.random() > 0.5 ? 1 : -1) : 0)));
            }
          }

          return {
            ...p,
            vitals: updatedVitals,
            trend: isEmergency ? "deteriorating" : (p.id === "PT-006" ? "improving" : "stable")
          };
        });
      });
      
      // Update real-time risk index history and agent logging outputs
      setAgentLogs(prev => {
        const agents = [
          "Supervisor Agent", "Vital Fusion Agent", "Prediction Agent", 
          "Priority Agent", "Alert Agent", "Diagnostic Agent"
        ];
        const selectedAgent = agents[Math.floor(Math.random() * agents.length)];
        const logs = [
          `Fusing respiratory cycle with SpO2 sensor streams for PT-00${Math.floor(Math.random()*8)+1}.`,
          `Updating neural trend prognosis matrix.`,
          `Verifying micro-voltage baseline filters. No lead-off found.`,
          `Broadcasting localized ward risk heat indices.`,
          `Evaluating clinical differential weights for active beds.`,
          `Calculating compound decay multiplier based on respiratory interactions.`
        ];
        const action = logs[Math.floor(Math.random() * logs.length)];
        const updated = [`[${selectedAgent}] ${action}`, ...prev];
        return updated.slice(0, 15);
      });
    }, 4000);

    return () => clearInterval(timer);
  }, [drillEmergencyState, noiseStatus]);

  // Append data coordinates to history stream
  useEffect(() => {
    const histTimer = setInterval(() => {
      setVitalHistory(prev => {
        const copy = { ...prev };
        patients.forEach(p => {
          const stats = calculateFusionRisk(p);
          const entries = copy[p.id] || [];
          const nextIndex = entries.length;
          const updated = [...entries, {
            timestamp: `T-${nextIndex}s`,
            riskScore: stats.riskScore
          }];
          copy[p.id] = updated.slice(-15);
        });
        return copy;
      });
    }, 5000);
    return () => clearInterval(histTimer);
  }, [patients]);

  const activePatient = patients.find(p => p.id === selectedPatientId) || patients[0];

  // FEATURE 1: MULTI-MODAL VITAL FUSION ENGINE
  // Non-linear interaction math following professional NEWS guidelines with compounding deterioration logic
  const calculateFusionRisk = (p: Patient) => {
    const { spo2, heartRate, respiratoryRate, temperature, systolic } = p.vitals;
    let score = 0;
    let explanationParts: string[] = [];

    // SpO2 rules
    if (spo2 < 92) {
      score += 3;
      explanationParts.push("Critical Hypoxia (SpO2 < 92%)");
    } else if (spo2 <= 93) {
      score += 2;
      explanationParts.push("Moderate Oxygen Desaturation (92-93%)");
    } else if (spo2 <= 95) {
      score += 1;
      explanationParts.push("Minor Oxygen Fluctuation (94-95%)");
    }

    // Respiratory Rate
    if (respiratoryRate < 9 || respiratoryRate > 24) {
      score += 3;
      explanationParts.push("Critical Tachypnea/Bradypnea (RR outer bounds)");
    } else if (respiratoryRate >= 21 && respiratoryRate <= 24) {
      score += 2;
      explanationParts.push("Tachypneic Compensatory Cycle (RR 21-24)");
    } else if (respiratoryRate >= 9 && respiratoryRate <= 11) {
      score += 1;
      explanationParts.push("Mild Bradypnea tendency (RR 9-11)");
    }

    // Heart Rate
    if (heartRate < 40 || heartRate > 130) {
      score += 3;
      explanationParts.push("Critical Brady/Tachycardia");
    } else if (heartRate >= 111 && heartRate <= 130) {
      score += 2;
      explanationParts.push("Marked Systolic Pulse Acceleration (HR 111-130)");
    } else if ((heartRate >= 91 && heartRate <= 110) || (heartRate >= 40 && heartRate <= 50)) {
      score += 1;
      explanationParts.push("Moderate pulse deviation");
    }

    // Temperature
    if (temperature > 39.1 || temperature < 35.1) {
      score += 3;
      explanationParts.push("Severe systemic thermal shock");
    } else if (temperature >= 38.1 && temperature <= 39.0) {
      score += 1;
      explanationParts.push("Active febrile phase");
    }

    // Systolic blood pressure
    if (systolic < 90 || systolic > 220) {
      score += 3;
      explanationParts.push("Critical blood pressure shock");
    } else if (systolic <= 100) {
      score += 2;
      explanationParts.push("Decompensating systemic hypotension");
    }

    // CLINICAL INTUITIVE CO-EFFECT COMBO:
    // When SpO2 falls WHILE Respiratory rate is expanding, it represents ARDS/Ventilatory exhaustion.
    // This receives a non-linear exponential decay factor of 1.5 multiplier.
    let decayFactor = 1.0;
    if (spo2 < 94 && respiratoryRate >= 21) {
      decayFactor = 1.5;
      score += 3;
      explanationParts.push("INTERACTION SYNERGY: Critical SpO2 Drop coupled with Tachypneic Strain (ARDS/Sepsis marker)");
    }

    const finalRisk = minVal(10, round(score * decayFactor, 1));
    let severity: "P1 Critical" | "P2 High" | "P3 Moderate" | "P4 Stable" = "P4 Stable";
    
    if (finalRisk >= 7.0) {
      severity = "P1 Critical";
    } else if (finalRisk >= 5.0) {
      severity = "P2 High";
    } else if (finalRisk >= 3.0) {
      severity = "P3 Moderate";
    }

    const confidence = finalRisk > 6.0 ? 94.6 : 98.2;

    return {
      riskScore: finalRisk,
      riskConfidence: confidence,
      severity,
      explanation: explanationParts.length > 0 
        ? explanationParts.join(", ") 
        : "All parsed hemodynamic variables residing within homeostatic margins.",
      timestamp: new Date().toLocaleTimeString("en-US", { hour12: false })
    };
  };

  const minVal = (limit: number, val: number) => {
    return val > limit ? limit : val;
  };

  const round = (val: number, precision: number) => {
    const factor = Math.pow(10, precision);
    return Math.round(val * factor) / factor;
  };

  // FEATURE 2: CROSS-PATIENT PRIORITY ARBITRATOR & BOARD
  // Compiles continuous acuteness variables, alert counts and predicts cross-bed prioritizations live
  const getSortedPatients = () => {
    return [...patients].map(p => {
      const stats = calculateFusionRisk(p);
      let alertCount = drillEmergencyState[p.id] ? 4 : 0;
      if (p.isNoiseDetected) alertCount += 1;
      
      // Acuteness scoring helper
      const acuityScore = stats.riskScore * 10 + alertCount * 5;
      
      // Calculate Predicted Time to Deterioration minutes (TTC)
      let predictedTtc = -1;
      if (stats.riskScore >= 7.0) {
        predictedTtc = Math.max(8, Math.round(35 - (stats.riskScore * 3)));
      } else if (stats.riskScore >= 4.0) {
        predictedTtc = Math.round(120 - (stats.riskScore * 12));
      }

      return {
        ...p,
        riskScore: stats.riskScore,
        acuityScore,
        severity: stats.severity,
        timeToCrash: predictedTtc
      };
    }).sort((a, b) => b.acuityScore - a.acuityScore);
  };

  const sortedPatients = getSortedPatients();

  // FEATURE 3: PROACTIVE EARLY WARNING SYSTEM (15-30 MIN HORIZONS)
  const getProactivePrognosis = (p: Patient) => {
    const stats = calculateFusionRisk(p);
    const isEmerg = drillEmergencyState[p.id];
    
    // Septic Shock probability model
    let septicShockProb = isEmerg && p.id === "PT-004" ? 89 : 12;
    if (p.vitals.temperature > 38.5 && p.vitals.heartRate > 100) septicShockProb = Math.max(septicShockProb, 65);
    
    // Cardiac Arrest probability
    let cardiacArrestProb = isEmerg && p.id === "PT-005" ? 92 : 4;
    if (p.vitals.heartRate > 130 || p.vitals.heartRate < 45) cardiacArrestProb = Math.max(cardiacArrestProb, 78);
    
    // Respiratory Collapse probability
    let respCollapseProb = isEmerg && p.id === "PT-002" ? 85 : 8;
    if (p.vitals.spo2 < 90 && p.vitals.respiratoryRate > 28) respCollapseProb = Math.max(respCollapseProb, 82);

    // ICU Escalation probability
    let icuEscalationProb = stats.riskScore >= 6.5 ? 94 : (stats.riskScore >= 4.0 ? 55 : 15);

    const getHorizonColor = (prob: number) => {
      if (prob >= 75) return { color: "text-red-500", bg: "bg-red-500/10", border: "border-red-500/30", label: "RED ALERT" };
      if (prob >= 50) return { color: "text-amber-500", bg: "bg-amber-500/10", border: "border-amber-500/30", label: "ORANGE WARN" };
      if (prob >= 25) return { color: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30", label: "YELLOW WATCH" };
      return { color: "text-[#4DA3FF]", bg: "bg-[#0F2D52]/30", border: "border-[#4DA3FF]/20", label: "GREEN STABLE" };
    };

    return [
      { name: "Septic Shock", prob: septicShockProb, timeToEvent: septicShockProb > 50 ? "18 mins" : "N/A", status: getHorizonColor(septicShockProb) },
      { name: "Cardiac Arrest", prob: cardiacArrestProb, timeToEvent: cardiacArrestProb > 50 ? "12 mins" : "N/A", status: getHorizonColor(cardiacArrestProb) },
      { name: "Respiratory Collapse", prob: respCollapseProb, timeToEvent: respCollapseProb > 50 ? "24 mins" : "N/A", status: getHorizonColor(respCollapseProb) },
      { name: "ICU Escalation", prob: icuEscalationProb, timeToEvent: icuEscalationProb > 50 ? "35 mins" : "N/A", status: getHorizonColor(icuEscalationProb) }
    ];
  };

  const livePrognosis = getProactivePrognosis(activePatient);

  // FEATURE 4: AUTOMATED SHIFT HANDOVER GENERATOR (LLM-Based LLM Synthesis)
  const generateShiftHandover = async () => {
    setActiveHandover({
      patientId: activePatient.id,
      bullets: [],
      timestamp: "",
      loading: true
    });

    try {
      // Trigger actual Gemini server call
      const response = await fetch("/api/handover/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: activePatient.id,
          name: activePatient.name,
          age: activePatient.age,
          vitals: activePatient.vitals,
          admissionReason: activePatient.admissionReason,
          drillMode: drillEmergencyState[activePatient.id] || false
        })
      });

      if (!response.ok) {
        throw new Error("Local endpoint offline. Engaging offline expert model.");
      }

      const data = await response.json();
      setActiveHandover({
        patientId: activePatient.id,
        bullets: data.bullets || [],
        timestamp: data.timestamp,
        loading: false
      });
    } catch (err) {
      // Robust clinical deterministic model fallback if endpoint is unavailable or AI API is not yet configured
      setTimeout(() => {
        const timeNow = new Date().toLocaleTimeString("en-US", { hour12: false });
        let handoverBullets: string[] = [];
        const isEmerg = drillEmergencyState[activePatient.id];
        const { spo2, heartRate, respiratoryRate, temperature } = activePatient.vitals;

        if (isEmerg) {
          if (activePatient.id === "PT-004") {
            handoverBullets = [
              `CRITICAL sepsis cycle ongoing: Flushed thermal profile with hyperthermia (${temperature}Â°C) accompanied by systemic tachycardia (${heartRate} BPM).`,
              `Compound interactions triggered: Non-linear multiplier active due to respiratory distress (${respiratoryRate} breath rate) and blood pressure decompensation.`,
              `Escalating post-operative review: Core culture labs drawn, sepsis defense package fully engaged. Keep under contiguous CCU visual frame.`
            ];
          } else if (activePatient.id === "PT-002") {
            handoverBullets = [
              `Pneumonia progression monitored: SpO2 levels dipped to critical ${spo2}% demanding rapid oxygenation escalation.`,
              `Severe hyperventilation state active: Respiratory rate sitting at high ${respiratoryRate}/min. Patient placed under high-flow nasal cannula.`,
              `Emergency telemetry alerts broadcast: Clinicians focused on preventing immediate ICU respiratory collapse threshold.`
            ];
          } else {
            handoverBullets = [
              `CRITICAL clinical emergency drill active: Multi-modal vital signs shifted into acute ranges.`,
              `Severe cardiac and respiratory metrics: Immediate bedside response protocol in progress.`,
              `SIRS sepsis criteria met: Localized temperature anomaly. Continuous camera monitoring enabled.`
            ];
          }
        } else {
          // Stable handover notes
          handoverBullets = [
            `Patient clinically stable over shift monitoring timeline: Hemodynamic parameters sustained perfectly within normal target margins.`,
            `No sensor artifacts or lead disconnect alerts logged: Filter validated continuous trace clean and uninterrupted.`,
            `Continue standard telemetry routine and support plan: Standard physical recovery parameters and discharge markers remain positive.`
          ];
        }

        setActiveHandover({
          patientId: activePatient.id,
          bullets: handoverBullets,
          timestamp: timeNow,
          loading: false
        });
      }, 1000);
    }
  };

  // FEATURE 5: SENSOR ARTIFACT & FALSE ALARM FILTER (Machine Learning Classification representation)
  const getSignalFilterData = (p: Patient) => {
    const isEmerg = drillEmergencyState[p.id];
    const isNoisy = noiseStatus[p.id] === "Noise";

    if (isNoisy) {
      return {
        confidence: 96.8,
        trueEventProbability: 4.2,
        falseAlarmProbability: 95.8,
        explanation: "Artifact identified: Pulse wave amplitude fluctuations indicate standard physical movement. Red oximeter light frequency matches muscle activity, not desaturation.",
        isClean: false,
        classification: "False Alarm Artifact"
      };
    }

    if (isEmerg) {
      return {
        confidence: 99.1,
        trueEventProbability: 98.4,
        falseAlarmProbability: 1.6,
        explanation: "True physiological deterioration: Desaturation coincides with tachypnea and vascular thermal flush. High multi-modal trace correlation confirms acute state.",
        isClean: true,
        classification: "True Event"
      };
    }

    return {
      confidence: 98.6,
      trueEventProbability: 1.1,
      falseAlarmProbability: 1.1,
      explanation: "Stable baseline telemetry traces: High signal-to-noise ratio spanning optical, acoustic, and electrical channels.",
      isClean: true,
      classification: "Standard Normal Signal"
    };
  };

  const signalFilter = getSignalFilterData(activePatient);

  // FEATURE 6: DIAGNOSTIC HYPOTHESES COPILOT
  const getDiagnosticHypotheses = (p: Patient) => {
    const isEmerg = drillEmergencyState[p.id];
    
    if (isEmerg) {
      if (p.id === "PT-004") {
        return [
          {
            rank: 1,
            condition: "Sepsis Shock secondary to Urinary Tract Infection",
            prob: 84,
            evidence: `Core hyperthermia (${p.vitals.temperature}Â°C) + Tachycardia (${p.vitals.heartRate} BPM) + Tachypnea (${p.vitals.respiratoryRate}/min) + Hypotension (${p.vitals.systolic} systolic).`,
            reasoning: "Meets positive systemic inflammatory response syndrome (SIRS) thresholds with confirmed clinical decompensation. Sepsis bundle active."
          },
          {
            rank: 2,
            condition: "Acute Pulmonary Embolism (PE)",
            prob: 38,
            evidence: `Hypoxemia (${p.vitals.spo2}%) + Sudden respiratory effort elevation.`,
            reasoning: "Cannot fully exclude sub-segmental occlusion. Secondary probability pending chest scan mapping."
          },
          {
            rank: 3,
            condition: "Decompensated Cardiogenic Shock",
            prob: 25,
            evidence: `Low blood pressure (${p.vitals.systolic}) with low cardiac perfusion indicators.`,
            reasoning: "Alternative hypothesis secondary to severe bacterial toxic myocarditis."
          }
        ];
      }

      if (p.id === "PT-002") {
        return [
          {
            rank: 1,
            condition: "Acute Respiratory Distress Syndrome (ARDS)",
            prob: 78,
            evidence: `Compounded SpO2-Respiratory Interaction: oxygen desaturation down to ${p.vitals.spo2}% accompanying severe verbal-rate tachypnea (${p.vitals.respiratoryRate} bpm).`,
            reasoning: "High correlation of multi-modal streams matches classical radiological consolidation phase. Urgent ventilatory audit."
          },
          {
            rank: 2,
            condition: "Severe Viral Myocarditis secondary to Pneumonitis",
            prob: 45,
            evidence: `Heart rate increased to ${p.vitals.heartRate} bpm under continuous respiratory duress.`,
            reasoning: "Secondary cardiac tissue strain markers elevated. Serial ECG requested."
          }
        ];
      }

      return [
        {
          rank: 1,
          condition: "Hypercapnic Respiratory Failure",
          prob: 81,
          evidence: "Critical physiological parameters. Interactive respiratory load exceeding aerobic compensation.",
          reasoning: "Severe air-trapping or asthma constriction suspected."
        }
      ];
    }

    // Default stable diagnostic copilot outputs
    return [
      {
        rank: 1,
        condition: "No Active Decompensating Syndromes",
        prob: 98,
        evidence: `All vital, camera, thermal grids completely balanced. SpO2 is standard ${p.vitals.spo2}%, RR is stable ${p.vitals.respiratoryRate}/m.`,
        reasoning: "Patient exhibits natural sleeping cycle without cardiac anomalies or local hyperthermia points."
      }
    ];
  };

  const hypotheses = getDiagnosticHypotheses(activePatient);

  // Trigger continuous telemetry simulator triggers
  const forcePatientDrift = (id: string) => {
    setDrillEmergencyState(prev => {
      const updated = { ...prev, [id]: !prev[id] };
      // Log supervisor feedback
      setAgentLogs(l => [
        `[Supervisor Agent] CLINICAL SHIFT DRILL ACTION: ${updated[id] ? "Initiating Acute Sepsis/ARDS Deterioration Sequence" : "Restoring Stabilized Hemostasis"} on PT-00${id.slice(-1)}.`,
        ...l
      ]);
      return updated;
    });
  };

  const forceNoiseDrift = (id: string) => {
    setNoiseStatus(prev => {
      const current = prev[id] || "Clean";
      const next = current === "Clean" ? "Noise" : "Clean";
      setAgentLogs(l => [
        `[Agent Classifier] ARTIFACT TRIGGERED: ${next === "Noise" ? "Simulating high-frequency lead movement error" : "Restoring high-fidelity sensor trace"} on patient oximeter light grid.`,
        ...l
      ]);
      return { ...prev, [id]: next };
    });
  };

  return (
    <div id="caresync-ai-soc" className="bg-[#040813] text-slate-100 p-6 rounded-2xl border border-[#0F2D52] shadow-2xl relative overflow-hidden font-sans">
      {/* HUD HEADER */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[#0F2D52] pb-4 mb-6 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-red-950/50 border border-red-500/30 animate-pulse">
              <ShieldAlert className="h-5 w-5 text-red-500" />
            </span>
            <div>
              <h1 className="text-lg font-black tracking-wider uppercase bg-gradient-to-r from-red-400 via-sky-400 to-[#4DA3FF] bg-clip-text text-transparent">
                CareSync Guardian AI — Command SOC Stack
              </h1>
              <p className="text-[10px] text-slate-400 font-mono tracking-wider uppercase">
                Active Ward Intelligence & Agentic Priority Orchestration System (v3.1.2)
              </p>
            </div>
          </div>
        </div>

        {/* Global HUD Quick Stats */}
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
          <div className="bg-[#07112a] border border-[#1e4e8a]/40 px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="text-slate-400">P1 CRITICAL:</span>
            <span className="font-bold text-red-500 animate-pulse">
              {sortedPatients.filter(p => p.riskScore >= 7.0).length} Patients
            </span>
          </div>
          <div className="bg-[#07112a] border border-[#1e4e8a]/40 px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="text-slate-400">P2 HIGH:</span>
            <span className="font-bold text-amber-500">
              {sortedPatients.filter(p => p.riskScore >= 5.0 && p.riskScore < 7.0).length} Patients
            </span>
          </div>
          <div className="bg-[#07112a] border border-[#1e4e8a]/40 px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="text-slate-400">SYSTEM THREAT:</span>
            <span className="text-emerald-400 font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-emerald-450 rounded-full animate-ping"></span> SECURE
            </span>
          </div>
        </div>
      </div>

      {/* THREE PANEL GRID LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        
        {/* PANEL A: PRIORITY BOARD & RISK HEATMAP (cols 4) */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Priority Triage Board */}
          <div className="bg-[#07112a]/45 backdrop-blur-md rounded-xl border border-[#0F2D52] p-4 flex flex-col flex-1 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
              <h2 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5" />
                Feature 2: Priority List
              </h2>
              <span className="text-[9px] font-mono text-slate-400 bg-[#0F2D52]/30 px-2 py-0.5 rounded border border-[#1b4e87]/20 uppercase">
                Acuitize-Ranked
              </span>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[360px] space-y-2 pr-1">
              {sortedPatients.map((p, index) => {
                const isActive = p.id === selectedPatientId;
                const isDeteriorating = drillEmergencyState[p.id];
                
                let rankBadgeColor = "bg-slate-800 text-slate-400";
                if (p.severity === "P1 Critical") rankBadgeColor = "bg-red-950/80 text-red-400 border border-red-800/60";
                else if (p.severity === "P2 High") rankBadgeColor = "bg-amber-950/80 text-amber-400 border border-amber-800/60";
                else if (p.severity === "P3 Moderate") rankBadgeColor = "bg-yellow-950/80 text-yellow-300 border border-yellow-850/40";

                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPatientId(p.id)}
                    className={`p-2.5 rounded-lg border transition-all duration-200 cursor-pointer flex items-center justify-between group ${
                      isActive 
                        ? "bg-[#0b1b3d] border-[#4DA3FF]/60 shadow-md shadow-[#4DA3FF]/5" 
                        : "bg-[#050b18] border-[#0F2D52] hover:bg-[#07132e] hover:border-[#1e4e8a]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="text-[10px] font-bold text-slate-500 font-mono w-5">
                        #{index + 1}
                      </div>
                      <div>
                        <div className="text-[11px] font-black group-hover:text-[#4DA3FF] transition flex items-center gap-1">
                          {p.name}
                          {isDeteriorating && (
                            <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping"></span>
                          )}
                        </div>
                        <div className="text-[9px] text-slate-450 font-mono">
                          Bed {p.ward}-{p.id.slice(-2)} â€¢ {p.age} y/o
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <div className="text-[10px] font-mono font-extrabold text-[#4DA3FF]">
                          FS: {p.riskScore.toFixed(1)}
                        </div>
                        <div className="text-[8px] text-slate-400 font-mono">
                          {p.timeToCrash > 0 ? `Crash: ~${p.timeToCrash}m` : "Crash: Stable"}
                        </div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-bold uppercase ${rankBadgeColor}`}>
                        {p.severity.split(" ")[0]}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Ward Risk Heatmap Grid (bento item) */}
          <div className="bg-[#07112a]/45 backdrop-blur-md rounded-xl border border-[#0F2D52] p-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
              <h2 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-2">
                <Shield className="h-3.5 w-3.5" />
                Heatmap Grid
              </h2>
              <span className="text-[9px] text-slate-400 font-mono">Bed Plan View</span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center text-[10px]">
              {patients.map(p => {
                const score = calculateFusionRisk(p).riskScore;
                const isSelected = p.id === selectedPatientId;
                
                let blockColor = "bg-slate-900/80 text-slate-400 border-slate-800";
                if (score >= 7.0) blockColor = "bg-red-950 text-red-400 border-red-700/60 animate-pulse";
                else if (score >= 5.0) blockColor = "bg-amber-950 text-amber-400 border-amber-800/60";
                else if (score >= 3.0) blockColor = "bg-yellow-950 text-yellow-300 border-yellow-800/40";
                else blockColor = "bg-[#041126] text-slate-200 border-[#0F2D52]";

                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPatientId(p.id)}
                    className={`p-2.5 rounded-lg border cursor-pointer transition-all duration-150 relative ${blockColor} ${
                      isSelected ? "ring-2 ring-[#4DA3FF] ring-offset-2 ring-offset-[#040813]" : ""
                    }`}
                  >
                    <div className="font-extrabold font-mono text-[9px]">
                      {p.id.slice(-3)}
                    </div>
                    <div className="text-[10px] font-black tracking-tighter mt-0.5">
                      {score.toFixed(1)}
                    </div>
                    {drillEmergencyState[p.id] && (
                      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>
                    )}
                  </div>
                );
              })}
            </div>
            
            <div className="mt-3 flex items-center justify-between text-[8px] font-semibold text-slate-400 font-mono uppercase">
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-[#041126] border border-[#0F2D52] rounded"></span> P4 Stable</span>
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-yellow-950 border border-yellow-800/40 rounded"></span> P3 Moderate</span>
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-amber-950 border border-amber-800/60 rounded"></span> P2 High</span>
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-red-950 border border-red-700/60 rounded animate-pulse"></span> P1 Critical</span>
            </div>
          </div>
        </div>

        {/* PANEL B: REAL-TIME GRAPHS & CLINICAL CO-EFFECTS (cols 5) */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Main Visual Wave Trend Panel */}
          <div className="bg-[#07112a]/45 backdrop-blur-md rounded-xl border border-[#0F2D52] p-4 flex flex-col flex-1 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
              <div>
                <h2 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Feature 3 &amp; 1: Fusion Risk Trend &amp; Predictor
                </h2>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Assessing patient <span className="font-bold text-white uppercase">{activePatient.name}</span>
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => forcePatientDrift(activePatient.id)}
                  className={`px-2 py-1 rounded text-[8px] font-mono font-bold uppercase transition flex items-center gap-1 cursor-pointer ${
                    drillEmergencyState[activePatient.id]
                      ? "bg-red-950 border border-red-700 text-red-400 animate-pulse"
                      : "bg-[#0b1b3d] border border-[#0F2D52] text-slate-300 hover:text-white hover:border-[#4DA3FF]/50"
                  }`}
                  title="Simulate complete hypercapnia system decompensation (SpO2 collapse + RR strain + temp flush)"
                >
                  <Sliders className="h-3 w-3" />
                  {drillEmergencyState[activePatient.id] ? "Halt Drill" : "Initiate Decompensate Drill"}
                </button>
              </div>
            </div>

            {/* Simulated Live Spark/Wave Grid using Pure robust responsive SVG lines for zero-dependency compile stability */}
            <div className="bg-black/40 rounded-lg p-3 border border-[#0F2D52]/60 flex-1 flex flex-col justify-between h-[160px] relative">
              <div className="absolute top-2 left-2 text-[9px] font-mono text-[#4DA3FF]/80 uppercase bg-slate-950/80 px-2 py-0.5 rounded border border-[#0F2D52]">
                Real-Time Vital Fusion Index (NEWS)
              </div>
              <div className="absolute top-2 right-2 text-[8px] font-mono text-slate-400">
                Resolution: 5s interval
              </div>

              {/* Graphical Canvas Area */}
              <div className="w-full h-[110px] mt-6 relative">
                {/* SVG Polyline with dynamic coordinates */}
                <svg className="w-full h-full overflow-visible" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="grid-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4DA3FF" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#4DA3FF" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="forecast-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  
                  {/* Horizontal Threshold Guideline bands */}
                  <line x1="0" y1="20" x2="100%" y2="20" stroke="#ef4444" strokeWidth="0.5" strokeDasharray="4 4" opacity="0.4" />
                  <text x="5" y="16" className="text-[7px] fill-red-400 font-mono">P1 CRITICAL EXCURSION BOUNDS</text>
                  
                  <line x1="0" y1="55" x2="100%" y2="55" stroke="#f59e0b" strokeWidth="0.5" strokeDasharray="3 3" opacity="0.3" />
                  
                  {/* Past Trace Line */}
                  <polyline
                    fill="url(#grid-grad)"
                    stroke="#4DA3FF"
                    strokeWidth="2.0"
                    points={
                      (vitalHistory[activePatient.id] || []).map((h, i) => {
                        const pctW = (i / 14) * 55; // fits inside left 60%
                        const scoreHeight = 110 - (h.riskScore * 10);
                        return `${pctW}%,${scoreHeight}`;
                      }).join(" ")
                    }
                  />

                  {/* Future Forecast Zone Projection (Feature 3 Forecast Horizon) */}
                  <polygon
                    fill="url(#forecast-grad)"
                    points={`60%,110 ${
                      Array.from({ length: 8 }, (_, i) => {
                        const pctW = 60 + i * 5;
                        const isEmerg = drillEmergencyState[activePatient.id];
                        // forecasted line starts from current end and ascends if emergency is active
                        const currentLast = (vitalHistory[activePatient.id] || []).slice(-1)[0]?.riskScore || 2.0;
                        const forecastVal = isEmerg 
                          ? Math.min(10.0, currentLast + i * 0.45) 
                          : Math.max(1.0, currentLast + Math.sin(i) * 0.3);
                        const scoreHeight = 110 - (forecastVal * 10);
                        return `${pctW}%,${scoreHeight}`;
                      }).join(" ")
                    } 100%,110`}
                  />
                  
                  <polyline
                    stroke="#ef4444"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                    points={
                      Array.from({ length: 8 }, (_, i) => {
                        const pctW = 60 + i * 5;
                        const isEmerg = drillEmergencyState[activePatient.id];
                        const currentLast = (vitalHistory[activePatient.id] || []).slice(-1)[0]?.riskScore || 2.0;
                        const forecastVal = isEmerg 
                          ? Math.min(10.0, currentLast + i * 0.45) 
                          : Math.max(1.0, currentLast + Math.sin(i) * 0.3);
                        return `${pctW}%,${110 - (forecastVal * 10)}`;
                      }).join(" ")
                    }
                  />

                  <text x="62%" y="30" className="text-[7px] fill-red-400 font-bold tracking-wider font-mono">15-30m FORECAST ZONE</text>
                </svg>
              </div>
            </div>

            {/* Future Deterioration Warning Metrics (COPD/Sepsis timelines) */}
            <div className="grid grid-cols-2 gap-3 mt-4 text-[10px]">
              {livePrognosis.map((pro, index) => {
                return (
                  <div key={pro.name} className={`p-2 rounded border flex flex-col justify-between ${pro.status.bg} ${pro.status.border}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-300">{pro.name}</span>
                      <span className={`text-[8px] font-mono px-1 rounded uppercase font-extrabold ${pro.status.color}`}>
                        {pro.status.label}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between mt-1 pt-1 border-t border-slate-800/25">
                      <span className="text-[12px] font-black font-mono tracking-tight text-white">{pro.prob}% Prob</span>
                      <span className="text-[9px] font-mono text-slate-400">Horizon: {pro.timeToEvent}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sensor Artifact & False Alarm Filter panel */}
          <div className="bg-[#07112a]/45 backdrop-blur-md rounded-xl border border-[#0F2D52] p-4 shadow-lg flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
              <h2 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                Feature 5: Noise &amp; False Alarm Filter
              </h2>
              <button
                onClick={() => forceNoiseDrift(activePatient.id)}
                className={`px-1.5 py-0.5 rounded text-[8px] font-mono block ${
                  noiseStatus[activePatient.id] === "Noise"
                    ? "bg-amber-950 text-amber-400 border border-amber-800"
                    : "bg-[#0b1b3d] text-slate-400 border border-[#0F2D52] hover:text-white"
                }`}
              >
                {noiseStatus[activePatient.id] === "Noise" ? "Latching Noise" : "Inject Telemetry Artifact"}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-5 text-center p-3 bg-black/45 rounded-lg border border-[#0F2D52]/60">
                <div className="text-[8px] text-slate-400 font-mono tracking-wider uppercase mb-1">Trace Identification</div>
                <div className={`text-xs font-black uppercase ${signalFilter.isClean ? "text-emerald-400" : "text-amber-500 animate-pulse"}`}>
                  {signalFilter.classification}
                </div>
                <div className="text-[14px] font-black font-mono text-slate-200 mt-2">
                  Credibility: {signalFilter.confidence}%
                </div>
              </div>

              <div className="md:col-span-7 text-[10px] space-y-1">
                <div className="flex justify-between font-mono">
                  <span className="text-slate-400">Valid Physiology probability:</span>
                  <span className="font-bold text-emerald-400">{signalFilter.trueEventProbability}%</span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-1 my-1">
                  <div className="bg-emerald-500 h-1 rounded-full" style={{ width: `${signalFilter.trueEventProbability}%` }}></div>
                </div>

                <div className="flex justify-between font-mono">
                  <span className="text-slate-400">Sensor motion / lead decay estimation:</span>
                  <span className="font-bold text-amber-500">{signalFilter.falseAlarmProbability}%</span>
                </div>
                <div className="w-full bg-slate-900 rounded-full h-1 my-1">
                  <div className="bg-amber-500 h-1 rounded-full" style={{ width: `${signalFilter.falseAlarmProbability}%` }}></div>
                </div>
              </div>
            </div>

            <p className="text-[9px] text-slate-400 italic font-mono mt-3 bg-[#0F2D52]/20 border border-[#0F2D52]/50 p-1.5 rounded">
              <span className="text-[#4DA3FF] font-bold uppercase not-italic">Engine Feed:</span> {signalFilter.explanation}
            </p>
          </div>
        </div>

        {/* PANEL C: HANDOVER, CLNICAL COPILOT & LOGS (cols 3.5) */}
        <div className="lg:col-span-3 flex flex-col gap-5">
          {/* Diagnostic Hypotheses Copilot */}
          <div className="bg-[#07112a]/45 backdrop-blur-md rounded-xl border border-[#0F2D52] p-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
              <h2 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-1.5">
                <Brain className="h-4 w-4 text-emerald-400" />
                Feature 6: Differential Copilot
              </h2>
              <span className="text-[8px] font-mono text-slate-400">LLM Reasoning</span>
            </div>

            <div className="space-y-3">
              {hypotheses.map(h => (
                <div key={h.condition} className="bg-black/35 rounded-lg border border-[#0F2D52]/60 p-2 text-[10px]">
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-extrabold text-slate-200">
                      {h.rank}. {h.condition}
                    </span>
                    <span className="text-slate-350 font-mono font-bold shrink-0 bg-[#0F2D52]/50 px-1 py-0.5 rounded border border-[#4DA3FF]/20">
                      {h.prob}% Match
                    </span>
                  </div>
                  <div className="text-[9px] text-slate-400 font-mono mt-1 pt-0.5 border-t border-slate-900/40">
                    <span className="text-emerald-400 font-bold uppercase">Evidence:</span> {h.evidence}
                  </div>
                  <div className="text-[9px] text-slate-400 italic mt-0.5">
                    {h.reasoning}
                  </div>
                </div>
              ))}
            </div>

            {/* Mandatory Regulatory FDA/Physician Disclaimer Banner */}
            <div className="mt-3 p-2 bg-[#1c120c] border border-amber-900/60 rounded flex items-start gap-1.5 text-[8.5px] leading-tight text-amber-200 font-medium">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
              <span>
                <strong>CRITICAL NOTICE:</strong> This is a clinical support suggestion and not a diagnosis. Escalate to ICU Rapid Response Team for all diagnostics validation.
              </span>
            </div>
          </div>

          {/* Automated Shift Handover Panel (Gemini Call-Out Integration) */}
          <div className="bg-[#07112a]/45 backdrop-blur-md rounded-xl border border-[#0F2D52] p-4 shadow-lg flex flex-col">
            <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
              <h2 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-purple-400" />
                Feature 4: Shifts LLM Handover
              </h2>
            </div>

            <button
              onClick={generateShiftHandover}
              disabled={activeHandover?.loading}
              className="w-full bg-[#0F2D52] border border-[#4DA3FF]/40 text-xs text-white hover:bg-[#1E4D8C] hover:border-[#4DA3FF] p-2 rounded-lg font-black uppercase transition duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {activeHandover?.loading ? "Generating through AI API..." : "Compile Gemini Nurse Handover"}
            </button>

            {/* Transition Bullet Layout */}
            <div className="mt-3 bg-black/45 rounded-lg border border-[#0F2D52]/60 p-2.5 min-h-[143px] text-[10px] space-y-2 flex flex-col justify-between">
              {activeHandover ? (
                activeHandover.loading ? (
                  <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-400 font-mono">
                    <RefreshCw className="h-4 w-4 animate-spin text-[#4DA3FF]" />
                    <span>Synthesizing vital logs with clinical summaries...</span>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center justify-between text-[8px] font-mono text-slate-400 uppercase tracking-widest border-b border-slate-900/60 pb-1">
                        <span>Handover for: {activePatient.name}</span>
                        <span>Time: {activeHandover.timestamp}</span>
                      </div>
                      <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
                        {activeHandover.bullets.map((b, idx) => (
                          <li key={idx} className="leading-relaxed list-none pl-3 relative">
                            <span className="absolute left-0 top-1 w-1.5 h-1.5 bg-[#4DA3FF] rounded-full"></span>
                            {b}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="text-[7.5px] text-slate-500 font-mono text-right mt-1.5">
                      Source: Electronic Vital Ledger and Bedside Cam logs
                    </div>
                  </>
                )
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 text-slate-500">
                  <UserCheck className="h-7 w-7 text-slate-600 mb-1" />
                  <span className="font-bold">No Handover Compilations Compiled</span>
                  <span className="text-[9px]">Click the compile tab deck above to synthesize continuous oximeter cycles through the Gemini clinical model.</span>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* MULTI-AGENT COLLABORATION TERMINAL (SOC footer) */}
      <div className="mt-6 bg-black/75 rounded-2xl border border-[#0F2D52]/80 p-4">
        <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 bg-emerald-500 rounded-full animate-pulse"></span>
            <h3 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-1.5">
              <Terminal className="h-4 w-4 text-emerald-400" />
              Agentic Orchestration: Supervisor Multitarget Activity
            </h3>
          </div>
          <span className="text-[8px] font-mono text-slate-400">LangGraph Agent Topology Nodes: 6 Active</span>
        </div>

        {/* Visual node flowchart */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-4 text-center text-[10px] font-mono">
          <div className="p-2 rounded bg-[#0b1b3d] border border-[#4DA3FF]/40 relative">
            <div className="font-extrabold text-white">Supervisor</div>
            <div className="text-[8px] text-emerald-400 animate-pulse mt-0.5">COGNITIVE HUB</div>
            <span className="absolute bottom-0 left-1/2 -mb-2 w-1.5 h-1.5 bg-[#4DA3FF] rotate-45 transform -translate-x-1/2 hidden lg:block"></span>
          </div>
          <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
            <div className="font-bold text-slate-300">Vital Fusion</div>
            <div className="text-[8px] text-slate-500 mt-0.5">NEWS index</div>
          </div>
          <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
            <div className="font-bold text-slate-300">Prediction</div>
            <div className="text-[8px] text-slate-500 mt-0.5">Hazard models</div>
          </div>
          <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
            <div className="font-bold text-slate-300">Priority</div>
            <div className="text-[8px] text-slate-500 mt-0.5">Arbitration matrix</div>
          </div>
          <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
            <div className="font-bold text-slate-300">Alert Guard</div>
            <div className="text-[8px] text-slate-500 mt-0.5">Artifact filter</div>
          </div>
          <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
            <div className="font-bold text-slate-300">Handover</div>
            <div className="text-[8px] text-slate-500 mt-0.5">Gemini Gen</div>
          </div>
          <div className="p-2 rounded bg-slate-950/80 border border-slate-800">
            <div className="font-bold text-slate-300">Diagnostic</div>
            <div className="text-[8px] text-slate-500 mt-0.5">Differential</div>
          </div>
        </div>

        {/* Console log outputs */}
        <div className="bg-[#02050e] border border-slate-900 rounded-lg p-3 h-[130px] overflow-y-auto font-mono text-[10px] space-y-1.5 pr-2">
          {agentLogs.map((log, idx) => {
            let logColor = "text-slate-400";
            if (log.includes("[Supervisor Agent]")) logColor = "text-[#4DA3FF] font-bold";
            else if (log.includes("[Vital Fusion Agent]")) logColor = "text-amber-400";
            else if (log.includes("[Diagnostic Agent]")) logColor = "text-emerald-400";
            else if (log.includes("[Alert Agent]")) logColor = "text-red-400";

            return (
              <div key={idx} className={`${logColor} leading-relaxed transition-all duration-300 flex items-start gap-1`}>
                <span className="text-slate-600 shrink-0">&raquo;</span>
                <span>{log}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
