import React, { useState, useEffect, useRef, Suspense, lazy } from "react";
import { 
  Activity,  
  TrendingUp, 
  TrendingDown, 
  Minus, 
  Heart, 
  Thermometer, 
  Wind, 
  Droplet,  
  Clock,  
  AlertCircle, 
  UserCheck, 
  Stethoscope, 
  X, 
  ChevronRight, 
  Brain, 
  RotateCw,
  User,
  ShieldAlert,
  Sliders,
  Bell,
  Camera,
  Fingerprint,
  Sparkles,
  Copy,
  Printer,
  Download,
  Lock,
  Building,
  LogOut,
  CheckCircle,
  Volume2,
  Video,
  Zap,
  Cpu,
  ClipboardList
} from "lucide-react";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// Workspace tabs are loaded on demand to keep the initial bundle small.
const DigitalTwinWard = lazy(() => import("./components/DigitalTwinWard").then(m => ({ default: m.DigitalTwinWard })));
const BedsideCamera = lazy(() => import("./components/BedsideCamera").then(m => ({ default: m.BedsideCamera })));
const ICUSurveillanceCamera = lazy(() => import("./components/ICUSurveillanceCamera"));
const PpgSensorView = lazy(() => import("./components/PpgSensorView").then(m => ({ default: m.PpgSensorView })));
const SymptomTriage = lazy(() => import("./components/SymptomTriage").then(m => ({ default: m.SymptomTriage })));
const CareSyncAiCommandCenter = lazy(() => import("./components/CaresyncAiCommandCenter"));
const CohortExplorer = lazy(() => import("./components/CohortExplorer").then(m => ({ default: m.CohortExplorer })));

const TabFallback = () => (
  <div className="flex items-center justify-center py-16 text-xs font-mono uppercase tracking-widest text-med-text-sec" role="status">
    Loading workspace…
  </div>
);
import type { CareSyncRow } from "./utils/caresync_generator";
import { analyzePatientTrends } from "./utils/predictiveEngine";
import { ExplainableAiCard } from "./components/ExplainableAiCard";
import { MultimodalIntelligenceCard } from "./components/MultimodalIntelligenceCard";
import { PatientGestureStudio } from "./components/PatientGestureStudio";
import { ArtifactType, ArtifactAnalysis, analyzeFalseAlarm } from "./utils/falseAlarmFilter";
import { FalseAlarmFilterCard } from "./components/FalseAlarmFilterCard";
import { NurseCopilotCard } from "./components/NurseCopilotCard";
import { CollaborativeNotesPanel } from "./components/CollaborativeNotesPanel";
import { generateNurseActions } from "./utils/nurseCopilot";
import { VoiceControlCenter } from "./components/VoiceControlCenter";
import {
  buildBedsideAssessment,
  classifyHeartRate,
  classifyRespiratoryRate,
  classifySpO2,
  classifySystolic,
  classifyTemperature,
  overallRisk,
  RISK_RANK,
  VITAL_CLASSIFIERS,
  type VitalKey,
  type VitalStatus
} from "./shared/clinical";
import {
  assessPatient,
  fetchHealth,
  generateShiftSummary,
  SOURCE_LABEL,
  type ResultSource,
  type ServerHealth
} from "./lib/api";
import { addNote } from "./lib/notes";
import { CollabClient, type CollabStatus } from "./lib/collab";

// === PATIENT DATA MODEL TYPES ===
interface Vitals {
  spo2: number;
  heartRate: number;
  systolic: number;
  diastolic: number;
  temperature: number;
  respiratoryRate: number;
}

interface VitalHistory {
  spo2: number[];
  heartRate: number[];
  systolic: number[];
  temperature: number[];
  respiratoryRate: number[];
}

interface AIAssessment {
  risk: "Critical" | "High" | "Moderate" | "Low";
  assessment: string;
  interventions: string[];
  timestamp: string;
  source?: ResultSource;
}

interface Patient {
  id: string;
  name: string;
  age: number;
  ward: "ICU-A" | "ICU-B" | "CCU" | "General";
  admissionReason: string;
  vitals: Vitals;
  history: VitalHistory;
  trend: "improving" | "stable" | "deteriorating";
  lastAIAssessment: AIAssessment | null;
  // Kaggle disease profile attributes
  disease?: string;
  fever?: "Yes" | "No";
  cough?: "Yes" | "No";
  fatigue?: "Yes" | "No";
  difficultyBreathing?: "Yes" | "No";
  gender?: "Male" | "Female";
  cholesterolLevel?: "Normal" | "High" | "Low";
  outcome?: "Positive" | "Negative";
  isNoiseDetected?: boolean;
  noiseReason?: string;
  timeToCrash?: number;
  artifactPreset?: ArtifactType | "None";
  lastArtifactAnalysis?: ArtifactAnalysis | null;
  /** Homeostatic set-point the simulation reverts to (defaults to the admission vitals). */
  baseline?: Vitals;
  /** Active acute-deterioration episode in the simulation, if any. */
  episode?: { startedAt: number; recoverAt: number; target: Vitals } | null;
}

interface ClinicalAlert {
  id: string;
  timestamp: string;
  timestampStr: string;
  patientId: string;
  patientName: string;
  ward: string;
  vitalName: string;
  value: string;
  severity: "warning" | "critical";
  /** "rose" / "fell" when the alert is about a numeric vital crossing a threshold. */
  direction?: "rose" | "fell";
  isArtifact?: boolean;
  artifactAnalysis?: ArtifactAnalysis;
}

interface StatusInfo {
  status: "normal" | "warning" | "critical";
  color: string;
  bg: string;
  border: string;
  textIcon: string;
}

// Key used to resolve "the same" alert on other clinicians' screens (each runs its own feed).
const alertMatchKey = (a: { patientId: string; vitalName: string; severity: string }) =>
  `match|${a.patientId}|${a.vitalName}|${a.severity}`;

// Human-readable names for the vital keys used in alerts.
const ALERT_LABELS: Record<string, string> = {
  SPO2: "SpO₂",
  HR: "heart rate",
  BP_SYS: "systolic BP",
  TEMP: "temperature",
  RR: "respiratory rate"
};

// === AVAILABLE SYSTEM NURSES (For nurse assignment feature) ===
const WARD_NURSES = [
  "Sarah Jenkins, RN",
  "Alex Rivera, BSN",
  "Marcus Vance, RN",
  "David Kim, CCRN",
  "Elena Rostova, BSN",
  "Amara Okafor, NP"
];

// === INITIAL HIGH-FIDELITY PATIENTS ===
const INITIAL_PATIENTS: Patient[] = [
  {
    id: "PT-001",
    name: "Eleanor Vance",
    age: 72,
    ward: "CCU",
    admissionReason: "Chronic Obstructive Pulmonary Disease (COPD) exacerbation. History of high cholesterol and recurring difficulty breathing.",
    vitals: { spo2: 97, heartRate: 74, systolic: 125, diastolic: 78, temperature: 36.6, respiratoryRate: 16 },
    history: {
      spo2: Array(20).fill(97),
      heartRate: [72, 73, 75, 74, 76, 75, 74, 73, 75, 74, 72, 73, 75, 75, 74, 73, 74, 75, 73, 74],
      systolic: Array(20).fill(125),
      temperature: Array(20).fill(36.6),
      respiratoryRate: Array(20).fill(16),
    },
    trend: "stable",
    lastAIAssessment: null,
    disease: "COPD",
    fever: "No",
    cough: "Yes",
    fatigue: "Yes",
    difficultyBreathing: "Yes",
    gender: "Female",
    cholesterolLevel: "High",
    outcome: "Positive",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-002",
    name: "Marcus Brody",
    age: 58,
    ward: "ICU-A",
    admissionReason: "Severe Covid-19 viral pneumonia. Oxygen desaturations, high-running spike fevers, and profound fatigue.",
    vitals: { spo2: 92, heartRate: 88, systolic: 110, diastolic: 68, temperature: 38.1, respiratoryRate: 22 },
    history: {
      spo2: [94, 93, 93, 92, 92, 91, 92, 93, 92, 92, 91, 93, 92, 92, 93, 92, 91, 92, 93, 92],
      heartRate: [85, 86, 88, 87, 89, 90, 88, 87, 88, 89, 91, 88, 87, 89, 88, 87, 89, 88, 88, 88],
      systolic: Array(20).fill(110),
      temperature: Array(20).fill(38.1),
      respiratoryRate: Array(20).fill(22),
    },
    trend: "stable",
    lastAIAssessment: null,
    disease: "COVID-19",
    fever: "Yes",
    cough: "Yes",
    fatigue: "Yes",
    difficultyBreathing: "Yes",
    gender: "Male",
    cholesterolLevel: "High",
    outcome: "Positive",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-003",
    name: "Sarah Connor",
    age: 45,
    ward: "ICU-B",
    admissionReason: "Acute Bronchial Asthma exacerbation. Highly variable respiration rate accompanied by sensor motion artifacts.",
    vitals: { spo2: 95, heartRate: 95, systolic: 98, diastolic: 58, temperature: 37.8, respiratoryRate: 18 },
    history: {
      spo2: Array(20).fill(95),
      heartRate: [90, 92, 95, 96, 94, 95, 97, 95, 93, 95, 96, 95, 94, 95, 96, 95, 94, 95, 95, 95],
      systolic: [95, 96, 95, 94, 96, 98, 97, 95, 94, 98, 99, 97, 96, 98, 97, 98, 95, 98, 98, 98],
      temperature: Array(20).fill(37.8),
      respiratoryRate: Array(20).fill(18),
    },
    trend: "stable",
    lastAIAssessment: null,
    disease: "Asthma",
    fever: "No",
    cough: "Yes",
    fatigue: "No",
    difficultyBreathing: "Yes",
    gender: "Female",
    cholesterolLevel: "Normal",
    outcome: "Positive",
    isNoiseDetected: true,
    noiseReason: "High rolling variance indicates patient shivering",
    timeToCrash: -1
  },
  {
    id: "PT-004",
    name: "David Miller",
    age: 65,
    ward: "ICU-A",
    admissionReason: "Influenza infection complicated by Cardiogenic Shock. High persistent fever, dry cough, and metabolic exhaustion.",
    vitals: { spo2: 91, heartRate: 104, systolic: 86, diastolic: 54, temperature: 36.2, respiratoryRate: 24 },
    history: {
      spo2: [93, 92, 92, 91, 90, 91, 92, 91, 90, 91, 92, 91, 90, 91, 91, 92, 91, 91, 90, 91],
      heartRate: [98, 99, 102, 104, 105, 103, 101, 102, 104, 105, 106, 104, 105, 103, 104, 104, 102, 104, 103, 104],
      systolic: [92, 90, 89, 88, 87, 88, 89, 87, 86, 88, 89, 87, 86, 88, 87, 86, 88, 87, 87, 86],
      temperature: Array(20).fill(36.2),
      respiratoryRate: Array(20).fill(24),
    },
    trend: "deteriorating",
    lastAIAssessment: null,
    disease: "Influenza",
    fever: "Yes",
    cough: "Yes",
    fatigue: "Yes",
    difficultyBreathing: "Yes",
    gender: "Male",
    cholesterolLevel: "High",
    outcome: "Negative",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: 14
  },
  {
    id: "PT-005",
    name: "Yuki Tanaka",
    age: 29,
    ward: "General",
    admissionReason: "Surgical monitoring following thyroidectomy. Mild common cold symptoms, slight cough, and localized inflammation.",
    vitals: { spo2: 99, heartRate: 70, systolic: 118, diastolic: 72, temperature: 36.8, respiratoryRate: 14 },
    history: {
      spo2: Array(20).fill(99),
      heartRate: [72, 71, 70, 70, 69, 70, 71, 70, 72, 70, 71, 70, 69, 70, 70, 71, 70, 72, 70, 70],
      systolic: Array(20).fill(118),
      temperature: Array(20).fill(36.8),
      respiratoryRate: Array(20).fill(14),
    },
    trend: "stable",
    lastAIAssessment: null,
    disease: "Common Cold",
    fever: "No",
    cough: "Yes",
    fatigue: "Yes",
    difficultyBreathing: "No",
    gender: "Female",
    cholesterolLevel: "Normal",
    outcome: "Negative",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-006",
    name: "James Carter",
    age: 81,
    ward: "CCU",
    admissionReason: "Chronic Essential Hypertension and congestive heart failure. Under strict blood pressure regulation, severe fatigue.",
    vitals: { spo2: 94, heartRate: 68, systolic: 135, diastolic: 82, temperature: 36.4, respiratoryRate: 20 },
    history: {
      spo2: [95, 94, 94, 93, 94, 95, 94, 94, 93, 94, 95, 94, 94, 93, 94, 94, 95, 94, 94, 94],
      heartRate: [66, 68, 67, 69, 68, 67, 68, 66, 67, 68, 69, 68, 67, 68, 68, 66, 68, 67, 68, 68],
      systolic: Array(20).fill(135),
      temperature: Array(20).fill(36.4),
      respiratoryRate: Array(20).fill(20),
    },
    trend: "stable",
    lastAIAssessment: null,
    disease: "Hypertension",
    fever: "No",
    cough: "No",
    fatigue: "Yes",
    difficultyBreathing: "No",
    gender: "Male",
    cholesterolLevel: "High",
    outcome: "Positive",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-007",
    name: "Olivia Martinez",
    age: 52,
    ward: "ICU-B",
    admissionReason: "Type 2 Diabetes mellitus monitoring with Closed-Head Traumatic Brain Injury. Fluctuating metabolic indicators.",
    vitals: { spo2: 98, heartRate: 82, systolic: 142, diastolic: 85, temperature: 37.2, respiratoryRate: 15 },
    history: {
      spo2: Array(20).fill(98),
      heartRate: [80, 81, 83, 82, 84, 83, 82, 81, 83, 82, 82, 81, 83, 82, 83, 82, 81, 82, 83, 82],
      systolic: [138, 140, 141, 142, 143, 141, 140, 142, 143, 142, 144, 142, 141, 143, 142, 141, 143, 142, 142, 142],
      temperature: Array(20).fill(37.2),
      respiratoryRate: Array(20).fill(15),
    },
    trend: "stable",
    lastAIAssessment: null,
    disease: "Diabetes",
    fever: "No",
    cough: "No",
    fatigue: "Yes",
    difficultyBreathing: "No",
    gender: "Female",
    cholesterolLevel: "High",
    outcome: "Positive",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  },
  {
    id: "PT-008",
    name: "Robert Chen",
    age: 38,
    ward: "General",
    admissionReason: "Acute infectious Bronchitis. Constant chest-wracking coughs, spike fever, and mild fatigue under antibiotics.",
    vitals: { spo2: 96, heartRate: 76, systolic: 115, diastolic: 70, temperature: 37.4, respiratoryRate: 17 },
    history: {
      spo2: [94, 94, 95, 95, 96, 95, 96, 96, 95, 96, 97, 96, 96, 95, 96, 97, 96, 96, 97, 96],
      heartRate: [82, 80, 79, 78, 77, 76, 78, 77, 76, 76, 78, 77, 76, 75, 76, 77, 76, 76, 75, 76],
      systolic: Array(20).fill(115),
      temperature: Array(20).fill(37.4),
      respiratoryRate: Array(20).fill(17),
    },
    trend: "improving",
    lastAIAssessment: null,
    disease: "Bronchitis",
    fever: "Yes",
    cough: "Yes",
    fatigue: "Yes",
    difficultyBreathing: "No",
    gender: "Male",
    cholesterolLevel: "Normal",
    outcome: "Negative",
    isNoiseDetected: false,
    noiseReason: "Normal Signal Quality",
    timeToCrash: -1
  }
];

// === VITALS THRESHOLD CLASSIFICATION (thresholds live in ./shared/clinical) ===
const STATUS_STYLES: Record<VitalStatus, StatusInfo> = {
  critical: { status: "critical", color: "text-med-error", bg: "bg-med-error/10", border: "border-med-error/20", textIcon: "🔴" },
  warning: { status: "warning", color: "text-med-warning", bg: "bg-med-warning/10", border: "border-med-warning/20", textIcon: "🟡" },
  normal: { status: "normal", color: "text-med-success", bg: "bg-med-success/10", border: "border-med-success/20", textIcon: "🟢" }
};

export function getSpO2Status(val: number): StatusInfo {
  return STATUS_STYLES[classifySpO2(val)];
}

export function getHeartRateStatus(val: number): StatusInfo {
  return STATUS_STYLES[classifyHeartRate(val)];
}

export function getSystolicStatus(val: number): StatusInfo {
  return STATUS_STYLES[classifySystolic(val)];
}

export function getTemperatureStatus(val: number): StatusInfo {
  return STATUS_STYLES[classifyTemperature(val)];
}

export function getRespiratoryRateStatus(val: number): StatusInfo {
  return STATUS_STYLES[classifyRespiratoryRate(val)];
}

// === OVERALL PATIENT RISK EVALUATOR ===
export function getPatientOverallRisk(patient: Patient): "Critical" | "High" | "Moderate" | "Low" {
  return overallRisk(patient.vitals);
}

// === RULE-BASED BEDSIDE ASSESSMENT (shared with the /api server routes) ===
function generateBackupAssessment(patient: Patient): AIAssessment {
  return {
    ...buildBedsideAssessment(patient),
    timestamp: new Date().toLocaleTimeString("en-US", { hour12: false }),
    source: "browser"
  };
}

const markdownComponents = {
  h1: ({ node, ...props }: any) => (
    <h1 className="text-[32px] font-bold text-[#1E3A8A] mt-6 mb-3 border-b-2 border-med-primary/15 pb-1" {...props} />
  ),
  h2: ({ node, ...props }: any) => (
    <h2 className="text-[26px] font-bold text-[#1E3A8A] mt-5 mb-2.5" {...props} />
  ),
  h3: ({ node, ...props }: any) => (
    <h3 className="text-[22px] font-bold text-med-primary/85 mt-4 mb-2" {...props} />
  ),
  p: ({ node, ...props }: any) => (
    <p className="mb-4 text-[14px] leading-relaxed text-med-text-prim whitespace-pre-wrap font-sans" {...props} />
  ),
  strong: ({ node, ...props }: any) => (
    <strong className="font-bold text-[#1E3A8A]" {...props} />
  ),
  em: ({ node, ...props }: any) => (
    <em className="italic text-slate-700 font-sans" {...props} />
  ),
  ul: ({ node, ...props }: any) => (
    <ul className="list-disc pl-5 mb-4 space-y-1.5 my-1 text-slate-800 font-sans" {...props} />
  ),
  ol: ({ node, ...props }: any) => (
    <ol className="list-decimal pl-5 mb-4 space-y-1.5 my-1 text-slate-800 font-sans" {...props} />
  ),
  li: ({ node, ...props }: any) => (
    <li className="text-sm leading-relaxed mb-1" {...props} />
  ),
  hr: ({ node, ...props }: any) => (
    <hr className="my-5 border-t-2 border-[#4DA3FF]/40" {...props} />
  ),
  table: ({ node, ...props }: any) => (
    <div className="overflow-x-auto my-5 rounded-lg border border-slate-200 shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 border-collapse" {...props} />
    </div>
  ),
  thead: ({ node, ...props }: any) => <thead className="bg-[#EEF4FB]" {...props} />,
  tbody: ({ node, ...props }: any) => <tbody className="bg-white divide-y divide-slate-100" {...props} />,
  tr: ({ node, ...props }: any) => <tr className="hover:bg-slate-50/70" {...props} />,
  th: ({ node, ...props }: any) => (
    <th className="px-4 py-3 text-left text-xs font-bold text-med-primary uppercase tracking-wider border border-slate-200 font-mono" {...props} />
  ),
  td: ({ node, ...props }: any) => (
    <td className="px-4 py-2.5 text-xs text-slate-600 border border-slate-200 font-mono" {...props} />
  ),
  code: ({ node, className, children, ...props }: any) => {
    const match = /language-(\w+)/.exec(className || "");
    const inline = !match && !children?.toString().includes("\n");
    return inline ? (
      <code className="bg-[#EEF4FB] text-[#E11D48] px-1.5 py-0.5 rounded font-mono text-[11px] font-bold" {...props}>
        {children}
      </code>
    ) : (
      <pre className="bg-[#0F172A] text-slate-100 p-4 rounded-lg overflow-x-auto my-4 font-mono text-xs leading-5 border border-slate-800 shadow-inner">
        <code className={className} {...props}>{children}</code>
      </pre>
    );
  }
};

