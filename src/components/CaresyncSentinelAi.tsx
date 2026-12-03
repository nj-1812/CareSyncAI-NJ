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
  TrendingUp, 
  Volume2, 
  VolumeX, 
  Bell, 
  Cpu, 
  Zap, 
  Scan, 
  AlertCircle,
  Video,
  Sparkles,
  History,
  CheckCircle2,
  Lock
} from "lucide-react";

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
}

interface CareSyncSentinelAiProps {
  currentPatient: Patient;
  onDispatchSystemAlert?: (patient: Patient, vitalKey: string, val: number, severity: "warning" | "critical") => void;
}

// SURVEILLANCE DEFINITIONS
export type SentinelActivityType = 
  | "Normal Patient Activity"
  | "Hyperactivity"
  | "Agitation"
  | "Seizure-like Movement"
  | "Convulsions"
  | "Repeated Body Spasms"
  | "Bed Exit Attempts"
  | "Fall Attempts"
  | "Collapse Events"
  | "Respiratory Distress"
  | "Unusual Inactivity"
  | "Sudden Unconsciousness";

interface ActivityProfile {
  type: SentinelActivityType;
  riskScore: number;
  confidence: number;
  threatLevel: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  reasoning: string;
  vibrationMultiplier: number;
}

const ACTIVITY_PROFILES: Record<SentinelActivityType, ActivityProfile> = {
  "Normal Patient Activity": {
    type: "Normal Patient Activity",
    riskScore: 8,
    confidence: 98.4,
    threatLevel: "GREEN",
    reasoning: "Symmetrical supine posture. Natural minor respiration-related chest excursion. Extremities positioning consistent with rest cycle standard.",
    vibrationMultiplier: 1.0
  },
  "Hyperactivity": {
    type: "Hyperactivity",
    riskScore: 38,
    confidence: 91.2,
    threatLevel: "YELLOW",
    reasoning: "Patient exhibiting repetitive random upper limb displacement. Disrupted sleeping patterns. Increased motion vector count on bedroom telemetry.",
    vibrationMultiplier: 3.5
  },
  "Agitation": {
    type: "Agitation",
    riskScore: 48,
    confidence: 89.6,
    threatLevel: "YELLOW",
    reasoning: "Repeated turning and tossing. Spasmodic limb alignment. Accelerated respiratory cycle coupled with high-frequency head rotation.",
    vibrationMultiplier: 4.5
  },
  "Seizure-like Movement": {
    type: "Seizure-like Movement",
    riskScore: 92,
    confidence: 95.8,
    threatLevel: "RED",
    reasoning: "Profound high-frequency spatiotemporal muscle oscillations. Vision AI locked onto synchronous high-amplitude tremors in all four limbs matching classic clonic seizure patterns.",
    vibrationMultiplier: 12.0
  },
  "Convulsions": {
    type: "Convulsions",
    riskScore: 96,
    confidence: 96.4,
    threatLevel: "RED",
    reasoning: "Rhythmic rapid somatic contractions. Sustained hyperextension of back muscles with airway stability risk index spiked.",
    vibrationMultiplier: 15.0
  },
  "Repeated Body Spasms": {
    type: "Repeated Body Spasms",
    riskScore: 78,
    confidence: 90.2,
    threatLevel: "ORANGE",
    reasoning: "Uncoordinated high-amplitude torso flexions. Periodic localized motor spikes. Monitor for transition into continuous convulsive state.",
    vibrationMultiplier: 8.0
  },
  "Bed Exit Attempts": {
    type: "Bed Exit Attempts",
    riskScore: 90,
    confidence: 93.5,
    threatLevel: "RED",
    reasoning: "Patient torso angle transitioned past 65 degrees. Extremities moving past bed-rail plane. High hazard correlation for unassisted fall event.",
    vibrationMultiplier: 5.5
  },
  "Fall Attempts": {
    type: "Fall Attempts",
    riskScore: 95,
    confidence: 92.1,
    threatLevel: "RED",
    reasoning: "Limb centroid displacement out of patient support boundaries. Significant acceleration downward. Safety margin crashed.",
    vibrationMultiplier: 9.0
  },
  "Collapse Events": {
    type: "Collapse Events",
    riskScore: 100,
    confidence: 98.2,
    threatLevel: "RED",
    reasoning: "Sudden vertical displacement followed by total cessation of deliberate postural tone. Torso at rest in floor plane coordinates.",
    vibrationMultiplier: 11.0
  },
  "Respiratory Distress": {
    type: "Respiratory Distress",
    riskScore: 82,
    confidence: 94.7,
    threatLevel: "ORANGE",
    reasoning: "Accessory breathing muscle recruitment. Visible chest wall retraction and extreme abdominal breathing rate discrepancy logged by RGB-D sensor.",
    vibrationMultiplier: 2.0
  },
  "Unusual Inactivity": {
    type: "Unusual Inactivity",
    riskScore: 32,
    confidence: 85.3,
    threatLevel: "YELLOW",
    reasoning: "Zero motion vector detections over 180 seconds. Absence of micro-vibrations representing deliberate posture corrections.",
    vibrationMultiplier: 0.1
  },
  "Sudden Unconsciousness": {
    type: "Sudden Unconsciousness",
    riskScore: 95,
    confidence: 94.2,
    threatLevel: "RED",
    reasoning: "Precipitous collapse of neck and facial muscle tone. Static horizontal alignment. Absence of protective airway reflexes.",
    vibrationMultiplier: 0.0
  }
};

// GESTURE DEFINITIONS
export type SentinelGestureType = 
  | "Raise Hand"
  | "Wave Hand"
  | "Point To Chest"
  | "Point To Head"
  | "Point To Stomach"
  | "Thumbs Down"
  | "Hand To Mouth"
  | "Repeated Hand Waving"
  | "Emergency Signal";

interface GestureProfile {
  name: SentinelGestureType;
  action: string;
  severity: "GREEN" | "YELLOW" | "ORANGE" | "RED";
  baseConfidence: number;
  icon: string;
  landmarks: { x: number; y: number }[]; // 21 simulated standard MediaPipe coordinates (normalized 0-100 space)
}

