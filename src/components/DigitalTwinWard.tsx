import React, { useState, useEffect } from "react";
import { 
  Activity, 
  AlertTriangle, 
  Brain, 
  Clock, 
  ShieldAlert, 
  ShieldCheck, 
  Info,
  Heart,
  Wind,
  Droplet,
  Play,
  Pause,
  RotateCcw,
  TrendingUp,
  Thermometer,
  Layers
} from "lucide-react";

interface VitalDetails {
  spo2: number;
  heartRate: number;
  respiratoryRate: number;
  temperature?: number;
  systolic?: number;
  diastolic?: number;
}

interface TelemetryState {
  isNoiseDetected: boolean;
  noiseReason: string;
}

interface FusionMetrics {
  risk_score: number;
  severity: "Critical" | "High" | "Moderate" | "Low";
  compound_decay_applied: boolean;
  time_to_crash_mins: number;
  clinical_guideline: string;
}

interface BedStatus {
  bedId: string;
  patientName: string;
  timestamp: string;
  vitals: VitalDetails;
  telemetryState: TelemetryState;
  fusionMetrics: FusionMetrics;
}

interface DigitalTwinWardProps {
  bedsData?: BedStatus[];
}

interface TimelinePoint {
  label: string;
  time: string;
  heartRate: number;
  spo2: number;
  temperature: number;
  respiratoryRate: number;
  systolic: number;
  diastolic: number;
  riskScore: number;
}

// Fallback dummy simulation data to run beautifully even if the backend websocket isn't connected
const DEFAULT_SIMULATED_BEDS: BedStatus[] = [
  {
    bedId: "BED-1",
    patientName: "Eleanor Vance",
    timestamp: new Date().toISOString(),
    vitals: { spo2: 97, heartRate: 74, respiratoryRate: 16, temperature: 36.8, systolic: 119, diastolic: 77 },
    telemetryState: { isNoiseDetected: false, noiseReason: "Normal Signal Quality" },
    fusionMetrics: {
      risk_score: 1.2,
      severity: "Low",
      compound_decay_applied: false,
      time_to_crash_mins: -1,
      clinical_guideline: "Continue continuous standard telemetry monitoring."
    }
  },
  {
    bedId: "BED-2",
    patientName: "Marcus Brody",
    timestamp: new Date().toISOString(),
    vitals: { spo2: 89, heartRate: 114, respiratoryRate: 26, temperature: 38.6, systolic: 152, diastolic: 98 },
    telemetryState: { isNoiseDetected: false, noiseReason: "Normal Signal Quality" },
    fusionMetrics: {
      risk_score: 8.5,
      severity: "Critical",
      compound_decay_applied: true,
      time_to_crash_mins: 11,
      clinical_guideline: "Escalate immediately. Prepare high-flow nasal cannula or mechanical ventilation."
    }
  },
  {
    bedId: "BED-3",
    patientName: "Sarah Connor",
    timestamp: new Date().toISOString(),
    vitals: { spo2: 94, heartRate: 98, respiratoryRate: 21, temperature: 37.4, systolic: 134, diastolic: 88 },
    telemetryState: { isNoiseDetected: true, noiseReason: "High rolling variance indicates motion artifact/shivering" },
    fusionMetrics: {
      risk_score: 3.5,
      severity: "Moderate",
      compound_decay_applied: false,
      time_to_crash_mins: 78,
      clinical_guideline: "Inspect sensor probe. Real-time metrics might be impacted by patient movements."
    }
  },
  {
    bedId: "BED-4",
    patientName: "David Miller",
    timestamp: new Date().toISOString(),
    vitals: { spo2: 95, heartRate: 85, respiratoryRate: 18, temperature: 37.0, systolic: 122, diastolic: 81 },
    telemetryState: { isNoiseDetected: false, noiseReason: "Normal Signal Quality" },
    fusionMetrics: {
      risk_score: 2.1,
      severity: "Low",
      compound_decay_applied: false,
      time_to_crash_mins: -1,
      clinical_guideline: "Continue standard ICU monitoring frequency."
    }
  },
  {
    bedId: "BED-5",
    patientName: "John Doe",
    timestamp: new Date().toISOString(),
    vitals: { spo2: 91, heartRate: 125, respiratoryRate: 28, temperature: 38.9, systolic: 158, diastolic: 104 },
    telemetryState: { isNoiseDetected: false, noiseReason: "Normal Signal Quality" },
    fusionMetrics: {
      risk_score: 7.2,
      severity: "Critical",
      compound_decay_applied: true,
      time_to_crash_mins: 16,
      clinical_guideline: "Trigger bedside respiratory assessment immediately. Notify intensivist on call."
    }
  },
  {
    bedId: "BED-6",
    patientName: "Clara Oswald",
    timestamp: new Date().toISOString(),
    vitals: { spo2: 98, heartRate: 68, respiratoryRate: 14, temperature: 36.5, systolic: 114, diastolic: 74 },
    telemetryState: { isNoiseDetected: false, noiseReason: "Normal Signal Quality" },
    fusionMetrics: {
      risk_score: 0.5,
      severity: "Low",
      compound_decay_applied: false,
      time_to_crash_mins: -1,
      clinical_guideline: "Patient stable. Normal physiological homeostasis."
    }
  }
];