export default function App() {
  // Collaborative state variables
  const [clientId] = useState(() => "CLIN-" + Math.random().toString(36).substr(2, 5).toUpperCase());
  const [username, setUsername] = useState(() => {
    const names = ["Dr. Avery", "Dr. Bailey", "Nurse Kelly", "Nurse Miller", "Specialist Carter"];
    return names[Math.floor(Math.random() * names.length)];
  });
  const [userColor] = useState(() => {
    const colors = ["#10B981", "#3B82F6", "#EC4899", "#8B5CF6", "#F59E0B"];
    return colors[Math.floor(Math.random() * colors.length)];
  });
  
  const [presenceList, setPresenceList] = useState<Record<string, any>>({});
  const [remoteDrawings, setRemoteDrawings] = useState<Record<string, any>>({});
  
  const wsRef = useRef<CollabClient | null>(null);
  const [collabStatus, setCollabStatus] = useState<CollabStatus>("connecting");
  const patientsRef = useRef<Patient[]>([]);

  const sendPresence = (ptId: string | null, x: number = 0, y: number = 0) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: "presence:update",
        payload: {
          username,
          color: userColor,
          selectedPatientId: ptId,
          x,
          y
        }
      }));
    }
  };

  // Track active selected patient in ref for collaboration closures
  const activeSelectedPatientIdRef = useRef<string | null>(null);

  // Connect to the collaboration hub (or the same-browser relay when no hub is configured)
  useEffect(() => {
    const handleMessage = (data: any) => {
      if (data.toolCall) {
        const { name, args = {} } = data.toolCall;
        const reply = (payload: any) => {
          if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ type: "tool:response", name, payload }));
          }
        };
        (async () => {
          try {
            switch (name) {
              case "navigate_to_screen": {
                const target = String(args.target_screen || "").toLowerCase();
                if (target.includes("dashboard") || target.includes("grid")) setActiveTab("grid");
                else if (target.includes("symptom") || target.includes("triage") || target.includes("log")) setActiveTab("triage");
                else if (target.includes("prescription") || target.includes("ppg")) setActiveTab("ppg");
                else if (target.includes("appointment") || target.includes("twin")) setActiveTab("twin");
                else if (target.includes("sandbox") || target.includes("disease")) setActiveTab("diseaseSandbox");
                else if (target.includes("cam") || target.includes("surveillance") || target.includes("video")) setActiveTab("cams");
                else if (target.includes("command") || target.includes("analytics") || target === "ai") setActiveTab("aiCommandCenter");
                break;
              }
              case "record_patient_symptoms": {
                const targetPatientId = activeSelectedPatientIdRef.current || "PT-001";
                await addNote(targetPatientId, `Live agent recorded symptoms: ${args.symptoms_description || ""}`, "System Agent");
                window.dispatchEvent(new CustomEvent("sync:notes", { detail: { patientId: targetPatientId } }));
                client.send(JSON.stringify({ type: "note:sync", payload: { patientId: targetPatientId, author: "System Agent" } }));
                break;
              }
              case "trigger_emergency_alert": {
                raiseEmergency(args.trigger_reason || "Emergency requested by the voice agent");
                break;
              }
              default:
                reply({ status: "error", message: `Unknown tool ${name}` });
                return;
            }
            reply({ status: "success" });
          } catch (err) {
            console.error("Error executing tool call:", err);
            reply({ status: "error", message: String(err) });
          }
        })();
        return;
      }

      if (data.type === "sync:initial") {
        setPresenceList(data.presence || {});
        setRemoteDrawings(data.drawings || {});
        const resolved: string[] = data.resolvedAlerts || [];
        if (resolved.length) setAlerts(prev => prev.filter(alt => !resolved.includes(alt.id)));
      } else if (data.type === "presence:list") {
        setPresenceList(data.presence || {});
      } else if (data.type === "draw:stroke") {
        const key = data.key;
        setRemoteDrawings(prev => ({ ...prev, [key]: [...(prev[key] || []), data.stroke] }));
      } else if (data.type === "draw:clear") {
        const key = data.key;
        setRemoteDrawings(prev => ({ ...prev, [key]: [] }));
      } else if (data.type === "alert:resolve") {
        // Each client runs its own monitor feed, so match on patient + vital + severity as well as id.
        const alertId = data.alertId;
        const match = typeof alertId === "string" ? alertId.split("|") : [];
        setAlerts(prev =>
          prev.filter(alt => {
            if (alt.id === alertId) return false;
            if (match.length === 4 && match[0] === "match") {
              return !(alt.patientId === match[1] && alt.vitalName === match[2] && alt.severity === match[3]);
            }
            return true;
          })
        );
      } else if (data.type === "note:sync") {
        window.dispatchEvent(new CustomEvent("sync:notes", { detail: { patientId: data.patientId } }));
      }
    };

    const client = new CollabClient(clientId, handleMessage, setCollabStatus);
    wsRef.current = client;
    client.start();
    sendPresence(activeSelectedPatientIdRef.current);

    return () => {
      client.stop();
      if (wsRef.current === client) wsRef.current = null;
    };
  }, [clientId]);

  // Which optional server capabilities are available (AI model, shared notes store).
  const [serverHealth, setServerHealth] = useState<ServerHealth | null>(null);
  useEffect(() => {
    let active = true;
    const check = () => fetchHealth().then(h => active && setServerHealth(h));
    check();
    const id = setInterval(check, 60000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  // Track live mousemove coordinates
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const pctX = e.clientX / window.innerWidth;
      const pctY = e.clientY / window.innerHeight;
      sendPresenceThrottled(pctX, pctY);
    };

    let lastTime = 0;
    const sendPresenceThrottled = (x: number, y: number) => {
      const now = Date.now();
      if (now - lastTime > 60) {
        sendPresence(activeSelectedPatientIdRef.current, x, y);
        lastTime = now;
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, [username]);

  const [patients, setPatients] = useState<Patient[]>(INITIAL_PATIENTS);
  patientsRef.current = patients;
  const [selectedWard, setSelectedWard] = useState<string>("All");
  const [severityFilter, setSeverityFilter] = useState<"All" | "Critical">("All");
  const [activeTab, setActiveTab] = useState<"grid" | "twin" | "diseaseSandbox" | "cams" | "ppg" | "triage" | "aiCommandCenter">("grid");
  const [camsSubTab, setCamsSubTab] = useState<"guardian" | "surveillance">("guardian");
  const [symptomFilters, setSymptomFilters] = useState({
    fever: "All",
    cough: "All",
    fatigue: "All",
    difficultyBreathing: "All",
    gender: "All",
    cholesterolLevel: "All",
    outcome: "All"
  });

  const [alerts, setAlerts] = useState<ClinicalAlert[]>([]);
  // Unresolved clinical (non-artifact) alerts currently in the feed.
  const activeAlertCount = alerts.filter(a => !a.isArtifact).length;
  const [loadingAssessments, setLoadingAssessments] = useState<Record<string, boolean>>({});
  const [assignedNurses, setAssignedNurses] = useState<Record<string, string>>({});
  const assignedNursesRef = useRef<Record<string, string>>({});
  assignedNursesRef.current = assignedNurses;
  // Patients flagged for urgent doctor review: patientId -> time the request was made.
  const [flaggedForDoctors, setFlaggedForDoctors] = useState<Record<string, string>>({});
  const [expandedPredictiveId, setExpandedPredictiveId] = useState<Record<string, boolean>>({});
  const [expandedMultimodalId, setExpandedMultimodalId] = useState<Record<string, boolean>>({});
  const [expandedGestureId, setExpandedGestureId] = useState<Record<string, boolean>>({});
  const [expandedFalseAlarmFilterId, setExpandedFalseAlarmFilterId] = useState<Record<string, boolean>>({});
  const [expandedNurseCopilotId, setExpandedNurseCopilotId] = useState<Record<string, boolean>>({});
  const [copilotCompletedTasks, setCopilotCompletedTasks] = useState<Record<string, Record<string, boolean>>>({});
  const [shiftSummary, setShiftSummary] = useState<{ loading: boolean; content: string | null }>({
    loading: false,
    content: null
  });
  const [isShiftSummaryOpen, setIsShiftSummaryOpen] = useState<boolean>(false);
  const [handoverCopied, setHandoverCopied] = useState<boolean>(false);
  const [handoverCopyFailed, setHandoverCopyFailed] = useState<boolean>(false);

  const handleCopyHandover = async () => {
    if (!shiftSummary.content) return;
    try {
      await navigator.clipboard.writeText(shiftSummary.content);
      setHandoverCopied(true);
    } catch {
      // Clipboard can be blocked (permissions / insecure context): select the text instead.
      const area = document.getElementById("handover-print-area");
      if (area) {
        const range = document.createRange();
        range.selectNodeContents(area);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
      setHandoverCopyFailed(true);
      setTimeout(() => setHandoverCopyFailed(false), 4000);
      return;
    }
    setTimeout(() => setHandoverCopied(false), 2050);
  };

  const handleDownloadHandover = () => {
    if (!shiftSummary.content) return;
    const blob = new Blob([shiftSummary.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    a.href = url;
    a.download = `caresync-handover-${stamp}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrintHandover = () => {
    const printArea = document.getElementById("handover-print-area");
    if (!printArea) return;
    
    let iframe = document.getElementById("caresync-print-iframe") as HTMLIFrameElement;
    if (!iframe) {
      iframe = document.createElement("iframe");
      iframe.id = "caresync-print-iframe";
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      document.body.appendChild(iframe);
    }
    
    const iframeDoc = (iframe.contentDocument || iframe.contentWindow?.document);
    if (!iframeDoc) return;
    
    iframeDoc.open();
    iframeDoc.write(`
      <html>
        <head>
          <title>CareSync AI Smart Handover Report</title>
          <style>
            body { 
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; 
              color: #0F172A; 
              line-height: 1.6; 
              padding: 30px; 
              max-width: 800px;
              margin: 0 auto;
            }
            h1 { font-size: 32px; font-weight: 700; color: #1E3A8A; margin-top: 24px; margin-bottom: 12px; border-bottom: 2px solid #3B82F6; padding-bottom: 4px; }
            h2 { font-size: 26px; font-weight: 700; color: #1E3A8A; margin-top: 20px; margin-bottom: 12px; }
            h3 { font-size: 22px; font-weight: 700; color: #1E3A8A; margin-top: 16px; margin-bottom: 8px; }
            p { margin-bottom: 12px; white-space: pre-wrap; font-size: 14px; }
            strong { font-weight: 700; color: #1E3A8A; }
            em { font-style: italic; }
            ul { list-style-type: disc; padding-left: 20px; margin-bottom: 12px; }
            ol { list-style-type: decimal; padding-left: 20px; margin-bottom: 12px; }
            li { margin-bottom: 4px; font-size: 14px; }
            hr { margin: 16px 0; border: 0; border-top: 2px solid #3B82F6; opacity: 0.4; }
            table { width: 100%; border-collapse: collapse; margin: 16px 0; }
            th { background-color: #F8FAFC; font-weight: bold; text-transform: uppercase; border: 1px solid #CBD5E1; padding: 8px 12px; text-align: left; font-size: 11px; }
            td { border: 1px solid #CBD5E1; padding: 8px 12px; font-size: 12px; }
            code { background-color: #F1F5F9; color: #E11D48; padding: 2px 4px; border-radius: 4px; font-family: monospace; font-size: 11px; }
            pre { background-color: #1E293B; color: #F8FAFC; padding: 14px; border-radius: 8px; overflow-x: auto; margin: 12px 0; }
          </style>
        </head>
        <body>
          <div style="margin-bottom: 20px; text-align: center; border-bottom: 1px double #CBD5E1; padding-bottom: 10px;">
            <h2 style="margin: 0; color: #1E3A8A;">CARESYNC SMART HOSPITAL PLATFORM</h2>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #64748B; text-transform: uppercase; font-weight: bold; letter-spacing: 1px;">Clinical Shift Handover Protocol Snapshots</p>
          </div>
          ${printArea.innerHTML}
          <div style="margin-top: 40px; border-top: 1px solid #CBD5E1; padding-top: 10px; font-size: 10px; color: #64748B; display: flex; justify-content: space-between;">
            <span>Generated via CareSync Guardian AI Platform</span>
            <span style="float: right;">Date: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</span>
          </div>
        </body>
      </html>
    `);
    iframeDoc.close();
    
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 150);
  };
  const [systemTime, setSystemTime] = useState<string>("");
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  const [emergencyAlert, setEmergencyAlert] = useState<{
    isFiring: boolean;
    reason: string;
    timestamp: string;
    assignedStaff: string;
    caretakerContact: string;
  }>({
    isFiring: false,
    reason: "",
    timestamp: "",
    assignedStaff: "",
    caretakerContact: ""
  });

  // Emergency high-priority repeating buzzer sound loop
  useEffect(() => {
    let soundInterval: NodeJS.Timeout | null = null;
    if (emergencyAlert.isFiring) {
      soundInterval = setInterval(() => {
        try {
          const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const now = audioCtx.currentTime;
          // Dual saw sound oscillator pulses for high severity notification feel
          for (let p = 0; p < 2; p++) {
            const startTime = now + p * (0.35 + 0.08);
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = "sawtooth";
            osc.frequency.setValueAtTime(1450, startTime);
            gain.gain.setValueAtTime(0.0, startTime);
            gain.gain.linearRampToValueAtTime(0.18, startTime + 0.02);
            gain.gain.setValueAtTime(0.18, startTime + 0.35 - 0.04);
            gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(startTime);
            osc.stop(startTime + 0.35);
          }
        } catch (err) {
          console.debug("AudioContext block", err);
        }
      }, 1100);
    }
    return () => {
      if (soundInterval) clearInterval(soundInterval);
    };
  }, [emergencyAlert.isFiring]);

  useEffect(() => {
    activeSelectedPatientIdRef.current = selectedPatientId;
    sendPresence(selectedPatientId);
  }, [selectedPatientId, username]);

  // Authentication & Session Persistence states
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem("caresync_auth") === "true";
  });
  const [loginVisible, setLoginVisible] = useState<boolean>(false);
  const [loginForm, setLoginForm] = useState({
    username: "",
    password: "",
    hospitalCode: "",
    rememberMe: true
  });
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authProgress, setAuthProgress] = useState<string>("");
  const [, setAuthSuccess] = useState<boolean>(false);

  // Fluctuating vitals states for live EKG telemetry rendering on the left panel
  const [liveHr, setLiveHr] = useState<number>(75);
  const [liveSpo2, setLiveSpo2] = useState<number>(98);
  const [liveResp, setLiveResp] = useState<number>(16);

  useEffect(() => {
    if (!loginVisible) return;
    const interval = setInterval(() => {
      setLiveHr(prev => {
        const delta = Math.random() > 0.5 ? 1 : -1;
        const next = prev + delta;
        return next > 90 ? 82 : next < 65 ? 68 : next;
      });
      setLiveSpo2(prev => {
        const delta = Math.random() > 0.8 ? (Math.random() > 0.5 ? 1 : -1) : 0;
        const next = prev + delta;
        return next > 100 ? 100 : next < 95 ? 95 : next;
      });
      setLiveResp(prev => {
        const delta = Math.random() > 0.7 ? (Math.random() > 0.5 ? 1 : -1) : 0;
        const next = prev + delta;
        return next > 22 ? 20 : next < 12 ? 14 : next;
      });
    }, 1500);
    return () => clearInterval(interval);
  }, [loginVisible]);

  // Video intro state controls
  const [introTransitioning, setIntroTransitioning] = useState<boolean>(false);
  const [introFinished, setIntroFinished] = useState<boolean>(false);
  const [dashboardVisible, setDashboardVisible] = useState<boolean>(false);
  const [isPlaybackBlocked, setIsPlaybackBlocked] = useState<boolean>(false);

  const alertFeedRef = useRef<HTMLDivElement>(null);
  const criticalFlashingIdsRef = useRef<Set<string>>(new Set());
  const lastAlertTimeRef = useRef<Record<string, number>>({});
  const videoRef = useRef<HTMLVideoElement>(null);

  const handleVideoCompletion = () => {
    if (introTransitioning) return;
    setIntroTransitioning(true);
    setTimeout(() => {
      setIntroFinished(true);
      const isAuthStored = localStorage.getItem("caresync_auth") === "true";
      if (isAuthStored) {
        setIsAuthenticated(true);
        setLoginVisible(false);
        setDashboardVisible(true);
      } else {
        setIsAuthenticated(false);
        setLoginVisible(true);
        setDashboardVisible(false);
      }
      setIntroTransitioning(false);
    }, 500); // smooth 500ms transition as requested
  };

  useEffect(() => {
    if (!videoRef.current) return;
    const video = videoRef.current;

    // High volume setting requested
    video.volume = 1.0;
    video.muted = false;

    const handleEnded = () => {
      handleVideoCompletion();
    };

    const handleError = () => {
      setTimeout(handleVideoCompletion, 500);
    };

    // Safe fallback timeout (e.g. 20s) in case video fails to play entirely
    const fallbackTimer = setTimeout(handleVideoCompletion, 20000);

    const handlePlaying = () => {
      clearTimeout(fallbackTimer);
    };

    video.addEventListener("ended", handleEnded);
    video.addEventListener("error", handleError);
    video.addEventListener("playing", handlePlaying);

    const attemptPlay = async () => {
      try {
        await video.play();
        setIsPlaybackBlocked(false);
      } catch {
        // Browsers block autoplay with sound until the user interacts. Play muted instead
        // and offer an "Enable sound" button.
        video.muted = true;
        setIsPlaybackBlocked(true);
        try {
          await video.play();
        } catch {
          /* even muted autoplay blocked: the Skip button and 20 s fallback still work */
        }
      }
    };

    attemptPlay();

    return () => {
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("error", handleError);
      video.removeEventListener("playing", handlePlaying);
      clearTimeout(fallbackTimer);
    };
  }, []);

  // Demo sign-out function
  const handleSignOut = () => {
    localStorage.removeItem("caresync_auth");
    setIsAuthenticated(false);
    setLoginVisible(true);
    setDashboardVisible(false);
  };

  const [authProgressStep, setAuthProgressStep] = useState<number>(0);

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (authLoading) return;

    setAuthLoading(true);
    setAuthSuccess(false);
    setAuthProgressStep(0);
    setAuthProgress("Contacting Secure CareSync Vault...");

    // Step-by-step hospital authentication protocol simulation (total 1.5 seconds)
    setTimeout(() => {
      setAuthProgressStep(1);
      setAuthProgress("Resolving Clinician Authority Key...");
    }, 300);

    setTimeout(() => {
      setAuthProgressStep(2);
      setAuthProgress("Initializing Secure Session handshake...");
    }, 600);

    setTimeout(() => {
      setAuthProgressStep(3);
      setAuthProgress("Syncing Active Telemetry ICU Datasets...");
    }, 900);

    setTimeout(() => {
      setAuthProgressStep(4);
      setAuthProgress("Access Granted. Deploying Command Engine ✓");
      setAuthSuccess(true);
    }, 1200);

    setTimeout(() => {
      if (loginForm.rememberMe) {
        localStorage.setItem("caresync_auth", "true");
      }
      setIsAuthenticated(true);
      setLoginVisible(false);
      setDashboardVisible(true);
      setAuthLoading(false);
      setAuthSuccess(false);
    }, 1500);
  };

  // === SYSTEM TIME CLOCK ===
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setSystemTime(now.toLocaleTimeString("en-US", { hour12: false }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // === REAL-TIME SCROLLING ALERT FEED AUTO-SCROLLER ===
  useEffect(() => {
    if (alertFeedRef.current) {
      alertFeedRef.current.scrollTop = 0; // Scroll to top since we sort newest first
    }
  }, [alerts]);

  // === ALERT FEED HELPERS ===
  const MAX_ALERTS = 100;
  const pushAlert = (alert: ClinicalAlert) => {
    setAlerts(prev => [alert, ...prev.filter(a => a.id !== alert.id)].slice(0, MAX_ALERTS));
  };

  const newAlertId = (prefix: string) =>
    `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const raiseEmergency = (reason: string) => {
    const now = new Date();
    const ptId = activeSelectedPatientIdRef.current || "PT-001";
    const pt = patientsRef.current.find(x => x.id === ptId);
    const nurse = assignedNursesRef.current[ptId];
    setEmergencyAlert({
      isFiring: true,
      reason,
      timestamp: now.toLocaleTimeString("en-US", { hour12: false }),
      assignedStaff: nurse || "Ward charge nurse (no nurse assigned to this bed)",
      caretakerContact: "On-call ICU physician — page sent"
    });
    pushAlert({
      id: newAlertId("EMG"),
      timestamp: now.toLocaleTimeString("en-US", { hour12: false }),
      timestampStr: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      patientId: ptId,
      patientName: pt?.name || ptId,
      ward: pt?.ward || "Unknown ward",
      vitalName: "EMERGENCY",
      value: reason,
      severity: "critical",
      isArtifact: false
    });
  };

  // Maps the short vital keys used by alert triggers to the shared clinical vital keys.
  const ALERT_VITAL_KEYS: Record<string, VitalKey> = {
    spo2: "spo2",
    hr: "heartRate",
    bp_sys: "systolic",
    temp: "temperature",
    rr: "respiratoryRate"
  };
  const NORMAL_MID: Record<VitalKey, number> = { spo2: 97, heartRate: 80, systolic: 115, temperature: 36.8, respiratoryRate: 16 };

  // === AUXILIARY DYNAMIC ALERT DISPATCHER ===
  const triggerAlert = (patient: Patient, vitalKey: string, val: number, severity: "warning" | "critical", unit: string) => {
    const key = `${patient.id}-${vitalKey}-${severity}`;
    const nowMs = Date.now();

    // Throttle identical alerts (same patient, vital and severity) to avoid feed spam.
    if (lastAlertTimeRef.current[key] && nowMs - lastAlertTimeRef.current[key] < 12000) {
      return;
    }
    lastAlertTimeRef.current[key] = nowMs;

    // Run the AI False Alarm Filter on vital-sign alarms only (not on gesture / camera events).
    const clinicalKey = ALERT_VITAL_KEYS[vitalKey];
    const artifactAnalysis =
      clinicalKey && patient.history
        ? analyzeFalseAlarm(patient.vitals, patient.history, patient.isNoiseDetected, patient.noiseReason, patient.artifactPreset)
        : undefined;

    const isArtifactAlert = Boolean(artifactAnalysis?.isArtifact);
    if (isArtifactAlert) {
      // Only one artifact notice per patient every 2 minutes.
      const artifactKey = `${patient.id}-artifact`;
      if (lastAlertTimeRef.current[artifactKey] && nowMs - lastAlertTimeRef.current[artifactKey] < 120000) return;
      lastAlertTimeRef.current[artifactKey] = nowMs;
    } else {
      criticalFlashingIdsRef.current.add(patient.id);
      setTimeout(() => {
        criticalFlashingIdsRef.current.delete(patient.id);
      }, 2500);
    }

    const direction: ClinicalAlert["direction"] = clinicalKey ? (val < NORMAL_MID[clinicalKey] ? "fell" : "rose") : undefined;
    const displayValue = vitalKey === "temp" ? val.toFixed(1) : String(Math.round(val * 10) / 10);
    const now = new Date();

    pushAlert({
      id: newAlertId("ALT"),
      timestamp: now.toLocaleTimeString("en-US", { hour12: false }),
      timestampStr: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      patientId: patient.id,
      patientName: patient.name,
      ward: patient.ward,
      vitalName: isArtifactAlert ? `ARTIFACT [${(artifactAnalysis?.rootCause || "").toUpperCase()}]` : vitalKey.toUpperCase(),
      value: isArtifactAlert ? "Likely sensor artifact detected. Please verify equipment." : `${displayValue} ${unit}`,
      severity: isArtifactAlert ? "warning" : severity,
      direction: isArtifactAlert ? undefined : direction,
      isArtifact: isArtifactAlert,
      artifactAnalysis: isArtifactAlert ? artifactAnalysis : undefined
    });
  };

  // === PATIENT VITALS SIMULATION ENGINE ===
  // Vitals follow a mean-reverting random walk around each patient's baseline, so the ward
  // stays clinically plausible indefinitely. Acute episodes temporarily move a patient's
  // set-point towards shock values and then recover. Values are rounded like real monitors.
  const SIM_TICK_MS = 3000;
  const EPISODE_TARGET = (base: Vitals): Vitals => ({
    spo2: 86,
    heartRate: 128,
    systolic: 78,
    diastolic: 48,
    temperature: Math.min(39.2, base.temperature + 1.0),
    respiratoryRate: 28
  });

  useEffect(() => {
    if (!dashboardVisible) return;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const jitter = (amp: number) => (Math.random() * 2 - 1) * amp;
    const ewsScore = (v: Vitals) =>
      (Object.keys(VITAL_CLASSIFIERS) as VitalKey[]).reduce((acc, k) => {
        const st = VITAL_CLASSIFIERS[k](v[k]);
        return acc + (st === "critical" ? 3 : st === "warning" ? 1 : 0);
      }, 0);

    const interval = setInterval(() => {
      const now = Date.now();
      setPatients(prevPatients =>
        prevPatients.map(pt => {
          const baseline = pt.baseline || pt.vitals;
          let episode = pt.episode || null;
          if (episode && now >= episode.recoverAt) episode = null; // recovery phase begins
          const target = episode ? episode.target : baseline;
          const pull = episode ? 0.3 : 0.12; // faster onset during an acute episode
          const noisy = pt.isNoiseDetected ? 2 : 1;

          const step = (cur: number, tgt: number, amp: number) => cur + (tgt - cur) * pull + jitter(amp * noisy);
          const nextSpO2 = Math.round(clamp(step(pt.vitals.spo2, target.spo2, 0.8), 70, 100));
          const nextHR = Math.round(clamp(step(pt.vitals.heartRate, target.heartRate, 2.5), 35, 180));
          const nextSystolic = Math.round(clamp(step(pt.vitals.systolic, target.systolic, 3), 60, 220));
          const nextDiastolic = Math.round(clamp(step(pt.vitals.diastolic, target.diastolic, 2), 35, 130));
          const nextTemp = Number(clamp(step(pt.vitals.temperature, target.temperature, 0.05), 34.5, 41.5).toFixed(1));
          const nextRR = Math.round(clamp(step(pt.vitals.respiratoryRate, target.respiratoryRate, 0.8), 6, 45));

          const updateHistory = (list: number[], val: number) => [...list.slice(1), val];
          const nextHistory = {
            spo2: updateHistory(pt.history.spo2, nextSpO2),
            heartRate: updateHistory(pt.history.heartRate, nextHR),
            systolic: updateHistory(pt.history.systolic, nextSystolic),
            temperature: updateHistory(pt.history.temperature, nextTemp),
            respiratoryRate: updateHistory(pt.history.respiratoryRate, nextRR)
          };

          const nextVitals: Vitals = {
            spo2: nextSpO2,
            heartRate: nextHR,
            systolic: nextSystolic,
            diastolic: Math.min(nextDiastolic, nextSystolic - 15),
            temperature: nextTemp,
            respiratoryRate: nextRR
          };

          // Trend from the change in early-warning score over the last ~18 seconds.
          const scoreAt = (i: number) =>
            ewsScore({
              spo2: nextHistory.spo2[i],
              heartRate: nextHistory.heartRate[i],
              systolic: nextHistory.systolic[i],
              diastolic: 0,
              temperature: nextHistory.temperature[i],
              respiratoryRate: nextHistory.respiratoryRate[i]
            });
          const n = nextHistory.spo2.length;
          const recent = (scoreAt(n - 1) + scoreAt(n - 2) + scoreAt(n - 3)) / 3;
          const earlier = (scoreAt(n - 6) + scoreAt(n - 7) + scoreAt(n - 8)) / 3;
          const delta = recent - earlier;
          const trend: Patient["trend"] = episode
            ? "deteriorating"
            : delta >= 1.5
              ? "deteriorating"
              : delta <= -1.5
                ? "improving"
                : pt.trend === "deteriorating" && delta > -0.5
                  ? "deteriorating"
                  : pt.trend === "improving" && delta < 0.5
                    ? "improving"
                    : "stable";

          const fAlarm = analyzeFalseAlarm(nextVitals, nextHistory, pt.isNoiseDetected, pt.noiseReason, pt.artifactPreset);

          const risk = overallRisk(nextVitals);
          const timeToCrash =
            risk === "Critical"
              ? Math.max(4, Math.min(28, Math.round((nextSpO2 - 70) * 1.3)))
              : risk === "High" && trend === "deteriorating"
                ? Math.max(30, Math.min(120, 45 + (nextSpO2 - 85) * 3))
                : -1;

          return {
            ...pt,
            baseline,
            episode,
            vitals: nextVitals,
            history: nextHistory,
            trend,
            timeToCrash,
            lastArtifactAnalysis: fAlarm
          };
        })
      );
    }, SIM_TICK_MS);

    return () => clearInterval(interval);
  }, [dashboardVisible]);

  // === PERIODIC ACUTE EPISODE GENERATOR (~every 45 s, at most 2 at a time) ===
  useEffect(() => {
    if (!dashboardVisible) return;
    const episodeInterval = setInterval(() => {
      setPatients(prevPatients => {
        const now = Date.now();
        const active = prevPatients.filter(p => p.episode && p.episode.recoverAt > now).length;
        if (active >= 2) return prevPatients;
        const candidates = prevPatients.filter(p => {
          const r = getPatientOverallRisk(p);
          return !p.episode && (r === "Low" || r === "Moderate");
        });
        if (candidates.length === 0) return prevPatients;
        const target = candidates[Math.floor(Math.random() * candidates.length)];
        const durationMs = 60000 + Math.floor(Math.random() * 45000);
        return prevPatients.map(p =>
          p.id !== target.id
            ? p
            : {
                ...p,
                baseline: p.baseline || p.vitals,
                episode: { startedAt: now, recoverAt: now + durationMs, target: EPISODE_TARGET(p.baseline || p.vitals) }
              }
        );
      });
    }, 45000);
    return () => clearInterval(episodeInterval);
  }, [dashboardVisible]);

  // === TRANSITION-BASED ALARMS ===
  // An alert fires when a vital moves into a worse band (normal -> warning -> critical).
  // The band only resets after the vital has been normal for 5 consecutive readings,
  // which prevents alarm flapping around a threshold.
  const alarmBandRef = useRef<Record<string, { level: VitalStatus; normalStreak: number }>>({});
  const prevRiskRef = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!dashboardVisible) return;
    const SEVERITY_RANK: Record<VitalStatus, number> = { normal: 0, warning: 1, critical: 2 };
    const ALERT_KEYS: { key: VitalKey; short: string; unit: string }[] = [
      { key: "spo2", short: "spo2", unit: "%" },
      { key: "heartRate", short: "hr", unit: "bpm" },
      { key: "systolic", short: "bp_sys", unit: "mmHg" },
      { key: "temperature", short: "temp", unit: "°C" },
      { key: "respiratoryRate", short: "rr", unit: "/min" }
    ];
    for (const pt of patients) {
      for (const { key, short, unit } of ALERT_KEYS) {
        const bandKey = `${pt.id}-${key}`;
        const status = VITAL_CLASSIFIERS[key](pt.vitals[key]);
        const band = alarmBandRef.current[bandKey] || { level: "normal" as VitalStatus, normalStreak: 0 };
        if (SEVERITY_RANK[status] > SEVERITY_RANK[band.level]) {
          triggerAlert(pt, short, pt.vitals[key], status === "critical" ? "critical" : "warning", unit);
          band.level = status;
          band.normalStreak = 0;
        } else if (status === "normal") {
          band.normalStreak += 1;
          if (band.normalStreak >= 5) band.level = "normal";
        } else {
          band.normalStreak = 0;
        }
        alarmBandRef.current[bandKey] = band;
      }

      // Automatically request a bedside assessment when a patient first becomes Critical.
      const risk = getPatientOverallRisk(pt);
      if (risk === "Critical" && prevRiskRef.current[pt.id] && prevRiskRef.current[pt.id] !== "Critical") {
        void runAssessment(pt.id);
      }
      prevRiskRef.current[pt.id] = risk;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, dashboardVisible]);

  // === BEDSIDE ASSESSMENT (AI on the server when configured, rules engine otherwise) ===
  const runAssessment = async (ptId: string) => {
    const target = patientsRef.current.find(p => p.id === ptId);
    if (!target) return;
    setLoadingAssessments(prev => ({ ...prev, [ptId]: true }));
    try {
      const result = await assessPatient(target);
      setPatients(prev =>
        prev.map(p =>
          p.id !== ptId
            ? p
            : {
                ...p,
                lastAIAssessment: {
                  risk: result.risk,
                  assessment: result.assessment,
                  interventions: result.interventions,
                  timestamp: new Date().toLocaleTimeString("en-US", { hour12: false }),
                  source: result.source
                }
              }
        )
      );
    } catch (e) {
      console.warn("[assessment] falling back to the in-browser rules engine", e);
      setPatients(prev => prev.map(p => (p.id !== ptId ? p : { ...p, lastAIAssessment: generateBackupAssessment(p) })));
    } finally {
      setLoadingAssessments(prev => ({ ...prev, [ptId]: false }));
    }
  };

  const handleAIAssess = (ptId: string) => {
    void runAssessment(ptId);
  };

  // === AI SHIFT SUMMARY TRIGGER ===
  const [shiftSummarySource, setShiftSummarySource] = useState<ResultSource | null>(null);
  const handleShiftSummary = async () => {
    setIsShiftSummaryOpen(true);
    setShiftSummary({ loading: true, content: null });
    setShiftSummarySource(null);
    const { content, source } = await generateShiftSummary(patientsRef.current);
    setShiftSummary({ loading: false, content });
    setShiftSummarySource(source);
  };

  // === AUXILIARY HANDLERS ===
  const handleAssignNurse = (patientId: string, nurse: string) => {
    setAssignedNurses(prev => ({ ...prev, [patientId]: nurse }));
    console.log(`[STAFFING] Assigned nurse ${nurse} to patient ${patientId}`);
  };

  const focusPatientCard = (patientId: string) => {
    const pt = patientsRef.current.find(p => p.id === patientId);
    if (pt && selectedWard !== "All" && pt.ward !== selectedWard) setSelectedWard("All");
    setSeverityFilter("All");
    setSelectedPatientId(patientId);
    setActiveTab("grid");
    setTimeout(() => {
      document.getElementById(`patient-card-${patientId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
  };

  const toggleDoctorFlag = (patientId: string) => {
    const pt = patientsRef.current.find(p => p.id === patientId);
    const alreadyFlagged = Boolean(flaggedForDoctors[patientId]);
    const now = new Date();
    setFlaggedForDoctors(prev => {
      const next = { ...prev };
      if (alreadyFlagged) delete next[patientId];
      else next[patientId] = now.toLocaleTimeString("en-US", { hour12: false, hour: "2-digit", minute: "2-digit" });
      return next;
    });
    if (!alreadyFlagged && pt) {
      pushAlert({
        id: newAlertId("MD"),
        timestamp: now.toLocaleTimeString("en-US", { hour12: false }),
        timestampStr: now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        patientId: pt.id,
        patientName: pt.name,
        ward: pt.ward,
        vitalName: "DOCTOR REVIEW REQUESTED",
        value: `by ${username || "clinician"}`,
        severity: "warning",
        isArtifact: false
      });
    }
  };


  // === INJECT CARESYNC SEEDED NODE TO ACTIVE BEDSIDE INTERFACE ===
  const handleCaresyncInject = (row: CareSyncRow, targetBedId: string, seed: number) => {
    setPatients(prev => {
      return prev.map(p => {
        if (p.id !== targetBedId) return p;

        let trend: "stable" | "improving" | "deteriorating" = "stable";
        if (row.Clinical_Condition_Profile.includes("Shock") || row.Clinical_Condition_Profile.includes("Respiratory") || row.Clinical_Condition_Profile.includes("Hypoxia")) {
          trend = "deteriorating";
        }

        const reason = `[CARESYNC EXP POOL ID ${row.Patient_ID}] Injected simulation trace under active ward monitor. Profile: ${row.Clinical_Condition_Profile}. Recorded Symptoms: ${row.Reported_Symptoms}. Base Seed: ${seed}.`;

        const fillHistory = (val: number, spread: number = 3, decimals: number = 0, max: number = Infinity) => {
          const factor = Math.pow(10, decimals);
          const arr: number[] = [];
          for (let k = 0; k < 20; k++) {
            arr.push(Math.min(max, Math.round((val + Math.sin(k) * spread) * factor) / factor));
          }
          return arr;
        };

        // Alerts for the injected values are raised by the transition-based alarm effect.
        const injectedVitals: Vitals = {
          spo2: Math.round(row.SpO2_Percentage),
          heartRate: Math.round(row.Heart_Rate_BPM),
          systolic: Math.round(row.Systolic_BP_mmHg),
          diastolic: Math.round(row.Systolic_BP_mmHg * 0.62),
          temperature: Number(row.Body_Temperature_C.toFixed(1)),
          respiratoryRate: Math.round(row.Respiratory_Rate_BPM)
        };

        return {
          ...p,
          name: `${p.name.split(" (Sim:")[0]} (Sim: ${row.Patient_ID})`,
          admissionReason: reason,
          vitals: injectedVitals,
          baseline: injectedVitals,
          episode: null,
          history: {
            spo2: fillHistory(row.SpO2_Percentage, 1, 0, 100),
            heartRate: fillHistory(row.Heart_Rate_BPM, 4),
            systolic: fillHistory(row.Systolic_BP_mmHg, 6),
            temperature: fillHistory(row.Body_Temperature_C, 0.2, 1),
            respiratoryRate: fillHistory(row.Respiratory_Rate_BPM, 2)
          },
          trend,
          isNoiseDetected: row.Sensor_Artifact_Flag === 1,
          noiseReason: row.Sensor_Artifact_Flag === 1 
            ? "Technical movement artifact: high shivering signals detected by CareSync locator." 
            : "Verifying clear signal locking parameters in loop.",
          disease: row.Clinical_Condition_Profile.split(" ")[0],
          fever: row.Body_Temperature_C >= 38.0 ? "Yes" : "No",
          cough: row.Clinical_Condition_Profile.includes("Respiratory") || row.Clinical_Condition_Profile.includes("Hypoxia") ? "Yes" : "No",
          fatigue: row.Clinical_Condition_Profile.includes("Shock") || row.Clinical_Condition_Profile.includes("Distress") ? "Yes" : "No",
          difficultyBreathing: row.SpO2_Percentage < 93 ? "Yes" : "No",
          lastAIAssessment: null // reset so the clinician re-triggers senior AI analysis block
        };
      });
    });
  };

  // === WARD & SYMPTOM PATIENT SELECTION FILTER ===
  const filteredPatients = patients.filter(p => {
    // 1. Ward filter
    if (selectedWard !== "All" && p.ward !== selectedWard) return false;
    
    // 2. Symptom Sandbox filters
    if (symptomFilters.fever !== "All" && p.fever !== symptomFilters.fever) return false;
    if (symptomFilters.cough !== "All" && p.cough !== symptomFilters.cough) return false;
    if (symptomFilters.fatigue !== "All" && p.fatigue !== symptomFilters.fatigue) return false;
    if (symptomFilters.difficultyBreathing !== "All" && p.difficultyBreathing !== symptomFilters.difficultyBreathing) return false;
    if (symptomFilters.gender !== "All" && p.gender !== symptomFilters.gender) return false;
    if (symptomFilters.cholesterolLevel !== "All" && p.cholesterolLevel !== symptomFilters.cholesterolLevel) return false;
    if (symptomFilters.outcome !== "All" && p.outcome !== symptomFilters.outcome) return false;
    
    // 3. Voice Severity filter
    if (severityFilter === "Critical") {
      const risk = getPatientOverallRisk(p);
      if (risk !== "Critical" && risk !== "High") return false;
    }
    
    return true;
  });

  // === WARD-SCOPED SIDEBAR DATA (ranking, alerts and statistics follow the ward filter) ===
  const wardPatients = selectedWard === "All" ? patients : patients.filter(p => p.ward === selectedWard);
  const wardPatientIds = new Set(wardPatients.map(p => p.id));
  const wardAlerts = selectedWard === "All" ? alerts : alerts.filter(a => wardPatientIds.has(a.patientId));

  // === PRIORITY ORDERING SORT FOR QUEUE ===
  const prioritySortedPatients = [...wardPatients].sort((a, b) => {
    const riskDiff = RISK_RANK[getPatientOverallRisk(b)] - RISK_RANK[getPatientOverallRisk(a)];
    if (riskDiff !== 0) return riskDiff;
    // Same band: deteriorating first, then bed order
    const trendRank = (p: Patient) => (p.trend === "deteriorating" ? 1 : 0);
    if (trendRank(b) !== trendRank(a)) return trendRank(b) - trendRank(a);
    return a.id.localeCompare(b.id);
  });

  // === STATS PANEL CALCULATOR ===
  const totalPatients = wardPatients.length;
  const criticalCount = wardPatients.filter(p => getPatientOverallRisk(p) === "Critical").length;
  const highCount = wardPatients.filter(p => getPatientOverallRisk(p) === "High").length;
  const moderateCount = wardPatients.filter(p => getPatientOverallRisk(p) === "Moderate").length;
  const stableCount = wardPatients.filter(p => getPatientOverallRisk(p) === "Low").length;

  const averageSpO2 = totalPatients ? Math.round(wardPatients.reduce((acc, p) => acc + p.vitals.spo2, 0) / totalPatients) : 0;
  const averageHR = totalPatients ? Math.round(wardPatients.reduce((acc, p) => acc + p.vitals.heartRate, 0) / totalPatients) : 0;

  const twinBedsData = filteredPatients.map((p, index) => {
    const severity = getPatientOverallRisk(p);
    
    // Compute dynamic risk score 1.0 to 10.0 based on severity
    let risk_score = 1.0;
    if (severity === "Critical") risk_score = 9.4;
    else if (severity === "High") risk_score = 7.8;
    else if (severity === "Moderate") risk_score = 4.5;
    
    // Guideline
    let clinical_guideline = p.admissionReason;
    if (p.lastAIAssessment) {
      clinical_guideline = p.lastAIAssessment.assessment;
    }

    return {
      bedId: `BED-${p.id.split("-")[1] || "0" + (index + 1)}`,
      patientName: p.name,
      timestamp: new Date().toLocaleTimeString("en-US", { hour12: false }),
      vitals: {
        spo2: p.vitals.spo2,
        heartRate: p.vitals.heartRate,
        respiratoryRate: p.vitals.respiratoryRate,
        temperature: p.vitals.temperature,
        systolic: p.vitals.systolic,
        diastolic: p.vitals.diastolic
      },
      telemetryState: {
        isNoiseDetected: p.isNoiseDetected || false,
        noiseReason: p.noiseReason || "Normal signal lock verified."
      },
      fusionMetrics: {
        risk_score,
        severity,
        compound_decay_applied: p.vitals.spo2 < 93 && p.vitals.respiratoryRate > 22,
        time_to_crash_mins: p.timeToCrash || -1,
        clinical_guideline
      }
    };
  });

  if (!introFinished) {
    return (
      <div
        id="video-startup-container"
        className="fixed inset-0 w-full h-full bg-black flex items-center justify-center overflow-hidden select-none z-[999999]"
        style={{
          transition: "opacity 500ms cubic-bezier(0.4, 0, 0.2, 1)",
          opacity: introTransitioning ? 0 : 1,
          pointerEvents: introTransitioning ? "none" : "auto"
        }}
      >
        <video
          ref={videoRef}
          id="intro-video"
          className="w-full h-full object-cover"
          playsInline
          autoPlay
          muted
          preload="auto"
          onEnded={handleVideoCompletion}
          onError={handleVideoCompletion}
          style={{ width: "100%", height: "100%", display: "block" }}
        >
          <source src="/CareSyncAI-1.mp4" type="video/mp4" />
        </video>

        {/* Floating Skip / Enter System Button to bypass or accelerate load */}
        <div className="absolute bottom-8 right-8 z-[20]">
          <button
            id="btn-skip-intro"
            onClick={(e) => {
              e.stopPropagation();
              handleVideoCompletion();
            }}
            className="flex items-center gap-2 px-4 py-2 border border-cyan-500/30 hover:border-cyan-400 bg-slate-950/70 hover:bg-slate-900 text-cyan-400 hover:text-cyan-300 font-mono text-xs uppercase tracking-wider rounded-lg transition-all duration-300 backdrop-blur-md cursor-pointer hover:shadow-[0_0_15px_rgba(6,182,212,0.2)]"
          >
            <span>Skip Video & Initialize</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {isPlaybackBlocked && (
          <div className="absolute bottom-8 left-8 z-[20]">
            <button
              type="button"
              onClick={async e => {
                e.stopPropagation();
                const video = videoRef.current;
                if (!video) return;
                video.muted = false;
                video.volume = 1.0;
                try {
                  await video.play();
                  setIsPlaybackBlocked(false);
                } catch {
                  video.muted = true;
                }
              }}
              className="flex items-center gap-2 px-4 py-2 border border-cyan-500/30 hover:border-cyan-400 bg-slate-950/70 hover:bg-slate-900 text-cyan-400 hover:text-cyan-300 font-mono text-xs uppercase tracking-wider rounded-lg transition-all duration-300 backdrop-blur-md cursor-pointer"
            >
              <Volume2 className="h-4 w-4" />
              <span>Enable sound</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div
        id="login-overlay"
        className="fixed inset-0 bg-[#060b17] flex items-center justify-center z-50 overflow-y-auto p-4 md:p-0 animate-fade-in"
      >
        {/* Animated medical command center grid environment */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0.95),rgba(15,23,42,0.98)),url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2230%22 viewBox=%220 0 30 30%22><rect width=%2230%22 height=%2230%22 fill=%22none%22 stroke=%22rgba(6,182,212,0.025)%22 stroke-width=%221%22/></svg>')] pointer-events-none" />
        
        <div className="absolute top-0 right-0 left-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent animate-pulse" />

        {/* Core Content Box with split panels */}
        <div className="w-full max-w-5xl h-none md:h-[620px] bg-slate-950/70 backdrop-blur-xl rounded-2xl border border-slate-800/80 shadow-[0_0_50px_rgba(6,182,212,0.1)] flex flex-col md:flex-row overflow-hidden relative z-10 w-full">
          
          {/* Left Side: Medical HUD Dashboard Preview */}
          <div className="hidden md:flex md:w-3/5 bg-slate-950/90 border-r border-slate-800 p-8 flex-col justify-between relative overflow-hidden">
            <div className="absolute top-0 bottom-0 left-0 right-0 bg-gradient-to-tr from-cyan-950/15 via-transparent to-transparent pointer-events-none" />
            
            {/* Scanline overlay */}
            <div className="absolute inset-x-0 h-[2px] bg-cyan-500/5 animate-scanline pointer-events-none" />

            {/* Upper Section Logo and tag */}
            <div className="flex items-center gap-2.5 relative z-10">
              <div className="p-2 bg-slate-900 border border-slate-800 rounded-lg flex items-center justify-center shadow-lg shadow-cyan-500/5">
                <Activity className="h-5 w-5 text-cyan-400 animate-pulse" />
              </div>
              <div>
                <h3 className="text-xs font-mono font-bold text-cyan-400 tracking-widest uppercase">CareSync Guardian AI</h3>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Active Clinical HUD • Sector 5</p>
              </div>
            </div>

            {/* Dynamic live ICU monitor display graphics */}
            <div className="my-auto py-6 flex flex-col gap-6 relative z-10 font-mono">
              <div className="bg-slate-900/40 p-5 rounded-lg border border-slate-800/80 backdrop-blur-sm shadow-inner flex flex-col gap-4">
                
                {/* ICU Monitor Title and Grid */}
                <div className="flex justify-between items-center text-[10px] text-slate-400 border-b border-slate-800/80 pb-2.5">
                  <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-cyan-400">
                    <Sliders className="h-3 w-3" /> CLINICAL DATA WAVEFORMS
                  </span>
                  <span className="text-[9px] font-semibold text-slate-500">SESSION ID: MCU_VIRTUAL_09</span>
                </div>

                {/* Waveform graphic mock EKG */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between items-center text-[9px] text-slate-500 font-semibold px-1">
                    <span>I (II) EKG CARDIAC ACTIVITY</span>
                    <span className="text-cyan-400 font-bold">{liveHr} BPM</span>
                  </div>
                  <div className="relative h-14 bg-slate-950 rounded border border-slate-900 overflow-hidden flex items-center">
                    <svg className="w-full h-full stroke-cyan-400 bg-slate-950/80" viewBox="0 0 300 60" preserveAspectRatio="none">
                      <path d="M 0 30 Q 15 30 25 30 T 40 30 T 50 10 T 58 50 T 66 30 T 80 30 T 100 30 Q 115 30 125 30 T 140 30 T 150 10 T 158 50 T 166 30 T 180 30 T 200 30 Q 215 30 225 30 T 240 30 T 250 10 T 258 50 T 266 30 T 280 30 T 300 30" fill="none" strokeWidth="1.5" strokeDasharray="600" strokeDashoffset="0">
                        <animate attributeName="stroke-dashoffset" values="600;0" dur="3.5s" repeatCount="indefinite" />
                      </path>
                    </svg>
                    {/* Grid overlay */}
                    <div className="absolute inset-0 bg-grid-indicator opacity-[0.03] pointer-events-none" />
                  </div>
                </div>

                {/* Waveform graphic mock Pleth (SPO2) */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between items-center text-[9px] text-slate-500 font-semibold px-1">
                    <span>II (SPO2) PULSE OXIMETRY WAVE</span>
                    <span className="text-emerald-400 font-bold">{liveSpo2}% SPO2</span>
                  </div>
                  <div className="relative h-14 bg-slate-950 rounded border border-slate-900 overflow-hidden flex items-center">
                    <svg className="w-full h-full stroke-emerald-400 bg-slate-950/80" viewBox="0 0 300 60" preserveAspectRatio="none">
                      <path d="M 0 30 C 15 15, 20 45, 30 30 C 45 15, 50 45, 60 30 C 75 15, 80 45, 90 30 C 105 15, 110 45, 120 30 C 135 15, 140 45, 150 30 C 165 15, 170 45, 180 30 C 195 15, 200 45, 210 30 C 225 15, 230 45, 240 30 C 255 15, 260 45, 270 30 C 285 15, 290 45, 300 30" fill="none" strokeWidth="1.5" strokeDasharray="600" strokeDashoffset="0">
                        <animate attributeName="stroke-dashoffset" values="600;0" dur="4.2s" repeatCount="indefinite" />
                      </path>
                    </svg>
                    {/* Grid overlay */}
                    <div className="absolute inset-0 bg-grid-indicator opacity-[0.03] pointer-events-none" />
                  </div>
                </div>

                {/* Quick Dynamic Vitals Digital Panel */}
                <div className="grid grid-cols-3 gap-3 pt-1 text-center font-mono">
                  <div className="p-2 border border-slate-800 rounded bg-slate-950/60 shadow-sm flex flex-col justify-center">
                    <span className="text-[8px] text-slate-500 uppercase tracking-widest font-semibold flex items-center justify-center gap-1">
                      <Heart className="h-2 w-2 text-rose-500 inline-block animate-pulse" /> HR (BPM)
                    </span>
                    <span className="text-md font-bold text-cyan-400 text-pulse-critical">{liveHr}</span>
                  </div>
                  <div className="p-2 border border-slate-800 rounded bg-slate-950/60 shadow-sm flex flex-col justify-center">
                    <span className="text-[8px] text-slate-500 uppercase tracking-widest font-semibold flex items-center justify-center gap-1">
                      <Droplet className="h-2 w-2 text-[#4DA3FF] inline-block" /> SPO2 (%)
                    </span>
                    <span className="text-md font-bold text-emerald-400">{liveSpo2}</span>
                  </div>
                  <div className="p-2 border border-slate-800 rounded bg-slate-950/60 shadow-sm flex flex-col justify-center">
                    <span className="text-[8px] text-slate-500 uppercase tracking-widest font-semibold flex items-center justify-center gap-1">
                      <Wind className="h-2 w-2 text-orange-400 inline-block" /> RESP (BR)
                    </span>
                    <span className="text-md font-bold text-amber-500">{liveResp}</span>
                  </div>
                </div>

              </div>
            </div>

            {/* Bottom hospital command-center events status logs ticker */}
            <div className="space-y-2 mt-auto relative z-10">
              <span className="text-[9px] uppercase tracking-widest font-bold text-slate-500 block mb-1">SECURE PROTOCOL TRANSMISSION FEED:</span>
              <div className="space-y-1.5 text-[9px] leading-relaxed font-mono">
                <div className="flex items-center gap-2 text-emerald-400/90">
                  <span className="text-slate-500">[07:50:23]</span>
                  <span>ICU-A SEC_C4 TELEMETRY INTERFACE ESTABLISHED ✓</span>
                </div>
                <div className="flex items-center gap-2 text-cyan-400/90">
                  <span className="text-slate-500">[07:50:24]</span>
                  <span>AI COMMAND ASSURED INFERENCE ENGINE ACTIVE (V2.4)</span>
                </div>
                <div className="flex items-center gap-2 text-emerald-400/90">
                  <span className="text-slate-500">[07:50:25]</span>
                  <span>LOCAL COHORT INJECTOR VERIFIED [15,000 BED Snapshots] ✓</span>
                </div>
              </div>
            </div>

          </div>

          {/* Right Side: Professional Glassmorphism Login Card */}
          <div className="w-full md:w-2/5 p-8 flex flex-col justify-center bg-slate-900/45 border-t md:border-t-0 border-slate-800/80">
            
            {/* Branding Header Area */}
            <div className="mb-7 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2.5 mb-2.5">
                <Activity className="h-7 w-7 text-cyan-400 animate-pulse text-pulse-critical" />
                <h1 className="text-xl font-bold font-sans tracking-[0.06em] text-white">
                  CARESYNC <span className="text-cyan-400 font-mono text-sm tracking-normal font-bold">AI</span>
                </h1>
              </div>
              <h4 className="text-xs font-semibold text-slate-300 font-sans tracking-tight mb-1">
                AI-Powered Critical Patient Monitoring & Response Intelligence
              </h4>
              <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                Senior Clinician Access Portal
              </p>
            </div>

            {/* Demo Mode Notice Badge */}
            <div className="mb-6 p-3 bg-cyan-950/30 border border-cyan-500/30 rounded-lg flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4.5 text-cyan-400 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-snug">
                <div className="font-bold text-cyan-300 uppercase tracking-wider font-mono">Demo Environment</div>
                <div className="text-slate-400 font-medium">Authentication Simulated. Any username, password and hospital code will grant immediate clinical ICU access.</div>
              </div>
            </div>

            {/* Login Form Inputs */}
            <form onSubmit={handleSignInSubmit} className="space-y-4">
              
              {/* Username Input */}
              <div>
                <label htmlFor="username-field" className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1.5 flex items-center gap-1.5">
                  <User className="h-3 w-3 text-cyan-400" /> Username / ID
                </label>
                <div className="relative">
                  <input
                    id="username-field"
                    type="text"
                    autoComplete="username"
                    required
                    placeholder="clinician@hospital-command.org"
                    className="w-full bg-slate-950/95 text-xs text-white placeholder-slate-600 rounded-lg border border-slate-800 px-3 py-2.5 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/25 focus:outline-none transition duration-150 shadow-inner"
                    value={loginForm.username}
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    disabled={authLoading}
                  />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label htmlFor="password-field" className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Lock className="h-3 w-3 text-cyan-400" /> Clinical Vault Password
                </label>
                <div className="relative">
                  <input
                    id="password-field"
                    type="password"
                    autoComplete="current-password"
                    required
                    placeholder="••••••••••••••"
                    className="w-full bg-slate-950/95 text-xs text-white placeholder-slate-600 rounded-lg border border-slate-800 px-3 py-2.5 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/25 focus:outline-none transition duration-150 shadow-inner"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    disabled={authLoading}
                  />
                </div>
              </div>

              {/* Hospital Command Code Input */}
              <div>
                <label htmlFor="hospital-code-field" className="block text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Building className="h-3 w-3 text-cyan-400" /> Hospital Command Code
                </label>
                <div className="relative">
                  <input
                    id="hospital-code-field"
                    type="text"
                    required
                    placeholder="ICU-REGION-SOUTH-9"
                    className="w-full bg-slate-950/95 text-xs text-white placeholder-slate-600 rounded-lg border border-slate-800 px-3 py-2.5 focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/25 focus:outline-none transition duration-150 shadow-inner"
                    value={loginForm.hospitalCode}
                    onChange={(e) => setLoginForm({ ...loginForm, hospitalCode: e.target.value })}
                    disabled={authLoading}
                  />
                </div>
              </div>

              {/* Remember device checkbox */}
              <div className="flex items-center justify-between pt-1">
                <label htmlFor="rememberMe" className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    id="rememberMe"
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-slate-800 bg-slate-950 text-cyan-500 focus:ring-cyan-500/30 cursor-pointer"
                    checked={loginForm.rememberMe}
                    onChange={(e) => setLoginForm({ ...loginForm, rememberMe: e.target.checked })}
                    disabled={authLoading}
                  />
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Remember Clinician Workstation</span>
                </label>
              </div>

              {/* Submit button / loading telemetry indicators */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-cyan-600 hover:bg-cyan-500 active:bg-cyan-700 text-white rounded-lg p-3 text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition duration-150 cursor-pointer shadow focus:outline-none focus:ring-4 focus:ring-cyan-500/45 border border-cyan-500/40"
                >
                  {authLoading ? (
                    <>
                      <RotateCw className="h-3.5 w-3.5 animate-spin text-white" />
                      <span>Verifying credentials...</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5 text-white" />
                      <span>Sign In (Access ICU HUD)</span>
                    </>
                  )}
                </button>
              </div>

              {/* Detailed auth progress console outputs */}
              {authLoading && (
                <div className="mt-4 p-2.5 bg-slate-950 rounded border border-slate-900 font-mono text-[9px] text-cyan-400 space-y-1 shadow-inner animate-pulse">
                  <div className="flex justify-between font-bold border-b border-slate-900 pb-1">
                    <span>CMD SERVICE DIALER: COMMENCING</span>
                    <span>{Math.round((authProgressStep / 4) * 100)}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-ping shrink-0" />
                    <span className="truncate">{authProgress}</span>
                  </div>
                </div>
              )}

            </form>

          </div>

        </div>
      </div>
    );
  }

  return (
    <div
      id="dashboard"
          className="min-h-screen bg-med-bg text-med-text-prim font-sans antialiased flex flex-col select-none overflow-x-hidden animate-fade-in"
        >
        
        {/* 1. TOP HEADER BAR */}
      <header className="border-b border-[#0F2D52]/10 bg-med-primary px-6 py-4 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-40 shadow-md text-white">
        
        {/* logo & counter */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-white/10 rounded-lg border border-white/20 flex items-center justify-center relative justify-self-center">
            <Activity className="h-6 w-6 text-white text-pulse-critical" />
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-med-error opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-med-error"></span>
            </span>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              CARESYNC <span className="text-xs bg-white/20 text-[#4DA3FF] px-2 py-0.5 rounded border border-white/10 tracking-widest font-mono font-bold">INTELLIGENCE</span>
            </h1>
            <p className="text-xs text-white/70 font-medium uppercase tracking-wider">ICU-Ward Response System</p>
          </div>
        </div>

        {/* Collaborative Presences and Role Selector Button */}
        <div className="flex flex-wrap items-center gap-3 bg-white/5 px-3 py-1.5 rounded-xl border border-white/10 max-w-lg">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-block w-2.5 h-2.5 rounded-full animate-pulse shrink-0" style={{ backgroundColor: userColor }} />
            <span className="text-[9px] font-bold text-white/50 uppercase font-mono tracking-wider">Clinician:</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="bg-transparent border-b border-white/10 select-text hover:border-[#4DA3FF]/50 text-[11px] font-bold text-[#4DA3FF] focus:outline-none focus:border-[#4DA3FF] w-24 tracking-wide font-mono uppercase"
              placeholder="Your Name"
              title="Click to rename yourself as a clinician"
            />
          </div>
          
          <div className="h-4 w-[1px] bg-white/20 shrink-0" />
          
          <div className="flex items-center gap-1.5 overflow-x-auto select-none pointer-events-none text-[10px] font-mono text-cyan-300">
            <span className="text-white/60 font-bold uppercase text-[9px] shrink-0">
              ACTIVE TEAM ({Object.keys(presenceList).filter(id => id !== clientId).length + 1}):
            </span>
            <span className="flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-[#4DA3FF]/20 text-[#4DA3FF] font-extrabold flex items-center gap-1 text-[8px] animate-pulse">
                YOU ({username})
              </span>
            </span>
            {Object.values(presenceList)
              .filter((p: any) => p.userId !== clientId)
              .map((u: any) => (
                <span
                  key={u.userId}
                  className="px-1.5 py-0.5 rounded border flex items-center gap-1 text-[8.5px] font-semibold"
                  style={{ color: u.color, backgroundColor: `${u.color}15`, borderColor: `${u.color}30` }}
                >
                  ● {u.username} {u.selectedPatientId ? `(Viewing ${u.selectedPatientId})` : ""}
                </span>
            ))}
          </div>
          <span
            className={`text-[8px] font-mono uppercase px-1.5 py-0.5 rounded border shrink-0 ${
              collabStatus === "live"
                ? "text-emerald-300 border-emerald-400/30 bg-emerald-500/10"
                : collabStatus === "local"
                  ? "text-cyan-200 border-cyan-300/30 bg-cyan-500/10"
                  : "text-amber-200 border-amber-300/30 bg-amber-500/10"
            }`}
            title={
              collabStatus === "local"
                ? "No collaboration hub is configured, so presence and shared annotations sync between tabs of this browser only."
                : collabStatus === "live"
                  ? "Connected to the collaboration hub."
                  : "Trying to reach the collaboration hub."
            }
          >
            {collabStatus === "live" ? "Sync: live" : collabStatus === "local" ? "Sync: this browser" : "Sync: reconnecting"}
          </span>
        </div>

        {/* Live clock and alert tracking */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="bg-[#1E4D8C] px-3.5 py-1.5 rounded-lg border border-[#4DA3FF]/20 flex items-center gap-2 shadow-inner">
            <Clock className="h-4 w-4 text-[#4DA3FF]" />
            <span className="text-sm font-mono tracking-wider font-semibold text-white">{systemTime || "00:00:00"}</span>
            <span className="text-[10px] text-white/70 uppercase tracking-widest font-bold">LST</span>
          </div>

          <div className="bg-med-error/20 border border-med-error/40 px-3.5 py-1.5 rounded-lg flex items-center gap-2 shadow-sm animate-pulse">
            <Bell className="h-4 w-4 text-white" />
            <span className="text-sm font-bold text-white font-mono">{activeAlertCount}</span>
            <span className="text-[10px] text-white/95 font-bold uppercase tracking-widest">Active Alerts</span>
          </div>

          <button
            onClick={handleShiftSummary}
            className="btn-breathe-glow bg-[#1E4D8C] hover:bg-[#153a70] text-white px-4 py-1.5 rounded-lg font-semibold text-sm shadow-lg shadow-[#1E4D8C]/20 cursor-pointer flex items-center gap-2 border border-[#4DA3FF]/30 transition duration-150 transform hover:-translate-y-0.5"
            id="ai-summary-btn"
          >
            <Brain className="h-4 w-4 text-[#4DA3FF]" />
            AI Shift Handover
          </button>

          <button
            onClick={handleSignOut}
            className="bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-200 px-3.5 py-1.5 rounded-lg font-semibold text-sm cursor-pointer flex items-center gap-1.5 transition duration-150 transform hover:-translate-y-0.5 shadow-md"
            id="clinical-sign-out"
          >
            <LogOut className="h-4 w-4 text-rose-400" />
            Sign Out
          </button>
        </div>
      </header>

      {/* Ward filter tabs toolbar with Layout Cockpit */}
      <div className="bg-med-secondary border-b border-[#0F2D52] px-6 py-2.5 flex flex-wrap items-center justify-between shadow-inner gap-4 text-white">
        <div className="flex items-center gap-6 flex-wrap">
          {/* Ward Filters */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-white/80 font-bold uppercase tracking-wider flex items-center gap-1.5 mr-2">
              <Sliders className="h-3 w-3 text-[#4DA3FF]" /> Ward Filters:
            </span>
            <div className="flex gap-1.5 bg-[#0F2D52] p-1 rounded-lg border border-white/10">
              {["All", "ICU-A", "ICU-B", "CCU", "General"].map((ward) => (
                <button
                  key={ward}
                  onClick={() => setSelectedWard(ward)}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer ${
                    selectedWard === ward 
                      ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40" 
                      : "text-white/80 hover:text-white hover:bg-[#1E4D8C]"
                  }`}
                >
                  {ward}
                </button>
              ))}
            </div>
          </div>

          {/* Integration Layout Mode Switcher */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-white/80 font-bold uppercase tracking-wider flex items-center gap-1.5 mr-2">
              <Activity className="h-3 w-3 text-[#4DA3FF]" /> Workspace Mode:
            </span>
            <div className="flex gap-1 bg-[#0F2D52] p-1 rounded-lg border border-white/10">
              <button
                onClick={() => setActiveTab("grid")}
                className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer ${
                  activeTab === "grid" 
                    ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40" 
                    : "text-white/80 hover:text-white hover:bg-[#1E4D8C]"
                }`}
              >
                Monitor Grid
              </button>
              <button
                onClick={() => setActiveTab("twin")}
                className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer ${
                  activeTab === "twin" 
                    ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40" 
                    : "text-white/80 hover:text-white hover:bg-[#1E4D8C]"
                }`}
              >
                2D Digital Twin
              </button>
              <button
                onClick={() => setActiveTab("diseaseSandbox")}
                className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer ${
                  activeTab === "diseaseSandbox" 
                    ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40" 
                    : "text-white/80 hover:text-white hover:bg-[#1E4D8C]"
                }`}
              >
                Epidemiologic Sandbox
              </button>
              <button
                onClick={() => setActiveTab("cams")}
                className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer ${
                  activeTab === "cams" 
                    ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40" 
                    : "text-white/80 hover:text-white hover:bg-[#1E4D8C]"
                }`}
                id="tab-bedside-cams"
              >
                Bedside Cams
              </button>
              <button
                onClick={() => setActiveTab("ppg")}
                className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer ${
                  activeTab === "ppg" 
                    ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40" 
                    : "text-white/80 hover:text-white hover:bg-[#1E4D8C]"
                }`}
                id="tab-ppg-scanner"
              >
                PPG Vital Scanner
              </button>
              <button
                onClick={() => setActiveTab("triage")}
                className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer ${
                  activeTab === "triage" 
                    ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40" 
                    : "text-white/80 hover:text-white hover:bg-[#1E4D8C]"
                }`}
                id="tab-symptom-triage"
              >
                Symptom Triage
              </button>
              <button
                onClick={() => setActiveTab("aiCommandCenter")}
                className={`px-3 py-1 rounded-md text-xs font-bold transition duration-150 cursor-pointer flex items-center gap-1.5 animate-pulse ${
                  activeTab === "aiCommandCenter" 
                    ? "bg-[#4DA3FF] text-[#0F2D52] shadow shadow-[#4DA3FF]/40 animate-none" 
                    : "text-amber-400 hover:text-white hover:bg-[#3D141A] border border-amber-500/30"
                }`}
                id="tab-ai-command-center"
              >
                <Sparkles className="h-3 w-3" />
                AI Command Center
              </button>
            </div>
          </div>
        </div>

        <div className="text-[11px] text-white/70 font-mono flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-med-success animate-ping"></span>
          STREAMING CLINICAL DATA ENGINE — 3.0s FREQ
        </div>
      </div>

      {/* 2. MAIN HUB CONTENT DIVISION */}
      <main className="flex-1 flex flex-col xl:flex-row gap-6 p-6 overflow-y-auto bg-med-bg">
        
        {/* Patient Cards view grid (main canvas area) */}
        <div className="flex-1 flex flex-col gap-5 min-w-0">
        <Suspense fallback={<TabFallback />}>
          {activeTab === "grid" && (
            <>
              {severityFilter === "Critical" && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-center justify-between gap-4 animate-fade-in mb-2 shadow-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-2.5 w-2.5 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#EF4444]"></span>
                    </span>
                    <p className="text-xs font-bold text-red-900 uppercase tracking-wider">
                      Voice Filter Active: Isolating Critical & High-Risk Ward Patients ({filteredPatients.length})
                    </p>
                  </div>
                  <button 
                    onClick={() => setSeverityFilter("All")}
                    className="bg-red-200 hover:bg-red-300 text-red-800 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-lg border border-red-300 transition cursor-pointer shadow-sm"
                  >
                    Clear Filter
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between border-b border-med-primary/10 pb-3">
            <h2 className="text-md uppercase font-bold text-med-primary tracking-wider flex items-center gap-2">
              <span className="w-1.5 h-4 bg-med-primary rounded-full inline-block"></span>
              Bedside Monitors ({filteredPatients.length} Active Patients)
            </h2>
            <div className="flex gap-4 text-xs text-med-text-sec">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-med-error"></span> Critical</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-med-warning"></span> Warning</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-med-success"></span> Normal</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-4 gap-4">
            {filteredPatients.map((p) => {
              const overallRisk = getPatientOverallRisk(p);
              const isFlashing = criticalFlashingIdsRef.current.has(p.id);
              const flaggedAt = flaggedForDoctors[p.id];
              const isFlagged = Boolean(flaggedAt);

              // Vital specific states
              const spo2Stat = getSpO2Status(p.vitals.spo2);
              const hrStat = getHeartRateStatus(p.vitals.heartRate);
              const bpStat = getSystolicStatus(p.vitals.systolic);
              const rrStat = getRespiratoryRateStatus(p.vitals.respiratoryRate);

              // Render risk badge colors
              const getRiskBadgeStyles = (risk: string) => {
                switch (risk) {
                  case "Critical":
                    return "bg-med-error/10 text-med-error border-med-error/20 animate-pulse font-bold";
                  case "High":
                    return "bg-med-warning/10 text-med-warning border-med-warning/20 font-bold";
                  case "Moderate":
                    return "bg-med-secondary/10 text-med-secondary border-med-secondary/20 font-bold";
                  default:
                    return "bg-med-success/10 text-med-success border-med-success/20 font-bold";
                }
              };

              return (
                <div
                  key={p.id}
                  className={`relative flex flex-col bg-white rounded-2xl border p-4 shadow-[0_4px_20px_rgba(15,45,82,0.08)] hover:shadow-[0_6px_24px_rgba(15,45,82,0.12)] hover:-translate-y-0.5 transition-all duration-300 ${
                    overallRisk === "Critical" 
                      ? "border-med-error border-2 critical-card-glow bg-white" 
                      : isFlashing
                        ? "border-med-warning ring-2 ring-med-warning/40"
                        : "border-med-primary/10 hover:border-med-primary/25"
                  } ${selectedPatientId === p.id ? "outline outline-2 outline-offset-2 outline-[#4DA3FF]" : ""}`}
                  id={`patient-card-${p.id}`}
                >
                  {/* Card head */}
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1 min-w-0 pr-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-mono tracking-widest font-bold text-med-primary p-1 bg-[#EEF4FB] rounded border border-med-primary/10 uppercase">
                          {p.id}
                        </span>
                        <span className="text-[10px] font-semibold text-med-text-sec uppercase bg-med-bg-sec px-2 py-0.5 rounded border border-med-primary/10">
                          {p.ward}
                        </span>
                      </div>
                      <h3 className="text-md font-bold tracking-tight text-med-text-prim truncate mt-1">
                        {p.name}
                      </h3>
                      <p className="text-xs text-med-text-sec font-medium">
                        Age: {p.age} • {p.gender === "Female" ? "F" : p.gender === "Male" ? "M" : "—"}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span className={`px-2 py-0.5 rounded text-[10px] uppercase border tracking-wider flex items-center gap-1 ${getRiskBadgeStyles(overallRisk)}`}>
                        {overallRisk} Risk
                      </span>
                      <span className="text-xs font-semibold flex items-center gap-1" title={`Vitals direction: ${p.trend}`}>
                        {p.trend === "improving" && <span className="text-med-success flex items-center gap-0.5">↑ Improving <TrendingUp className="h-3 w-3" /></span>}
                        {p.trend === "stable" && <span className="text-med-text-sec flex items-center gap-0.5">→ Stable <Minus className="h-3 w-3" /></span>}
                        {p.trend === "deteriorating" && <span className="text-med-error flex items-center gap-0.5 text-pulse-critical">↓ Deteriorating <TrendingDown className="h-3 w-3" /></span>}
                      </span>
                    </div>
                  </div>

                  {/* Diagnosis */}
                  <div className="bg-[#EEF4FB] rounded-lg p-2 border border-med-primary/10 mb-4 text-xs select-text">
                    <span className="text-[10px] text-med-primary font-bold block uppercase tracking-wide">Diagnosis ADM:</span>
                    <p className="text-med-text-sec line-clamp-2 leading-relaxed font-sans">{p.admissionReason}</p>
                  </div>

                  {/* Vital Metrics Grid */}
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    
                    {/* SpO2 */}
                    <div className={`rounded-xl p-2.5 border transition-all duration-300 ${spo2Stat.bg} ${spo2Stat.border} flex flex-col justify-between h-[82px]`}>
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold text-med-text-sec">
                        <span className="flex items-center gap-1"><Wind className="h-3 w-3 text-cyan-500" /> SpO₂</span>
                        <span className={spo2Stat.color}>{spo2Stat.textIcon}</span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className={`text-2xl font-mono font-bold leading-none ${spo2Stat.color}`}>
                          {p.vitals.spo2}
                        </span>
                        <span className="text-[10px] text-med-text-sec font-semibold">%</span>
                      </div>
                      <div className="w-full h-4 mt-1">
                        <Sparkline history={p.history.spo2} minVal={80} maxVal={100} status={spo2Stat.status} />
                      </div>
                    </div>

                    {/* Heart Rate */}
                    <div className={`rounded-xl p-2.5 border transition-all duration-300 ${hrStat.bg} ${hrStat.border} flex flex-col justify-between h-[82px]`}>
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold text-med-text-sec">
                        <span className="flex items-center gap-1"><Heart className="h-3 w-3 text-med-error" /> Cardiac</span>
                        <span className={hrStat.color}>{hrStat.textIcon}</span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className={`text-2xl font-mono font-bold leading-none ${hrStat.color}`}>
                          {p.vitals.heartRate}
                        </span>
                        <span className="text-[10px] text-med-text-sec font-semibold">bpm</span>
                      </div>
                      <div className="w-full h-4 mt-1">
                        <Sparkline history={p.history.heartRate} minVal={40} maxVal={160} status={hrStat.status} />
                      </div>
                    </div>

                    {/* Blood Pressure (systolic/diastolic) */}
                    <div className={`rounded-xl p-2.5 border transition-all duration-300 ${bpStat.bg} ${bpStat.border} flex flex-col justify-between h-[82px]`}>
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold text-med-text-sec">
                        <span className="flex items-center gap-1"><Activity className="h-3 w-3 text-med-secondary" /> NIBP</span>
                        <span className={bpStat.color}>{bpStat.textIcon}</span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className={`text-xl font-mono font-bold leading-none ${bpStat.color}`}>
                          {p.vitals.systolic}/{p.vitals.diastolic}
                        </span>
                        <span className="text-[10px] text-med-text-sec font-semibold">mmHg</span>
                      </div>
                      <div className="w-full h-4 mt-1">
                        <Sparkline history={p.history.systolic} minVal={70} maxVal={200} status={bpStat.status} />
                      </div>
                    </div>

                    {/* Respiration */}
                    <div className={`rounded-xl p-2.5 border transition-all duration-300 ${rrStat.bg} ${rrStat.border} flex flex-col justify-between h-[82px]`}>
                      <div className="flex items-center justify-between text-[10px] uppercase font-bold text-med-text-sec">
                        <span className="flex items-center gap-1 font-sans"><Sliders className="h-3 w-3 text-med-text-mute" /> Resp</span>
                        <span className={rrStat.color}>{rrStat.textIcon}</span>
                      </div>
                      <div className="flex items-baseline justify-between mt-1">
                        <span className={`text-2xl font-mono font-bold leading-none ${rrStat.color}`}>
                          {p.vitals.respiratoryRate}
                        </span>
                        <span className="text-[10px] text-med-text-sec font-semibold">rpm</span>
                      </div>
                      <div className="w-full h-4 mt-1">
                        <Sparkline history={p.history.respiratoryRate} minVal={5} maxVal={40} status={rrStat.status} />
                      </div>
                    </div>

                  </div>

                  {/* Temp and Diuretics (additional strip metrics) */}
                  <div className="flex justify-between items-center text-xs border border-med-primary/10 rounded-lg p-2 bg-[#EEF4FB] mb-3.5">
                    <span className="text-med-text-sec font-bold uppercase tracking-wide flex items-center gap-1">
                      <Thermometer className="h-3 w-3 text-med-warning" /> TEMP:
                    </span>
                    <span className={`font-mono font-bold ${getTemperatureStatus(p.vitals.temperature).color}`}>
                      {p.vitals.temperature} °C
                    </span>
                  </div>

                  {/* Interactive Staffing Controls */}
                  <div className="grid grid-cols-2 gap-2 mb-4 border-t border-med-primary/10 pt-3.5">
                    <div>
                      <span className="text-[10px] text-med-text-sec uppercase font-bold tracking-wide block mb-1">Assigned Nurse:</span>
                      <select
                        value={assignedNurses[p.id] || ""}
                        onChange={(e) => handleAssignNurse(p.id, e.target.value)}
                        className="w-full bg-white border border-med-primary/15 text-med-text-prim rounded p-1 text-[11px] font-medium focus:ring-1 focus:ring-med-primary focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {WARD_NURSES.map(nurse => (
                          <option key={nurse} value={nurse}>{nurse}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <span className="text-[10px] text-med-text-sec uppercase font-bold tracking-wide block mb-1">MD Notification:</span>
                      <button
                        onClick={() => toggleDoctorFlag(p.id)}
                        aria-pressed={isFlagged}
                        title={isFlagged ? "Doctor review requested — click to cancel the request" : "Flag this patient for urgent doctor review"}
                        className={`w-full py-1 text-[10px] font-bold rounded border uppercase flex items-center justify-center gap-1 transition-all duration-150 cursor-pointer ${
                          isFlagged 
                            ? "bg-med-error/20 text-med-error border-med-error/55 hover:bg-med-error/30" 
                            : "bg-white text-med-secondary border-med-primary/25 hover:bg-med-bg-sec hover:text-med-primary"
                        }`}
                      >
                        <Stethoscope className="h-3 w-3" />
                        {isFlagged ? `Review req. ${flaggedAt}` : "Request MD review"}
                      </button>
                    </div>
                  </div>

                  {/* Interactive Trigger Row: AI Triage, Bedside Cam & PPG Scanner */}
                  <div className="grid grid-cols-3 gap-1.5 mt-1">
                    <button
                      onClick={() => handleAIAssess(p.id)}
                      disabled={loadingAssessments[p.id]}
                      className="bg-white border border-med-primary/20 hover:bg-med-bg-sec text-[10px] text-med-primary font-bold py-1.5 rounded-lg cursor-pointer flex items-center justify-center gap-0.5 transition-all duration-150 relative overflow-hidden h-[34px]"
                    >
                      {loadingAssessments[p.id] ? (
                        <>
                          <span className="inline-block h-3 w-3 animate-spin rounded-full border border-t-transparent border-med-primary" />
                        </>
                      ) : (
                        <>
                          <Brain className="h-3.5 w-3.5 text-med-secondary" />
                          <span>Triage</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => {
                        setSelectedPatientId(p.id);
                        setActiveTab("cams");
                      }}
                      className="bg-med-bg-sec hover:bg-med-card border border-med-primary/15 text-[10px] text-[#0F2D52] font-semibold py-1.5 rounded-lg cursor-pointer flex items-center justify-center gap-1 transition-all duration-150 h-[34px]"
                      id={`bedside-cam-btn-${p.id}`}
                    >
                      <Camera className="h-3.5 w-3.5 text-[#1E4D8C]" />
                      <span>Cam</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedPatientId(p.id);
                        setActiveTab("ppg");
                      }}
                      className="bg-red-50 hover:bg-red-100 border border-red-200 text-[10px] text-red-700 font-bold py-1.5 rounded-lg cursor-pointer flex items-center justify-center gap-0.5 transition-all duration-150 h-[34px]"
                      id={`ppg-scan-btn-${p.id}`}
                      title="Run IoMT PPG Optical Vital Pulse Wave Scanner"
                    >
                      <Fingerprint className="h-3.5 w-3.5 text-red-500" />
                      <span>PPG</span>
                    </button>
                  </div>

                  {/* Predictive AI Engine Card Trigger */}
                  <button
                    onClick={() => {
                      setExpandedPredictiveId(prev => ({
                        ...prev,
                        [p.id]: !prev[p.id]
                      }));
                    }}
                    className={`mt-2 w-full py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-between transition-all duration-200 cursor-pointer ${
                      expandedPredictiveId[p.id]
                        ? "bg-[#040813] text-emerald-400 border-[#0F2D52] shadow-inner"
                        : "bg-gradient-to-r from-slate-50 to-slate-100 hover:from-white hover:to-white text-med-primary border-med-primary/10 hover:border-med-primary/30 shadow-sm"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-sans uppercase tracking-wider text-[10px]">
                      <Sparkles className={`h-3 w-3 ${expandedPredictiveId[p.id] ? "text-emerald-400 animate-pulse" : "text-med-secondary"}`} />
                      Predictive Early Warning Engine
                    </span>
                    <span className="flex items-center gap-1">
                      {expandedPredictiveId[p.id] ? (
                        <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                          Active Monitoring
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block"></span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-med-text-mute font-mono font-medium">Predict Risk →</span>
                      )}
                    </span>
                  </button>

                  {/* Multimodal Intelligence Card Trigger */}
                  <button
                    onClick={() => {
                      setExpandedMultimodalId(prev => ({
                        ...prev,
                        [p.id]: !prev[p.id]
                      }));
                    }}
                    className={`mt-2 w-full py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-between transition-all duration-200 cursor-pointer ${
                      expandedMultimodalId[p.id]
                        ? "bg-[#030613] text-cyan-400 border-cyan-500/40 shadow-inner"
                        : "bg-gradient-to-r from-slate-50 to-slate-100 hover:from-white hover:to-white text-med-primary border-med-primary/10 hover:border-med-primary/30 shadow-sm"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-sans uppercase tracking-wider text-[10px]">
                      <Zap className={`h-3 w-3 ${expandedMultimodalId[p.id] ? "text-cyan-400 animate-pulse" : "text-med-secondary"}`} />
                      Multimodal Intelligence Engine
                    </span>
                    <span className="flex items-center gap-1">
                      {expandedMultimodalId[p.id] ? (
                        <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                          Active Fusion
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping inline-block"></span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-med-text-mute font-mono font-medium">Analyze Sensors →</span>
                      )}
                    </span>
                  </button>

                  {/* Patient Gesture Recognition Studio Trigger */}
                  <button
                    onClick={() => {
                      setExpandedGestureId(prev => ({
                        ...prev,
                        [p.id]: !prev[p.id]
                      }));
                    }}
                    className={`mt-2 w-full py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-between transition-all duration-200 cursor-pointer ${
                      expandedGestureId[p.id]
                        ? "bg-[#020D12] text-teal-400 border-teal-500/45 shadow-inner"
                        : "bg-gradient-to-r from-slate-50 to-slate-100 hover:from-white hover:to-white text-med-primary border-med-primary/10 hover:border-med-primary/30 shadow-sm"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-sans uppercase tracking-wider text-[10px]">
                      <Video className={`h-3 w-3 ${expandedGestureId[p.id] ? "text-teal-400 animate-pulse" : "text-med-secondary"}`} />
                      Patient Gesture Recognition Studio
                    </span>
                    <span className="flex items-center gap-1">
                      {expandedGestureId[p.id] ? (
                        <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                          Active Tracking
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-ping inline-block"></span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-med-text-mute font-mono font-medium">Interpret Sign →</span>
                      )}
                    </span>
                  </button>

                  {/* AI False Alarm Filter & Diagnostics Trigger */}
                  <button
                    onClick={() => {
                      setExpandedFalseAlarmFilterId(prev => ({
                        ...prev,
                        [p.id]: !prev[p.id]
                      }));
                    }}
                    className={`mt-2 w-full py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-between transition-all duration-200 cursor-pointer ${
                      expandedFalseAlarmFilterId[p.id]
                        ? "bg-[#0A1118] text-amber-400 border-amber-500/20 shadow-inner"
                        : "bg-gradient-to-r from-slate-50 to-slate-100 hover:from-white hover:to-white text-med-primary border-med-primary/10 hover:border-med-primary/30 shadow-sm"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-sans uppercase tracking-wider text-[10px]">
                      <Cpu className={`h-3 w-3 ${expandedFalseAlarmFilterId[p.id] ? "text-amber-400 animate-pulse" : "text-med-secondary"}`} />
                      AI False Alarm Filter
                    </span>
                    <span className="flex items-center gap-1">
                      {expandedFalseAlarmFilterId[p.id] ? (
                        <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                          Filter Active
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping inline-block"></span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-med-text-mute font-mono font-medium">Verify Signal →</span>
                      )}
                    </span>
                  </button>

                  {/* AI Nurse Copilot Trigger */}
                  <button
                    onClick={() => {
                      setExpandedNurseCopilotId(prev => ({
                        ...prev,
                        [p.id]: !prev[p.id]
                      }));
                    }}
                    className={`mt-2 w-full py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-between transition-all duration-200 cursor-pointer ${
                      expandedNurseCopilotId[p.id]
                        ? "bg-[#0C0B14] text-violet-400 border-violet-500/30 shadow-inner"
                        : "bg-gradient-to-r from-slate-50 to-slate-100 hover:from-white hover:to-white text-med-primary border-med-primary/10 hover:border-med-primary/30 shadow-sm"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-sans uppercase tracking-wider text-[10px]">
                      <ClipboardList className={`h-3 w-3 ${expandedNurseCopilotId[p.id] ? "text-violet-400 animate-pulse" : "text-med-secondary"}`} />
                      AI Nurse Copilot
                    </span>
                    <span className="flex items-center gap-1">
                      {expandedNurseCopilotId[p.id] ? (
                        <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                          Copilot Active
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-ping inline-block"></span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-med-text-mute font-mono font-medium">View Support Tasks →</span>
                      )}
                    </span>
                  </button>

                  {/* Predictive Early Warning Engine Module Render */}
                  {expandedPredictiveId[p.id] && (() => {
                    const analysis = analyzePatientTrends(p.vitals, p.history, p.admissionReason);
                    const isCritical = analysis.severity === "Critical";
                    const isHigh = analysis.severity === "High";
                    const isMedium = analysis.severity === "Medium";
                    
                    const borderHex = isCritical 
                      ? "border-red-600 bg-[#3B0712]/40" 
                      : isHigh 
                        ? "border-amber-600 bg-[#351C05]/40" 
                        : isMedium 
                          ? "border-yellow-600/50 bg-[#2E2805]/20" 
                          : "border-emerald-700/40 bg-[#0C1A14]/30";

                    const badgeColor = isCritical 
                      ? "bg-red-500/25 text-red-400 border-red-500/40 animate-pulse font-extrabold" 
                      : isHigh 
                        ? "bg-amber-500/25 text-amber-400 border-amber-500/40 font-extrabold" 
                        : isMedium 
                          ? "bg-yellow-500/20 text-yellow-300 border-yellow-500/30 font-extrabold" 
                          : "bg-emerald-500/20 text-emerald-400 border-emerald-500/30 font-extrabold";

                    return (
                      <div className={`mt-3 rounded-2xl border p-4 text-slate-100 flex flex-col gap-3.5 select-text bg-[#030712] transition-all duration-300 ${borderHex} shadow-2xl`}>
                        
                        {/* Header Area */}
                        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                          <span className="font-bold text-slate-200 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                            <Sparkles className="h-4 w-4 text-emerald-400 animate-pulse" />
                            PREDICTIVE AI CORE
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                            CONFIDENCE: <b className="text-emerald-400">{analysis.confidence}%</b>
                          </span>
                        </div>

                        {/* Risk Metrics Breakdown Summary */}
                        <div className="flex items-center justify-between bg-white/[0.03] p-3 rounded-xl border border-white/5">
                          <div className="flex flex-col">
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Early Warning Index</span>
                            <div className="flex items-baseline gap-1 mt-0.5">
                              <span className={`text-4xl font-mono font-extrabold ${
                                isCritical ? "text-red-400" : isHigh ? "text-amber-400" : isMedium ? "text-yellow-300" : "text-emerald-400"
                              }`}>
                                {analysis.overallRiskScore}
                              </span>
                              <span className="text-slate-500 text-[10px] font-mono">/100</span>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] uppercase border tracking-wider ${badgeColor}`}>
                              {analysis.severity} SEVERITY
                            </span>
                            <span className="text-[10px] text-slate-400 font-medium flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-slate-300" />
                              ETI: <span className="font-mono text-slate-200 font-semibold">{analysis.estimatedInterventionTime}</span>
                            </span>
                          </div>
                        </div>

                        {/* Interactive Trend Vectors */}
                        <div className="bg-white/[0.02] rounded-xl border border-white/5 p-2.5">
                          <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-2">Trend Vectors (Rate of Change)</span>
                          <div className="grid grid-cols-5 gap-1 text-center">
                            
                            {/* SpO2 Trend */}
                            <div className="bg-white/[0.02] rounded p-1.5 border border-white/5 flex flex-col items-center justify-center">
                              <span className="text-[9px] text-slate-400 font-bold block">SpO₂</span>
                              <span className="mt-1 flex items-center justify-center">
                                {analysis.trends.spo2Dir === "up" && <TrendingUp className="h-4 w-4 text-emerald-400" />}
                                {analysis.trends.spo2Dir === "down" && <TrendingDown className="h-4 w-4 text-red-400 animate-bounce" />}
                                {analysis.trends.spo2Dir === "stable" && <Minus className="h-4 w-4 text-slate-500" />}
                              </span>
                            </div>

                            {/* HR Trend */}
                            <div className="bg-white/[0.02] rounded p-1.5 border border-white/5 flex flex-col items-center justify-center">
                              <span className="text-[9px] text-slate-400 font-bold block">HR</span>
                              <span className="mt-1 flex items-center justify-center">
                                {analysis.trends.heartRateDir === "up" && <TrendingUp className="h-4 w-4 text-red-400" />}
                                {analysis.trends.heartRateDir === "down" && <TrendingDown className="h-4 w-4 text-emerald-400" />}
                                {analysis.trends.heartRateDir === "stable" && <Minus className="h-4 w-4 text-slate-500" />}
                              </span>
                            </div>

                            {/* Respiratory Rate Trend */}
                            <div className="bg-white/[0.02] rounded p-1.5 border border-white/5 flex flex-col items-center justify-center">
                              <span className="text-[9px] text-slate-400 font-bold block">Resp</span>
                              <span className="mt-1 flex items-center justify-center">
                                {analysis.trends.respiratoryRateDir === "up" && <TrendingUp className="h-4 w-4 text-rose-400" />}
                                {analysis.trends.respiratoryRateDir === "down" && <TrendingDown className="h-4 w-4 text-cyan-400" />}
                                {analysis.trends.respiratoryRateDir === "stable" && <Minus className="h-4 w-4 text-slate-500" />}
                              </span>
                            </div>

                            {/* Systolic BP Trend */}
                            <div className="bg-white/[0.02] rounded p-1.5 border border-white/5 flex flex-col items-center justify-center">
                              <span className="text-[9px] text-slate-400 font-bold block">NIBP</span>
                              <span className="mt-1 flex items-center justify-center">
                                {analysis.trends.systolicBPDir === "up" && <TrendingUp className="h-4 w-4 text-emerald-400" />}
                                {analysis.trends.systolicBPDir === "down" && <TrendingDown className="h-4 w-4 text-red-400" />}
                                {analysis.trends.systolicBPDir === "stable" && <Minus className="h-4 w-4 text-slate-500" />}
                              </span>
                            </div>

                            {/* Temp Trend */}
                            <div className="bg-white/[0.02] rounded p-1.5 border border-white/5 flex flex-col items-center justify-center">
                              <span className="text-[9px] text-slate-400 font-bold block">Temp</span>
                              <span className="mt-1 flex items-center justify-center">
                                {analysis.trends.temperatureDir === "up" && <TrendingUp className="h-4 w-4 text-red-400" />}
                                {analysis.trends.temperatureDir === "down" && <TrendingDown className="h-4 w-4 text-emerald-400" />}
                                {analysis.trends.temperatureDir === "stable" && <Minus className="h-4 w-4 text-slate-500" />}
                              </span>
                            </div>

                          </div>
                        </div>

                        {/* Subsystem Probability Bars */}
                        <div className="flex flex-col gap-2 bg-white/[0.01] rounded-xl border border-white/5 p-3">
                          <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1 font-sans">Subsystem Risk Predictions</span>
                          
                          {/* Clinical Deterioration */}
                          <div className="flex flex-col gap-1">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-300 font-semibold uppercase font-mono tracking-wide">Physiological Drift (deterioration)</span>
                              <span className="text-slate-200 font-mono font-bold">{analysis.predictions.clinicalDeterioration}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-[#4DA3FF] to-indigo-500 transition-all duration-500" 
                                style={{ width: `${analysis.predictions.clinicalDeterioration}%` }}
                              />
                            </div>
                          </div>

                          {/* Respiratory Failure */}
                          <div className="flex flex-col gap-1 mt-1">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-300 font-semibold uppercase font-mono tracking-wide">Resp Airway Collapse (ARDS)</span>
                              <span className="text-slate-200 font-mono font-bold">{analysis.predictions.respiratoryFailure}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-cyan-400 to-sky-500 transition-all duration-500" 
                                style={{ width: `${analysis.predictions.respiratoryFailure}%` }}
                              />
                            </div>
                          </div>

                          {/* Sepsis Risk */}
                          <div className="flex flex-col gap-1 mt-1">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-300 font-semibold uppercase font-mono tracking-wide">Infection & Sepsis Path (SIRS)</span>
                              <span className="text-slate-200 font-mono font-bold">{analysis.predictions.sepsisRisk}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500" 
                                style={{ width: `${analysis.predictions.sepsisRisk}%` }}
                              />
                            </div>
                          </div>

                          {/* Cardiac Instability */}
                          <div className="flex flex-col gap-1 mt-1">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-300 font-semibold uppercase font-mono tracking-wide">Cardiac Shock / Instability (Index)</span>
                              <span className="text-slate-200 font-mono font-bold">{analysis.predictions.cardiacInstability}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-red-400 to-pink-500 transition-all duration-500" 
                                style={{ width: `${analysis.predictions.cardiacInstability}%` }}
                              />
                            </div>
                          </div>

                        </div>

                        {/* Clinical Findings & Recommendations */}
                        <div className="flex flex-col gap-2">
                          <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider font-sans">Predictive Indicators & Insights</div>
                          <ul className="text-[11px] text-slate-300 space-y-1 bg-white/[0.02] p-2.5 rounded-lg border border-white/5">
                            {analysis.clinicalFindings.map((finding, idx) => (
                              <li key={idx} className="flex items-start gap-1">
                                <span className="text-red-400 mt-0.5">•</span>
                                <span className="leading-relaxed">{finding}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="flex flex-col gap-2">
                          <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider font-sans">Proactive Clinical Interventions</div>
                          <ol className="text-[11px] text-slate-300 space-y-1.5 bg-emerald-950/20 p-3 rounded-lg border border-emerald-900/30">
                            {analysis.recommendations.map((rec, idx) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <CheckCircle className="h-3.5 w-3.5 text-emerald-400 mt-0.5 flex-shrink-0" />
                                <span className="leading-relaxed font-sans">{rec}</span>
                              </li>
                            ))}
                          </ol>
                        </div>

                        {/* Explainable AI Diagnostic Dashboard Module */}
                        <ExplainableAiCard 
                          explanations={analysis.explanations}
                          rawJson={analysis.rawExplanationJson}
                          patientName={p.name}
                        />

                      </div>
                    );
                  })()}

                  {/* Multimodal Intelligence Card Module Render */}
                  {expandedMultimodalId[p.id] && (
                    <MultimodalIntelligenceCard
                      patientId={p.id}
                      patientName={p.name}
                      patientVitals={p.vitals}
                    />
                  )}

                  {/* Patient Gesture Recognition Studio Module Render */}
                  {expandedGestureId[p.id] && (
                    <PatientGestureStudio
                      patientId={p.id}
                      patientName={p.name}
                      onDispatchSystemAlert={(patName, gestureName, confidence, recommendedAction, severity) => {
                        const patientObj = patients.find(pt => pt.id === p.id);
                        if (patientObj) {
                          triggerAlert(
                            patientObj,
                            `GESTURE [${gestureName.toUpperCase()}]`,
                            confidence,
                            severity === "RED" || severity === "critical" ? "critical" : "warning",
                            "% confidence"
                          );
                        }
                      }}
                    />
                  )}

                  {/* AI False Alarm Filter & Signal Diagnostics Module Render */}
                  {expandedFalseAlarmFilterId[p.id] && (
                    <FalseAlarmFilterCard
                      patientId={p.id}
                      patientName={p.name}
                      currentAnalysis={p.lastArtifactAnalysis || null}
                      activePreset={p.artifactPreset || "None"}
                      onSelectPreset={(newPreset) => {
                        setPatients(prev => prev.map(pt => {
                          if (pt.id !== p.id) return pt;
                          
                          // Dynamically simulate corresponding vital offsets when a preset artifact is selected!
                          let updatedVitals = { ...pt.vitals };
                          if (newPreset === "Cable disconnect") {
                            updatedVitals.spo2 = 0;
                            updatedVitals.heartRate = 0;
                          } else if (newPreset === "Probe displacement") {
                            updatedVitals.spo2 = 72;
                          } else if (newPreset === "Motion artifact") {
                            updatedVitals.heartRate = 145;
                            updatedVitals.spo2 = 91;
                          } else if (newPreset === "Sensor noise") {
                            updatedVitals.spo2 = 82;
                          } else if (newPreset === "Poor signal quality") {
                            updatedVitals.spo2 = 85;
                          } else if (newPreset === "Temporary patient movement") {
                            updatedVitals.heartRate = 108;
                          }

                          // Re-analyze on selection
                          const initialHistory = pt.history;
                          const fAlarmAnal = analyzeFalseAlarm(
                            updatedVitals,
                            initialHistory,
                            newPreset !== "None",
                            newPreset !== "None" ? `Injected simulation trace: ${newPreset}` : "Normal Signal Quality",
                            newPreset
                          );

                          return {
                            ...pt,
                            vitals: updatedVitals,
                            artifactPreset: newPreset,
                            lastArtifactAnalysis: fAlarmAnal,
                            isNoiseDetected: newPreset !== "None",
                            noiseReason: newPreset !== "None" ? `Simulated artifact: ${newPreset}` : "Normal Signal Quality"
                          };
                        }));
                      }}
                    />
                  )}

                  {/* AI Nurse Copilot Module Render */}
                  {expandedNurseCopilotId[p.id] && (() => {
                    const predictions = analyzePatientTrends(p.vitals, p.history, p.admissionReason);
                    const actions = generateNurseActions(p.vitals, predictions, p.lastArtifactAnalysis);
                    return (
                      <div className="flex flex-col gap-1 w-full">
                        <NurseCopilotCard
                          patientId={p.id}
                          patientName={p.name}
                          recommendation={actions}
                          completedTasks={copilotCompletedTasks[p.id] || {}}
                          onToggleTask={(taskId) => {
                            setCopilotCompletedTasks(prev => {
                              const pTasks = prev[p.id] || {};
                              return {
                                ...prev,
                                [p.id]: {
                                  ...pTasks,
                                  [taskId]: !pTasks[taskId]
                                }
                              };
                            });
                          }}
                        />
                        <CollaborativeNotesPanel
                          patientId={p.id}
                          currentUsername={username}
                          ws={wsRef.current}
                        />
                      </div>
                    );
                  })()}

                  {/* Expanded AI Panel */}
                  {p.lastAIAssessment && (
                    <div className="mt-3 bg-med-card border-l-2 border-med-primary rounded-r-lg p-3 text-xs flex flex-col gap-1.5 animate-fade-in select-text">
                      <div className="flex items-center justify-between border-b border-med-primary/10 pb-1.5">
                        <span className="font-bold text-med-primary flex items-center gap-1 uppercase tracking-wider text-[10px]">
                          <Brain className="h-3 w-3 text-med-secondary" /> Bedside assessment: {p.lastAIAssessment.risk}
                        </span>
                        <span className="text-[10px] text-med-text-mute font-mono font-bold">at {p.lastAIAssessment.timestamp}</span>
                      </div>
                      {p.lastAIAssessment.source && (
                        <span className="text-[9px] font-mono uppercase text-med-text-mute">
                          Source: {SOURCE_LABEL[p.lastAIAssessment.source]}
                        </span>
                      )}
                      <p className="text-med-text-sec font-sans leading-relaxed text-[11px] font-medium italic">
                        "{p.lastAIAssessment.assessment}"
                      </p>
                      
                      {/* Interventions */}
                      <div className="flex flex-col gap-1 mt-1 border-t border-med-primary/10 pt-1.5">
                        <span className="text-[10px] text-med-text-sec uppercase font-bold tracking-wider">Targeted Response Plan:</span>
                        <ol className="list-decimal list-inside text-xs space-y-1 text-med-text-sec font-sans mt-0.5">
                          {p.lastAIAssessment.interventions.map((task, step) => (
                            <li key={step} className="leading-relaxed">
                              <span className="ml-[1px]">{task}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
            </>
          )}

          {activeTab === "twin" && (
            <>
              <div className="flex items-center justify-between border-b border-med-primary/10 pb-3">
                <h2 className="text-md uppercase font-bold text-med-primary tracking-wider flex items-center gap-2">
                  <span className="w-1.5 h-4 bg-[#4DA3FF] rounded-full inline-block"></span>
                  IoMT 2D Topology Ward Locator Twin Map ({filteredPatients.length} Connected Beds)
                </h2>
                <div className="text-xs text-med-text-sec bg-white px-3 py-1 pb-1 rounded-lg border border-med-primary/10 flex items-center gap-3">
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-med-error inline-block animate-ping"></span> Live Bed Telemetry</span>
                  <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-[#EEF4FB] inline-block border border-med-primary/20"></span> Stable Unit</span>
                </div>
              </div>
              
              <div className="bg-white border select-none border-med-primary/10 p-5 rounded-2xl shadow-[0_4px_20px_rgba(15,45,82,0.06)]">
                <DigitalTwinWard bedsData={twinBedsData} />
              </div>
            </>
          )}

          {activeTab === "cams" && (
            <div className="flex flex-col gap-5 animate-fade-in">
              <div className="flex items-center justify-between border-b border-[#EEF4FB] pb-3">
                <div className="flex flex-col gap-1 text-left">
                  <h2 className="text-md uppercase font-bold text-med-primary tracking-wider flex items-center gap-2">
                    <span className="w-1.5 h-4 bg-red-500 rounded-full inline-block"></span>
                    Live Bedside Patient Telemetry Camera Feeds (Computer Vision)
                  </h2>
                </div>
                <div className="text-xs text-med-text-sec bg-[#EEF4FB]/50 px-3 py-1 rounded-lg border border-[#0F2D52]/10 flex items-center gap-2 font-mono">
                  <span>SURVEILLANCE ENG: RUNNING</span>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block animate-ping"></span>
                </div>
              </div>

              {/* Sub-tab selection bar to toggle camera options */}
              <div className="flex bg-[#EEF4FB]/30 p-1.5 rounded-2xl border border-slate-100 self-start mb-2 gap-2">
                <button
                  onClick={() => setCamsSubTab("guardian")}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition duration-155 flex items-center gap-2 cursor-pointer ${
                    camsSubTab === "guardian"
                      ? "bg-[#0F2D52] text-white shadow-md shadow-[#0F2D52]/15"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  <Activity className="h-4 w-4" />
                  Advanced Guardian AI HUD
                </button>
                <button
                  onClick={() => setCamsSubTab("surveillance")}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition duration-155 flex items-center gap-2 cursor-pointer ${
                    camsSubTab === "surveillance"
                      ? "bg-[#0F2D52] text-white shadow-md shadow-[#0F2D52]/15"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  <Video className="h-4 w-4 text-rose-500 animate-pulse" />
                  Direct ICU Surveillance Engine
                </button>
              </div>

              {camsSubTab === "guardian" ? (
                <BedsideCamera
                  patients={patients}
                  selectedPatientId={selectedPatientId}
                  onSelectPatient={(id) => setSelectedPatientId(id)}
                  onTriggerClinicalAlert={(pt: any, key, val, severity) =>
                    triggerAlert(pt, key, val, severity, key.toUpperCase().startsWith("GESTURE") ? "% confidence" : "/100 risk index")
                  }
                  ws={wsRef.current}
                  remoteDrawings={remoteDrawings}
                />
              ) : (
                <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col gap-4 animate-fade-in text-left">
                  <div className="flex flex-col gap-1 border-b border-slate-900 pb-4">
                    <h3 className="text-sm font-bold font-mono text-cyan-400 uppercase tracking-widest flex items-center gap-2 leading-none">
                      <Video className="h-4 w-4 text-rose-500" />
                      Direct ICU Surveillance Panel
                    </h3>
                    <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                      This low-latency engine bypasses simulated HUD metrics for full direct terminal-style frame streaming. Supports normal view, Night IR, or thermographic filters.
                    </p>
                  </div>
                  <ICUSurveillanceCamera ws={wsRef.current} remoteDrawings={remoteDrawings} />
                </div>
              )}
            </div>
          )}

          {activeTab === "ppg" && (
            <div className="flex flex-col gap-5 animate-fade-in">
              <div className="flex items-center justify-between border-b border-[#EEF4FB] pb-3">
                <h2 className="text-md uppercase font-bold text-med-primary tracking-wider flex items-center gap-2">
                  <span className="w-1.5 h-4 bg-red-700 rounded-full inline-block"></span>
                  Internet of Medical Things (IoMT) PPG Vital Scanner
                </h2>
                <div className="text-xs text-med-text-sec bg-[#EEF4FB]/50 px-3 py-1 rounded-lg border border-[#0F2D52]/10 flex items-center gap-2 font-mono">
                  <span>BIO-SENSOR PORT: CONNECTED</span>
                  <span className="h-2 w-2 rounded bg-red-500 inline-block animate-pulse"></span>
                </div>
              </div>

              <PpgSensorView
                patients={patients}
                initialPatientId={selectedPatientId}
                onUpdatePatientVitals={(patientId, updatedVitals) => {
                  setPatients(prev => prev.map(p => {
                    if (p.id === patientId) {
                      return {
                        ...p,
                        vitals: {
                          ...p.vitals,
                          ...updatedVitals
                        }
                      };
                    }
                    return p;
                  }));
                }}
              />
            </div>
          )}

          {activeTab === "aiCommandCenter" && (
            <div className="flex flex-col gap-5 animate-fade-in animate-duration-300">
              <CareSyncAiCommandCenter livePatients={patients} />
            </div>
          )}

          {activeTab === "triage" && (
            <div className="flex flex-col gap-5 animate-fade-in">
              <div className="flex items-center justify-between border-b border-[#EEF4FB] pb-3">
                <h2 className="text-md uppercase font-bold text-med-primary tracking-wider flex items-center gap-2">
                  <span className="w-1.5 h-4 bg-red-700 rounded-full inline-block"></span>
                  Interactive Patient Symptom Triage &amp; Prediction
                </h2>
                <div
                  className="text-xs text-med-text-sec bg-[#EEF4FB]/50 px-3 py-1 rounded-lg border border-[#0F2D52]/10 flex items-center gap-2 font-mono"
                  title={serverHealth?.reachable ? "Triage runs on the /api server route." : "The /api server is unreachable; triage runs in this browser."}
                >
                  <span>
                    TRIAGE API: {serverHealth === null ? "CHECKING…" : serverHealth.reachable ? "ONLINE" : "OFFLINE (IN-BROWSER ENGINE)"}
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full inline-block ${
                      serverHealth === null ? "bg-slate-400" : serverHealth.reachable ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  ></span>
                </div>
              </div>

              <SymptomTriage />
            </div>
          )}

          {activeTab === "diseaseSandbox" && (
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between border-b border-med-primary/10 pb-3">
                <h2 className="text-md uppercase font-bold text-med-primary tracking-wider flex items-center gap-2">
                  <span className="w-1.5 h-4 bg-med-warning rounded-full inline-block"></span>
                  Symptom Cohort & Disease Simulator Sandbox (Kaggle Dataset Profiler)
                </h2>
              </div>

              {/* Simulated Kaggle Filter Cockpit */}
              <div className="bg-white border border-[#EEF4FB] rounded-2xl p-5 shadow-sm">
                <div className="flex items-center gap-2 mb-3 border-b border-med-bg-sec pb-2">
                  <Activity className="h-4 w-4 text-med-accent animate-pulse" />
                  <h3 className="text-xs uppercase font-bold text-med-primary font-sans tracking-wide">
                    Clinical Feature Selector (Match Kaggle disease symptoms model profiles)
                  </h3>
                </div>
                
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 text-med-text-prim">
                  {/* Fever */}
                  <div>
                    <label className="text-[10px] text-[#475569] uppercase font-bold tracking-wider mb-1 block">Fever status</label>
                    <select
                      value={symptomFilters.fever}
                      onChange={(e) => setSymptomFilters({ ...symptomFilters, fever: e.target.value })}
                      className="w-full bg-[#F8FAFC] border border-med-primary/10 text-med-text-prim rounded p-1.5 text-xs font-semibold focus:outline-none"
                    >
                      <option value="All">All Vitals</option>
                      <option value="Yes">Yes (Feverish)</option>
                      <option value="No">No (Apyrexial)</option>
                    </select>
                  </div>

                  {/* Cough */}
                  <div>
                    <label className="text-[10px] text-[#475569] uppercase font-bold tracking-wider mb-1 block">Cough status</label>
                    <select
                      value={symptomFilters.cough}
                      onChange={(e) => setSymptomFilters({ ...symptomFilters, cough: e.target.value })}
                      className="w-full bg-[#F8FAFC] border border-med-primary/10 text-med-text-prim rounded p-1.5 text-xs font-semibold focus:outline-none"
                    >
                      <option value="All">All Patients</option>
                      <option value="Yes">Yes (Coughing)</option>
                      <option value="No">No (Clear Chest)</option>
                    </select>
                  </div>

                  {/* Fatigue */}
                  <div>
                    <label className="text-[10px] text-[#475569] uppercase font-bold tracking-wider mb-1 block">Fatigue status</label>
                    <select
                      value={symptomFilters.fatigue}
                      onChange={(e) => setSymptomFilters({ ...symptomFilters, fatigue: e.target.value })}
                      className="w-full bg-[#F8FAFC] border border-med-primary/10 text-med-text-prim rounded p-1.5 text-xs font-semibold focus:outline-none"
                    >
                      <option value="All">All Patients</option>
                      <option value="Yes">Yes (Profound Fatigue)</option>
                      <option value="No">No (Reactive)</option>
                    </select>
                  </div>

                  {/* Dyspnea */}
                  <div>
                    <label className="text-[10px] text-[#475569] uppercase font-bold tracking-wider mb-1 block">Dyspnea / Resp</label>
                    <select
                      value={symptomFilters.difficultyBreathing}
                      onChange={(e) => setSymptomFilters({ ...symptomFilters, difficultyBreathing: e.target.value })}
                      className="w-full bg-[#F8FAFC] border border-med-primary/10 text-med-text-prim rounded p-1.5 text-xs font-semibold focus:outline-none"
                    >
                      <option value="All">All Respiratory</option>
                      <option value="Yes">Yes (Severe Dyspnea)</option>
                      <option value="No">No (Eupnea)</option>
                    </select>
                  </div>

                  {/* Gender */}
                  <div>
                    <label className="text-[10px] text-[#475569] uppercase font-bold tracking-wider mb-1 block">Gender profile</label>
                    <select
                      value={symptomFilters.gender}
                      onChange={(e) => setSymptomFilters({ ...symptomFilters, gender: e.target.value })}
                      className="w-full bg-[#F8FAFC] border border-med-primary/10 text-med-text-prim rounded p-1.5 text-xs font-semibold focus:outline-none"
                    >
                      <option value="All">All Patients</option>
                      <option value="Male">Male Profile</option>
                      <option value="Female">Female Profile</option>
                    </select>
                  </div>

                  {/* Cholesterol */}
                  <div>
                    <label className="text-[10px] text-[#475569] uppercase font-bold tracking-wider mb-1 block">Cholesterol</label>
                    <select
                      value={symptomFilters.cholesterolLevel}
                      onChange={(e) => setSymptomFilters({ ...symptomFilters, cholesterolLevel: e.target.value })}
                      className="w-full bg-[#F8FAFC] border border-med-primary/10 text-med-text-prim rounded p-1.5 text-xs font-semibold focus:outline-none"
                    >
                      <option value="All">All Ranges</option>
                      <option value="Normal">Normal Range</option>
                      <option value="High">High Range</option>
                    </select>
                  </div>

                  {/* Outcome */}
                  <div>
                    <label className="text-[10px] text-[#475569] uppercase font-bold tracking-wider mb-1 block">Disease Outcome</label>
                    <select
                      value={symptomFilters.outcome}
                      onChange={(e) => setSymptomFilters({ ...symptomFilters, outcome: e.target.value })}
                      className="w-full bg-[#F8FAFC] border border-med-primary/10 text-med-text-prim rounded p-1.5 text-xs font-semibold focus:outline-none"
                    >
                      <option value="All">All Outcomes</option>
                      <option value="Positive">Positive Diagnostic</option>
                      <option value="Negative">Negative Diagnostic</option>
                    </select>
                  </div>
                </div>

                {/* Reset selection */}
                <div className="mt-3 flex gap-2 justify-end">
                  <button
                    onClick={() => setSymptomFilters({
                      fever: "All",
                      cough: "All",
                      fatigue: "All",
                      difficultyBreathing: "All",
                      gender: "All",
                      cholesterolLevel: "All",
                      outcome: "All"
                    })}
                    className="px-3 py-1.5 border border-med-primary/20 hover:bg-[#EEF4FB] text-med-primary text-xs font-bold rounded-lg cursor-pointer transition"
                  >
                    Clear Cohort Filters
                  </button>
                </div>
              </div>

              {/* Interactive Clinical Intervention Panel & Stress Testing Unit */}
              <div className="bg-[#FFFFFF] border border-[#EEF4FB] rounded-2xl p-5 shadow-sm text-med-text-prim">
                <div className="flex items-center gap-2 mb-3 border-b border-med-bg-sec pb-2">
                  <ShieldAlert className="h-4 w-4 text-med-error animate-pulse" />
                  <h3 className="text-xs uppercase font-bold text-med-primary font-sans tracking-wide">
                    IoMT Clinical Simulator Stress Test Rig (Interventions)
                  </h3>
                </div>
                <p className="text-xs text-[#475569] mb-4 leading-relaxed">
                  Test how the Multi-Modal Vital Fusion Engine, Noise Filter, and Time-to-Crash estimation algorithms respond immediately to simulated symptoms!
                </p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {patients.map((p) => (
                    <div key={p.id} className="bg-med-bg-sec border border-med-primary/5 rounded-xl p-3.5 flex flex-col justify-between shadow-xs">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold text-sm text-[#0F172A]">{p.name}</span>
                          <span className="text-[10px] bg-[#EEF4FB] text-[#0F2D52] px-2 py-0.5 rounded font-bold font-mono uppercase border border-[#0F2D52]/10">{p.disease}</span>
                        </div>
                        <p className="text-[11px] text-[#475569] leading-relaxed mb-3">
                          <span className="font-semibold text-med-primary">Vitals:</span> {p.vitals.spo2}% SpO₂ • {p.vitals.heartRate} bpm HR • {p.vitals.respiratoryRate}/min RR
                        </p>
                      </div>
                      
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setPatients(prev => prev.map(pt => pt.id === p.id ? { 
                              ...pt, 
                              isNoiseDetected: !pt.isNoiseDetected,
                              noiseReason: pt.isNoiseDetected ? "Normal Signal Quality" : "Artifact alert: Patient shivering detected in IoMT receiver."
                            } : pt));
                          }}
                          className={`flex-1 py-1 px-1.5 text-[9px] rounded font-mono cursor-pointer font-bold border transition duration-150 ${
                            p.isNoiseDetected 
                              ? "bg-med-warning/10 text-med-warning border-med-warning/30 hover:bg-med-warning/20" 
                              : "bg-white text-[#475569] border-[#EEF4FB] hover:bg-med-bg-sec"
                          }`}
                        >
                          {p.isNoiseDetected ? "Clean Artifact" : "Induce Noise"}
                        </button>
                        
                        <button
                          onClick={() => {
                            // Stress test: start a 90-second acute episode; alarms fire via the transition effect.
                            const now = Date.now();
                            setPatients(prev => prev.map(pt => {
                              if (pt.id !== p.id) return pt;
                              const crashTarget: Vitals = {
                                ...pt.vitals,
                                spo2: 81,
                                heartRate: 132,
                                systolic: 78,
                                diastolic: 46,
                                respiratoryRate: 28
                              };
                              return {
                                ...pt,
                                baseline: pt.baseline || pt.vitals,
                                vitals: crashTarget,
                                episode: { startedAt: now, recoverAt: now + 90000, target: crashTarget },
                                trend: "deteriorating"
                              };
                            }));
                          }}
                          className="flex-1 py-1 px-1.5 text-[9px] font-mono bg-med-error/15 text-med-error border border-med-error/30 hover:bg-med-error/25 rounded cursor-pointer font-bold transition duration-150"
                        >
                          Crit Crash
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Synthetic cohort browser: search, export and inject records into live beds */}
              <CohortExplorer
                beds={patients.map(p => ({ id: p.id, name: p.name, ward: p.ward }))}
                onInject={handleCaresyncInject}
              />

              {/* Sandbox Patient Live Analytics matching filtered roster */}
              <div className="bg-[#FFFFFF] border border-[#EEF4FB] rounded-2xl p-5 shadow-sm text-med-text-prim">
                <div className="flex items-center justify-between mb-3 border-b border-med-bg-sec pb-2 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-med-primary" />
                    <h3 className="text-xs uppercase font-bold text-med-primary font-sans tracking-wide">
                      Live Epidemiological Match Roster ({filteredPatients.length} patients)
                    </h3>
                  </div>
                  <div className="text-[10px] font-mono uppercase bg-[#EEF4FB] text-[#0F2D52] p-1.5 rounded border border-[#0F2D52]/10 font-bold">
                    Reference Key: Disease Symptoms Dataset Profiles
                  </div>
                </div>

                {filteredPatients.length === 0 ? (
                  <div className="p-10 text-center text-med-text-mute font-medium text-xs">
                    No connected patient nodes match selected filters. Please adjust selections.
                  </div>
                ) : (
                  <div className="overflow-x-auto text-xs text-med-text-prim select-text">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#EEF4FB] text-[10px] text-med-text-mute uppercase tracking-wider font-bold">
                          <th className="py-2.5 px-3">Patient name</th>
                          <th className="py-2.5 px-3">Primary Diagnosis</th>
                          <th className="py-2.5 px-3 font-mono">Fever Status</th>
                          <th className="py-2.5 px-3 font-mono">Difficulty Breathing</th>
                          <th className="py-2.5 px-3 font-mono">Cholesterol Level</th>
                          <th className="py-2.5 px-3 text-right">TTC Warning</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPatients.map((p) => (
                          <tr key={p.id} className="border-b border-med-bg-sec hover:bg-med-bg-sec/40 transition duration-100">
                            <td className="py-3 px-3 font-semibold text-med-primary">{p.name} <span className="text-[10px] text-med-text-sec ml-1">({p.gender}, {p.age}y)</span></td>
                            <td className="py-3 px-3"><span className="bg-[#EEF4FB] text-[#0F2D52] font-mono px-2 py-0.5 rounded text-[11px] font-bold uppercase border border-[#0F2D52]/10">{p.disease}</span></td>
                            <td className="py-3 px-3 font-medium">{p.fever === "Yes" ? "🔴 Elevated (Feverish)" : "🟢 Apyrexial"}</td>
                            <td className="py-3 px-3 font-medium">{p.difficultyBreathing === "Yes" ? "🔴 Present (Orthopnea)" : "🟢 Eupnea (Normal)"}</td>
                            <td className="py-3 px-3 font-mono font-medium">{p.cholesterolLevel || "Normal"}</td>
                            <td className="py-3 px-3 text-right font-bold font-mono text-med-error">
                              {p.timeToCrash && p.timeToCrash > 0 ? (
                                <span className="bg-med-error/10 text-med-error px-2 py-0.5 rounded inline-block animate-pulse text-[11px] border border-med-error/20">
                                  {p.timeToCrash} mins to Crash
                                </span>
                              ) : (
                                <span className="text-[#475569] text-[11px] font-medium uppercase font-sans tracking-wide">Stable Status</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </Suspense>
        </div>

        {/* 3. RIGHT SIDEBAR PANEL */}
        <aside className="w-full xl:w-[325px] shrink-0 flex flex-col gap-6 bg-med-primary p-5 rounded-2xl text-white shadow-lg border border-white/5">
          
          {/* Priority Queue Module */}
          <div className="bg-transparent flex flex-col gap-4">
            <h2 className="text-sm font-bold uppercase text-white tracking-wider border-b border-white/10 pb-2 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-med-accent" />
              Sector Risk Ranking
            </h2>
            <div className="flex flex-col gap-2">
              {prioritySortedPatients.map((pt, idx) => {
                const pRisk = getPatientOverallRisk(pt);
                const colorMap = {
                  "Critical": "bg-med-error/20 border-med-error/45 hover:bg-med-error/30 text-white",
                  "High": "bg-med-warning/20 border-med-warning/45 hover:bg-med-warning/30 text-white",
                  "Moderate": "bg-med-accent/20 border-med-accent/45 hover:bg-med-accent/30 text-white",
                  "Low": "bg-med-success/20 border-med-success/45 hover:bg-med-success/30 text-white"
                };
                return (
                  <button
                    type="button"
                    key={pt.id}
                    onClick={() => focusPatientCard(pt.id)}
                    title={`Show ${pt.name} on the monitor grid`}
                    className="w-full text-left flex items-center justify-between p-2.5 rounded-lg border text-xs gap-3 transition-all duration-150 cursor-pointer bg-[#1E4D8C]/50 border-white/10 hover:border-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4DA3FF]"
                  >
                    <div className="flex items-center gap-2 font-mono">
                      <span className="text-white/60 text-[10px]">#{idx + 1}</span>
                      <span className="font-bold text-white uppercase">{pt.id}</span>
                      <span className="text-white truncate font-sans max-w-[90px] font-semibold">{pt.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${colorMap[pRisk]}`}>
                        {pRisk}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrolling alarm feed of warning / critical status changes */}
          <div className="bg-transparent flex flex-col h-[280px]">
            <h2 className="text-sm font-bold uppercase text-white tracking-wider border-b border-white/10 pb-2 flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-med-accent" />
              Bedside Alerts Feed
              {wardAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const ids = new Set(wardAlerts.map(a => a.id));
                    if (wardAlerts.length > 1 && !window.confirm(`Resolve all ${wardAlerts.length} alerts${selectedWard !== "All" ? ` in ${selectedWard}` : ""}?`)) return;
                    wardAlerts.forEach(a => {
                      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                        wsRef.current.send(JSON.stringify({ type: "alert:resolve", payload: { alertId: alertMatchKey(a), resolvedBy: username } }));
                      }
                    });
                    setAlerts(prev => prev.filter(a => !ids.has(a.id)));
                  }}
                  className="ml-auto text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 transition cursor-pointer normal-case"
                  title="Resolve every alert currently shown"
                >
                  Resolve all ({wardAlerts.length})
                </button>
              )}
            </h2>
            
            <div 
              ref={alertFeedRef}
              className="flex-1 overflow-y-auto mt-3 flex flex-col gap-2 pr-1"
            >
              {wardAlerts.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-xs text-white/60 p-4 text-center">
                  <span className="text-lg" aria-hidden="true">🏥</span>
                  <p className="mt-1">No unresolved alerts{selectedWard !== "All" ? ` in ${selectedWard}` : ""}.</p>
                </div>
              ) : (
                wardAlerts.map((alt) => {
                  const isArtifact = alt.isArtifact;
                  const analysis = alt.artifactAnalysis;
                  return (
                    <div
                      key={alt.id}
                      className={`p-2.5 rounded-lg border text-[11px] leading-relaxed relative overflow-hidden transition-all duration-300 flex flex-col gap-1.5 animate-slide-in ${
                        isArtifact
                          ? "bg-[#18110D]/90 border-amber-500/40 border-l-4 border-l-amber-500 text-slate-100"
                          : alt.severity === "critical" 
                            ? "bg-[#1C0F12]/90 border-med-error/40 border-l-4 border-l-med-error flash-alert text-slate-100" 
                            : "bg-[#0A1727]/90 border-med-warning/40 border-l-4 border-l-med-warning text-slate-100"
                      }`}
                    >
                      <div className="flex justify-between items-center text-[9px] font-bold uppercase tracking-wider font-mono">
                        <span className={isArtifact ? "text-amber-400" : alt.severity === "critical" ? "text-med-error" : "text-med-warning"}>
                          {isArtifact ? "🔍 SIGNAL ARTIFACT FILTERED" : `${alt.severity.toUpperCase()} ALERT`}
                        </span>
                        <span className="text-white/60 font-mono font-bold">{alt.timestamp}</span>
                      </div>
                      
                      {isArtifact && analysis ? (
                        <div className="flex flex-col gap-1.5 font-sans pr-1">
                          <p className="text-amber-200 font-extrabold leading-normal">
                            &ldquo;Likely sensor artifact detected. Please verify equipment.&rdquo;
                          </p>
                          <div className="grid grid-cols-2 gap-1 text-[10px] text-white/80 py-1 bg-white/5 rounded px-2 border border-white/5 font-mono">
                            <div>
                              <span className="text-slate-400">Root Cause:</span> <span className="font-bold text-amber-300">{analysis.rootCause}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Confidence:</span> <span className="font-bold text-slate-100">{analysis.confidence}%</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Signal Integrity:</span> <span className="font-bold text-slate-100">{analysis.signalQualityScore}%</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Target Patient:</span> <span>{alt.patientName}</span>
                            </div>
                          </div>
                          <p className="text-slate-300 text-[10px] leading-relaxed">
                            <strong className="text-amber-400 font-medium">Correction Protocol:</strong> {analysis.suggestedCorrection}
                          </p>
                        </div>
                      ) : (
                        <p className="text-white/95 font-sans">
                          {ALERT_LABELS[alt.vitalName] ? (
                            <>
                              <strong className="font-semibold text-white">{alt.patientName} ({alt.patientId})</strong>:{" "}
                              {ALERT_LABELS[alt.vitalName]} {alt.direction === "fell" ? "fell to" : alt.direction === "rose" ? "rose to" : "is"}{" "}
                              <strong className="font-bold underline text-white">{alt.value}</strong> · {alt.ward}
                            </>
                          ) : (
                            <>
                              <strong className="font-semibold text-white">{alt.patientName} ({alt.patientId})</strong>:{" "}
                              {alt.vitalName.toLowerCase()} — <strong className="font-bold text-white">{alt.value}</strong> · {alt.ward}
                            </>
                          )}
                        </p>
                      )}

                      {/* Collaborative resolve button */}
                      <div className="flex justify-end border-t border-white/5 pt-1.5 mt-0.5">
                        <button
                          onClick={() => {
                            // Broadcast alert resolution
                            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                              wsRef.current.send(JSON.stringify({
                                type: "alert:resolve",
                                payload: {
                                  alertId: alertMatchKey(alt),
                                  resolvedBy: username
                                }
                              }));
                            }
                            // Optimistic local state clearing
                            setAlerts(prev => prev.filter(item => item.id !== alt.id));
                          }}
                          className="px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 border border-emerald-500/30 text-[9px] font-mono font-bold uppercase transition duration-155 flex items-center gap-1 cursor-pointer"
                        >
                          ✓ Resolve Alert
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Quick Stats Panel */}
          <div className="bg-transparent flex flex-col gap-3">
            <h2 className="text-sm font-bold uppercase text-white tracking-wider border-b border-white/10 pb-2 flex items-center gap-1.5">
              <Sliders className="h-4 w-4 text-med-accent" />
              Ward Statistics{selectedWard !== "All" ? ` — ${selectedWard}` : ""}
            </h2>
            <div className="grid grid-cols-2 gap-2 mt-1">
              <div className="bg-white p-2.5 rounded-xl border border-white/10 flex flex-col shadow-sm">
                <span className="text-[10px] text-med-text-sec uppercase font-bold tracking-wide">
                  Patients{selectedWard !== "All" ? ` (${selectedWard})` : ""}
                </span>
                <span className="text-xl font-mono font-bold text-med-primary mt-0.5">{totalPatients}</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-white/10 flex flex-col shadow-sm">
                <span className="text-[10px] text-med-error uppercase font-bold tracking-wide">Critical Triage</span>
                <span className="text-xl font-mono font-bold text-med-error mt-0.5 text-pulse-critical">{criticalCount}</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-white/10 flex flex-col shadow-sm">
                <span className="text-[10px] text-med-warning uppercase font-bold tracking-wide font-sans">High Severity</span>
                <span className="text-xl font-mono font-bold text-[#F59E0B] mt-0.5">{highCount}</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-white/10 flex flex-col shadow-sm">
                <span className="text-[10px] text-med-secondary uppercase font-bold tracking-wide font-sans">Moderate</span>
                <span className="text-xl font-mono font-bold text-med-secondary mt-0.5">{moderateCount}</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-white/10 flex flex-col shadow-sm">
                <span className="text-[10px] text-med-success uppercase font-bold tracking-wide font-sans">Low Risk</span>
                <span className="text-xl font-mono font-bold text-med-success mt-0.5">{stableCount}</span>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 flex flex-col gap-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-white/80 font-medium flex items-center gap-1"><Wind className="h-3 w-3 text-med-accent" /> Average SpO₂:</span>
                <span className="font-mono font-bold text-white">{averageSpO2}%</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-white/80 font-medium flex items-center gap-1"><Heart className="h-3 w-3 text-med-error" /> Average HR:</span>
                <span className="font-mono font-bold text-white">{averageHR} bpm</span>
              </div>
            </div>
          </div>

        </aside>
      </main>

      {/* 4. AI SHIFT SUMMARY DETAILED HANDOVER MODAL */}
      {isShiftSummaryOpen && (
        <div className="fixed inset-0 bg-med-primary/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in select-text">
          <div className="bg-white border border-med-primary/10 rounded-2xl max-w-2xl w-full flex flex-col shadow-2xl overflow-hidden max-h-[85vh]">
            
            <div className="bg-med-primary px-6 py-4 border-b border-med-primary/10 flex items-center justify-between text-white">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-white/10 rounded border border-white/25 flex items-center justify-center">
                  <Brain className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h3 className="text-md font-bold text-white uppercase tracking-wide">CARESYNC SMART HANDOVER</h3>
                  <p className="text-[11px] text-white/80 uppercase font-bold font-mono">ICU WARD SHIFT LOG REPORT</p>
                </div>
              </div>
              <button
                onClick={() => setIsShiftSummaryOpen(false)}
                aria-label="Close handover report"
                title="Close"
                className="text-white/70 hover:text-white hover:bg-white/10 p-1.5 rounded-lg cursor-pointer transition animate-none"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Action Bar for Copy/Download/Print */}
            {!shiftSummary.loading && shiftSummary.content && (
              <div className="bg-slate-50 px-6 py-3 border-b border-slate-200/60 flex flex-wrap items-center justify-between gap-3 shadow-inner">
                <span className="text-[11px] font-mono text-slate-500 uppercase tracking-widest font-semibold">Clinical Controls:</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyHandover}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 transition flex items-center gap-1.5 cursor-pointer shadow-sm select-none"
                    title="Copy Markdown Report"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    {handoverCopied ? "Copied!" : handoverCopyFailed ? "Press Ctrl/⌘+C" : "Copy Report"}
                  </button>
                  <button
                    onClick={handleDownloadHandover}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:border-[#4DA3FF]/50 hover:bg-[#EEF4FB]/50 text-slate-700 transition flex items-center gap-1.5 cursor-pointer shadow-sm select-none"
                    title="Download the report as a Markdown (.md) file"
                  >
                    <Download className="h-3.5 w-3.5 text-[#1E3A8A]" />
                    Download .md
                  </button>
                  <button
                    onClick={handlePrintHandover}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-med-primary text-white hover:bg-[#1E3A8A] transition flex items-center gap-1.5 cursor-pointer shadow-sm select-none"
                    title="Print, or choose “Save as PDF” in the print dialog"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / Save PDF
                  </button>
                </div>
              </div>
            )}

            <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-4 bg-white max-h-[58vh]">
              {shiftSummary.loading ? (
                <div className="flex-1 flex flex-col items-center justify-center py-12 gap-3 text-med-text-sec font-sans">
                  <RotateCw className="h-8 w-8 text-med-secondary animate-spin" />
                  <p className="text-xs tracking-widest font-bold uppercase text-med-text-prim animate-pulse">GENERATING SENIOR CLINICAL HANDOVER SUMMARY...</p>
                  <p className="text-[11px] font-sans text-center max-w-sm text-med-text-mute">
                    Compiling live telemetry for {patients.length} patients and ordering them by acuity.
                  </p>
                </div>
              ) : (
                <>
                {shiftSummarySource && (
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 -mb-2">
                    Source: {SOURCE_LABEL[shiftSummarySource]}
                  </p>
                )}
                <div id="handover-print-area" className="prose prose-xs max-w-none px-1 selection:bg-med-secondary/10 selection:text-med-primary">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                    {shiftSummary.content || ""}
                  </ReactMarkdown>
                </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-med-primary/10 bg-med-bg-sec flex items-center justify-end">
              <button
                onClick={() => setIsShiftSummaryOpen(false)}
                className="bg-med-primary hover:bg-med-secondary text-white text-xs font-bold px-4 py-2 rounded-lg cursor-pointer transition select-none"
              >
                Ready for Handover (Acknowledge)
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Voice Control Assistant Trigger */}
      <VoiceControlCenter
        onOpenBed={(bedNum) => {
          const pId = `PT-00${bedNum}`;
          setSelectedWard("All");
          setSelectedPatientId(pId);
          setActiveTab("grid");
          setExpandedNurseCopilotId(prev => ({ ...prev, [pId]: true }));
          setTimeout(() => {
            const el = document.getElementById(`patient-card-${pId}`);
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 300);
        }}
        onGenerateShiftReport={handleShiftSummary}
        onShowCriticalPatients={() => {
          setSelectedWard("All");
          setSeverityFilter("Critical");
          setActiveTab("grid");
        }}
        onOpenAiDashboard={() => {
          setActiveTab("aiCommandCenter");
        }}
        onResetFilters={() => {
          setSelectedWard("All");
          setSeverityFilter("All");
        }}
        onNavigateScreen={(screen) => {
          if (screen === "dashboard") {
            setActiveTab("grid");
          } else if (screen === "symptoms_log") {
            setActiveTab("triage");
          } else if (screen === "prescriptions") {
            setActiveTab("ppg");
          } else if (screen === "appointments") {
            setActiveTab("twin");
          } else {
            // fallback direct routing
            const validTabs = ["grid", "twin", "diseaseSandbox", "cams", "ppg", "triage", "aiCommandCenter"];
            if (validTabs.includes(screen)) {
              setActiveTab(screen as any);
            }
          }
        }}
        onRecordPatientSymptoms={async (symptoms) => {
          const targetPatientId = selectedPatientId || "PT-001";
          try {
            await addNote(targetPatientId, `Voice recorded symptoms: ${symptoms}`, username || "Staff Nurse");
            window.dispatchEvent(new CustomEvent("sync:notes", { detail: { patientId: targetPatientId } }));
            if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({
                type: "note:sync",
                payload: { patientId: targetPatientId, author: username || "Staff Nurse" }
              }));
            }
          } catch (err) {
            console.error("Failed to save voice-recorded symptoms note:", err);
          }
        }}
        onTriggerEmergencyAlert={(reason) => {
          raiseEmergency(reason || "Voice emergency trigger activated");
        }}
      />

      {/* Live floating clinician cursors */}
      {Object.values(presenceList)
        .filter((p: any) => p.userId !== clientId && p.x > 0 && p.y > 0)
        .map((p: any) => (
          <div
            key={p.userId}
            className="fixed pointer-events-none z-[999999] transition-all duration-75 text-white flex flex-col items-start"
            style={{
              left: `${p.x * 100}%`,
              top: `${p.y * 100}%`,
              transform: "translate(-2px, -2px)"
            }}
          >
            <div 
              className="w-3.5 h-3.5 rounded-full border border-white shadow-lg animate-ping absolute"
              style={{ backgroundColor: p.color }}
            />
            <div 
              className="w-2.5 h-2.5 rounded-full border border-white shadow-md relative"
              style={{ backgroundColor: p.color }}
            />
            <div 
              className="mt-1 px-1.5 py-0.5 rounded font-sans font-bold text-[8.5px] uppercase tracking-wide border border-white/10 shadow flex flex-col gap-0.5 leading-none bg-slate-950/95 text-white"
              style={{ borderColor: `${p.color}30` }}
            >
              <span>{p.username}</span>
              {p.selectedPatientId && (
                <span className="text-[7.5px] opacity-75 font-mono text-cyan-300">Viewing {p.selectedPatientId}</span>
              )}
            </div>
          </div>
      ))}

      {/* 🔴 EMERGENCY BUZZER & RESPONSE RADAR OVERLAY */}
      {emergencyAlert.isFiring && (
        <div 
          className="fixed inset-0 z-[999999] bg-red-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          id="clinical-emergency-alert-buzzer-backdrop"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(239,68,68,0.2),transparent_70%)] animate-pulse pointer-events-none" />
          
          <div 
            className="w-full max-w-xl bg-slate-950 border border-red-500/80 rounded-2xl p-6 shadow-[0_0_50px_rgba(239,68,68,0.35)] relative overflow-hidden"
            id="clinical-emergency-alert-buzzer-card"
          >
            {/* Pulsing red top progress line */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-red-500 animate-pulse" />
            
            <div className="flex items-center gap-3.5 mb-5 border-b border-red-900/40 pb-4">
              <div className="p-2 rounded-xl bg-red-950 border border-red-500/50 animate-bounce">
                <AlertCircle className="h-6 w-6 text-red-500" />
              </div>
              <div>
                <h2 className="text-xl font-black text-red-500 tracking-wider font-sans uppercase">
                  Clinical Emergency Activated
                </h2>
                <div className="text-[10px] uppercase font-mono tracking-widest text-red-400 font-bold">
                  High-Priority Bedside Siren & Staff Pager Alert
                </div>
              </div>
              <div className="ml-auto font-mono text-xs bg-red-950/80 border border-red-500/40 text-red-400 px-2 py-1 rounded">
                SYSTEM RED
              </div>
            </div>

            <div className="space-y-4 mb-6">
              <div className="bg-red-950/20 border border-red-900/40 rounded-xl p-4">
                <span className="text-[8px] uppercase tracking-widest text-red-400 font-mono font-bold block mb-1">
                  Trigger Reason / Clinical Distress
                </span>
                <p className="text-sm font-medium text-red-100 font-sans italic">
                  "{emergencyAlert.reason}"
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="bg-slate-900/60 border border-slate-800 p-3 rounded-lg">
                  <span className="text-[7.5px] uppercase tracking-wider text-slate-400 font-mono block">
                    Telemetry Dispatch Desk
                  </span>
                  <span className="text-xs font-bold text-slate-200 mt-1 block">
                    {emergencyAlert.assignedStaff}
                  </span>
                </div>
                
                <div className="bg-slate-900/60 border border-slate-800 p-3 rounded-lg">
                  <span className="text-[7.5px] uppercase tracking-wider text-slate-400 font-mono block">
                    Caretaker & Attending Liaison
                  </span>
                  <span className="text-xs font-semibold text-red-400 mt-1 block animate-pulse">
                    {emergencyAlert.caretakerContact}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 border-t border-slate-900 pt-3">
                <span>Timestamp: <strong className="text-slate-200">{emergencyAlert.timestamp}</strong></span>
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  Live-Voice Broadcast Ready
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  try {
                    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    osc.type = "sine";
                    osc.frequency.setValueAtTime(440, audioCtx.currentTime);
                    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
                    osc.connect(gain);
                    gain.connect(audioCtx.destination);
                    osc.start();
                    osc.stop(audioCtx.currentTime + 0.15);
                  } catch {}

                  setEmergencyAlert(prev => ({ ...prev, isFiring: false }));
                }}
                className="flex-1 py-3 bg-red-600 hover:bg-red-500 active:bg-red-700 text-white rounded-xl font-bold uppercase text-xs tracking-wider transition-all shadow-lg shadow-red-500/20 active:scale-[0.98] cursor-pointer text-center"
              >
                Silence Alarm & Reset Terminal
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
  );
}

// === SPARKLINE COMPONENT RENDERER ===
interface SparklineProps {
  history: number[];
  minVal: number;
  maxVal: number;
  status: "normal" | "warning" | "critical";
}

function Sparkline({ history, minVal, maxVal, status }: SparklineProps) {
  if (history.length === 0) return null;

  const w = 120;
  const h = 18;

  // Scale calculations for the path
  const points = history.map((val, idx) => {
    const x = idx * (w / (history.length - 1));
    // Invert the y coordinates because SVG (0,0) starts at top corner
    let y = h - ((val - minVal) / (maxVal - minVal)) * h;
    // Bounding security guard
    if (y < 1) y = 1;
    if (y > h - 1) y = h - 1;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const pathD = `M ${points.join(" L ")}`;
  const areaD = `${pathD} L ${w},${h} L 0,${h} Z`;

  // Dynamic colors matching range state
  let strokeColor = "#22C55E"; // normal (med-success)
  let fillColor = "rgba(34, 197, 94, 0.08)";
  if (status === "warning") {
    strokeColor = "#F59E0B"; // warning (med-warning)
    fillColor = "rgba(245, 158, 11, 0.08)";
  } else if (status === "critical") {
    strokeColor = "#EF4444"; // critical (med-error)
    fillColor = "rgba(239, 68, 68, 0.08)";
  }

  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <path d={areaD} fill={fillColor} />
      <path d={pathD} fill="none" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