// MediaPipe Hands Standard Topology
// 0: Wrist
// 1-4: Thumb
// 5-8: Index finger
// 9-12: Middle finger
// 13-16: Ring finger
// 17-20: Pinky finger
const GESTURE_PROFILES: Record<SentinelGestureType, GestureProfile> = {
  "Raise Hand": {
    name: "Raise Hand",
    action: "Call Nurse (Priority 1)",
    severity: "YELLOW",
    baseConfidence: 96.8,
    icon: "✋",
    landmarks: [
      { x: 50, y: 90 }, // Wrist 0
      { x: 38, y: 78 }, { x: 30, y: 65 }, { x: 26, y: 52 }, { x: 25, y: 40 }, // Thumb 1-4
      { x: 42, y: 50 }, { x: 40, y: 35 }, { x: 39, y: 22 }, { x: 38, y: 10 }, // Index 5-8 (Fully extended up)
      { x: 50, y: 48 }, { x: 50, y: 32 }, { x: 50, y: 18 }, { x: 50, y: 5 },  // Middle 9-12 (Fully extended up)
      { x: 58, y: 50 }, { x: 60, y: 35 }, { x: 61, y: 22 }, { x: 62, y: 10 }, // Ring 13-16 (Fully extended up)
      { x: 66, y: 55 }, { x: 70, y: 44 }, { x: 72, y: 32 }, { x: 74, y: 20 }  // Pinky 17-20 (Fully extended up)
    ]
  },
  "Wave Hand": {
    name: "Wave Hand",
    action: "Call Nurse (Standard Request)",
    severity: "YELLOW",
    baseConfidence: 94.2,
    icon: "👋",
    landmarks: [
      { x: 45, y: 90 }, // Wrist 0 (Slightly tilted)
      { x: 30, y: 80 }, { x: 23, y: 70 }, { x: 20, y: 55 }, { x: 18, y: 43 }, // Thumb 1-4
      { x: 35, y: 52 }, { x: 30, y: 38 }, { x: 26, y: 25 }, { x: 22, y: 12 }, // Index 5-8 (Leaning left)
      { x: 45, y: 50 }, { x: 42, y: 34 }, { x: 39, y: 19 }, { x: 36, y: 6 },  // Middle 9-12 (Leaning left)
      { x: 55, y: 52 }, { x: 54, y: 37 }, { x: 53, y: 23 }, { x: 51, y: 10 }, // Ring 13-16 (Leaning left)
      { x: 65, y: 58 }, { x: 66, y: 46 }, { x: 67, y: 33 }, { x: 68, y: 21 }  // Pinky 17-20 (Leaning left)
    ]
  },
  "Point To Chest": {
    name: "Point To Chest",
    action: "Possible Chest Pain Alert",
    severity: "RED",
    baseConfidence: 97.4,
    icon: "❤️",
    landmarks: [
      { x: 55, y: 85 }, // Wrist 0
      { x: 48, y: 80 }, { x: 44, y: 75 }, { x: 42, y: 72 }, { x: 40, y: 70 }, // Thumb 1-4 (Folded)
      { x: 50, y: 60 }, { x: 40, y: 45 }, { x: 30, y: 35 }, { x: 20, y: 25 }, // Index 5-8 (Pointed straight left-upward)
      { x: 54, y: 62 }, { x: 58, y: 70 }, { x: 56, y: 75 }, { x: 55, y: 78 }, // Middle 9-12 (Curled)
      { x: 58, y: 65 }, { x: 62, y: 72 }, { x: 60, y: 76 }, { x: 58, y: 79 }, // Ring 13-16 (Curled)
      { x: 62, y: 68 }, { x: 65, y: 73 }, { x: 64, y: 77 }, { x: 63, y: 80 }  // Pinky 17-20 (Curled)
    ]
  },
  "Point To Head": {
    name: "Point To Head",
    action: "Patient Reports Headache",
    severity: "ORANGE",
    baseConfidence: 91.5,
    icon: "🧠",
    landmarks: [
      { x: 50, y: 88 }, // Wrist 0
      { x: 42, y: 80 }, { x: 37, y: 75 }, { x: 34, y: 72 }, { x: 32, y: 70 }, // Thumb 1-4 (Folded)
      { x: 46, y: 55 }, { x: 42, y: 38 }, { x: 38, y: 24 }, { x: 35, y: 10 }, // Index 5-8 (Pointing upward)
      { x: 50, y: 58 }, { x: 54, y: 68 }, { x: 53, y: 74 }, { x: 52, y: 78 }, // Middle 9-12 (Curled)
      { x: 54, y: 62 }, { x: 58, y: 70 }, { x: 56, y: 76 }, { x: 55, y: 79 }, // Ring 13-16 (Curled)
      { x: 58, y: 65 }, { x: 62, y: 72 }, { x: 60, y: 77 }, { x: 59, y: 80 }  // Pinky 17-20 (Curled)
    ]
  },
  "Point To Stomach": {
    name: "Point To Stomach",
    action: "Patient Reports Abdominal Pain",
    severity: "ORANGE",
    baseConfidence: 93.1,
    icon: "🤢",
    landmarks: [
      { x: 50, y: 80 }, // Wrist 0
      { x: 45, y: 75 }, { x: 42, y: 71 }, { x: 40, y: 68 }, { x: 38, y: 66 }, // Thumb 1-4 (Folded)
      { x: 48, y: 60 }, { x: 45, y: 50 }, { x: 42, y: 42 }, { x: 39, y: 35 }, // Index 5-8 (Pointing down-left)
      { x: 52, y: 62 }, { x: 56, y: 68 }, { x: 55, y: 72 }, { x: 54, y: 75 }, // Middle 9-12 (Curled)
      { x: 55, y: 64 }, { x: 59, y: 70 }, { x: 58, y: 74 }, { x: 57, y: 76 }, // Ring 13-16 (Curled)
      { x: 58, y: 66 }, { x: 62, y: 71 }, { x: 61, y: 75 }, { x: 60, y: 77 }  // Pinky 17-20 (Curled)
    ]
  },
  "Thumbs Down": {
    name: "Thumbs Down",
    action: "Patient Expresses Discomfort / Pain",
    severity: "ORANGE",
    baseConfidence: 95.9,
    icon: "👎",
    landmarks: [
      { x: 50, y: 20 }, // Wrist 0 (Inverted hand)
      { x: 32, y: 24 }, { x: 22, y: 32 }, { x: 16, y: 42 }, { x: 12, y: 54 }, // Thumb 1-4 (Pointing Downwards explicitly)
      { x: 46, y: 35 }, { x: 38, y: 42 }, { x: 40, y: 45 }, { x: 44, y: 47 }, // Index 5-8 (Curled)
      { x: 50, y: 34 }, { x: 42, y: 40 }, { x: 44, y: 44 }, { x: 48, y: 46 }, // Middle 9-12 (Curled)
      { x: 54, y: 33 }, { x: 46, y: 39 }, { x: 48, y: 43 }, { x: 52, y: 45 }, // Ring 13-16 (Curled)
      { x: 58, y: 32 }, { x: 50, y: 38 }, { x: 52, y: 42 }, { x: 56, y: 44 }  // Pinky 17-20 (Curled)
    ]
  },
  "Hand To Mouth": {
    name: "Hand To Mouth",
    action: "Assistance Requested: Water / Fluid Intake",
    severity: "YELLOW",
    baseConfidence: 92.4,
    icon: "🥛",
    landmarks: [
      { x: 60, y: 80 }, // Wrist 0
      { x: 46, y: 70 }, { x: 38, y: 58 }, { x: 34, y: 45 }, { x: 30, y: 32 }, // Thumb 1-4 (Slightly curved toward mouth)
      { x: 52, y: 56 }, { x: 44, y: 42 }, { x: 38, y: 32 }, { x: 34, y: 22 }, // Index 5-8 (Curved)
      { x: 58, y: 55 }, { x: 50, y: 41 }, { x: 44, y: 31 }, { x: 40, y: 21 }, // Middle 9-12 (Curved)
      { x: 64, y: 57 }, { x: 56, y: 44 }, { x: 50, y: 34 }, { x: 46, y: 24 }, // Ring 13-16 (Curved)
      { x: 70, y: 62 }, { x: 62, y: 50 }, { x: 56, y: 40 }, { x: 52, y: 30 }  // Pinky 17-20 (Curled)
    ]
  },
  "Repeated Hand Waving": {
    name: "Repeated Hand Waving",
    action: "Urgent Call: Immediate Emergency Assistance Required",
    severity: "RED",
    baseConfidence: 98.1,
    icon: "🚨",
    landmarks: [
      { x: 50, y: 92 }, // Wrist 0
      { x: 40, y: 80 }, { x: 32, y: 72 }, { x: 26, y: 62 }, { x: 20, y: 52 }, // Thumb 1-4
      { x: 38, y: 46 }, { x: 32, y: 28 }, { x: 28, y: 15 }, { x: 24, y: 2 },  // Index 5-8 (Fully extended right tilt)
      { x: 48, y: 44 }, { x: 46, y: 25 }, { x: 44, y: 12 }, { x: 42, y: 0 },  // Middle 9-12 (Fully extended right tilt)
      { x: 58, y: 46 }, { x: 58, y: 28 }, { x: 58, y: 15 }, { x: 58, y: 3 },  // Ring 13-16 (Fully extended right tilt)
      { x: 68, y: 52 }, { x: 72, y: 36 }, { x: 75, y: 23 }, { x: 78, y: 10 }  // Pinky 17-20 (Fully extended right tilt)
    ]
  },
  "Emergency Signal": {
    name: "Emergency Signal",
    action: "Critical Bedside Emergency Warning",
    severity: "RED",
    baseConfidence: 99.2,
    icon: "🆘",
    landmarks: [
      { x: 50, y: 88 }, // Wrist 0
      { x: 40, y: 82 }, { x: 32, y: 76 }, { x: 25, y: 72 }, { x: 21, y: 70 }, // Thumb 1-4
      { x: 44, y: 64 }, { x: 38, y: 50 }, { x: 34, y: 42 }, { x: 30, y: 32 }, // Index 5-8 (Spasmodic contraction)
      { x: 48, y: 62 }, { x: 44, y: 46 }, { x: 40, y: 38 }, { x: 36, y: 28 }, // Middle 9-12 (Spasmodic contraction)
      { x: 54, y: 64 }, { x: 50, y: 48 }, { x: 46, y: 40 }, { x: 42, y: 30 }, // Ring 13-16 (Spasmodic contraction)
      { x: 60, y: 68 }, { x: 56, y: 54 }, { x: 52, y: 46 }, { x: 48, y: 38 }  // Pinky 17-20 (Spasmodic contraction)
    ]
  }
};

