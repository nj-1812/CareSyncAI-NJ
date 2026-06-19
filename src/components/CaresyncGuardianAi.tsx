import React, { useState, useEffect, useRef } from "react";
import { 
  ShieldAlert, 
  Activity, 
  Check, 
  AlertTriangle, 
  Brain, 
  Dna, 
  Plus, 
  Eye, 
  Flame, 
  TrendingUp, 
  Volume2, 
  VolumeX, 
  Bell, 
  Cpu, 
  Zap, 
  Scan, 
  AlertCircle, 
  Video, 
  Thermometer, 
  Shield, 
  UserCheck, 
  Siren, 
  RefreshCw, 
  History, 
  Compass, 
  Maximize2,
  Trash2,
  CheckCircle,
  HelpCircle,
  Award
} from "lucide-react";

// Types corresponding to existing schema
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
  disease?: string;
  isNoiseDetected?: boolean;
}

interface CareSyncGuardianAiProps {
  currentPatient: Patient;
  onDispatchSystemAlert?: (patient: Patient, vitalKey: string, val: number, severity: "warning" | "critical") => void;
  webcamStreamRef?: React.RefObject<HTMLVideoElement | null>;
  streamActive?: boolean;
}

// Visual Pose Categories matching user requests
export type GuardianMovementType = 
  | "Stable Positioning"
  | "Hyperactive Movement"
  | "Somatic Seizure"
  | "Clonic Convulsions"
  | "Bed Exit Attempt"
  | "Sudden Collapse"
  | "Respiratory Muscle Distress"
  | "Prolonged Immobility";

interface MovementProfile {
  type: GuardianMovementType;
  riskScore: number;
  threatLevel: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  reasoning: string;
  jointMovementMultiplier: number;
}

const MOVEMENT_PROFILES: Record<GuardianMovementType, MovementProfile> = {
  "Stable Positioning": {
    type: "Stable Positioning",
    riskScore: 5,
    threatLevel: "GREEN",
    reasoning: "Eutonic postural alignment. Steady chest displacement matching core tidal volume parameters.",
    jointMovementMultiplier: 1.0
  },
  "Hyperactive Movement": {
    type: "Hyperactive Movement",
    riskScore: 40,
    threatLevel: "YELLOW",
    reasoning: "Frequent high-frequency segment displacement of upper limb coordinates. Sleeping phase disruption detected.",
    jointMovementMultiplier: 4.5
  },
  "Somatic Seizure": {
    type: "Somatic Seizure",
    riskScore: 94,
    threatLevel: "RED",
    reasoning: "High-amplitude hyper-synchronous limb oscillations tracked by MediaPipe Pose framework.",
    jointMovementMultiplier: 12.0
  },
  "Clonic Convulsions": {
    type: "Clonic Convulsions",
    riskScore: 98,
    threatLevel: "RED",
    reasoning: "Rhythmic rapid contractions of high-intensity. Potential airway risk index exceeding safe guidelines.",
    jointMovementMultiplier: 14.0
  },
  "Bed Exit Attempt": {
    type: "Bed Exit Attempt",
    riskScore: 88,
    threatLevel: "RED",
    reasoning: "Spinal gravity vector alignment shift exceeding 60 degrees. Hips coordinate approaching safety rail bounds.",
    jointMovementMultiplier: 6.0
  },
  "Sudden Collapse": {
    type: "Sudden Collapse",
    riskScore: 99,
    threatLevel: "RED",
    reasoning: "Precipitous gravitational displacement followed by zero voluntary postural tone in horizontal floor plane.",
    jointMovementMultiplier: 9.5
  },
  "Respiratory Muscle Distress": {
    type: "Respiratory Muscle Distress",
    riskScore: 75,
    threatLevel: "ORANGE",
    reasoning: "Visible accessory muscle recruitment. Hyper-extended neck skeleton with acute rib displacement index.",
    jointMovementMultiplier: 2.2
  },
  "Prolonged Immobility": {
    type: "Prolonged Immobility",
    riskScore: 35,
    threatLevel: "YELLOW",
    reasoning: "Zero posture readjustments within 180 seconds. High decubitus vulnerability scoring identified.",
    jointMovementMultiplier: 0.1
  }
};

// Sign Language Gestures matching user request
export type GuardianGestureType = 
  | "Raise Hand"
  | "Wave Hand"
  | "Point To Chest"
  | "Point To Head"
  | "Point To Stomach"
  | "Thumbs Down"
  | "Hand To Mouth"
  | "Repeated Hand Waving";

interface GestureProfile {
  name: GuardianGestureType;
  action: string;
  severity: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  baseConfidence: number;
  icon: string;
  landmarks: { x: number; y: number }[]; // 21 simulated standard MediaPipe coordinates
}

