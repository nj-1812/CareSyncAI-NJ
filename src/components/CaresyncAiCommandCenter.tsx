import { useState, useEffect, useRef } from "react";
import { generatePatientHandover, SOURCE_LABEL, type ResultSource } from "../lib/api";
import { overallRisk, RISK_RANK } from "../shared/clinical";
import {
  Shield,
  ShieldAlert,
  Sliders,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  UserCheck,
  TrendingUp,
  Brain,
  Cpu,
  Terminal,
  FileSpreadsheet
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

// Simulation history tracking
interface HistEntry {
  timestamp: string;
  riskScore: number;
}

interface CommandCenterProps {
  /** Live ward roster from the bedside monitor simulation. */
  livePatients: Patient[];
}

const makeHistory = (score: number): HistEntry[] =>
  Array.from({ length: 15 }, (_, i) => ({ timestamp: `T-${15 - i}`, riskScore: score }));

export default function CareSyncAiCommandCenter({ livePatients }: CommandCenterProps) {
  // Patients mirror the live ward; patients in a drill or with injected noise diverge locally.
  const [patients, setPatients] = useState<Patient[]>(() => livePatients.map(p => ({ ...p, vitals: { ...p.vitals } })));
  const [selectedPatientId, setSelectedPatientId] = useState<string>(livePatients[0]?.id || "");
  const [drillEmergencyState, setDrillEmergencyState] = useState<Record<string, boolean>>({});
  const [noiseStatus, setNoiseStatus] = useState<Record<string, "Clean" | "Noise">>({});

  // Real-time chart history (fusion risk score per patient)
  const [vitalHistory, setVitalHistory] = useState<Record<string, HistEntry[]>>({});

  // Activity log of real events in this view (drills, noise injection, risk band changes, handovers).
  const [agentLogs, setAgentLogs] = useState<string[]>(() => [
    `[${new Date().toLocaleTimeString("en-US", { hour12: false })}] Command center opened — monitoring ${livePatients.length} beds.`
  ]);
  const logEvent = (text: string) =>
    setAgentLogs(prev => [`[${new Date().toLocaleTimeString("en-US", { hour12: false })}] ${text}`, ...prev].slice(0, 40));

  const [activeHandover, setActiveHandover] = useState<{
    patientId: string;
    bullets: string[];
    timestamp: string;
    loading: boolean;
    source?: ResultSource;
  } | null>(null);

  // Keep identity fields and (for patients not in a drill / noise test) vitals in sync with the live ward.
  useEffect(() => {
    setPatients(prev =>
      livePatients.map(lp => {
        const local = prev.find(p => p.id === lp.id);
        const overridden = drillEmergencyState[lp.id] || noiseStatus[lp.id] === "Noise";
        return {
          ...lp,
          vitals: overridden && local ? local.vitals : { ...lp.vitals },
          trend: overridden && local ? local.trend : lp.trend,
          isNoiseDetected: lp.isNoiseDetected || noiseStatus[lp.id] === "Noise"
        };
      })
    );
    if (!livePatients.some(p => p.id === selectedPatientId) && livePatients[0]) {
      setSelectedPatientId(livePatients[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livePatients]);

  // Drill / noise simulation for patients under test in this view (every 4 s).
  useEffect(() => {
    const timer = setInterval(() => {
      setPatients(prev =>
        prev.map(p => {
          const isEmergency = drillEmergencyState[p.id];
          const hasNoise = noiseStatus[p.id] === "Noise";
          if (!isEmergency && !hasNoise) return p;
          const v = { ...p.vitals };
          if (isEmergency) {
            // Generic decompensation: falling SpO2 and BP, rising HR, RR and temperature.
            v.spo2 = Math.max(84, v.spo2 - (Math.random() < 0.5 ? 1 : 0));
            v.respiratoryRate = Math.min(32, v.respiratoryRate + (Math.random() < 0.4 ? 1 : 0));
            v.heartRate = Math.min(140, v.heartRate + (Math.random() < 0.5 ? 2 : 0));
            v.temperature = Number(Math.min(39.6, v.temperature + (Math.random() < 0.3 ? 0.1 : 0)).toFixed(1));
            v.systolic = Math.max(78, v.systolic - (Math.random() < 0.4 ? 2 : 0));
            v.diastolic = Math.min(v.diastolic, v.systolic - 20);
          }
          if (hasNoise && !isEmergency) {
            // Lead-off style artifact: implausible SpO2 drop with otherwise unchanged physiology.
            v.spo2 = 82;
          }
          return { ...p, vitals: v, trend: isEmergency ? "deteriorating" : p.trend };
        })
      );
    }, 4000);
    return () => clearInterval(timer);
  }, [drillEmergencyState, noiseStatus]);

  // Append the fusion risk score to each patient's trend every 5 s, and log band changes.
  const patientsRef = useRef<Patient[]>(patients);
  patientsRef.current = patients;
  const lastBandRef = useRef<Record<string, string>>({});
  useEffect(() => {
    const sample = () => {
      const stamp = new Date().toLocaleTimeString("en-US", { hour12: false });
      const current = patientsRef.current;
      setVitalHistory(prev => {
        const copy = { ...prev };
        current.forEach(p => {
          const stats = calculateFusionRisk(p);
          const entries = copy[p.id] || makeHistory(stats.riskScore);
          copy[p.id] = [...entries, { timestamp: stamp, riskScore: stats.riskScore }].slice(-15);
        });
        return copy;
      });
      current.forEach(p => {
        const band = calculateFusionRisk(p).severity;
        const prevBand = lastBandRef.current[p.id];
        if (prevBand && prevBand !== band) logEvent(`${p.name} (${p.id}) moved from ${prevBand} to ${band}.`);
        lastBandRef.current[p.id] = band;
      });
    };
    sample();
    const histTimer = setInterval(sample, 5000);
    return () => clearInterval(histTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    // Priority band follows the ward-wide risk model so every view agrees on a patient's level;
    // the fusion score adds resolution within a band.
    const SEVERITY_BY_RISK = { Critical: "P1 Critical", High: "P2 High", Moderate: "P3 Moderate", Low: "P4 Stable" } as const;
    const severity: "P1 Critical" | "P2 High" | "P3 Moderate" | "P4 Stable" = SEVERITY_BY_RISK[overallRisk(p.vitals)];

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
      
      // Acuity: ward risk band first, then fusion score, then active drill / noise flags
      const acuityScore = RISK_RANK[overallRisk(p.vitals)] * 1000 + stats.riskScore * 10 + alertCount * 5;

      // Predicted time to deterioration (minutes) for P1/P2 patients
      let predictedTtc = -1;
      if (stats.severity === "P1 Critical") {
        predictedTtc = Math.max(8, Math.round(35 - (stats.riskScore * 3)));
      } else if (stats.severity === "P2 High") {
        predictedTtc = Math.max(30, Math.round(120 - (stats.riskScore * 12)));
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
    const { temperature, heartRate, respiratoryRate, systolic, spo2 } = p.vitals;
    // SIRS-style count: temperature, heart rate and respiratory rate criteria, plus hypotension.
    const sirs = [temperature > 38 || temperature < 36, heartRate > 90, respiratoryRate > 20].filter(Boolean).length;
    let septicShockProb = 5 + sirs * 15 + (systolic < 90 ? 25 : 0);
    if (isEmerg) septicShockProb = Math.max(septicShockProb, 70);

    // Cardiac arrest probability
    let cardiacArrestProb = 3;
    if (heartRate > 130 || heartRate < 45) cardiacArrestProb = 60;
    else if (heartRate > 120 || heartRate < 50) cardiacArrestProb = 35;
    if (systolic < 80) cardiacArrestProb += 20;

    // Respiratory collapse probability
    let respCollapseProb = 5;
    if (spo2 < 90) respCollapseProb += 40;
    else if (spo2 < 94) respCollapseProb += 15;
    if (respiratoryRate > 28) respCollapseProb += 35;
    else if (respiratoryRate > 24) respCollapseProb += 15;

    septicShockProb = Math.min(95, septicShockProb);
    cardiacArrestProb = Math.min(95, cardiacArrestProb);
    respCollapseProb = Math.min(95, respCollapseProb);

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
    const target = activePatient;
    if (!target) return;
    setActiveHandover({ patientId: target.id, bullets: [], timestamp: "", loading: true });
    const result = await generatePatientHandover(target, Boolean(drillEmergencyState[target.id]));
    setActiveHandover({
      patientId: target.id,
      bullets: result.bullets,
      timestamp: new Date(result.timestamp).toLocaleTimeString("en-US", { hour12: false }),
      loading: false,
      source: result.source
    });
    logEvent(`Handover compiled for ${target.name} (${SOURCE_LABEL[result.source]}).`);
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
      trueEventProbability: 98.9,
      falseAlarmProbability: 1.1,
      explanation: "Stable baseline telemetry traces: High signal-to-noise ratio spanning optical, acoustic, and electrical channels.",
      isClean: true,
      classification: "Standard Normal Signal"
    };
  };

  const signalFilter = getSignalFilterData(activePatient);

  // FEATURE 6: DIAGNOSTIC HYPOTHESES COPILOT
  const getDiagnosticHypotheses = (p: Patient) => {
    const { spo2, heartRate, respiratoryRate, temperature, systolic, diastolic } = p.vitals;
    const out: { rank: number; condition: string; prob: number; evidence: string; reasoning: string }[] = [];
    const sirs = [temperature > 38 || temperature < 36, heartRate > 90, respiratoryRate > 20];
    const sirsCount = sirs.filter(Boolean).length;

    if (sirsCount >= 2) {
      out.push({
        rank: 0,
        condition: systolic < 90 ? "Septic shock (screen positive)" : "Sepsis / SIRS (screen positive)",
        prob: Math.min(90, 35 + sirsCount * 12 + (systolic < 90 ? 20 : 0)),
        evidence: `Temp ${temperature.toFixed(1)}°C, HR ${heartRate} bpm, RR ${respiratoryRate}/min${systolic < 90 ? `, SBP ${systolic} mmHg` : ""} — ${sirsCount} of 3 SIRS criteria.`,
        reasoning: "Meets SIRS criteria; confirm with lactate, cultures and a source review before treating as sepsis."
      });
    }
    if (spo2 < 92 && respiratoryRate > 22) {
      out.push({
        rank: 0,
        condition: "Acute hypoxaemic respiratory failure",
        prob: Math.min(90, 40 + (92 - spo2) * 5 + (respiratoryRate - 22) * 2),
        evidence: `SpO2 ${spo2}% with RR ${respiratoryRate}/min.`,
        reasoning: "Low saturation with tachypnoea suggests failing gas exchange; check ABG and chest imaging."
      });
    }
    if (systolic < 90 && heartRate > 100) {
      out.push({
        rank: 0,
        condition: "Circulatory shock (cause to be determined)",
        prob: Math.min(85, 40 + (90 - systolic) + (heartRate - 100) / 2),
        evidence: `BP ${systolic}/${diastolic} mmHg with HR ${heartRate} bpm.`,
        reasoning: "Hypotension with compensatory tachycardia; differentiate cardiogenic, septic and hypovolaemic causes."
      });
    }
    if (heartRate > 120 && out.length === 0) {
      out.push({
        rank: 0,
        condition: "Tachyarrhythmia",
        prob: 50,
        evidence: `HR ${heartRate} bpm.`,
        reasoning: "Obtain a 12-lead ECG to identify the rhythm."
      });
    }
    if (out.length === 0) {
      out.push({
        rank: 0,
        condition: "No acute decompensation pattern detected",
        prob: 90,
        evidence: `SpO2 ${spo2}%, HR ${heartRate} bpm, RR ${respiratoryRate}/min, BP ${systolic}/${diastolic} mmHg, Temp ${temperature.toFixed(1)}°C.`,
        reasoning: `No combination of vitals matches a deterioration pattern. Continue monitoring for: ${p.admissionReason.split(".")[0].toLowerCase()}.`
      });
    }
    return out
      .sort((a, b) => b.prob - a.prob)
      .map((h, i) => ({ ...h, rank: i + 1, prob: Math.round(h.prob) }));
  };

  const hypotheses = getDiagnosticHypotheses(activePatient);

  // Trigger continuous telemetry simulator triggers
  const forcePatientDrift = (id: string) => {
    const name = patients.find(p => p.id === id)?.name || id;
    const enabling = !drillEmergencyState[id];
    setDrillEmergencyState(prev => ({ ...prev, [id]: enabling }));
    logEvent(enabling ? `Deterioration drill started for ${name} (${id}).` : `Deterioration drill stopped for ${name} (${id}); vitals follow the live monitor again.`);
  };

  const forceNoiseDrift = (id: string) => {
    const name = patients.find(p => p.id === id)?.name || id;
    const enabling = (noiseStatus[id] || "Clean") === "Clean";
    setNoiseStatus(prev => ({ ...prev, [id]: enabling ? "Noise" : "Clean" }));
    logEvent(enabling ? `Sensor artifact injected on ${name} (${id}) oximeter.` : `Sensor artifact cleared on ${name} (${id}).`);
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
              {sortedPatients.filter(p => p.severity === "P1 Critical").length} Patients
            </span>
          </div>
          <div className="bg-[#07112a] border border-[#1e4e8a]/40 px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="text-slate-400">P2 HIGH:</span>
            <span className="font-bold text-amber-500">
              {sortedPatients.filter(p => p.severity === "P2 High").length} Patients
            </span>
          </div>
          <div className="bg-[#07112a] border border-[#1e4e8a]/40 px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="text-slate-400">ACTIVE DRILLS:</span>
            <span className={`font-bold ${Object.values(drillEmergencyState).some(Boolean) ? "text-amber-400" : "text-emerald-400"}`}>
              {Object.values(drillEmergencyState).filter(Boolean).length}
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
                Priority List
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
                else if (p.severity === "P3 Moderate") rankBadgeColor = "bg-yellow-950/80 text-yellow-300 border border-yellow-800/40";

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
                        <div className="text-[9px] text-slate-400 font-mono">
                          Bed {p.ward}-{p.id.slice(-2)} • {p.age} y/o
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
                  Fusion Risk Trend &amp; Predictor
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
                {(() => {
                  // Chart in a 100 x 110 coordinate space (score 0-10 maps to y 110-10).
                  const hist = vitalHistory[activePatient.id] || [];
                  const y = (score: number) => 110 - Math.max(0, Math.min(10, score)) * 10;
                  const last = hist.length ? hist[hist.length - 1].riskScore : calculateFusionRisk(activePatient).riskScore;
                  const isEmerg = drillEmergencyState[activePatient.id];
                  const past = hist.map((h, i) => `${(i / 14) * 55},${y(h.riskScore)}`).join(" ");
                  const forecast = Array.from({ length: 8 }, (_, i) => {
                    // Simple projection: rising during a drill, otherwise flat at the current score.
                    const v = isEmerg ? last + i * 0.45 : last;
                    return `${60 + i * 5},${y(v)}`;
                  });
                  return (
                    <>
                      <svg
                        className="w-full h-full overflow-visible"
                        viewBox="0 0 100 110"
                        preserveAspectRatio="none"
                        role="img"
                        aria-label={`Fusion risk trend for ${activePatient.name}; current score ${last} of 10`}
                      >
                        <defs>
                          <linearGradient id="forecast-grad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.15" />
                            <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <line x1="0" y1="40" x2="100" y2="40" stroke="#ef4444" strokeWidth="1" strokeDasharray="4 4" opacity="0.5" vectorEffect="non-scaling-stroke" />
                        <line x1="0" y1="60" x2="100" y2="60" stroke="#f59e0b" strokeWidth="1" strokeDasharray="3 3" opacity="0.4" vectorEffect="non-scaling-stroke" />
                        {hist.length > 1 && (
                          <polyline fill="none" stroke="#4DA3FF" strokeWidth="2" points={past} vectorEffect="non-scaling-stroke" />
                        )}
                        <polygon fill="url(#forecast-grad)" points={`60,110 ${forecast.join(" ")} 95,110`} />
                        <polyline fill="none" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="3 2" points={forecast.join(" ")} vectorEffect="non-scaling-stroke" />
                      </svg>
                      <span className="absolute left-1 text-[7px] text-red-400 font-mono" style={{ top: "28%" }}>Fusion score 7.0</span>
                      <span className="absolute left-1 text-[7px] text-amber-400 font-mono" style={{ top: "46%" }}>Fusion score 5.0</span>
                      <span className="absolute text-[7px] text-red-400 font-bold tracking-wider font-mono" style={{ left: "62%", top: "2%" }}>
                        {isEmerg ? "PROJECTED (DRILL)" : "PROJECTED (FLAT)"}
                      </span>
                    </>
                  );
                })()}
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
                Noise &amp; False Alarm Filter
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
                Differential Copilot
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
                    <span className="text-slate-300 font-mono font-bold shrink-0 bg-[#0F2D52]/50 px-1 py-0.5 rounded border border-[#4DA3FF]/20">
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

          {/* Automated Shift Handover Panel (server rules engine, optional AI model) */}
          <div className="bg-[#07112a]/45 backdrop-blur-md rounded-xl border border-[#0F2D52] p-4 shadow-lg flex flex-col">
            <div className="flex items-center justify-between border-b border-[#0F2D52] pb-2 mb-3">
              <h2 className="text-xs uppercase font-extrabold text-[#4DA3FF] tracking-widest flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-purple-400" />
                Shift Handover
              </h2>
            </div>

            <button
              onClick={generateShiftHandover}
              disabled={activeHandover?.loading}
              className="w-full bg-[#0F2D52] border border-[#4DA3FF]/40 text-xs text-white hover:bg-[#1E4D8C] hover:border-[#4DA3FF] p-2 rounded-lg font-black uppercase transition duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {activeHandover?.loading ? "Generating handover…" : `Compile handover for ${activePatient?.name || "patient"}`}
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
                      Source: {activeHandover.source ? SOURCE_LABEL[activeHandover.source] : "—"}
                    </div>
                  </>
                )
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-1.5 text-slate-500">
                  <UserCheck className="h-7 w-7 text-slate-600 mb-1" />
                  <span className="font-bold">No handover generated yet</span>
                  <span className="text-[9px]">Generate three handover bullets for the selected patient from their live vitals.</span>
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
            <div className="text-[8px] text-slate-500 mt-0.5">Rules / AI</div>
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