interface GestureHistoryItem {
  id: string;
  timestamp: string;
  gesture: SentinelGestureType;
  action: string;
  confidence: number;
  severity: "GREEN" | "YELLOW" | "ORANGE" | "RED";
}

const TRACE_MESSAGES_TEMPLATES = [
  "Spatiotemporal scanning initialized for target coordinates.",
  "RGB-D skeleton grid initialized successfully.",
  "Calibrating bed rail boundary metrics.",
  "Verifying cardiac-respiratory sensor correlation.",
  "Normal physiological rhythm identified.",
  "Limb displacement metrics analyzed.",
  "Recalibrating centroid drift coefficient.",
  "Scanning room light illumination index: perfect contrast."
];

// Helper to beep audio alerts in browser
function playMedicalBeep(frequency = 880, duration = 0.2, type: OscillatorType = "sine") {
  try {
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = type;
    osc.frequency.value = frequency;
    
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {
    console.warn("Medical Beep block:", e);
  }
}

export function CaresyncSentinelAi({ currentPatient, onDispatchSystemAlert }: CareSyncSentinelAiProps) {
  // Tabs: "surveillance" or "gesture"
  const [activeTab, setActiveTab] = useState<"surveillance" | "gesture">("surveillance");

  // SURVEILLANCE STATE
  const [activeActivity, setActiveActivity] = useState<SentinelActivityType>("Normal Patient Activity");
  const [isAlertActive, setIsAlertActive] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [telemetryTrace, setTelemetryTrace] = useState<string[]>([]);
  const [vibrationPhase, setVibrationPhase] = useState(0);
  const [analyzingGrid, setAnalyzingGrid] = useState<{ x: number; y: number; label: string }[]>([]);
  const traceEndRef = useRef<HTMLDivElement>(null);

  // GESTURE STATE
  const [activeGesture, setActiveGesture] = useState<SentinelGestureType>("Raise Hand");
  const [isLiveTracking, setIsLiveTracking] = useState<boolean>(true);
  const [recentGestureAlerts, setRecentGestureAlerts] = useState<GestureHistoryItem[]>([
    {
      id: "gst-1",
      timestamp: "12:05:40 AM",
      gesture: "Raise Hand",
      action: "Call Nurse (Priority 1)",
      confidence: 96.8,
      severity: "YELLOW"
    },
    {
      id: "gst-2",
      timestamp: "12:02:12 AM",
      gesture: "Hand To Mouth",
      action: "Assistance Requested: Water / Fluid Intake",
      confidence: 91.2,
      severity: "YELLOW"
    }
  ]);

  const currentProfile = ACTIVITY_PROFILES[activeActivity];
  const currentGestureProfile = GESTURE_PROFILES[activeGesture];

  // Auto detect correlation with App's patient states
  useEffect(() => {
    if (activeTab === "surveillance") {
      if (currentPatient.isNoiseDetected) {
        setActiveActivity("Seizure-like Movement");
      } else if (currentPatient.trend === "deteriorating") {
        setActiveActivity("Respiratory Distress");
      } else {
        setActiveActivity("Normal Patient Activity");
      }
    }
  }, [currentPatient.id, currentPatient.trend, currentPatient.isNoiseDetected, activeTab]);

  // Effect to manage scanning simulation vectors
  useEffect(() => {
    const interval = setInterval(() => {
      setVibrationPhase(prev => (prev + 1) % 100);

      const points = [
        { x: 30 + Math.sin(Date.now() / 300) * 12, y: 40 + Math.cos(Date.now() / 400) * 8, label: "HEAD" },
        { x: 50 + Math.sin(Date.now() / 500) * 8, y: 55 + Math.sin(Date.now() / 200) * 5, label: "TORSO" },
        { x: 42 + Math.cos(Date.now() / 600) * 10, y: 70 + Math.sin(Date.now() / 800) * 10, label: "L_ARM" },
        { x: 58 + Math.sin(Date.now() / 400) * 10, y: 72 + Math.cos(Date.now() / 700) * 8, label: "R_ARM" }
      ];
      setAnalyzingGrid(points);
    }, 150);

    return () => clearInterval(interval);
  }, []);

  // Effect to manage trace log stream for surveillance AND gestures
  useEffect(() => {
    const nowStr = new Date().toLocaleTimeString();
    setTelemetryTrace([
      `[${nowStr}] ENGINE NODE: CARESYNC_SENTINEL_v3.5L PROD ACTIVE.`,
      `[${nowStr}] INGESTING CAMERA TARGET: BED ${currentPatient.id} (${currentPatient.name}).`,
      `[${nowStr}] MediaPipe Hands integration pipeline initialized.`,
      `[${nowStr}] Postural hazard coefficients locked.`
    ]);

    const interval = setInterval(() => {
      const timeStr = new Date().toLocaleTimeString();
      const chance = Math.random();
      let phrase = "";

      if (activeTab === "surveillance") {
        if (chance < 0.25) {
          phrase = `Limb velocity check: ${currentProfile.vibrationMultiplier > 5 ? "ABNORMAL MOTOR SPIKE" : "NORMAL"}.`;
        } else if (chance < 0.50) {
          phrase = `Current sensor posture correlation: ${currentProfile.threatLevel === "RED" ? "CRITICAL METRIC" : "MATCHED"}.`;
        } else {
          const index = Math.floor(Math.random() * TRACE_MESSAGES_TEMPLATES.length);
          phrase = TRACE_MESSAGES_TEMPLATES[index];
        }
      } else {
        // Gesture Mode Trace Log
        if (chance < 0.3) {
          phrase = `MediaPipe hand landmark tracker reading high-density coordinates.`;
        } else if (chance < 0.6) {
          phrase = `Joint correlation: Wrist[0] connected to Thumb[4] DIP vector spacing.`;
        } else {
          phrase = `Sub-pixel classification score: ${(currentGestureProfile.baseConfidence + (Math.random() * 2 - 1)).toFixed(2)}%.`;
        }
      }

      setTelemetryTrace(prev => {
        const copy = [...prev, `[${timeStr}] ${phrase}`];
        return copy.slice(-20);
      });
    }, 4000);

    return () => clearInterval(interval);
  }, [currentPatient.id, activeActivity, activeGesture, activeTab]);

  // Auto-scroller for log trace console
  useEffect(() => {
    if (traceEndRef.current) {
      traceEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [telemetryTrace]);

  // Trigger surveillance alert triggers
  useEffect(() => {
    let alarmInterval: NodeJS.Timeout | null = null;
    if (activeTab === "surveillance" && (currentProfile.threatLevel === "RED" || currentProfile.threatLevel === "ORANGE")) {
      setIsAlertActive(true);
      
      if (onDispatchSystemAlert) {
        onDispatchSystemAlert(
          currentPatient, 
          "AGENTSENTINEL", 
          currentProfile.riskScore, 
          currentProfile.threatLevel === "RED" ? "critical" : "warning"
        );
      }

      const nowStr = new Date().toLocaleTimeString();
      setTelemetryTrace(prev => [
        ...prev, 
        `[${nowStr}] ⚠️ CRITICAL AGENT DETECTED: [${activeActivity.toUpperCase()}]! Dispatching red overlay.`
      ].slice(-20));

      if (soundEnabled) {
        playMedicalBeep(currentProfile.threatLevel === "RED" ? 980 : 660, 0.25, currentProfile.threatLevel === "RED" ? "sawtooth" : "sine");
        alarmInterval = setInterval(() => {
          playMedicalBeep(currentProfile.threatLevel === "RED" ? 980 : 660, 0.25, currentProfile.threatLevel === "RED" ? "sawtooth" : "sine");
        }, 1500);
      }
    } else {
      setIsAlertActive(false);
    }

    return () => {
      if (alarmInterval) clearInterval(alarmInterval);
    };
  }, [activeActivity, currentPatient.id, soundEnabled, activeTab]);

  // CLINIC OVERRIDE SIMULATED FOR SURVEILLANCE
  const injectSimulatedActivity = (activity: SentinelActivityType) => {
    setActiveActivity(activity);
    
    const nowStr = new Date().toLocaleTimeString();
    setTelemetryTrace(prev => [
      ...prev,
      `[${nowStr}] CLINICAL SURVEILLANCE OVERRIDE: [${activity.toUpperCase()}].`
    ].slice(-20));

    if (soundEnabled) {
      playMedicalBeep(700, 0.15);
      setTimeout(() => playMedicalBeep(1100, 0.1), 150);
    }
  };

  // INJECT / TRIGGER GESTURE SELECTION
  const handleTriggerGesture = (gesture: SentinelGestureType) => {
    setActiveGesture(gesture);
    const profile = GESTURE_PROFILES[gesture];

    // Trigger audible beep chime
    if (soundEnabled) {
      playMedicalBeep(880, 0.15);
      setTimeout(() => playMedicalBeep(1440, 0.2), 120);
    }

    const timeStr = new Date().toLocaleTimeString();

    // 1. Generate notification to the top-level dispatch handler if exists
    if (onDispatchSystemAlert) {
      onDispatchSystemAlert(
        currentPatient,
        `GESTURE: ${profile.name}`,
        Math.round(profile.baseConfidence),
        profile.severity === "RED" ? "critical" : "warning"
      );
    }

    // 2. Add to local Alert History log list
    const newItem: GestureHistoryItem = {
      id: "gst-" + Date.now(),
      timestamp: timeStr,
      gesture: profile.name,
      action: profile.action,
      confidence: profile.baseConfidence,
      severity: profile.severity
    };

    setRecentGestureAlerts(prev => [newItem, ...prev].slice(0, 30));

    // 3. Print into Telemetry Decisional console
    setTelemetryTrace(prev => [
      ...prev,
      `[${timeStr}] 🖐️ GESTURE INTERPRET: [${profile.name.toUpperCase()}] → Action: [${profile.action}]. (${profile.baseConfidence}% Confidence)`
    ].slice(-20));
  };

  const threatMetadata = {
    GREEN: { badgeClass: "bg-emerald-950/65 border-emerald-500/50 text-emerald-400", bgHalo: "bg-emerald-500", label: "Stable State" },
    YELLOW: { badgeClass: "bg-yellow-950/65 border-yellow-500/50 text-yellow-400", bgHalo: "bg-yellow-500", label: "Observe Feed" },
    ORANGE: { badgeClass: "bg-orange-950/65 border-orange-500/50 text-orange-400 animate-pulse", bgHalo: "bg-orange-500", label: "Attention Needed" },
    RED: { badgeClass: "bg-red-950/80 border-red-500/80 text-red-400 animate-pulse font-bold", bgHalo: "bg-red-500", label: "Emergency Intervention" }
  }[activeTab === "surveillance" ? currentProfile.threatLevel : currentGestureProfile.severity];

  const clearGestureHistory = () => {
    setRecentGestureAlerts([]);
    if (soundEnabled) playMedicalBeep(440, 0.1);
  };

  return (
    <div 
      className={`w-full bg-slate-950 border rounded-2xl p-5 flex flex-col gap-4 font-sans select-none transition-all duration-300 relative overflow-hidden shadow-2xl ${
        isAlertActive || (activeTab === "gesture" && currentGestureProfile.severity === "RED") 
          ? "border-red-500 ring-2 ring-red-500/30" 
          : "border-slate-800"
      }`}
      id="caresync-sentinel-surveillance-agent"
    >
      
      {/* Absolute Neural Background Watermark Grid */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.02] bg-[radial-gradient(#ffffff_1px,transparent_1px)] bg-[size:16px_16px]" />

      {/* COMPACT TOP LEVEL MODE TABS SWAPPER */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900/80 rounded-xl border border-slate-800 relative z-10">
        <button
          onClick={() => {
            setActiveTab("surveillance");
            if (soundEnabled) playMedicalBeep(800, 0.08);
          }}
          className={`py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "surveillance"
              ? "bg-[#4DA3FF] text-slate-950 shadow-md shadow-sky-500/10"
              : "text-slate-400 hover:text-white hover:bg-slate-800/40"
          }`}
          id="btn-tab-clinical-surveillance"
        >
          <Scan className="h-3 w-3 shrink-0" />
          <span>Surveillance Node</span>
        </button>

        <button
          onClick={() => {
            setActiveTab("gesture");
            if (soundEnabled) playMedicalBeep(1000, 0.08);
          }}
          className={`py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeTab === "gesture"
              ? "bg-teal-500 text-slate-950 shadow-md shadow-teal-500/10"
              : "text-slate-400 hover:text-white hover:bg-slate-800/40"
          }`}
          id="btn-tab-gesture-understanding"
        >
          <Dna className="h-3 w-3 shrink-0" />
          <span>Gesture Engine</span>
        </button>
      </div>

      {/* HEADER ELEMENT BAR */}
      <div className="flex items-center justify-between border-b border-slate-900 pb-2 relative z-10 -mt-1">
        <div className="flex items-center gap-2">
          {activeTab === "surveillance" ? (
            <Activity className="h-4 w-4 text-sky-400 animate-pulse" />
          ) : (
            <Sparkles className="h-4 w-4 text-teal-400 animate-spin" style={{ animationDuration: "12s" }} />
          )}
          <div className="flex flex-col">
            <h4 className="text-[11px] font-mono font-bold text-slate-200 uppercase tracking-widest flex items-center gap-1.5">
              {activeTab === "surveillance" ? "Clinical Postural Telemetry" : "MediaPipe Hands AI Core"}
              <span className={`h-1.5 w-1.5 rounded-full ${threatMetadata.bgHalo} animate-ping`} />
            </h4>
            <span className="text-[8px] font-mono text-slate-500 uppercase tracking-wider">
              Target Patient: Bed {currentPatient.id} • {currentPatient.name}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-1 rounded-md border transition cursor-pointer ${
              soundEnabled 
                ? "bg-slate-900 border-slate-700 text-[#4DA3FF]" 
                : "bg-slate-950 border-slate-800 text-slate-600 hover:text-slate-400"
            }`}
            title={soundEnabled ? "Mute alert audio feedback" : "Enable alert audio feedback"}
          >
            {soundEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* MODE GAUGES */}

      {activeTab === "surveillance" ? (
        /* SURVEILLANCE TAB METRICS */
        <div className="grid grid-cols-2 gap-3 relative z-10">
          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-3 flex flex-col justify-between overflow-hidden relative">
            <span className="text-[7.5px] font-mono uppercase text-slate-500 tracking-wider">Postural Risk Index</span>
            <div className="flex items-baseline gap-1 my-1">
              <span className={`text-3xl font-extrabold tracking-tighter ${
                currentProfile.riskScore > 75 ? "text-red-400" : currentProfile.riskScore > 35 ? "text-amber-400" : "text-emerald-400"
              }`}>
                {currentProfile.riskScore}
              </span>
              <span className="text-[8px] font-bold text-slate-400 uppercase font-mono">/100</span>
            </div>
            <div className="w-full h-1 bg-slate-950 rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-300 ${
                  currentProfile.riskScore > 75 ? "bg-red-500" : currentProfile.riskScore > 35 ? "bg-amber-500" : "bg-emerald-500"
                }`}
                style={{ width: `${currentProfile.riskScore}%` }}
              />
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-3 flex flex-col justify-between relative">
            <span className="text-[7.5px] font-mono uppercase text-slate-500 tracking-wider">Camera Confidence %</span>
            <div className="flex items-baseline gap-1 my-1">
              <span className="text-3xl font-extrabold tracking-tighter text-teal-400 font-mono">
                {currentProfile.confidence}%
              </span>
            </div>
            <span className="text-[8px] font-mono text-slate-500 uppercase">Lock Status: Locked</span>
          </div>
        </div>
      ) : (
        /* GESTURE TAB METRICS */
        <div className="grid grid-cols-2 gap-3 relative z-10 animate-fade-in">
          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-3 flex flex-col justify-between overflow-hidden relative">
            <span className="text-[7.5px] font-mono uppercase text-teal-400 tracking-wider font-bold">MediaPipe Hands Lock</span>
            <div className="flex items-baseline gap-1.5 my-1">
              <span className="text-3xl font-extrabold tracking-tighter text-teal-400 font-mono">
                {currentGestureProfile.baseConfidence.toFixed(1)}%
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Check className="h-2.5 w-2.5 text-teal-400 shrink-0" />
              <span className="text-[8px] font-mono text-slate-400 uppercase">21/21 Keypoints Tracked</span>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-3 flex flex-col justify-between relative">
            <span className="text-[7.5px] font-mono uppercase text-slate-500 tracking-wider">Classification Stage</span>
            <div className="flex items-baseline gap-1 my-1">
              <span className={`text-lg font-bold truncate pr-1 tracking-tight ${
                currentGestureProfile.severity === "RED" ? "text-red-400" : currentGestureProfile.severity === "ORANGE" ? "text-orange-400" : "text-emerald-400"
              }`}>
                {activeGesture}
              </span>
            </div>
            <span className="text-[8px] font-mono text-[#4DA3FF] uppercase truncate font-semibold">
              {currentGestureProfile.action}
            </span>
          </div>
        </div>
      )}

      {/* DYNAMIC METADATA THREAT BANNER */}
      <div className={`p-3 rounded-xl border flex items-center justify-between transition-all duration-300 ${threatMetadata.badgeClass} relative z-10`}>
        <div className="flex items-center gap-2.5">
          <div className="relative flex">
            <span className={`animate-ping absolute inline-flex h-3 w-3 rounded-full ${threatMetadata.bgHalo} opacity-50`} />
            <div className={`w-3 h-3 rounded-full ${threatMetadata.bgHalo}`} />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[7px] font-mono uppercase text-slate-300 font-bold tracking-wider">{threatMetadata.label}</span>
            <span className="text-xs font-bold uppercase font-sans tracking-wide truncate">
              {activeTab === "surveillance" ? activeActivity : `${activeGesture} detected`}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className="text-[9px] font-mono bg-black/45 border border-white/10 rounded px-2 py-0.5 text-white/80 font-bold uppercase">
            {activeTab === "surveillance" ? currentProfile.threatLevel : currentGestureProfile.severity}
          </span>
        </div>
      </div>

      {/* ROBOTIC SENSORY CANVAS (WIRE HARNESS DRAWING ACCORDING TO TAB) */}
      <div className="bg-slate-950 border border-slate-900 rounded-xl p-3 flex gap-3 select-none relative z-10">
        
        {/* Visual telemetry matrix screen */}
        <div className="w-24 h-24 bg-black border border-sky-950 rounded bg-[linear-gradient(rgba(0,180,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(0,180,255,0.05)_1px,transparent_1px)] bg-[size:10px_10px] relative overflow-hidden shrink-0 flex items-center justify-center">
          
          <div 
            className="absolute left-0 right-0 h-0.5 bg-sky-500/40 pointer-events-none" 
            style={{ 
              top: `${vibrationPhase}%`,
              boxShadow: "0 0 6px rgba(14, 165, 233, 0.5)"
            }} 
          />

          {activeTab === "surveillance" ? (
            /* Tab 1: Body Postural skeleton indicators */
            <>
              {analyzingGrid.map((p, i) => (
                <div 
                  key={i} 
                  className="absolute transition-all duration-100"
                  style={{ left: `${p.x}%`, top: `${p.y}%` }}
                >
                  <div 
                    className={`w-1.5 h-1.5 rounded-full border-2 ${
                      isAlertActive ? "bg-red-500 border-white" : "bg-sky-400 border-slate-950"
                    } shadow-md`}
                    style={{
                      transform: `scale(${1 + (Math.sin(vibrationPhase / 10 + i) * 0.25)})`
                    }}
                  />
                  <span className="absolute bottom-2 left-1 text-[5px] font-mono text-cyan-400 bg-slate-950/85 px-0.5 rounded uppercase leading-none scale-75 whitespace-nowrap font-bold">
                    {p.label}
                  </span>
                </div>
              ))}
              <div className="w-12 h-18 border-2 border-dashed border-sky-950/50 rounded-lg pointer-events-none" />
            </>
          ) : (
            /* Tab 2: High-Fidelity 21 keypoint MediaPipe Hands skeleton SVG tracker */
            <svg viewBox="0 0 100 100" className="w-full h-full absolute inset-0 pointer-events-none">
              {/* Draw skeletal connections */}
              {(() => {
                const landmark = currentGestureProfile.landmarks;
                const strokeColor = currentGestureProfile.severity === "RED" ? "#f87171" : currentGestureProfile.severity === "ORANGE" ? "#fb923c" : "#2dd4bf";
                return (
                  <g stroke={strokeColor} strokeWidth="1.2" strokeLinecap="round" opacity="0.8">
                    {/* Palm base connections */}
                    <line x1={landmark[0].x} y1={landmark[0].y} x2={landmark[1].x} y2={landmark[1].y} />
                    <line x1={landmark[0].x} y1={landmark[0].y} x2={landmark[5].x} y2={landmark[5].y} />
                    <line x1={landmark[0].x} y1={landmark[0].y} x2={landmark[17].x} y2={landmark[17].y} />
                    
                    {/* Metacarpal connector string */}
                    <line x1={landmark[5].x} y1={landmark[5].y} x2={landmark[9].x} y2={landmark[9].y} />
                    <line x1={landmark[9].x} y1={landmark[9].y} x2={landmark[13].x} y2={landmark[13].y} />
                    <line x1={landmark[13].x} y1={landmark[13].y} x2={landmark[17].x} y2={landmark[17].y} />
                    
                    {/* Thumb 1-4 */}
                    <line x1={landmark[1].x} y1={landmark[1].y} x2={landmark[2].x} y2={landmark[2].y} />
                    <line x1={landmark[2].x} y1={landmark[2].y} x2={landmark[3].x} y2={landmark[3].y} />
                    <line x1={landmark[3].x} y1={landmark[3].y} x2={landmark[4].x} y2={landmark[4].y} />
                    
                    {/* Index 5-8 */}
                    <line x1={landmark[5].x} y1={landmark[5].y} x2={landmark[6].x} y2={landmark[6].y} />
                    <line x1={landmark[6].x} y1={landmark[6].y} x2={landmark[7].x} y2={landmark[7].y} />
                    <line x1={landmark[7].x} y1={landmark[7].y} x2={landmark[8].x} y2={landmark[8].y} />
                    
                    {/* Middle 9-12 */}
                    <line x1={landmark[9].x} y1={landmark[9].y} x2={landmark[10].x} y2={landmark[10].y} />
                    <line x1={landmark[10].x} y1={landmark[10].y} x2={landmark[11].x} y2={landmark[11].y} />
                    <line x1={landmark[11].x} y1={landmark[11].y} x2={landmark[12].x} y2={landmark[12].y} />
                    
                    {/* Ring 13-16 */}
                    <line x1={landmark[13].x} y1={landmark[13].y} x2={landmark[14].x} y2={landmark[14].y} />
                    <line x1={landmark[14].x} y1={landmark[14].y} x2={landmark[15].x} y2={landmark[15].y} />
                    <line x1={landmark[15].x} y1={landmark[15].y} x2={landmark[16].x} y2={landmark[16].y} />
                    
                    {/* Pinky 17-20 */}
                    <line x1={landmark[17].x} y1={landmark[17].y} x2={landmark[18].x} y2={landmark[18].y} />
                    <line x1={landmark[18].x} y1={landmark[18].y} x2={landmark[19].x} y2={landmark[19].y} />
                    <line x1={landmark[19].x} y1={landmark[19].y} x2={landmark[20].x} y2={landmark[20].y} />
                  </g>
                );
              })()}

              {/* Draw 21 Landmark points */}
              {currentGestureProfile.landmarks.map((pt, idx) => {
                const landmarkColor = currentGestureProfile.severity === "RED" ? "#ef4444" : currentGestureProfile.severity === "ORANGE" ? "#f97316" : "#4ade80";
                const isTip = [4, 8, 12, 16, 20].includes(idx);
                const isWrist = idx === 0;
                return (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r={isTip ? 2.2 : isWrist ? 2.5 : 1.4}
                    fill={isTip ? "#ffffff" : isWrist ? "#0ea5e9" : landmarkColor}
                    stroke="#020617"
                    strokeWidth="0.8"
                  />
                );
              })}
            </svg>
          )}

          {/* Real-time scan indicators */}
          <span className="absolute bottom-1 right-1 px-1 rounded text-[5px] font-mono text-cyan-400 bg-slate-950/75 tracking-wider">
            {activeTab === "surveillance" ? "RGB-D" : "MP_HANDS"}
          </span>
        </div>

        {/* Sensory Reasoning description block */}
        <div className="flex-1 flex flex-col gap-1.5 justify-between min-w-0">
          <div className="flex items-center gap-1">
            <Zap className="h-3 w-3 text-amber-500 shrink-0" />
            <span className="text-[8.5px] uppercase font-mono text-slate-500 font-bold tracking-wider">
              Autonomous Real-time Inference
            </span>
          </div>

          <p className="text-[10px] text-slate-300 italic leading-normal font-sans line-clamp-4 pr-1">
            {activeTab === "surveillance" 
              ? `"${currentProfile.reasoning}"`
              : `MediaPipe Hands network classification successful. Confidently recognized ${activeGesture} (${currentGestureProfile.baseConfidence.toFixed(1)}%). Clinical recommendation triggered: "${currentGestureProfile.action}".`
            }
          </p>

          <span className="text-[8px] font-mono text-[#4DA3FF] bg-sky-950/30 px-2 py-0.5 border border-sky-900/30 rounded self-start mt-1 uppercase font-bold tracking-wider">
            MODEL: {activeTab === "surveillance" ? "LOCAL-LLM" : "MP_HANDS_v2"}
          </span>
        </div>

      </div>

      {/* RENDER DYNAMIC COMPONENT BASED ON TAB (OVERRIDE SELECTORS or HISTORICAL LOGS) */}
      {activeTab === "surveillance" ? (
        /* SURVEILLANCE FEEDBACK */
        <div className="flex flex-col gap-1.5 p-2 bg-black border border-slate-900 rounded-lg relative z-10">
          <span className="text-[7px] font-mono text-slate-500 uppercase tracking-widest block border-b border-slate-900 pb-1 mb-1">
            Telemetry Decisional Stream
          </span>
          <div className="h-[75px] overflow-y-auto select-text font-mono text-[8px] text-slate-400 leading-normal flex flex-col gap-0.5 pr-1 scrollbar-thin scrollbar-thumb-slate-800">
            {telemetryTrace.map((line, idx) => (
              <div key={idx} className="truncate select-text">
                <span className="text-slate-600 mr-1">&gt;</span>
                <span className={line.includes("⚠️") || line.includes("CRITICAL") ? "text-red-400 font-semibold" : line.includes("CLINIC") ? "text-amber-400" : "text-slate-400"}>
                  {line}
                </span>
              </div>
            ))}
            <div ref={traceEndRef} />
          </div>
        </div>
      ) : (
        /* GESTURE COHORT ALERTS HISTORY */
        <div className="flex flex-col gap-2 relative z-10 animate-fade-in" id="gesture-alerts-history-panel">
          
          <div className="flex items-center justify-between border-b border-slate-900 pb-1">
            <span className="text-[8px] font-mono text-slate-400 uppercase tracking-widest flex items-center gap-1 font-bold">
              <History className="h-3 w-3 text-teal-400 shrink-0" /> Alert History Log
            </span>
            {recentGestureAlerts.length > 0 && (
              <button
                onClick={clearGestureHistory}
                className="text-[7.5px] font-mono uppercase text-slate-500 hover:text-red-400 transition cursor-pointer bg-transparent border-none outline-none"
              >
                Clear History
              </button>
            )}
          </div>

          <div className="h-[75px] overflow-y-auto flex flex-col gap-1.5 pr-1 scrollbar-thin scrollbar-thumb-slate-900">
            {recentGestureAlerts.length === 0 ? (
              <div className="flex-1 flex items-center justify-center p-4">
                <span className="text-[9px] font-mono text-slate-600 uppercase">no bedside gesture alarms logged</span>
              </div>
            ) : (
              recentGestureAlerts.map((item) => {
                const badgeColor = {
                  GREEN: "text-emerald-400 border-emerald-950 bg-emerald-950/20",
                  YELLOW: "text-yellow-400 border-yellow-950 bg-yellow-950/20",
                  ORANGE: "text-orange-400 border-orange-950 bg-orange-950/20",
                  RED: "text-red-400 border-red-950/70 bg-red-950/40"
                }[item.severity];

                return (
                  <div 
                    key={item.id} 
                    className={`flex items-start justify-between p-2 rounded-lg border text-[9px] ${badgeColor} transition duration-150`}
                  >
                    <div className="flex gap-2 min-w-0">
                      <span className="text-sm shrink-0 mt-0.5">
                        {GESTURE_PROFILES[item.gesture]?.icon || "🖐️"}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-slate-200 truncate">{item.gesture}</span>
                        <span className="text-[8px] text-zinc-400 truncate leading-tight font-sans mt-0.5">
                          {item.action}
                        </span>
                      </div>
                    </div>
                    
                    <div className="text-right shrink-0 flex flex-col items-end">
                      <span className="text-[7.5px] text-slate-500 font-mono tracking-tight">{item.timestamp}</span>
                      <span className="text-[8px] font-mono font-bold text-[#4DA3FF] mt-0.5">{item.confidence.toFixed(1)}%</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

        </div>
      )}

      {/* CLINIC OVERRIDE SELECTOR SHUTTLE COUPLING */}
      <div className="flex flex-col gap-2 border-t border-slate-900 pt-3 relative z-10">
        
        {activeTab === "surveillance" ? (
          /* Surveillance selector */
          <>
            <span className="text-[8px] uppercase font-mono text-slate-500 tracking-wider flex items-center gap-1 font-bold">
              <Dna className="h-3 w-3 text-[#4DA3FF]" /> Bedside Movement Simulation Override
            </span>
            
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(ACTIVITY_PROFILES) as SentinelActivityType[]).map((activity) => {
                const isActive = activeActivity === activity;
                const profile = ACTIVITY_PROFILES[activity];
                let colorTheme = "hover:border-slate-700 hover:text-white text-slate-400 bg-slate-900/60";
                if (isActive) {
                  colorTheme = {
                    GREEN: "bg-emerald-950/30 border-emerald-500 text-emerald-400 font-bold",
                    YELLOW: "bg-yellow-950/30 border-yellow-500 text-yellow-400 font-bold",
                    ORANGE: "bg-orange-950/40 border-orange-500 text-orange-400 font-bold",
                    RED: "bg-red-950/40 border-red-500 text-red-400 font-bold animate-pulse"
                  }[profile.threatLevel];
                }

                return (
                  <button
                    key={activity}
                    type="button"
                    onClick={() => injectSimulatedActivity(activity)}
                    className={`px-1.5 py-1 rounded text-[7.5px] font-mono leading-tight truncate border text-center cursor-pointer transition-all duration-150 ${colorTheme}`}
                    title={activity}
                  >
                    {activity.replace("Patient Activity", "").replace("Movement", "").replace("Attempts", "").replace("Events", "").trim()}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          /* Gesture understanding action button overrides */
          <>
            <div className="flex items-center justify-between">
              <span className="text-[8px] uppercase font-mono text-slate-500 tracking-wider flex items-center gap-1 font-bold">
                <Dna className="h-3 w-3 text-teal-400" /> Patient Bedside Communication Sandbox
              </span>
              <span className="text-[7.5px] uppercase font-mono text-zinc-500 tracking-wider">
                Click index to fire signal
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5" id="gesture-triggers-simulation-grid">
              {(Object.keys(GESTURE_PROFILES) as SentinelGestureType[]).map((gesture) => {
                const isActive = activeGesture === gesture;
                const profile = GESTURE_PROFILES[gesture];
                let colorTheme = "hover:border-slate-700 hover:text-teal-300 text-slate-400 bg-slate-900/60";
                if (isActive) {
                  colorTheme = {
                    GREEN: "bg-emerald-950/30 border-emerald-500 text-emerald-400 font-bold",
                    YELLOW: "bg-yellow-950/30 border-yellow-500 text-yellow-500 font-bold",
                    ORANGE: "bg-orange-950/30 border-orange-500 text-orange-400 font-bold",
                    RED: "bg-red-950/40 border-red-500 text-red-400 font-bold animate-pulse"
                  }[profile.severity];
                }

                return (
                  <button
                    key={gesture}
                    type="button"
                    onClick={() => handleTriggerGesture(gesture)}
                    className={`px-1.5 py-1 rounded text-[7.5px] font-mono leading-tight truncate border text-center cursor-pointer transition-all duration-150 flex items-center justify-center gap-1 min-w-0 ${colorTheme}`}
                    title={`${gesture} (${profile.action})`}
                  >
                    <span className="shrink-0">{profile.icon}</span>
                    <span className="truncate">{gesture}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

      </div>

    </div>
  );
}