const GESTURE_PROFILES: Record<GuardianGestureType, GestureProfile> = {
  "Raise Hand": {
    name: "Raise Hand",
    action: "Call Nurse (Priority 1 Assistance)",
    severity: "YELLOW",
    baseConfidence: 97.2,
    icon: "✋",
    landmarks: [
      { x: 50, y: 88 }, // Wrist
      { x: 38, y: 75 }, { x: 30, y: 62 }, { x: 25, y: 50 }, { x: 24, y: 38 }, // Thumb
      { x: 42, y: 48 }, { x: 40, y: 32 }, { x: 39, y: 20 }, { x: 38, y: 8 },  // Index (Fully extended up)
      { x: 50, y: 44 }, { x: 50, y: 28 }, { x: 50, y: 15 }, { x: 50, y: 3 },  // Middle (Fully extended up)
      { x: 58, y: 46 }, { x: 60, y: 31 }, { x: 61, y: 18 }, { x: 62, y: 6 },  // Ring (Fully extended up)
      { x: 66, y: 51 }, { x: 70, y: 40 }, { x: 72, y: 28 }, { x: 74, y: 16 }  // Pinky (Fully extended up)
    ]
  },
  "Wave Hand": {
    name: "Wave Hand",
    action: "Call Nurse (Standard Intake)",
    severity: "YELLOW",
    baseConfidence: 94.6,
    icon: "👋",
    landmarks: [
      { x: 46, y: 88 }, // Wrist
      { x: 32, y: 78 }, { x: 25, y: 68 }, { x: 22, y: 53 }, { x: 20, y: 40 }, // Thumb 1-4
      { x: 36, y: 50 }, { x: 31, y: 35 }, { x: 27, y: 22 }, { x: 23, y: 10 }, // Index (Left leaning)
      { x: 46, y: 48 }, { x: 43, y: 31 }, { x: 40, y: 17 }, { x: 37, y: 4 },  // Middle
      { x: 56, y: 50 }, { x: 55, y: 34 }, { x: 54, y: 20 }, { x: 52, y: 8 },  // Ring
      { x: 65, y: 56 }, { x: 66, y: 43 }, { x: 67, y: 30 }, { x: 68, y: 18 }  // Pinky
    ]
  },
  "Point To Chest": {
    name: "Point To Chest",
    action: "Possible Chest Pain Alert",
    severity: "RED",
    baseConfidence: 98.4,
    icon: "❤️",
    landmarks: [
      { x: 56, y: 82 }, // Wrist
      { x: 48, y: 78 }, { x: 43, y: 72 }, { x: 41, y: 69 }, { x: 39, y: 67 }, // Thumb
      { x: 51, y: 58 }, { x: 41, y: 44 }, { x: 31, y: 34 }, { x: 20, y: 24 }, // Index (Pointed left toward chest)
      { x: 55, y: 60 }, { x: 59, y: 68 }, { x: 57, y: 73 }, { x: 56, y: 76 }, // Middle
      { x: 59, y: 63 }, { x: 63, y: 70 }, { x: 61, y: 74 }, { x: 59, y: 77 }, // Ring
      { x: 63, y: 66 }, { x: 66, y: 71 }, { x: 65, y: 75 }, { x: 64, y: 78 }  // Pinky
    ]
  },
  "Point To Head": {
    name: "Point To Head",
    action: "Headache / Neurological Discomfort",
    severity: "ORANGE",
    baseConfidence: 92.8,
    icon: "🧠",
    landmarks: [
      { x: 51, y: 86 }, // Wrist
      { x: 41, y: 78 }, { x: 36, y: 73 }, { x: 33, y: 70 }, { x: 31, y: 68 }, // Thumb
      { x: 47, y: 53 }, { x: 43, y: 36 }, { x: 39, y: 22 }, { x: 36, y: 8 },  // Index (Pointing straight upward)
      { x: 51, y: 56 }, { x: 55, y: 66 }, { x: 54, y: 72 }, { x: 53, y: 75 }, // Middle
      { x: 55, y: 60 }, { x: 59, y: 68 }, { x: 57, y: 73 }, { x: 56, y: 76 }, // Ring
      { x: 59, y: 63 }, { x: 63, y: 70 }, { x: 61, y: 74 }, { x: 60, y: 77 }  // Pinky
    ]
  },
  "Point To Stomach": {
    name: "Point To Stomach",
    action: "Abdominal Distress / Gaster Pain",
    severity: "ORANGE",
    baseConfidence: 93.9,
    icon: "🤢",
    landmarks: [
      { x: 51, y: 78 }, // Wrist
      { x: 46, y: 73 }, { x: 43, y: 69 }, { x: 41, y: 66 }, { x: 39, y: 64 }, // Thumb
      { x: 49, y: 58 }, { x: 46, y: 48 }, { x: 43, y: 40 }, { x: 40, y: 33 }, // Index
      { x: 53, y: 60 }, { x: 57, y: 66 }, { x: 56, y: 70 }, { x: 55, y: 73 }, // Middle
      { x: 56, y: 62 }, { x: 60, y: 68 }, { x: 59, y: 72 }, { x: 58, y: 74 }, // Ring
      { x: 59, y: 64 }, { x: 63, y: 69 }, { x: 62, y: 73 }, { x: 61, y: 75 }  // Pinky
    ]
  },
  "Thumbs Down": {
    name: "Thumbs Down",
    action: "Acute Discomfort / Dislike / Pain Status",
    severity: "ORANGE",
    baseConfidence: 96.1,
    icon: "👎",
    landmarks: [
      { x: 50, y: 22 }, // Wrist
      { x: 33, y: 26 }, { x: 23, y: 34 }, { x: 17, y: 44 }, { x: 13, y: 56 }, // Thumb pointing Downward
      { x: 47, y: 37 }, { x: 39, y: 44 }, { x: 41, y: 47 }, { x: 45, y: 49 }, // Index
      { x: 51, y: 36 }, { x: 43, y: 42 }, { x: 45, y: 46 }, { x: 49, y: 48 }, // Middle
      { x: 55, y: 35 }, { x: 47, y: 41 }, { x: 49, y: 45 }, { x: 53, y: 47 }, // Ring
      { x: 59, y: 34 }, { x: 51, y: 40 }, { x: 53, y: 44 }, { x: 57, y: 46 }  // Pinky
    ]
  },
  "Hand To Mouth": {
    name: "Hand To Mouth",
    action: "Assistance Requested: Fluid/Water Intake Needed",
    severity: "YELLOW",
    baseConfidence: 93.3,
    icon: "🥛",
    landmarks: [
      { x: 62, y: 78 }, // Wrist
      { x: 48, y: 68 }, { x: 40, y: 56 }, { x: 36, y: 43 }, { x: 32, y: 30 }, // Thumb curved upward
      { x: 54, y: 54 }, { x: 46, y: 40 }, { x: 40, y: 30 }, { x: 36, y: 20 }, // Index
      { x: 60, y: 53 }, { x: 52, y: 39 }, { x: 46, y: 29 }, { x: 42, y: 19 }, // Middle
      { x: 66, y: 55 }, { x: 58, y: 42 }, { x: 52, y: 32 }, { x: 48, y: 22 }, // Ring
      { x: 72, y: 60 }, { x: 64, y: 48 }, { x: 58, y: 38 }, { x: 54, y: 28 }  // Pinky
    ]
  },
  "Repeated Hand Waving": {
    name: "Repeated Hand Waving",
    action: "Emergency Bedside Assistance Dispatch Requested",
    severity: "RED",
    baseConfidence: 98.7,
    icon: "🚨",
    landmarks: [
      { x: 50, y: 92 }, // Wrist
      { x: 40, y: 80 }, { x: 32, y: 72 }, { x: 26, y: 62 }, { x: 20, y: 52 }, 
      { x: 38, y: 46 }, { x: 32, y: 28 }, { x: 28, y: 15 }, { x: 24, y: 2 },  
      { x: 48, y: 44 }, { x: 46, y: 25 }, { x: 44, y: 12 }, { x: 42, y: 0 },  
      { x: 58, y: 46 }, { x: 58, y: 28 }, { x: 58, y: 15 }, { x: 58, y: 3 },  
      { x: 68, y: 52 }, { x: 72, y: 36 }, { x: 75, y: 23 }, { x: 78, y: 10 }  
    ]
  }
};

interface ForensicIncident {
  id: string;
  timestamp: string;
  patientId: string;
  patientName: string;
  vitalsSnapshot: Vitals;
  threatLevel: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  reason: string;
  thermalRiskText: string;
  movementRiskText: string;
  rgbSnapshotColorCode: string; // Hex styling for simulation
  thermalSnapshotColorCode: string; // Hex gradient styling
  acknowledged: boolean;
  ackBy?: string;
  ackTime?: string;
  resolutionStatus: "Active Alarm" | "Escalated" | "Under Investigation" | "Resolved & Signed Off";
  severityRank: number; // For sorting
}