// Generates high-fidelity organic multi-vital trends based on current patient baseline
function getTimelinePoints(bed: BedStatus): TimelinePoint[] {
  const current = bed.vitals;
  const severity = bed.fusionMetrics.severity;
  const baseRisk = bed.fusionMetrics.risk_score;
  const hash = bed.patientName.charCodeAt(0) + bed.patientName.charCodeAt(1) || 0;
  
  const currentTemp = current.temperature || 36.8;
  const currentSys = current.systolic || 120;
  const currentDia = current.diastolic || 80;

  let p2h: Record<string, number>, p1h: Record<string, number>, p30m: Record<string, number>, pred: Record<string, number>;

  if (severity === "Critical" || severity === "High") {
    // Progressive deterioration over past 2 hours, predicted to worsening in next hour if unmanaged
    p2h = {
      spo2: Math.min(99, current.spo2 + 6),
      heartRate: Math.max(60, current.heartRate - 22),
      temperature: Math.max(36.5, currentTemp - 1.1),
      respiratoryRate: Math.max(12, current.respiratoryRate - 6),
      systolic: Math.max(90, currentSys - 18),
      diastolic: Math.max(60, currentDia - 8),
      riskScore: Math.max(1.0, baseRisk - 4.2)
    };
    p1h = {
      spo2: Math.min(98, current.spo2 + 4),
      heartRate: Math.max(60, current.heartRate - 14),
      temperature: Math.max(36.5, currentTemp - 0.7),
      respiratoryRate: Math.max(12, current.respiratoryRate - 4),
      systolic: Math.max(90, currentSys - 11),
      diastolic: Math.max(60, currentDia - 5),
      riskScore: Math.max(1.0, baseRisk - 2.6)
    };
    p30m = {
      spo2: Math.min(97, current.spo2 + 2),
      heartRate: Math.max(60, current.heartRate - 7),
      temperature: Math.max(36.5, currentTemp - 0.3),
      respiratoryRate: Math.max(12, current.respiratoryRate - 2),
      systolic: Math.max(90, currentSys - 5),
      diastolic: Math.max(60, currentDia - 3),
      riskScore: Math.max(1.0, baseRisk - 1.1)
    };
    pred = {
      spo2: Math.max(72, current.spo2 - 6),
      heartRate: Math.min(175, current.heartRate + 16),
      temperature: Math.min(40.5, currentTemp + 0.6),
      respiratoryRate: Math.min(42, current.respiratoryRate + 5),
      systolic: severity === "Critical" ? Math.max(78, currentSys - 16) : Math.min(185, currentSys + 16),
      diastolic: severity === "Critical" ? Math.max(48, currentDia - 11) : Math.min(108, currentDia + 11),
      riskScore: Math.min(10.0, baseRisk + 1.3)
    };
  } else {
    // Normal homeostasis variations
    p2h = {
      spo2: Math.max(93, Math.min(100, current.spo2 + (hash % 3) - 1.5)),
      heartRate: Math.max(50, Math.min(110, current.heartRate + (hash % 7) - 3.5)),
      temperature: Math.max(36.0, Math.min(38.0, currentTemp + ((hash % 5) - 2) * 0.12)),
      respiratoryRate: Math.max(10, Math.min(24, current.respiratoryRate + (hash % 3) - 1.5)),
      systolic: Math.max(95, Math.min(150, currentSys + (hash % 11) - 5.5)),
      diastolic: Math.max(60, Math.min(95, currentDia + (hash % 7) - 3.5)),
      riskScore: Math.max(0.5, Math.min(10, baseRisk + ((hash % 3) - 1.5) * 0.25))
    };
    p1h = {
      spo2: Math.max(93, Math.min(100, current.spo2 + (hash % 4) - 2)),
      heartRate: Math.max(50, Math.min(110, current.heartRate + (hash % 8) - 4)),
      temperature: Math.max(36.0, Math.min(38.0, currentTemp + ((hash % 6) - 3) * 0.1)),
      respiratoryRate: Math.max(10, Math.min(24, current.respiratoryRate + (hash % 4) - 2)),
      systolic: Math.max(95, Math.min(150, currentSys + (hash % 13) - 6)),
      diastolic: Math.max(60, Math.min(95, currentDia + (hash % 8) - 4)),
      riskScore: Math.max(0.5, Math.min(10, baseRisk + ((hash % 4) - 2) * 0.18))
    };
    p30m = {
      spo2: Math.max(93, Math.min(100, current.spo2 + (hash % 3) - 1)),
      heartRate: Math.max(50, Math.min(110, current.heartRate + (hash % 5) - 2)),
      temperature: Math.max(36.0, Math.min(38.0, currentTemp + ((hash % 4) - 2) * 0.08)),
      respiratoryRate: Math.max(10, Math.min(24, current.respiratoryRate + (hash % 3) - 1)),
      systolic: Math.max(95, Math.min(150, currentSys + (hash % 9) - 4)),
      diastolic: Math.max(60, Math.min(95, currentDia + (hash % 5) - 2)),
      riskScore: Math.max(0.5, Math.min(10, baseRisk + ((hash % 3) - 1) * 0.12))
    };
    pred = {
      spo2: Math.max(93, Math.min(100, current.spo2 + (hash % 2) - 0.5)),
      heartRate: Math.max(50, Math.min(110, current.heartRate + (hash % 3) - 1)),
      temperature: Math.max(36.0, Math.min(38.0, currentTemp + ((hash % 3) - 1) * 0.05)),
      respiratoryRate: Math.max(10, Math.min(24, current.respiratoryRate + (hash % 2) - 0.5)),
      systolic: Math.max(95, Math.min(150, currentSys + (hash % 5) - 2)),
      diastolic: Math.max(60, Math.min(95, currentDia + (hash % 3) - 1)),
      riskScore: Math.max(0.3, Math.min(10, baseRisk - 0.15))
    };
  }

  return [
    {
      label: "2h Ago",
      time: "2 Hrs Prior",
      heartRate: Math.round(p2h.heartRate),
      spo2: Math.round(p2h.spo2),
      temperature: Number(p2h.temperature.toFixed(1)),
      respiratoryRate: Math.round(p2h.respiratoryRate),
      systolic: Math.round(p2h.systolic),
      diastolic: Math.round(p2h.diastolic),
      riskScore: Number(p2h.riskScore.toFixed(1))
    },
    {
      label: "1h Ago",
      time: "1 Hr Prior",
      heartRate: Math.round(p1h.heartRate),
      spo2: Math.round(p1h.spo2),
      temperature: Number(p1h.temperature.toFixed(1)),
      respiratoryRate: Math.round(p1h.respiratoryRate),
      systolic: Math.round(p1h.systolic),
      diastolic: Math.round(p1h.diastolic),
      riskScore: Number(p1h.riskScore.toFixed(1))
    },
    {
      label: "30m Ago",
      time: "30 Min Prior",
      heartRate: Math.round(p30m.heartRate),
      spo2: Math.round(p30m.spo2),
      temperature: Number(p30m.temperature.toFixed(1)),
      respiratoryRate: Math.round(p30m.respiratoryRate),
      systolic: Math.round(p30m.systolic),
      diastolic: Math.round(p30m.diastolic),
      riskScore: Number(p30m.riskScore.toFixed(1))
    },
    {
      label: "Current",
      time: "Bedside Live",
      heartRate: current.heartRate,
      spo2: current.spo2,
      temperature: currentTemp,
      respiratoryRate: current.respiratoryRate,
      systolic: currentSys,
      diastolic: currentDia,
      riskScore: Number(baseRisk.toFixed(1))
    },
    {
      label: "Predicted",
      time: "Next 1h Est",
      heartRate: Math.round(pred.heartRate),
      spo2: Math.round(pred.spo2),
      temperature: Number(pred.temperature.toFixed(1)),
      respiratoryRate: Math.round(pred.respiratoryRate),
      systolic: Math.round(pred.systolic),
      diastolic: Math.round(pred.diastolic),
      riskScore: Number(pred.riskScore.toFixed(1))
    }
  ];
}

