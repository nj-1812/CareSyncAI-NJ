import React, { useState, useEffect } from "react";
import { 
  Camera, 
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  Minus, 
  Activity, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle, 
  Eye, 
  Sliders, 
  Heart,
  Thermometer,
  Zap,
  HelpCircle
} from "lucide-react";
import { 
  evaluateMultimodalIntelligence, 
  MultimodalInputs, 
  CameraMotionState, 
  BedExitState, 
  ChestExpansionState, 
  PpgSignalTrend,
  getInitialMultimodalState
} from "../utils/multimodalEngine";
import { PatientVitals } from "../utils/predictiveEngine";

interface MultimodalIntelligenceCardProps {
  patientId: string;
  patientName: string;
  patientVitals: PatientVitals;
}

export function MultimodalIntelligenceCard({ 
  patientId, 
  patientName, 
  patientVitals 
}: MultimodalIntelligenceCardProps) {
  // Initialize from hash utility so different patients have different initial interesting states
  const initialState = getInitialMultimodalState(patientId);

  // Simulation state variables
  const [cameraMotion, setCameraMotion] = useState<CameraMotionState>(initialState.cameraMotion);
  const [bedExit, setBedExit] = useState<BedExitState>(initialState.bedExit);
  const [chestMovement, setChestMovement] = useState<ChestExpansionState>(initialState.chestMovement);
  const [ppgTrend, setPpgTrend] = useState<PpgSignalTrend>(initialState.ppgTrend);
  
  // Interactive Tuner Panel Toggle
  const [isTuning, setIsTuning] = useState<boolean>(false);

  // Auto-flipper to simulate live fluctuation dynamics
  const [pulseWaveform, setPulseWaveform] = useState<number[]>([]);
  useEffect(() => {
    // Generate simulated live wave
    const points = 40;
    const initialWave = Array.from({ length: points }, (_, i) => {
      const base = Math.sin((i / points) * Math.PI * 4);
      const noise = (Math.random() - 0.5) * 0.15;
      return base + noise;
    });
    setPulseWaveform(initialWave);

    const timer = setInterval(() => {
      setPulseWaveform(prev => {
        const next = [...prev.slice(1)];
        // Create sinus wave with notch
        const index = prev.length;
        const x = (index / points) * Math.PI * 4;
        let val = Math.sin(x);
        // Add dicrotic notch simulation
        if (index % 10 === 4 || index % 10 === 5) {
          val += 0.35;
        }
        const noise = (Math.random() - 0.5) * 0.1;
        
        // Modify amplitude according to selected ppgTrend state
        let scale = 1.0;
        if (ppgTrend === "weak-dicrotic-notch") scale = 0.45;
        if (ppgTrend === "pulseless-flatline") scale = 0.02;
        if (ppgTrend === "vasoconstriction-clamp") scale = 0.6;
        if (ppgTrend === "irregular-arrhythmic") scale = Math.random() > 0.5 ? 1.2 : 0.4;

        next.push(val * scale + noise);
        return next;
      });
    }, 150);

    return () => clearInterval(timer);
  }, [ppgTrend]);

  // Perform Fusion Intelligence assessment
  const assessment = evaluateMultimodalIntelligence({
    vitals: patientVitals,
    cameraMotion,
    bedExit,
    chestMovement,
    ppgTrend
  });

  const getUrgencyBadge = (u: typeof assessment.urgency) => {
    switch (u) {
      case "Critical":
        return "bg-red-500/20 text-red-400 border-red-500/35 animate-pulse font-extrabold";
      case "High":
        return "bg-orange-500/20 text-orange-400 border-orange-500/35 font-extrabold";
      case "Medium":
        return "bg-yellow-500/15 text-yellow-300 border-yellow-500/25";
      default:
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/25";
    }
  };

  const getUrgencyText = (u: typeof assessment.urgency) => {
    switch (u) {
      case "Critical": return "text-red-400";
      case "High": return "text-orange-400";
      case "Medium": return "text-yellow-300";
      default: return "text-emerald-400";
    }
  };

  const getUrgencyBorder = (u: typeof assessment.urgency) => {
    switch (u) {
      case "Critical": return "border-red-600/50 shadow-red-950/20";
      case "High": return "border-orange-600/40 shadow-orange-950/15";
      case "Medium": return "border-yellow-600/30 shadow-yellow-950/10";
      default: return "border-emerald-600/30 shadow-emerald-950/10";
    }
  };

  return (
    <div className={`mt-3.5 rounded-2xl border bg-[#030613]/95 text-slate-100 p-4 transition-all duration-300 shadow-xl ${getUrgencyBorder(assessment.urgency)} select-text`}>
      
      {/* Upper Title Block */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-gradient-to-br from-cyan-500/10 to-indigo-500/10 border border-cyan-500/30 rounded-xl">
            <Zap className="h-4.5 w-4.5 text-cyan-400 animate-pulse" />
          </div>
          <div>
            <h4 className="font-extrabold text-[12px] uppercase tracking-wider text-slate-200 font-sans flex items-center gap-1.5">
              Multimodal Intelligence
              <span className="text-[10px] text-slate-400 normal-case font-mono font-normal">({patientName})</span>
            </h4>
            <p className="text-[9px] text-slate-400">Sensor fusion (Physiological telemetry + Vision movement analysis)</p>
          </div>
        </div>

        {/* Tune simulation state override toggle button */}
        <button
          onClick={() => setIsTuning(!isTuning)}
          className={`py-1 px-2.5 rounded-lg border text-[9px] font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
            isTuning 
              ? "bg-cyan-950/40 text-cyan-300 border-cyan-500/40 shadow" 
              : "bg-white/[0.02] text-slate-300 border-white/10 hover:bg-white/[0.06]"
          }`}
        >
          <Sliders className="h-3 w-3" />
          {isTuning ? "Lock Parameters" : "Override Feed"}
        </button>
      </div>

      {/* Override Parameters / Simulation Tuner Matrix */}
      {isTuning && (
        <div className="mt-3 bg-white/[0.02] border border-white/5 p-3 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3.5 animate-fade-in">
          
          {/* Camera Motion Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1">
              <Camera className="h-3 w-3 text-cyan-400" /> Bedside Camera Motion
            </label>
            <select
              value={cameraMotion}
              onChange={(e) => setCameraMotion(e.target.value as CameraMotionState)}
              className="bg-[#050B19] border border-white/10 text-[11px] rounded-lg p-1.5 focus:outline-none focus:border-cyan-400 text-slate-200 font-sans cursor-pointer"
            >
              <option value="stable">Stable / Healthy Sleep</option>
              <option value="restless">Restless Tossing & Turn</option>
              <option value="thrashing">Thrashing delirium / Seizure</option>
              <option value="attempting-exit">Upright Pre-exit attempt</option>
              <option value="lethargic-unresponsive">Lethargic / No response</option>
            </select>
          </div>

          {/* Bed Exit Proximity Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1">
              <Sliders className="h-3 w-3 text-emerald-400" /> Sensor Bed Exit Guard
            </label>
            <select
              value={bedExit}
              onChange={(e) => setBedExit(e.target.value as BedExitState)}
              className="bg-[#050B19] border border-white/10 text-[11px] rounded-lg p-1.5 focus:outline-none focus:border-emerald-400 text-slate-200 font-sans cursor-pointer"
            >
              <option value="in-bed-recline">In bed Focal Center</option>
              <option value="sitting-edge">Sitting on bed border</option>
              <option value="exiting-bed">Exiting Bed Rail partition</option>
              <option value="bed-vacant">Empty Bed mattress</option>
            </select>
          </div>

          {/* Chest Expansion Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1">
              <Activity className="h-3 w-3 text-sky-400" /> Vision Chest Excursions
            </label>
            <select
              value={chestMovement}
              onChange={(e) => setChestMovement(e.target.value as ChestExpansionState)}
              className="bg-[#050B19] border border-white/10 text-[11px] rounded-lg p-1.5 focus:outline-none focus:border-sky-400 text-slate-200 font-sans cursor-pointer"
            >
              <option value="normal-symmetric">Normal symmetric breathing</option>
              <option value="reduced-shallow">Reduced / Shallow depth</option>
              <option value="exaggerated-labored">Labored accessory accessory heave</option>
              <option value="asymmetric-splinting">Asymmetric rib expansion</option>
              <option value="apneic-pause">Apnea warning pause</option>
            </select>
          </div>

          {/* PPG signal trend Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] text-slate-300 font-bold uppercase tracking-wider flex items-center gap-1">
              <Heart className="h-3 w-3 text-red-400" /> PPG Wave Envelope Quality
            </label>
            <select
              value={ppgTrend}
              onChange={(e) => setPpgTrend(e.target.value as PpgSignalTrend)}
              className="bg-[#050B19] border border-white/10 text-[11px] rounded-lg p-1.5 focus:outline-none focus:border-red-400 text-slate-200 font-sans cursor-pointer"
            >
              <option value="stable-amplitude">Robust perfusion envelope</option>
              <option value="weak-dicrotic-notch">Weak dicrotic notch</option>
              <option value="irregular-arrhythmic">Irregular / High PVC beat rate</option>
              <option value="vasoconstriction-clamp">Clamped sympathetic output</option>
              <option value="pulseless-flatline">Arterial Flatline pulse</option>
            </select>
          </div>

        </div>
      )}

      {/* CORE ASSESSMENT SCORE BLOCK */}
      <div className="mt-3.5 grid grid-cols-1 md:grid-cols-12 gap-3.5">
        
        {/* Left Side: Dial Gauge & Syndrome Title */}
        <div className="md:col-span-4 flex flex-col items-center justify-center bg-white/[0.02] border border-white/5 rounded-xl p-3.5 text-center relative overflow-hidden">
          <div className="absolute top-2 left-2 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping"></span>
            <span className="text-[8px] font-mono text-slate-400 uppercase">Live Sensor Fusion</span>
          </div>

          <div className="text-[9px] uppercase text-slate-400 tracking-wider font-bold mb-1">Unified Multi-Index</div>
          
          <div className="relative flex items-center justify-center my-1">
            {/* Round dial design */}
            <svg className="w-24 h-24 transform -rotate-90">
              <circle
                cx="48"
                cy="48"
                r="38"
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="4"
                fill="transparent"
              />
              <circle
                cx="48"
                cy="48"
                r="38"
                stroke="currentColor"
                strokeWidth="5"
                fill="transparent"
                strokeDasharray={`${2 * Math.PI * 38}`}
                strokeDashoffset={`${2 * Math.PI * 38 * (1 - assessment.overallScore / 100)}`}
                className={getUrgencyText(assessment.urgency)}
              />
            </svg>
            <div className="absolute flex flex-col items-center justify-center">
              <span className={`text-3xl font-extrabold font-mono tracking-tight ${getUrgencyText(assessment.urgency)}`}>
                {assessment.overallScore}
              </span>
              <span className="text-[8px] font-mono text-slate-500">/ 100 MAX</span>
            </div>
          </div>

          <span className={`px-2.5 py-0.5 rounded-full text-[9px] uppercase border font-extrabold mt-1.5 tracking-wider ${getUrgencyBadge(assessment.urgency)}`}>
            {assessment.urgency} URGENCY
          </span>
          
          <span className="text-[9px] text-slate-400 mt-1 font-mono">
            Confidence Weight: <b className="text-cyan-400">{assessment.confidence}%</b>
          </span>
        </div>

        {/* Right Side: Syndrome Identity & Multimodal Summary */}
        <div className="md:col-span-8 bg-white/[0.02] border border-white/5 rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-1">
              <ShieldAlert className={`h-4 w-4 ${getUrgencyText(assessment.urgency)} shrink-0`} />
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">Diagnosed Risk Syndrome</span>
            </div>
            
            <h5 className="text-sm font-extrabold text-slate-100 tracking-wide mt-1 leading-snug">
              {assessment.syndromeTitle}
            </h5>

            <p className="text-[10px] text-slate-400 leading-relaxed mt-2 p-2 rounded-lg bg-white/[0.02] border border-white/5">
              💡 <span className="font-semibold text-slate-200">Physiology:</span> {assessment.hemodynamicSummary}
            </p>

            <p className="text-[10px] text-slate-400 leading-relaxed mt-1.5 p-2 rounded-lg bg-white/[0.02] border border-white/5">
              📷 <span className="font-semibold text-slate-200">Vision Analytics:</span> {assessment.visionSummary}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {assessment.contributingFactors.map((f, i) => (
              <span key={i} className="text-[9px] px-2 py-0.5 rounded bg-white/[0.03] border border-white/5 text-slate-300 font-medium">
                ✓ {f}
              </span>
            ))}
          </div>
        </div>

      </div>

      {/* LIVE PPG ENVELOPE CHRONOLOGY VIEW */}
      <div className="mt-3 bg-slate-950/60 rounded-xl border border-white/5 p-3 flex flex-col gap-2 relative">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold text-slate-300 uppercase tracking-widest font-mono flex items-center gap-1">
            <Heart className="h-3.5 w-3.5 text-red-500 animate-pulse" /> Live Pulse Photoplethysmography (PPG Envelope)
          </span>
          <span className="text-slate-500 font-mono text-[9px] uppercase">
            Trend: <strong className="text-red-400 font-bold">{ppgTrend.replace("-", " ")}</strong>
          </span>
        </div>

        {/* CSS Canvas Graph simulating high frequency PPG sweeps */}
        <div className="h-14 bg-[#01040A] rounded-lg border border-white/5 relative flex items-end overflow-hidden px-2 pb-1.5 gap-0.5">
          {pulseWaveform.map((val, idx) => {
            // Map sine value to percentage
            const heightPct = Math.max(5, Math.min(95, Math.round(((val + 1.5) / 3.0) * 85)));
            return (
              <div 
                key={idx} 
                className="flex-1 rounded-t-sm transition-all duration-150"
                style={{ 
                  height: `${heightPct}%`,
                  backgroundColor: ppgTrend === "pulseless-flatline" 
                    ? "rgba(239, 68, 68, 0.4)" 
                    : ppgTrend === "irregular-arrhythmic" 
                      ? "rgba(234, 179, 8, 0.7)" 
                      : "rgba(34, 211, 238, 0.75)"
                }}
              />
            );
          })}
          
          <div className="absolute inset-x-0 bottom-0 top-0 pointer-events-none flex flex-col justify-between opacity-30 select-none px-2 text-[8px] font-mono font-medium py-1">
            <span className="text-slate-500 text-right">Perfusion Max</span>
            <span className="text-slate-500 text-right">0 mV Baseline</span>
          </div>
        </div>
      </div>

      {/* FUSED TELEMETRY INSIGHTS FEEDS */}
      <div className="mt-3">
        <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold block mb-2 font-mono">
          Unified Diagnostics Fusion (Attribution Weights)
        </span>
        
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {assessment.fusedTelemetryInsights.map((insight, idx) => {
            let borderStatus = "border-white/5 bg-transparent";
            let bulletColor = "text-slate-500";
            if (insight.status === "critical") {
              borderStatus = "border-red-500/20 bg-red-500/5";
              bulletColor = "text-red-400 animate-pulse";
            } else if (insight.status === "warning") {
              borderStatus = "border-yellow-500/20 bg-yellow-500/5";
              bulletColor = "text-yellow-300";
            }

            return (
              <div key={idx} className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1 transition-all ${borderStatus}`}>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-white/5 border border-white/5 text-slate-400 font-bold uppercase tracking-wider">
                    {insight.modality}
                  </span>
                  <span className={`w-2 h-2 rounded-full ${bulletColor} inline-block bg-current`}></span>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-200 mt-1">{insight.factor}</div>
                  <p className="text-[9px] text-slate-400 mt-0.5 leading-relaxed">{insight.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PROACTIVE DECISION-SUPPORT WORKFLOW ACTIONS */}
      <div className="mt-3.5 border-t border-white/10 pt-3">
        <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold block mb-2.5 font-mono">
          Proactive Clinical Countermeasures (Critical Care)
        </span>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {assessment.recommendedActions.map((act, index) => (
            <div 
              key={index} 
              className="flex items-start gap-2 bg-[#081B34]/40 border border-[#0F3666]/40 p-2.5 rounded-xl transition duration-200 hover:bg-[#0C2442]/60 hover:border-[#154682]/60"
            >
              <CheckCircle className="h-4 w-4 text-cyan-400 mt-0.5 flex-shrink-0" />
              <span className="text-[11px] text-slate-200 leading-relaxed font-sans">{act}</span>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