// Function to play medical buzzer using AudioContext
function playGuardianBuzzerTone(frequency: number, duration: number, pulses = 1) {
  try {
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = audioCtx.currentTime;
    
    for (let p = 0; p < pulses; p++) {
      const startTime = now + p * (duration + 0.08);
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(frequency, startTime);
      
      // Clinical emergency beeping shape
      gain.gain.setValueAtTime(0.0, startTime);
      gain.gain.linearRampToValueAtTime(0.12, startTime + 0.02);
      gain.gain.setValueAtTime(0.12, startTime + duration - 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    }
  } catch (err) {
    console.debug("AudioContext blocked or uninitialized", err);
  }
}

export function CaresyncGuardianAi({ 
  currentPatient, 
  onDispatchSystemAlert, 
  webcamStreamRef,
  streamActive = true 
}: CareSyncGuardianAiProps) {

  // Primary Workspace tab (Thermal, Movement Tracker, Sign Language Core)
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<"thermal" | "movement" | "gestures">("thermal");
  
  // Realtime Simulation States
  const [vibrationPhase, setVibrationPhase] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [simulationSpeed, setSimulationSpeed] = useState<"standard" | "boosted">("standard");

  // 1. THERMAL SCANNING STATES
  const [thermalAmbientTemp, setThermalAmbientTemp] = useState<number>(36.8);
  const [surgicalInflammationSpike, setSurgicalInflammationSpike] = useState<boolean>(false);
  const [infectionSpike, setInfectionSpike] = useState<boolean>(false);
  const [thermalAnomalies, setThermalAnomalies] = useState<{
    zone: string;
    temperature: number;
    description: string;
    active: boolean;
    hasSpiked: boolean;
  }>({
    zone: "Abdomen (Surgical Site)",
    temperature: 37.1,
    description: "Acceptable metabolic activity, marginal postoperative vasodilation.",
    active: true,
    hasSpiked: false
  });

  // 2. MOVEMENT DETECTIONS STATES
  const [activeMovement, setActiveMovement] = useState<GuardianMovementType>("Stable Positioning");

  // 3. SIGN LANGUAGE INTERPRETATION STATES
  const [activeGesture, setActiveGesture] = useState<GuardianGestureType>("Raise Hand");
  const [gestureTriggerPulse, setGestureTriggerPulse] = useState<boolean>(false);

  // 4. EMERGENCY ESCALATION PROGRESSIVE MATRIX
  const [escalationLevel, setEscalationLevel] = useState<1 | 2 | 3 | 4>(1);

  // 5. MANDATORY CRITICAL ALARM STATE
  const [isCriticalAlarmFiring, setIsCriticalAlarmFiring] = useState<boolean>(false);
  const [alarmTriggerSource, setAlarmTriggerSource] = useState<string>("");

  // 6. INCIDENT FORENSIC FLIGHT MEMORY
  const [incidents, setIncidents] = useState<ForensicIncident[]>([
    {
      id: "inc-104",
      timestamp: "12:14:02 AM",
      patientId: currentPatient.id,
      patientName: currentPatient.name,
      vitalsSnapshot: { ...currentPatient.vitals, temperature: 38.6 },
      threatLevel: "ORANGE",
      reason: "High Thermal Signature: Surgical-Site Hyperpyrexia Spiked [Abdomen] (38.6°C)",
      thermalRiskText: "Acute Regional Vasodilation Detected",
      movementRiskText: "Hyperactive Turning Discomfort",
      rgbSnapshotColorCode: "#F59E0B",
      thermalSnapshotColorCode: "#DC2626",
      acknowledged: true,
      ackBy: "Staff Nurse Henderson, RN",
      ackTime: "12:15:30 AM",
      resolutionStatus: "Resolved & Signed Off",
      severityRank: 3
    },
    {
      id: "inc-103",
      timestamp: "12:08:44 AM",
      patientId: currentPatient.id,
      patientName: currentPatient.name,
      vitalsSnapshot: { ...currentPatient.vitals, SpO2: 89 } as any,
      threatLevel: "RED",
      reason: "Emergency Bedside Request: Point To Chest (Hearts Sign) Detected",
      thermalRiskText: "Peripheral Vasoconstriction Standard",
      movementRiskText: "Respiratory muscle recruitment distress",
      rgbSnapshotColorCode: "#EF4444",
      thermalSnapshotColorCode: "#4338CA",
      acknowledged: true,
      ackBy: "Duty Lead Carter, BSN",
      ackTime: "12:09:12 AM",
      resolutionStatus: "Resolved & Signed Off",
      severityRank: 4
    }
  ]);

  // Decisional Command Logs list
  const [decisionalLogs, setDecisionalLogs] = useState<string[]>([]);
  const consoleBottomRef = useRef<HTMLDivElement>(null);

  // -------------------------
  // TELEMETRY FUSION LOGIC AND CALCULATIONS
  // -------------------------

  // Compile Vitals, Movement Hazard, Thermal Delta into a single metric [0 - 100]
  const calculateComprehensiveRiskScore = () => {
    let baseScore = 0;

    // A. Movement hazard contribution
    const movementObject = MOVEMENT_PROFILES[activeMovement];
    baseScore += (movementObject.riskScore / 100) * 45; // Max 45% weight

    // B. Thermal anomalies contribution
    const thermalExcess = Math.max(0, thermalAnomalies.temperature - 36.8);
    const thermalRiskPoints = Math.min(35, thermalExcess * 12); // Max 35% weight
    baseScore += thermalRiskPoints;

    // C. Patient Vitals deviation scoring
    let vitalsPoints = 0;
    if (currentPatient.vitals.spo2 < 92) vitalsPoints += 10;
    if (currentPatient.vitals.spo2 < 88) vitalsPoints += 10;
    if (currentPatient.vitals.heartRate > 115 || currentPatient.vitals.heartRate < 50) vitalsPoints += 10;
    baseScore += Math.min(20, vitalsPoints); // Max 20% weight

    return Math.round(Math.min(100, Math.max(0, baseScore)));
  };

  const compositeRiskScore = calculateComprehensiveRiskScore();

  // Evaluate final threat categorization based on risk score AND thermal / movements combined
  const evaluateActiveThreatLevel = (): "GREEN" | "YELLOW" | "ORANGE" | "RED" => {
    if (compositeRiskScore >= 75) return "RED";
    if (compositeRiskScore >= 45) return "ORANGE";
    if (compositeRiskScore >= 18) return "YELLOW";
    return "GREEN";
  };

  const globalThreatLevel = evaluateActiveThreatLevel();

  // -------------------------
  // CYCLIC INFERENCES & SIMULATION TICKERS
  // -------------------------

  // Auto-scroller for log trace console
  useEffect(() => {
    if (consoleBottomRef.current) {
      consoleBottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [decisionalLogs]);

  // Seed default logging statements
  useEffect(() => {
    const timeStr = new Date().toLocaleTimeString();
    setDecisionalLogs([
      `[${timeStr}] GUARDIAN CORE: SYSTEM INGEST READY. PIPELINE v4.0.`,
      `[${timeStr}] CAMERA ATTACHED: IP_ICU_UNIT_${currentPatient.id}_SECURE.`,
      `[${timeStr}] MediaPipe Hands 21-node classification index loaded.`,
      `[${timeStr}] MediaPipe Pose 33-joint skeleton model initialized.`
    ]);
  }, [currentPatient.id]);

  // High Frequency pulse animations (vibrations and sweeping line coordinates)
  useEffect(() => {
    const tickTime = simulationSpeed === "boosted" ? 75 : 150;
    const interval = setInterval(() => {
      setVibrationPhase(prev => (prev + 1) % 100);
    }, tickTime);
    return () => clearInterval(interval);
  }, [simulationSpeed]);

  // Real-time thermal noise variations
  useEffect(() => {
    const interval = setInterval(() => {
      if (!streamActive) return;

      setThermalAmbientTemp(prev => {
        const offset = Math.random() * 0.2 - 0.1;
        return +(prev + offset).toFixed(2);
      });

      // Update active thermal target temperature simulation
      setThermalAnomalies(prev => {
        let targetTemp = 36.8;
        let desc = "Normal metabolic profile and wound healing progression.";
        
        if (surgicalInflammationSpike && infectionSpike) {
          targetTemp = 39.7;
          desc = "CRITICAL CO-INFECTION AND POST-OPERATIVE HYPERPYREXIA DISCLOSED.";
        } else if (surgicalInflammationSpike) {
          targetTemp = 38.9;
          desc = "Significant localized hyperthermia. Possible surgical incision-site cellular inflammation.";
        } else if (infectionSpike) {
          targetTemp = 38.2;
          desc = "General core hyperthermia consistent with microbic infection vectors.";
        } else {
          // Normal micro fluctuation
          targetTemp = +(36.9 + Math.sin(Date.now() / 6000) * 0.2).toFixed(2);
        }

        return {
          ...prev,
          temperature: targetTemp,
          description: desc,
          hasSpiked: targetTemp > 38.0
        };
      });

    }, 2000);

    return () => clearInterval(interval);
  }, [surgicalInflammationSpike, infectionSpike, streamActive]);

  // Core intelligence inference scheduler for log creation
  useEffect(() => {
    const interval = setInterval(() => {
      if (!streamActive) return;
      const timeStr = new Date().toLocaleTimeString();
      let streamMessage = "";

      const selectorChance = Math.random();
      if (activeWorkspaceTab === "thermal") {
        if (selectorChance < 0.3) {
          streamMessage = `Invasive core temperature gradient delta: +${(thermalAnomalies.temperature - 36.5).toFixed(2)}°C.`;
        } else if (selectorChance < 0.6) {
          streamMessage = `Surgical location thermal scan coverage at 100%. Frame contrast matches sub-skin bounds.`;
        } else {
          streamMessage = `Analyzing infra-red thermal distribution on chest & surgical site. Core stability healthy.`;
        }
      } else if (activeWorkspaceTab === "movement") {
        if (selectorChance < 0.3) {
          streamMessage = `MediaPipe Pose pipeline verified. Node 11-12 (Shoulders) & Row 23-24 (Hips) spatial parity: matched.`;
        } else if (selectorChance < 0.6) {
          streamMessage = `Dynamic postural activity level matching movement profile: [${activeMovement.toUpperCase()}].`;
        } else {
          streamMessage = `Pose centroid velocity: ${(MOVEMENT_PROFILES[activeMovement].jointMovementMultiplier * (1 + Math.random())).toFixed(2)} m/sec.`;
        }
      } else {
        if (selectorChance < 0.5) {
          streamMessage = `Sign Language classifier processing frame tokens...`;
        } else {
          streamMessage = `MediaPipe Hands: High coordinate density inside bounding box. Active Gesture: [${activeGesture}].`;
        }
      }

      setDecisionalLogs(prev => [...prev, `[${timeStr}] ${streamMessage}`].slice(-24));
    }, 5000);

    return () => clearInterval(interval);
  }, [activeWorkspaceTab, activeMovement, activeGesture, thermalAnomalies, streamActive]);

  // -------------------------
  // EMERGENCY CRITICAL ALARM DISPATCH SYSTEM
  // -------------------------

  // Auto trigger Critical alarm upon severe state detection
  useEffect(() => {
    const isThermalHighAnomalous = thermalAnomalies.temperature >= 38.8;
    const isMovementHighRisk = activeMovement === "Somatic Seizure" || activeMovement === "Clonic Convulsions" || activeMovement === "Sudden Collapse" || activeMovement === "Bed Exit Attempt";
    const isSomaticVitalsDanger = currentPatient.vitals.spo2 <= 85 || currentPatient.vitals.heartRate >= 135;

    let automatedReason = "";
    if (isThermalHighAnomalous) {
      automatedReason = `Inflammatory Hyperthermia Spiked (${thermalAnomalies.temperature}°C)`;
    } else if (isMovementHighRisk) {
      automatedReason = `Skeletal Critical Movement [${activeMovement}] Detected`;
    } else if (isSomaticVitalsDanger) {
      automatedReason = `Dangerous Cardiorespiratory Vitals logged (SpO2 ${currentPatient.vitals.spo2}%)`;
    }

    if (automatedReason && !isCriticalAlarmFiring) {
      setIsCriticalAlarmFiring(true);
      setAlarmTriggerSource(automatedReason);
      setEscalationLevel(4); // Instant level 4 trigger for ERT

      // Play emergency critical buzzer alarm instantly
      playGuardianBuzzerTone(1100, 0.3, 3);

      const timeStr = new Date().toLocaleTimeString();
      setDecisionalLogs(prev => [
        ...prev,
        `[${timeStr}] ⚠️⚠️ MANDATORY SYSTEM BRAKE: [${automatedReason.toUpperCase()}] Triggered Red Alert! Alarm Active. Escalating to Level 4 (ERT).`
      ].slice(-24));

      // Emit alert update upwards
      if (onDispatchSystemAlert) {
        onDispatchSystemAlert(
          currentPatient,
          `GUARDIAN_RED: ${automatedReason}`,
          compositeRiskScore,
          "critical"
        );
      }
    }
  }, [thermalAnomalies.temperature, activeMovement, currentPatient.id, isCriticalAlarmFiring]);

  // Alarm sound pulsing effect
  useEffect(() => {
    let soundInterval: NodeJS.Timeout | null = null;
    if (isCriticalAlarmFiring && soundEnabled) {
      soundInterval = setInterval(() => {
        playGuardianBuzzerTone(1200, 0.25, 2);
      }, 1000);
    }
    return () => {
      if (soundInterval) clearInterval(soundInterval);
    };
  }, [isCriticalAlarmFiring, soundEnabled]);

  // Manual Trigger for Sign Language Actions
  const dispatchActiveGestureAction = (gestureName: GuardianGestureType) => {
    setActiveGesture(gestureName);
    setGestureTriggerPulse(true);
    setTimeout(() => setGestureTriggerPulse(false), 800);

    const profile = GESTURE_PROFILES[gestureName];

    // Play tactile medical chirp
    if (soundEnabled) {
      playGuardianBuzzerTone(950, 0.12, 1);
    }

    const timeStr = new Date().toLocaleTimeString();
    
    // Assign escalation level based on severity
    let matchedEscalation: 1 | 2 | 3 | 4 = 1;
    if (profile.severity === "RED") {
      matchedEscalation = 4;
    } else if (profile.severity === "ORANGE") {
      matchedEscalation = 3;
    } else if (profile.severity === "YELLOW") {
      matchedEscalation = 2;
    }
    setEscalationLevel(matchedEscalation);

    // If gesture is red severity (emergency repeated wave), trip the critical alarm automatically!
    if (profile.severity === "RED") {
      setIsCriticalAlarmFiring(true);
      setAlarmTriggerSource(`Patient Bedside Gesture: ${profile.name}`);
    }

    // Capture Forensic Incident Automatically
    const newForensic: ForensicIncident = {
      id: "inc-" + Date.now(),
      timestamp: timeStr,
      patientId: currentPatient.id,
      patientName: currentPatient.name,
      vitalsSnapshot: { ...currentPatient.vitals },
      threatLevel: profile.severity,
      reason: `Gesture Communication Action Triggered: [${profile.name}] → Action Recommend: [${profile.action}]`,
      thermalRiskText: `Thermal Index Stable at ${thermalAnomalies.temperature}°C`,
      movementRiskText: `Movement Class: ${activeMovement}. Velocity: standard.`,
      rgbSnapshotColorCode: profile.severity === "RED" ? "#EF4444" : profile.severity === "ORANGE" ? "#f97316" : "#eab308",
      thermalSnapshotColorCode: "#F59E0B",
      acknowledged: profile.severity === "GREEN" || profile.severity === "YELLOW",
      ackBy: profile.severity === "RED" || profile.severity === "ORANGE" ? undefined : "System Auto-Registered",
      resolutionStatus: profile.severity === "RED" ? "Active Alarm" : profile.severity === "ORANGE" ? "Escalated" : "Resolved & Signed Off",
      severityRank: profile.severity === "RED" ? 4 : profile.severity === "ORANGE" ? 3 : 2
    };

    setIncidents(prev => [newForensic, ...prev].slice(0, 30));

    // Write into logs console
    setDecisionalLogs(prev => [
      ...prev,
      `[${timeStr}] 🖐️ SIGN RECOGNITION LOCK: "${profile.name.toUpperCase()}" Recognized (Confidence ${profile.baseConfidence}%). Escalled to lvl ${matchedEscalation}.`
    ].slice(-24));

    // Send upstairs
    if (onDispatchSystemAlert) {
      onDispatchSystemAlert(
        currentPatient,
        `GESTURE: ${profile.name}`,
        Math.round(profile.baseConfidence),
        profile.severity === "RED" ? "critical" : "warning"
      );
    }
  };

  // Manual Alarm Acknowledgement by Nursing Staff
  const handleAcknowledgeAlarm = () => {
    setIsCriticalAlarmFiring(false);
    setSurgicalInflammationSpike(false);
    setInfectionSpike(false);
    setActiveMovement("Stable Positioning");
    setEscalationLevel(1);

    if (soundEnabled) {
      playGuardianBuzzerTone(440, 0.2, 1);
    }

    const timeStr = new Date().toLocaleTimeString();
    
    // Update active snapshots in forensics to resolved
    setIncidents(prev => 
      prev.map(inc => {
        if (!inc.acknowledged) {
          return {
            ...inc,
            acknowledged: true,
            ackBy: "Duty Lead Nurse, SOC-Command",
            ackTime: timeStr,
            resolutionStatus: "Resolved & Signed Off"
          };
        }
        return inc;
      })
    );

    setDecisionalLogs(prev => [
      ...prev,
      `[${timeStr}] ✔️ EMERGENCY OVERLAY ACKNOWLEDGED. Silence broadcast approved by RN Lead.`
    ].slice(-24));
  };

  // Create manual forensic backup snapshot on demand
  const triggerManualBackupSnapshot = () => {
    const timeStr = new Date().toLocaleTimeString();
    
    if (soundEnabled) {
      playGuardianBuzzerTone(800, 0.1, 1);
    }

    const newForensic: ForensicIncident = {
      id: "inc-" + Date.now(),
      timestamp: timeStr,
      patientId: currentPatient.id,
      patientName: currentPatient.name,
      vitalsSnapshot: { ...currentPatient.vitals },
      threatLevel: globalThreatLevel,
      reason: `Manual Forensic Snapshot taken for inspection of ${activeMovement} and Thermal profile.`,
      thermalRiskText: `Surgical site thermal gradient: ${thermalAnomalies.temperature}°C`,
      movementRiskText: `Movement vector tracked: ${activeMovement}`,
      rgbSnapshotColorCode: globalThreatLevel === "RED" ? "#EF4444" : globalThreatLevel === "ORANGE" ? "#f97316" : "#10b981",
      thermalSnapshotColorCode: "#F59E0B",
      acknowledged: true,
      ackBy: "Command Specialist, SOC",
      ackTime: timeStr,
      resolutionStatus: "Resolved & Signed Off",
      severityRank: 1
    };

    setIncidents(prev => [newForensic, ...prev].slice(0, 30));
    setDecisionalLogs(prev => [...prev, `[${timeStr}] 💾 FORENSIC BACKUP SNAPSHOT RECORDED IN TIMELINE HISTORY.`].slice(-24));
  };

  // Clear forensic log store
  const clearForensics = () => {
    setIncidents([]);
    if (soundEnabled) {
      playGuardianBuzzerTone(350, 0.15, 1);
    }
  };

  // Visual classes mapped based on threats
  const threatDesignParams = {
    GREEN: {
      alertBorder: "border-emerald-500/40",
      alertBackground: "bg-emerald-950/20",
      pillBg: "bg-emerald-900 border-emerald-500 text-emerald-400",
      glowRing: "shadow-[0_0_15px_rgba(16,185,129,0.15)]",
      statusText: "System Nominal - Low Risk",
      neonColor: "#10b981"
    },
    YELLOW: {
      alertBorder: "border-yellow-500/40",
      alertBackground: "bg-yellow-950/20",
      pillBg: "bg-yellow-900 border-yellow-500 text-yellow-400",
      glowRing: "shadow-[0_0_15px_rgba(234,179,8,0.15)]",
      statusText: "Pre-Emptive Close Watch",
      neonColor: "#eab308"
    },
    ORANGE: {
      alertBorder: "border-orange-500/60 animate-pulse",
      alertBackground: "bg-orange-950/30",
      pillBg: "bg-orange-900 border-orange-500 text-orange-400",
      glowRing: "shadow-[0_0_20px_rgba(249,115,22,0.25)]",
      statusText: "High Surgical/Neurological Alarm",
      neonColor: "#f97316"
    },
    RED: {
      alertBorder: "border-red-500 animate-pulse ring-2 ring-red-500/40",
      alertBackground: "bg-red-950/40",
      pillBg: "bg-red-950 border-red-500 text-red-500 font-extrabold animate-bounce",
      glowRing: "shadow-[0_0_30px_rgba(239,68,68,0.4)]",
      statusText: "CRITICAL COMPLICATION EMERGENCY",
      neonColor: "#ef4444"
    }
  }[globalThreatLevel];

  return (
    <div 
      className={`w-full bg-slate-950 border rounded-2xl p-5 flex flex-col gap-4 font-sans select-none transition-all duration-300 relative overflow-hidden text-slate-100 ${
        isCriticalAlarmFiring ? "border-red-500 ring-4 ring-red-500/30 shadow-[0_0_40px_rgba(239,68,68,0.25)]" : "border-slate-800"
      }`}
      id="caresync-guardian-secure-soc"
    >
      
      {/* 1. MANDATORY CRITICAL ALARM SYSTEM OVERLAY STROBE */}
      {isCriticalAlarmFiring && (
        <div className="absolute inset-x-0 top-0 z-40 bg-red-950/95 border-b-2 border-red-500 px-4 py-3 flex flex-col sm:flex-row gap-3 items-center justify-between text-white animate-fade-in shadow-[0_10px_30px_rgba(0,0,0,0.8)]">
          
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-red-650 animate-ping">
              <Siren className="h-6 w-6 text-white" />
            </div>
            <div className="flex flex-col">
              <span className="text-[9px] font-mono leading-none text-red-300 font-black uppercase tracking-widest animate-pulse">
                CRITICAL INTRUSION THREAT ALERT DETECTED
              </span>
              <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5 mt-1">
                <ShieldAlert className="h-4.5 w-4.5 text-yellow-450 animate-bounce" />
                {alarmTriggerSource || "Complication Spillover Detected"}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="px-2.5 py-1 rounded bg-[#EF4444]/20 hover:bg-[#EF4444]/30 border border-[#EF4444]/40 text-xs font-mono uppercase transition"
              title={soundEnabled ? "Silence Buzz" : "Enable Sound Track"}
            >
              {soundEnabled ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={handleAcknowledgeAlarm}
              className="px-5 py-2.5 bg-white text-black hover:bg-slate-105 active:scale-95 text-xs font-black uppercase tracking-widest rounded-lg transition duration-150 shadow-[0_4px_12px_rgba(255,255,255,0.4)] cursor-pointer"
              id="btn-manual-ack-guardian-alarm"
            >
              Acknowledge & Mute Alarm
            </button>
          </div>
        </div>
      )}

      {/* Cyber Grid Background lines */}
      <div className="absolute inset-0 pointer-events-none opacity-5 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:15px_15px]" />

      {/* HEADER SECTION DECORATED */}
      <div className="flex items-center justify-between border-b border-slate-900 pb-3.5 relative z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-red-950/30 border border-red-500/50 flex items-center justify-center text-red-500 shadow-md">
            <Shield className="h-5 w-5 font-bold animate-pulse text-red-500" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-black text-rose-50 tracking-wider flex items-center gap-1.5 uppercase font-sans">
                CareSync Guardian AI
                <span className="text-[10px] font-mono text-[#4DA3FF] tracking-normal font-semibold lowercase">v4.0 SOC Pro</span>
              </h3>
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
              </span>
            </div>
            <p className="text-[9px] uppercase font-mono text-zinc-400 tracking-widest">
              THERMAL EMERGENCY SURVEILLANCE & SIGN INTELLIGENCE PLATFORM
            </p>
          </div>
        </div>

        {/* Action Controls Header */}
        <div className="flex items-center gap-2">
          {/* Simulation Toggle Speed */}
          <button
            onClick={() => setSimulationSpeed(prev => prev === "standard" ? "boosted" : "standard")}
            className={`px-2 py-1 rounded text-[8px] font-mono uppercase tracking-wider border cursor-pointer transition ${
              simulationSpeed === "boosted" 
                ? "bg-[#4DA3FF]/20 border-[#4DA3FF] text-[#4DA3FF] animate-pulse" 
                : "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300"
            }`}
            title="Toggle simulation feed sweep clock frequency"
          >
            Clock: {simulationSpeed}
          </button>
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-1.5 rounded-lg border transition cursor-pointer ${
              soundEnabled
                ? "bg-slate-900 border-slate-700 text-[#4DA3FF]"
                : "bg-slate-950 border-slate-850 text-slate-600 hover:text-slate-400"
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* CORE 3-WAY WORKSPACE TABS */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl relative z-10">
        <button
          onClick={() => {
            setActiveWorkspaceTab("thermal");
            if (soundEnabled) playGuardianBuzzerTone(880, 0.08, 1);
          }}
          className={`py-2 text-[10px] uppercase font-bold tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeWorkspaceTab === "thermal"
              ? "bg-[#EF4444] text-white shadow-lg shadow-red-500/20"
              : "text-slate-400 hover:text-white"
          }`}
          id="tab-guardian-thermal-feeder"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>Thermal Vision</span>
        </button>

        <button
          onClick={() => {
            setActiveWorkspaceTab("movement");
            if (soundEnabled) playGuardianBuzzerTone(880, 0.08, 1);
          }}
          className={`py-2 text-[10px] uppercase font-bold tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeWorkspaceTab === "movement"
              ? "bg-[#4DA3FF] text-slate-950 shadow-lg shadow-sky-500/20 font-bold"
              : "text-slate-400 hover:text-white"
          }`}
          id="tab-guardian-posture-feeder"
        >
          <Scan className="h-3.5 w-3.5" />
          <span>Pose (MediaPipe)</span>
        </button>

        <button
          onClick={() => {
            setActiveWorkspaceTab("gestures");
            if (soundEnabled) playGuardianBuzzerTone(880, 0.08, 1);
          }}
          className={`py-2 text-[10px] uppercase font-bold tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeWorkspaceTab === "gestures"
              ? "bg-teal-500 text-slate-950 shadow-lg shadow-emerald-500/20 font-bold"
              : "text-slate-400 hover:text-white"
          }`}
          id="tab-guardian-sign-feeder"
        >
          <Dna className="h-3.5 w-3.5" />
          <span>Sign Language</span>
        </button>
      </div>

      {/* PRIMARY SOC DISPLAYS OVERVIEW GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 relative z-10">
        
        {/* VIEWPORT 1: REAL-TIME OVERLAY RENDERING (COMPUTERS VISION LABS) */}
        <div className="bg-slate-950 border border-slate-900 rounded-xl p-3.5 flex flex-col gap-3 relative">
          
          <div className="flex items-center justify-between border-b border-slate-900 pb-2">
            <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest flex items-center gap-1 font-bold">
              <Video className="h-3.5 w-3.5 text-cyan-400" />
              {activeWorkspaceTab === "thermal" ? "FLIR Longwave Thermal Feed" : "MediaPipe Active Tracker Frame"}
            </span>
            <span className="text-[9px] font-mono bg-slate-900 px-2 py-0.5 rounded text-slate-500">
              {activeWorkspaceTab === "thermal" ? "COM_0_IR" : "MP_POSE_v42"}
            </span>
          </div>

          {/* DYNAMIC VISION BOX FRAME OVERLAY */}
          <div className="relative aspect-video bg-black/60 outline outline-1 outline-slate-850 rounded-lg overflow-hidden flex items-center justify-center group">
            
            {/* HUD Scan Line Beam moving */}
            <div 
              className="absolute left-0 right-0 h-0.5 bg-[#4DA3FF]/40 pointer-events-none z-10"
              style={{ 
                top: `${vibrationPhase}%`,
                boxShadow: "0 0 10px rgba(14, 165, 233, 0.5)"
              }} 
            />

            {activeWorkspaceTab === "thermal" ? (
              /* THERMAL HEATMAP SIMULATOR DYNAMIC CANVAS DRAWING */
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(67,56,202,0.9)_0%,rgba(30,27,75,0.95)_50%,rgba(17,24,39,1)_100%)] flex flex-col items-center justify-center relative">
                
                {/* Hotspot indicator representing surgical incisions or inflammatory signature */}
                <div 
                  className={`absolute w-12 h-12 border-2 border-red-500 rounded-full flex items-center justify-center transition-all duration-300 ${
                    surgicalInflammationSpike ? "bg-red-500/40 animate-ping opacity-90" : "bg-red-500/10 opacity-40"
                  }`}
                  style={{ top: "45%", left: "52%" }}
                />

                <div 
                  className={`absolute w-8 h-8 rounded-full border border-red-500 flex items-center justify-center bg-radial ${
                    surgicalInflammationSpike ? "text-red-400 font-extrabold" : "text-amber-500"
                  }`}
                  style={{ top: "47%", left: "54%" }}
                >
                  <Thermometer className={`h-4.5 w-4.5 ${surgicalInflammationSpike ? "animate-bounce" : ""}`} />
                  <span className="absolute -bottom-4 text-[7px] font-mono bg-black rounded px-1 text-white border border-slate-800">
                    {thermalAnomalies.temperature}°C
                  </span>
                </div>

                {/* Sub-metabolic general heat signature mapping */}
                <div className="absolute top-10 left-8 flex flex-col gap-1 items-start font-mono text-[7px] bg-slate-900/90 border border-slate-800 p-1.5 rounded text-orange-400 leading-none">
                  <span>TR_01_WRIST: 35.8°C</span>
                  <span>TR_02_MED: 36.9°C</span>
                  <span>TR_03_CRITICAL: {thermalAnomalies.temperature}°C</span>
                </div>

                {/* Legend display bottom scale */}
                <div className="absolute bottom-1.5 right-2 flex items-center gap-1 font-mono text-[6px] text-slate-400">
                  <span className="text-blue-500 font-bold">BLUE[25°C]</span>
                  <div className="w-8 h-1 bg-gradient-to-r from-blue-600 via-amber-500 to-red-650" />
                  <span className="text-red-500 font-bold">RED[41°C]</span>
                </div>
              </div>
            ) : activeWorkspaceTab === "movement" ? (
              /* RGB + SKELETAL OVERLAYS (MEDIAPIPE POSE 33-JOINT METRICS) */
              <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center relative">
                
                {/* Skeleton wireframe rendering */}
                <svg viewBox="0 0 100 80" className="w-full h-full absolute inset-0 text-sky-400 opacity-90">
                  {/* Connect standard head-shoulder-hip joints */}
                  {(() => {
                    const skew = Math.sin(vibrationPhase / 10) * MOVEMENT_PROFILES[activeMovement].jointMovementMultiplier * 0.5;
                    // Position offsets based on movement classes
                    let spineY = 40;
                    let leftArmY = 32;
                    let rightArmY = 32;
                    let hipY = 60;

                    if (activeMovement === "Bed Exit Attempt") {
                      spineY = 25; leftArmY = 15; rightArmY = 22; hipY = 50;
                    } else if (activeMovement === "Sudden Collapse") {
                      spineY = 68; leftArmY = 70; rightArmY = 72; hipY = 74;
                    } else if (activeMovement === "Somatic Seizure" || activeMovement === "Clonic Convulsions") {
                      spineY = 40 + skew; leftArmY = 32 + skew * 2; rightArmY = 30 - skew * 2; hipY = 60 + skew * 1.5;
                    }

                    return (
                      <g stroke={globalThreatLevel === "RED" ? "#f87171" : globalThreatLevel === "ORANGE" ? "#f97316" : "#0ea5e9"} strokeWidth="1.2" opacity="0.8">
                        {/* Shivering jitter overlay */}
                        <line x1="50" y1="20" x2="50" y2={spineY} /> {/* Spine */}
                        <line x1="50" y1="28" x2="32" y2={leftArmY} /> {/* Left upper body */}
                        <line x1="50" y1="28" x2="68" y2={rightArmY} /> {/* Right upper body */}
                        <line x1="50" y1={spineY} x2="40" y2={hipY} /> {/* Left leg link */}
                        <line x1="50" y1={spineY} x2="60" y2={hipY} /> {/* Right leg link */}
                        
                        {/* Joint nodes */}
                        <circle cx="50" cy="20" r="3" fill="#ffffff" stroke="#000" strokeWidth="0.8" /> {/* Head */}
                        <circle cx="50" cy="28" r="1.8" fill="#10b981" />
                        <circle cx="32" cy={leftArmY} r="2" fill="#ef4444" />
                        <circle cx="68" cy={rightArmY} r="2" fill="#ef4444" />
                        <circle cx="40" cy={hipY} r="1.8" fill="#0ea5e9" />
                        <circle cx="60" cy={hipY} r="1.8" fill="#0ea5e9" />
                      </g>
                    );
                  })()}
                </svg>

                <div className="absolute top-2 left-2 bg-slate-900/80 px-2 py-0.5 rounded text-[8px] font-mono text-cyan-400">
                  Pose Index Value: {(MOVEMENT_PROFILES[activeMovement].jointMovementMultiplier * 10).toFixed(1)}Hz
                </div>
              </div>
            ) : (
              /* GESTURES TAB (MEDIAPIPE HANDS CORE 21 LANDMARKS OVERLAY) */
              <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center relative">
                
                <svg viewBox="0 0 100 100" className="w-full h-full absolute inset-0">
                  {/* Connect hand landmark nodes vectors */}
                  {(() => {
                    const profile = GESTURE_PROFILES[activeGesture];
                    const pts = profile.landmarks;
                    const strokeColor = profile.severity === "RED" ? "#f87171" : profile.severity === "ORANGE" ? "#fb923c" : "#10b981";
                    
                    return (
                      <g stroke={strokeColor} strokeWidth="1.0" strokeLinecap="round" opacity="0.9">
                        {/* Metacarpal links */}
                        <line x1={pts[0].x} y1={pts[0].y} x2={pts[1].x} y2={pts[1].y} />
                        <line x1={pts[0].x} y1={pts[0].y} x2={pts[5].x} y2={pts[5].y} />
                        <line x1={pts[0].x} y1={pts[0].y} x2={pts[17].x} y2={pts[17].y} />
                        
                        <line x1={pts[5].x} y1={pts[5].y} x2={pts[9].x} y2={pts[9].y} />
                        <line x1={pts[9].x} y1={pts[9].y} x2={pts[13].x} y2={pts[13].y} />
                        <line x1={pts[13].x} y1={pts[13].y} x2={pts[17].x} y2={pts[17].y} />

                        {/* Thumb */}
                        <line x1={pts[1].x} y1={pts[1].y} x2={pts[2].x} y2={pts[2].y} />
                        <line x1={pts[2].x} y1={pts[2].y} x2={pts[3].x} y2={pts[3].y} />
                        <line x1={pts[3].x} y1={pts[3].y} x2={pts[4].x} y2={pts[4].y} />

                        {/* Finger Index */}
                        <line x1={pts[5].x} y1={pts[5].y} x2={pts[6].x} y2={pts[6].y} />
                        <line x1={pts[6].x} y1={pts[6].y} x2={pts[7].x} y2={pts[7].y} />
                        <line x1={pts[7].x} y1={pts[7].y} x2={pts[8].x} y2={pts[8].y} />

                        {/* Middle */}
                        <line x1={pts[9].x} y1={pts[9].y} x2={pts[10].x} y2={pts[10].y} />
                        <line x1={pts[10].x} y1={pts[10].y} x2={pts[11].x} y2={pts[11].y} />
                        <line x1={pts[11].x} y1={pts[11].y} x2={pts[12].x} y2={pts[12].y} />

                        {/* Ring */}
                        <line x1={pts[13].x} y1={pts[13].y} x2={pts[14].x} y2={pts[14].y} />
                        <line x1={pts[14].x} y1={pts[14].y} x2={pts[15].x} y2={pts[15].y} />
                        <line x1={pts[15].x} y1={pts[15].y} x2={pts[16].x} y2={pts[16].y} />

                        {/* Pinky */}
                        <line x1={pts[17].x} y1={pts[17].y} x2={pts[18].x} y2={pts[18].y} />
                        <line x1={pts[18].x} y1={pts[18].y} x2={pts[19].x} y2={pts[19].y} />
                        <line x1={pts[19].x} y1={pts[19].y} x2={pts[20].x} y2={pts[20].y} />

                        {/* Landmark circles */}
                        {pts.map((p, idx) => (
                          <circle 
                            key={idx} 
                            cx={p.x} 
                            cy={p.y} 
                            r={[4,8,12,16,20].includes(idx) ? 2.5 : 1.5} 
                            fill={[4,8,12,16,20].includes(idx) ? "#ffffff" : strokeColor} 
                            stroke="#000" 
                            strokeWidth="0.5" 
                          />
                        ))}
                      </g>
                    );
                  })()}
                </svg>

                <div className="absolute top-2 left-2 bg-slate-900/80 px-2 py-0.5 rounded text-[8px] font-mono text-teal-400">
                  Hand Model: locked 99% accuracy
                </div>
              </div>
            )}

            {/* Simulated overlay grid box limits */}
            <div className="absolute inset-x-0 bottom-0 bg-slate-950/80 border-t border-slate-900 p-2 text-center text-[9px] font-mono select-text flex items-center justify-between text-zinc-400">
              <span className="truncate max-w-[70%]">
                {activeWorkspaceTab === "thermal" 
                  ? `Surgical site index: ${thermalAnomalies.description}` 
                  : activeWorkspaceTab === "movement" 
                    ? `Physical Posture state: ${MOVEMENT_PROFILES[activeMovement].reasoning}` 
                    : `Recognized Action: ${GESTURE_PROFILES[activeGesture].action}`}
              </span>
              <button
                onClick={triggerManualBackupSnapshot}
                className="bg-slate-900 hover:bg-slate-800 text-[#4DA3FF] px-2 py-0.5 border border-slate-800 rounded font-mono uppercase text-[8px] transition"
              >
                Save Frame
              </button>
            </div>

          </div>

          {/* Quick interactive parameters tweaking for testing */}
          <div className="grid grid-cols-2 gap-2 bg-slate-900/40 border border-slate-900 p-3 rounded-xl">
            {activeWorkspaceTab === "thermal" ? (
              <>
                <div className="flex flex-col">
                  <span className="text-[7.5px] font-mono uppercase tracking-wider text-slate-500">Local Incant Hotspot</span>
                  <button
                    onClick={() => {
                      setSurgicalInflammationSpike(!surgicalInflammationSpike);
                      if (soundEnabled) playGuardianBuzzerTone(700, 0.1);
                    }}
                    className={`mt-1 py-1.5 px-3 rounded text-[9px] font-mono font-bold uppercase transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      surgicalInflammationSpike 
                        ? "bg-red-900 border-red-500 text-red-100" 
                        : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>Post-op Inflame</span>
                  </button>
                </div>
                
                <div className="flex flex-col">
                  <span className="text-[7.5px] font-mono uppercase tracking-wider text-slate-500">Invasive Temp Spike</span>
                  <button
                    onClick={() => {
                      setInfectionSpike(!infectionSpike);
                      if (soundEnabled) playGuardianBuzzerTone(700, 0.1);
                    }}
                    className={`mt-1 py-1.5 px-3 rounded text-[9px] font-mono font-bold uppercase transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      infectionSpike 
                        ? "bg-orange-900 border-orange-500 text-orange-100 animate-pulse" 
                        : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    <Thermometer className="h-3.5 w-3.5" />
                    <span>Systemic Infection</span>
                  </button>
                </div>
              </>
            ) : activeWorkspaceTab === "movement" ? (
              <div className="col-span-2 flex flex-col gap-1.5">
                <span className="text-[8px] font-mono uppercase tracking-wider text-slate-500 block">
                  Click to simulate physical movement classes
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {(Object.keys(MOVEMENT_PROFILES) as GuardianMovementType[]).map((mv) => {
                    const isActive = activeMovement === mv;
                    const details = MOVEMENT_PROFILES[mv];
                    let coloring = "bg-slate-900 text-slate-400 border-slate-800";
                    if (isActive) {
                      coloring = details.threatLevel === "RED" 
                        ? "bg-red-950 border-red-500 text-red-400 font-bold" 
                        : details.threatLevel === "ORANGE" 
                          ? "bg-orange-850 border-orange-500 text-orange-400 font-bold" 
                          : "bg-emerald-950 border-emerald-500 text-emerald-400 font-bold";
                    }

                    return (
                      <button
                        key={mv}
                        onClick={() => {
                          setActiveMovement(mv);
                          if (soundEnabled) playGuardianBuzzerTone(800, 0.06);
                        }}
                        className={`text-[7px] font-mono p-1 border rounded truncate transition cursor-pointer text-center ${coloring}`}
                        title={mv}
                      >
                        {mv.replace(" Positioning", "").replace(" Movement", "").replace(" Distress", "").replace(" Attempt", "")}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="col-span-2 flex flex-col gap-1.5">
                <span className="text-[8px] font-mono uppercase tracking-wider text-slate-500 block">
                  Select key communication gestures to fire clinical triage requests
                </span>
                <div className="grid grid-cols-4 gap-1" id="btn-gestures-trigger-deck">
                  {(Object.keys(GESTURE_PROFILES) as GuardianGestureType[]).map((gst) => {
                    const isActive = activeGesture === gst;
                    const profile = GESTURE_PROFILES[gst];
                    let coloring = "bg-slate-950 text-slate-400 border-slate-850 hover:bg-slate-900";
                    
                    if (isActive) {
                      coloring = profile.severity === "RED"
                        ? "bg-red-950 border-red-500 text-red-400 font-bold animate-pulse"
                        : profile.severity === "ORANGE"
                          ? "bg-orange-950 border-orange-500 text-orange-400 font-bold"
                          : "bg-teal-950/40 border-teal-500 text-teal-400 font-bold";
                    }

                    return (
                      <button
                        key={gst}
                        onClick={() => dispatchActiveGestureAction(gst)}
                        className={`text-[8px] font-mono p-1 rounded border flex items-center justify-center gap-0.5 min-w-0 tracking-tight transition cursor-pointer ${coloring}`}
                        title={`${gst}: ${profile.action}`}
                      >
                        <span className="shrink-0">{profile.icon}</span>
                        <span className="truncate">{gst.replace("Point To ", "Point ").replace("Play ", "")}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

        </div>

        {/* VIEWPORT 2: FUSION CLOUD METRICS & INTEGRATED ESCALED RADAR */}
        <div className="flex flex-col gap-3">
          
          {/* FUSION ENG GAUGE CARD */}
          <div className="bg-slate-950 border border-slate-900 p-4 rounded-xl flex flex-col gap-3 relative">
            <span className="text-[9px] font-mono text-cyan-400 uppercase tracking-widest block font-bold">
              Thermal + Movement + Vitals Fusion Engine
            </span>

            <div className="flex items-center gap-4">
              
              {/* Giant risk meter dial */}
              <div className="relative w-24 h-24 shrink-0 bg-slate-900/60 rounded-full border border-slate-800 flex flex-col items-center justify-center overflow-hidden">
                <div className="absolute inset-0 pointer-events-none opacity-[0.1] bg-[radial-gradient(#4da3ff_1px,transparent_1px)] bg-[size:6px_6px]" />
                <span className="text-[7.5px] uppercase font-mono text-zinc-500 tracking-wider">Risk Index</span>
                <h1 className={`text-4.5xl font-extrabold tracking-tighter leading-none mt-1 ${
                  compositeRiskScore > 75 ? "text-red-500" : compositeRiskScore > 40 ? "text-amber-500" : "text-emerald-400"
                }`}>
                  {compositeRiskScore}
                </h1>
                <span className="text-[7px] font-mono text-slate-400 uppercase leading-none mt-0.5">/ 100 max</span>
              </div>

              {/* Composition parameters detail grid */}
              <div className="flex-1 flex flex-col gap-1.5 justify-center min-w-0">
                <div className="flex items-center justify-between text-[9px]">
                  <span className="text-zinc-500">Pose Movement Risk:</span>
                  <span className="font-mono text-white font-bold">{MOVEMENT_PROFILES[activeMovement].riskScore}%</span>
                </div>
                <div className="flex items-center justify-between text-[9px]">
                  <span className="text-zinc-500">Thermal Inflame Hazard:</span>
                  <span className="font-mono text-red-400 font-bold">+{Math.round(Math.max(0, (thermalAnomalies.temperature - 36.8) * 12))}%</span>
                </div>
                <div className="flex items-center justify-between text-[9px]">
                  <span className="text-zinc-500">Live Vitals Degradation:</span>
                  <span className="font-mono text-[#4DA3FF] font-bold">
                    {currentPatient.vitals.spo2 < 92 ? "Acute (-18%)" : "Healthy (0%)"}
                  </span>
                </div>
                
                {/* Composite meter risk status line bar indicator */}
                <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden mt-1">
                  <div 
                    className="h-full transition-all duration-300 bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500"
                    style={{ width: `${compositeRiskScore}%` }}
                  />
                </div>
              </div>

            </div>

            {/* STATUS CLASSIFICATION PANEL LINK */}
            <div className={`p-2 rounded-lg border flex items-center justify-between ${threatDesignParams.alertBorder} ${threatDesignParams.alertBackground} transition duration-300`}>
              <div className="flex items-center gap-1.5">
                <AlertCircle className={`h-4 w-4 ${globalThreatLevel === "RED" ? "text-red-500 animate-spin" : "text-amber-500"}`} />
                <span className="text-[10px] uppercase font-mono text-slate-300">
                  CRITICAL INDEX REASON: <strong className="text-white ml-1">{threatDesignParams.statusText}</strong>
                </span>
              </div>
              <span className={`px-2 py-0.5 text-[8.5px] font-mono uppercase tracking-widest rounded ${threatDesignParams.pillBg}`}>
                {globalThreatLevel}
              </span>
            </div>

          </div>

          {/* EMERGENCY ESCALATION PROGRESS ENGINE PANEL */}
          <div className="bg-slate-950 border border-slate-900 p-4 rounded-xl flex flex-col gap-2 relative">
            
            <div className="flex items-center justify-between border-b border-slate-900 pb-1.5">
              <span className="text-[9px] font-mono text-cyan-400 uppercase tracking-widest font-bold">
                Emergency escalation pipeline matrix
              </span>
              <span className="text-[8px] font-mono text-zinc-500">Active Lvl: {escalationLevel} / 4</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 mt-1" id="escalation-interactive-shuttle">
              {[
                { lvl: 1, label: "Duty Nurse", desc: "Local SMS Alert" },
                { lvl: 2, label: "Ward Station", desc: "Central Display Dashboard" },
                { lvl: 3, label: "Senior Nurse", desc: "Pager Pushed" },
                { lvl: 4, label: "ERT Team", desc: "CRITICAL RECOGNITION ALARM" }
              ].map((step) => {
                const isActive = escalationLevel >= step.lvl;
                let stepColor = "border-slate-800 bg-slate-950 text-slate-500";
                
                if (isActive) {
                  stepColor = step.lvl === 4 
                    ? "border-red-500 bg-red-950/20 text-red-400 animate-pulse font-bold" 
                    : step.lvl === 3 
                      ? "border-orange-500 bg-orange-950/25 text-orange-400 font-bold" 
                      : "border-sky-500 bg-slate-900 text-sky-400";
                }

                return (
                  <div 
                    key={step.lvl}
                    className={`p-2 border rounded-lg text-center font-mono flex flex-col justify-between transition-all duration-300 ${stepColor}`}
                  >
                    <span className="text-[8px] uppercase tracking-wider font-extrabold leading-tight">{step.label}</span>
                    <span className="text-[6px] text-zinc-400 mt-1 uppercase leading-none block line-clamp-2">{step.desc}</span>
                    <div className="w-full h-1 bg-black rounded-full overflow-hidden mt-2">
                      <div className={`h-full ${isActive ? (step.lvl === 4 ? "bg-red-505" : "bg-sky-450") : "bg-slate-900"}`} style={{ width: "100%" }} />
                    </div>
                  </div>
                );
              })}
            </div>

          </div>

        </div>

      </div>

      {/* REAL-TIME DECISION TELEMETRY STREAM FEED */}
      <div className="bg-slate-950 border border-slate-900 p-3.5 rounded-xl flex flex-col gap-1.5 relative z-10" id="decisional-feed-block">
        <span className="text-[8.5px] font-mono text-slate-500 uppercase tracking-widest block border-b border-slate-900 pb-1 mb-1">
          Cybernetic SOC intelligence trace feed
        </span>
        <div className="h-24 overflow-y-auto select-text font-mono text-[8px] text-slate-400 leading-normal flex flex-col gap-0.5 pr-1.5 scrollbar-thin scrollbar-thumb-slate-800">
          {decisionalLogs.map((log, index) => (
            <div key={index} className="truncate select-text">
              <span className="text-slate-700 mr-1.5">$</span>
              <span className={log.includes("⚠️") || log.includes("CRITICAL") ? "text-red-400 font-black" : log.includes("MANDATORY") ? "text-yellow-400 font-bold" : "text-slate-300"}>
                {log}
              </span>
            </div>
          ))}
          <div ref={consoleBottomRef} />
        </div>
      </div>

      {/* RENDER INCIDENT FORENSIC HISTORICAL STATS COUPLING */}
      <div className="bg-slate-950 border border-slate-900 p-4 rounded-xl flex flex-col gap-3 relative z-10" id="incidents-forensics-chronology">
        
        <div className="flex items-center justify-between border-b border-slate-900 pb-2">
          <div className="flex items-center gap-1.5">
            <History className="h-4 w-4 text-rose-500" />
            <h4 className="text-xs font-bold text-slate-200 uppercase tracking-widest font-sans">
              Critical incident forensics archive logs
            </h4>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={triggerManualBackupSnapshot}
              className="text-[8px] font-mono uppercase bg-slate-900 text-teal-400 px-2 py-0.5 rounded border border-slate-800 hover:bg-slate-800 cursor-pointer transition"
            >
              Manual Log Snapshot
            </button>
            {incidents.length > 0 && (
              <button
                onClick={clearForensics}
                className="text-[8px] font-mono uppercase text-rose-500 hover:text-red-400 cursor-pointer bg-transparent border-none py-0.5"
                title="Flush forensic database"
              >
                Clear Timeline
              </button>
            )}
          </div>
        </div>

        {/* TIMELINE INCIDENTS STREAM */}
        <div className="h-40 overflow-y-auto flex flex-col gap-2 pr-1.5 scrollbar-thin scrollbar-thumb-slate-900">
          {incidents.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-900/10 border border-dashed border-slate-900 rounded-lg">
              <Compass className="h-6 w-6 text-slate-700 animate-spin" style={{ animationDuration: "15s" }} />
              <span className="text-[10px] font-mono text-zinc-500 uppercase mt-2 tracking-wider">No clinical incidents recorded</span>
            </div>
          ) : (
            incidents.map((inc) => {
              const borderTheme = {
                GREEN: "border-emerald-900 bg-emerald-950/10 hover:bg-emerald-950/20 text-emerald-400",
                YELLOW: "border-yellow-900 bg-yellow-950/10 hover:bg-yellow-950/20 text-yellow-400",
                ORANGE: "border-orange-950 bg-orange-950/20 hover:bg-orange-950/30 text-orange-400",
                RED: "border-red-900/60 bg-red-950/30 hover:bg-red-950/40 text-red-400"
              }[inc.threatLevel];

              return (
                <div 
                  key={inc.id} 
                  className={`border rounded-lg p-3 text-xs flex flex-col gap-2 transition duration-200 ${borderTheme}`}
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1 border-b border-black/30 pb-1.5">
                    <span className="text-[8px] font-mono font-bold uppercase tracking-widest text-[#4DA3FF]">
                      🚨 SNAP_FILE: {inc.id.toUpperCase()}
                    </span>
                    <div className="flex items-center gap-1.5 font-mono text-[9px] text-zinc-500 scale-95 origin-right">
                      <span>{inc.timestamp}</span>
                      <span className="w-1 h-1 bg-zinc-600 rounded-full" />
                      <span className="bg-slate-900 px-1 rounded uppercase font-bold text-white">Bed {inc.patientId}</span>
                    </div>
                  </div>

                  <p className="text-[10px] text-zinc-100 font-bold leading-normal">
                    {inc.reason}
                  </p>

                  {/* Dual Micro Snapshot icons */}
                  <div className="grid grid-cols-2 gap-2 my-1">
                    <div className="bg-black/40 px-2 py-1 rounded text-[8px] font-mono text-zinc-400 flex items-center justify-between">
                      <span>Pose: {inc.movementRiskText}</span>
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: inc.rgbSnapshotColorCode }} />
                    </div>
                    <div className="bg-black/40 px-2 py-1 rounded text-[8px] font-mono text-zinc-200 flex items-center justify-between">
                      <span>FLIR: {inc.thermalRiskText}</span>
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: inc.thermalSnapshotColorCode }} />
                    </div>
                  </div>

                  {/* Nurse Signature and status */}
                  <div className="flex items-center justify-between text-[8px] font-mono bg-black/50 p-1.5 rounded-md border border-white/5 mt-1">
                    <div className="flex items-center gap-1">
                      {inc.acknowledged ? (
                        <>
                          <CheckCircle className="h-3 w-3 text-emerald-400 shrink-0" />
                          <span className="text-zinc-400">ACK BY Lead: <span className="text-emerald-400 font-bold font-mono text-[8.5px] uppercase">{inc.ackBy}</span></span>
                        </>
                      ) : (
                        <>
                          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping inline-block shrink-0" />
                          <span className="text-red-400 font-bold">AWAITING CLINIC ACKNOWLEDGEMENT</span>
                        </>
                      )}
                    </div>

                    <span className={`px-1.5 py-0.2 px-2 py-0.5 rounded uppercase font-bold text-[8px] text-zinc-300 bg-slate-900 border ${
                      inc.acknowledged ? "border-emerald-900 text-emerald-400" : "border-red-900 text-red-400"
                    }`}>
                      {inc.resolutionStatus}
                    </span>
                  </div>

                </div>
              );
            })
          )}
        </div>

      </div>

    </div>
  );
}