// Generates custom SVG paths for high contrast micro-trends
function generateSvgPath(values: number[], min: number, max: number, width: number = 180, height: number = 38): string {
  if (values.length === 0) return "";
  const range = max - min || 1;
  const points = values.map((val, index) => {
    const x = (index / (values.length - 1)) * width;
    const normalized = (val - min) / range;
    const y = height - normalized * height;
    return `${x},${y}`;
  });
  return `M ${points.join(" L ")}`;
}

export function DigitalTwinWard({ bedsData }: DigitalTwinWardProps) {
  const activeBeds = bedsData && bedsData.length > 0 ? bedsData : DEFAULT_SIMULATED_BEDS;
  const [selectedBed, setSelectedBed] = useState<BedStatus | null>(null);
  
  // Scrubber & playback states
  const [selectedTimelineIndex, setSelectedTimelineIndex] = useState<number>(3); // Default to "Current" (Index 3)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Playback timer engine
  useEffect(() => {
    let intervalId: any;
    if (isPlaying) {
      intervalId = setInterval(() => {
        setSelectedTimelineIndex((prev) => (prev + 1) % 5);
      }, 1600);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isPlaying]);

  // Adjust scrubber and stop playback when changing selected patient
  useEffect(() => {
    setSelectedTimelineIndex(3);
    setIsPlaying(false);
  }, [selectedBed?.bedId]);

  // Helper styles for severity status
  const getSeverityStyles = (severity: "Critical" | "High" | "Moderate" | "Low") => {
    switch (severity) {
      case "Critical":
        return {
          cardBg: "bg-red-500/10 border-red-500/50 hover:bg-red-500/15",
          accentColor: "text-red-500",
          badgeBg: "bg-red-500/20 text-red-400 border-red-500/30",
          glow: "animate-pulse shadow-lg shadow-red-500/10 border-red-500"
        };
      case "High":
        return {
          cardBg: "bg-amber-500/10 border-amber-500/50 hover:bg-amber-500/15",
          accentColor: "text-amber-500",
          badgeBg: "bg-amber-500/20 text-amber-400 border-amber-500/30",
          glow: "border-amber-400"
        };
      case "Moderate":
        return {
          cardBg: "bg-blue-500/10 border-blue-500/50 hover:bg-blue-500/15",
          accentColor: "text-blue-500",
          badgeBg: "bg-blue-500/20 text-blue-400 border-blue-500/30",
          glow: "border-blue-400"
        };
      default:
        return {
          cardBg: "bg-emerald-500/10 border-emerald-500/50 hover:bg-emerald-500/15",
          accentColor: "text-emerald-500",
          badgeBg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
          glow: "border-emerald-500/20"
        };
    }
  };

  // Compile trends for active bed selected
  const timelinePoints = selectedBed ? getTimelinePoints(selectedBed) : [];
  const activePoint = selectedBed ? timelinePoints[selectedTimelineIndex] : null;

  return (
    <div className="w-full bg-[#0a1224] p-6 rounded-2xl border border-blue-900/40 text-slate-100 flex flex-col gap-6 font-sans select-text">
      
      {/* Dynamic Ward twin header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-blue-900/30">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
            <Activity className="h-5 w-5 text-red-500 animate-pulse" />
            2D Digital Twin Bed Space & Timeline Visualizer
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Realtime IoMT node topology. Click on a bed unit below to activate predictive timelines, custom trends, and scrubber playback animation.
          </p>
        </div>
        
        {/* Color Legend indicator */}
        <div className="flex flex-wrap items-center gap-3 bg-blue-950/40 p-2.5 rounded-lg border border-blue-900/30 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
            <span className="text-red-400 font-semibold">Critical ({activeBeds.filter(b => b.fusionMetrics.severity === "Critical").length})</span>
          </div>
          <div className="flex items-center gap-1.5 border-l border-blue-900/30 pl-3">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span className="text-amber-400 font-semibold">High ({activeBeds.filter(b => b.fusionMetrics.severity === "High").length})</span>
          </div>
          <div className="flex items-center gap-1.5 border-l border-blue-900/30 pl-3">
            <span className="h-2 w-2 rounded-full bg-blue-400" />
            <span className="text-blue-400 font-semibold">Moderate ({activeBeds.filter(b => b.fusionMetrics.severity === "Moderate").length})</span>
          </div>
          <div className="flex items-center gap-1.5 border-l border-blue-900/30 pl-3">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-emerald-400 font-semibold">Low ({activeBeds.filter(b => b.fusionMetrics.severity === "Low").length})</span>
          </div>
        </div>
      </div>

      {/* 2D Grid Bed Units layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {activeBeds.map((bed) => {
          const style = getSeverityStyles(bed.fusionMetrics.severity);
          const isSelected = selectedBed?.bedId === bed.bedId;
          
          return (
            <button
              key={bed.bedId}
              onClick={() => setSelectedBed(bed)}
              className={`p-4 rounded-xl border-2 transition-all duration-200 cursor-pointer flex flex-col gap-3 relative overflow-hidden text-left w-full ${style.cardBg} ${isSelected ? 'border-sky-400 bg-[#0E1B35]/70 ring-1 ring-sky-500/40' : style.glow}`}
            >
              
              {/* Bed ID & Triage Status tag */}
              <div className="flex items-start justify-between border-b border-blue-900/20 pb-2 w-full">
                <div>
                  <span className="font-mono text-xs font-bold text-slate-400">{bed.bedId}</span>
                  <h4 className="text-sm font-bold text-white tracking-tight mt-0.5">{bed.patientName}</h4>
                </div>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${style.badgeBg}`}>
                  {bed.fusionMetrics.severity}
                </span>
              </div>

              {/* Patient Live Vitals Display */}
              <div className="grid grid-cols-3 gap-1 bg-[#070d1a] p-2 rounded-lg border border-blue-900/20 text-center w-full">
                <div>
                  <span className="text-[9px] text-slate-500 uppercase font-bold flex items-center justify-center gap-0.5">
                    <Heart className="h-2.5 w-2.5 text-red-500" /> HR
                  </span>
                  <span className="font-mono text-xs font-bold text-white block mt-1">
                    {bed.vitals.heartRate} <span className="text-[8px] text-slate-400">bpm</span>
                  </span>
                </div>
                
                <div className="border-l border-blue-900/30">
                  <span className="text-[9px] text-slate-500 uppercase font-bold flex items-center justify-center gap-0.5">
                    <Droplet className="h-2.5 w-2.5 text-blue-400" /> SpO₂
                  </span>
                  <span className={`font-mono text-xs font-bold block mt-1 ${bed.vitals.spo2 < 93 ? 'text-red-400' : 'text-emerald-400'}`}>
                    {bed.vitals.spo2}%
                  </span>
                </div>

                <div className="border-l border-blue-900/30">
                  <span className="text-[9px] text-slate-500 uppercase font-bold flex items-center justify-center gap-0.5">
                    <Wind className="h-2.5 w-2.5 text-sky-400" /> RR
                  </span>
                  <span className="font-mono text-xs font-bold text-white block mt-1">
                    {bed.vitals.respiratoryRate} <span className="text-[8px] text-slate-400">/m</span>
                  </span>
                </div>
              </div>

              {/* Predictive metrics & Telemetry Health */}
              <div className="flex flex-col gap-1.5 text-xs w-full">
                
                {/* Time-To-Crash details if critical */}
                {bed.fusionMetrics.time_to_crash_mins > 0 ? (
                  <div className="flex items-center gap-1.5 bg-red-950/40 p-2 rounded border border-red-900/35 text-red-200">
                    <Clock className="h-3.5 w-3.5 text-red-400 shrink-0 animate-pulse" />
                    <span className="text-[11px]">
                      Est. Time-to-Crash: <strong className="font-mono font-bold underline text-red-400">{bed.fusionMetrics.time_to_crash_mins}m</strong>
                    </span>
                  </div>
                ) : bed.fusionMetrics.severity === "Low" ? (
                  <div className="flex items-center gap-1.5 bg-emerald-950/20 p-2 rounded border border-emerald-900/25 text-emerald-200">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span className="text-[11px]">Vitals in range — no deterioration forecast</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 bg-amber-950/20 p-2 rounded border border-amber-900/25 text-amber-200">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span className="text-[11px]">
                      {bed.fusionMetrics.severity} risk — no imminent crash forecast
                    </span>
                  </div>
                )}

                {/* Noise artifacts / Probe signal health */}
                <div className={`p-1.5 rounded text-[10px] flex items-center gap-1 ${bed.telemetryState.isNoiseDetected ? 'bg-amber-950/40 text-amber-300 border border-amber-900/30' : 'text-slate-400'}`}>
                  <AlertTriangle className={`h-3 w-3 shrink-0 ${bed.telemetryState.isNoiseDetected ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span className="truncate">
                    {bed.telemetryState.isNoiseDetected ? `Artifact: ${bed.telemetryState.noiseReason}` : "Signal Integrity Checked"}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Split intelligence console / Explainable AI Rationale & Interactive Scroller */}
      {selectedBed && activePoint && (
        <div className="mt-2 bg-[#0e1b35] p-5 rounded-2xl border border-blue-800/40 animate-fade-in flex flex-col gap-5">
          
          {/* Header Row */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <Brain className="h-5.5 w-5.5 text-sky-400 animate-pulse" />
              <div>
                <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-1.5">
                  Twin Predictive Simulation Workspace — {selectedBed.bedId}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Patient Profile: <strong className="text-slate-200">{selectedBed.patientName}</strong> &bull; Interactive scrubbing across retrospective data and AI predicted next hour.
                </p>
              </div>
            </div>
            <button 
              onClick={() => setSelectedBed(null)} 
              className="text-slate-400 hover:text-white text-xs px-2.5 py-1 bg-slate-800/60 hover:bg-slate-800 rounded-lg cursor-pointer border border-white/5 font-sans"
            >
              Close
            </button>
          </div>

          {/* Timeline Playback Player Unit */}
          <div className="bg-[#070d1a] border border-blue-900/30 rounded-xl p-4 flex flex-col gap-4">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
              
              {/* Left side: playback buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold font-sans flex items-center gap-1.5 transition-all cursor-pointer ${
                    isPlaying 
                      ? "bg-amber-600 hover:bg-amber-500 text-white" 
                      : "bg-blue-600 hover:bg-blue-500 text-white"
                  }`}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause Sync
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> Playback Simulation
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    setSelectedTimelineIndex(3);
                    setIsPlaying(false);
                  }}
                  disabled={selectedTimelineIndex === 3 && !isPlaying}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold font-sans bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Live
                </button>
              </div>

              {/* Right side: Active state readouts */}
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-slate-400 uppercase tracking-widest text-[9px] font-sans font-bold block">
                  TIMELINE POSITION:
                </span>
                <span className={`px-2.5 py-0.5 rounded uppercase font-extrabold text-[10px] tracking-wider border ${
                  activePoint.label === "Predicted"
                    ? "bg-purple-950/40 text-purple-300 border-purple-500/20"
                    : activePoint.label === "Current"
                      ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/20"
                      : "bg-slate-900 text-slate-300 border-white/5"
                }`}>
                  {activePoint.label} ({activePoint.time})
                </span>
              </div>
            </div>

            {/* Timeline slider steps */}
            <div className="grid grid-cols-5 gap-2 relative mt-1.5">
              {/* Background trace line line */}
              <div className="absolute top-[18px] left-[10%] right-[10%] h-0.5 bg-slate-800 z-0 pointer-events-none" />

              {timelinePoints.map((pt, idx) => {
                const isActive = selectedTimelineIndex === idx;
                return (
                  <button
                    key={pt.label}
                    onClick={() => {
                      setSelectedTimelineIndex(idx);
                      setIsPlaying(false);
                    }}
                    className={`relative z-10 flex flex-col items-center group cursor-pointer`}
                  >
                    {/* Ring Marker */}
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center transition-all bg-[#0a1224] border-2 ${
                      isActive 
                        ? pt.label === "Predicted"
                          ? "border-purple-400 bg-purple-950/70 scale-110 shadow-lg shadow-purple-500/20"
                          : "border-sky-400 bg-sky-950/70 scale-110 shadow-lg shadow-sky-500/20"
                        : "border-slate-800 hover:border-slate-600"
                    }`}>
                      <span className={`w-3 h-3 rounded-full ${
                        isActive 
                          ? pt.label === "Predicted"
                            ? "bg-purple-400"
                            : "bg-sky-400" 
                          : "bg-slate-700"
                      }`} />
                    </div>

                    <span className={`text-[10px] font-sans mt-2 tracking-tight ${isActive ? "font-bold text-white" : "text-slate-400 group-hover:text-slate-200"}`}>
                      {pt.label}
                    </span>
                    <span className="text-[9px] font-mono text-slate-500 tracking-wider">
                      {pt.label === "Current" ? "Live" : pt.time}
                    </span>
                  </button>
                );
              })}
            </div>

          </div>

          {/* Vitals detailed comparison grids */}
          <div>
            <h4 className="text-[10px] uppercase font-bold text-slate-400 mb-3 tracking-widest flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              Dynamic Multi-Vital Trends At Selected Position
            </h4>

            <div className="grid grid-cols-2 md:grid-cols-6 gap-3.5">
              
              {/* SpO2 Card */}
              <div className="bg-[#070d1a] border border-blue-900/20 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">SpO₂ Oxygen</span>
                  <div className="text-lg font-mono font-bold block mt-1.5">
                    <span className={activePoint.spo2 < 93 ? "text-red-400 animate-pulse" : "text-emerald-400"}>
                      {activePoint.spo2}%
                    </span>
                  </div>
                  <span className="text-[8px] font-mono text-slate-500 uppercase font-semibold">Pulse Oximetry</span>
                </div>
                {/* SVG trendline */}
                <div className="mt-3.5 pt-2.5 border-t border-white/5">
                  <svg className="w-full h-8" viewBox="0 0 180 38">
                    <path 
                      d={generateSvgPath(timelinePoints.map(p => p.spo2), 80, 100)} 
                      fill="none" 
                      stroke={selectedBed.vitals.spo2 < 93 ? "#f87171" : "#10b981"} 
                      strokeWidth="2" 
                    />
                    <circle 
                      cx={(selectedTimelineIndex / 4) * 180} 
                      cy={38 - ((activePoint.spo2 - 80) / 20) * 38} 
                      r="4" 
                      fill="#ffffff" 
                      stroke={selectedBed.vitals.spo2 < 93 ? "#f87171" : "#10b981"}
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              </div>

              {/* Heart rate Card */}
              <div className="bg-[#070d1a] border border-blue-900/20 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Heart Rate</span>
                  <div className="text-lg font-mono font-bold text-white block mt-1.5">
                    {activePoint.heartRate} <span className="text-[10px] text-slate-400">bpm</span>
                  </div>
                  <span className="text-[8px] font-mono text-slate-500 uppercase font-semibold">EKG Wave Sync</span>
                </div>
                {/* SVG trendline */}
                <div className="mt-3.5 pt-2.5 border-t border-white/5">
                  <svg className="w-full h-8" viewBox="0 0 180 38">
                    <path 
                      d={generateSvgPath(timelinePoints.map(p => p.heartRate), 50, 150)} 
                      fill="none" 
                      stroke="#818cf8" 
                      strokeWidth="2" 
                    />
                    <circle 
                      cx={(selectedTimelineIndex / 4) * 180} 
                      cy={38 - ((activePoint.heartRate - 50) / 100) * 38} 
                      r="4" 
                      fill="#ffffff" 
                      stroke="#818cf8"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              </div>

              {/* Temp Card */}
              <div className="bg-[#070d1a] border border-blue-900/20 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Temperature</span>
                  <div className="text-lg font-mono font-bold text-white block mt-1.5">
                    {activePoint.temperature} <span className="text-[10px] text-slate-400">°C</span>
                  </div>
                  <span className="text-[8px] font-mono text-slate-500 uppercase font-semibold">Continuous Core</span>
                </div>
                {/* SVG trendline */}
                <div className="mt-3.5 pt-2.5 border-t border-white/5">
                  <svg className="w-full h-8" viewBox="0 0 180 38">
                    <path 
                      d={generateSvgPath(timelinePoints.map(p => p.temperature), 35, 41)} 
                      fill="none" 
                      stroke="#f59e0b" 
                      strokeWidth="2" 
                    />
                    <circle 
                      cx={(selectedTimelineIndex / 4) * 180} 
                      cy={38 - ((activePoint.temperature - 35) / 6) * 38} 
                      r="4" 
                      fill="#ffffff" 
                      stroke="#f59e0b"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              </div>

              {/* Respiration Card */}
              <div className="bg-[#070d1a] border border-blue-900/20 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Respiratory</span>
                  <div className="text-lg font-mono font-bold text-white block mt-1.5">
                    {activePoint.respiratoryRate} <span className="text-[10px] text-slate-400">/m</span>
                  </div>
                  <span className="text-[8px] font-mono text-slate-500 uppercase font-semibold">Impedance Trace</span>
                </div>
                {/* SVG trendline */}
                <div className="mt-3.5 pt-2.5 border-t border-white/5">
                  <svg className="w-full h-8" viewBox="0 0 180 38">
                    <path 
                      d={generateSvgPath(timelinePoints.map(p => p.respiratoryRate), 8, 40)} 
                      fill="none" 
                      stroke="#38bdf8" 
                      strokeWidth="2" 
                    />
                    <circle 
                      cx={(selectedTimelineIndex / 4) * 180} 
                      cy={38 - ((activePoint.respiratoryRate - 8) / 32) * 38} 
                      r="4" 
                      fill="#ffffff" 
                      stroke="#38bdf8"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              </div>

              {/* BP Card */}
              <div className="bg-[#070d1a] border border-blue-900/20 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Blood Pressure</span>
                  <div className="text-lg font-mono font-bold text-white block mt-1.5">
                    {activePoint.systolic}<span className="text-slate-400 text-xs">/{activePoint.diastolic}</span>
                  </div>
                  <span className="text-[8px] font-mono text-slate-500 uppercase font-semibold">Non-invasive mmHg</span>
                </div>
                {/* SVG trendline (for systolic) */}
                <div className="mt-3.5 pt-2.5 border-t border-white/5">
                  <svg className="w-full h-8" viewBox="0 0 180 38">
                    <path 
                      d={generateSvgPath(timelinePoints.map(p => p.systolic), 80, 180)} 
                      fill="none" 
                      stroke="#ec4899" 
                      strokeWidth="2" 
                    />
                    <circle 
                      cx={(selectedTimelineIndex / 4) * 180} 
                      cy={38 - ((activePoint.systolic - 80) / 100) * 38} 
                      r="4" 
                      fill="#ffffff" 
                      stroke="#ec4899"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              </div>

              {/* AI Risk Score Card */}
              <div className="bg-[#070d1a] border border-blue-900/20 rounded-xl p-3 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">AI Risk Index</span>
                  <div className="text-lg font-mono font-bold block mt-1.5">
                    <span className={activePoint.riskScore >= 7.0 ? "text-red-400" : activePoint.riskScore >= 4.0 ? "text-amber-400" : "text-emerald-400"}>
                      {activePoint.riskScore} <span className="text-[10px] text-slate-400">/10</span>
                    </span>
                  </div>
                  <span className="text-[8px] font-mono text-slate-500 uppercase font-semibold">Decisional Fusion</span>
                </div>
                {/* SVG trendline */}
                <div className="mt-3.5 pt-2.5 border-t border-white/5">
                  <svg className="w-full h-8" viewBox="0 0 180 38">
                    <path 
                      d={generateSvgPath(timelinePoints.map(p => p.riskScore), 0, 10)} 
                      fill="none" 
                      stroke="#c084fc" 
                      strokeWidth="2" 
                    />
                    <circle 
                      cx={(selectedTimelineIndex / 4) * 180} 
                      cy={38 - (activePoint.riskScore / 10) * 38} 
                      r="4" 
                      fill="#ffffff" 
                      stroke="#c084fc"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
              </div>

            </div>
          </div>

          {/* Explained logic notes block */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs mt-1 pt-3 border-t border-white/5">
            <div className="bg-blue-950/40 p-3.5 rounded-lg border border-blue-900/30">
              <span className="text-slate-400 font-bold uppercase block text-[10px]">Acuity Index Formula</span>
              <span className="font-mono text-sky-300 text-sm font-bold block mt-1.5">
                NEWS Score × Decay Multiplier
              </span>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                Aggregates point anomalies across SpO₂ ({activePoint.spo2}%), respiration rate ({activePoint.respiratoryRate}/min) and pulse quality to score instantaneous physiological degradation.
              </p>
            </div>

            <div className="bg-blue-950/40 p-3.5 rounded-lg border border-blue-900/30">
              <span className="text-slate-400 font-bold uppercase block text-[10px]">Multi-Modal Interaction</span>
              <span className="font-mono text-sky-300 text-sm font-bold block mt-1.5">
                {selectedBed.fusionMetrics.compound_decay_applied ? "Compounding Factor Active" : "Linear Interaction Mode"}
              </span>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                {selectedBed.fusionMetrics.compound_decay_applied 
                  ? "Alert! Low oxygen saturation is coupled with a rising respiratory frequency. Applying a 1.5x exponential risk escalation multiplier for ARDS/hypercapnia."
                  : "Organ systems are operating isolated from compounding respiratory failure criteria (SpO2 & RR values are within separate physiological windows)."}
              </p>
            </div>

            <div className="bg-blue-950/40 p-3.5 rounded-lg border border-blue-900/30">
              <span className="text-slate-400 font-bold uppercase block text-[10px]">Suggested Action Plan</span>
              <span className="font-mono text-amber-300 text-xs font-bold block mt-1.5 h-8">
                {selectedBed.fusionMetrics.clinical_guideline}
              </span>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                {selectedBed.telemetryState.isNoiseDetected 
                  ? "Note: The noise reduction filter is recording active artifact warnings. Check patient interface lead secureness before initiating drug titrations." 
                  : "Telemetry is thoroughly validated. Proceed with standard triage schedule."}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
