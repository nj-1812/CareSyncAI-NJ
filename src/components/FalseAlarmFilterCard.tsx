import React from "react";
import { 
  AlertTriangle, 
  CheckCircle, 
  RotateCcw, 
  Sparkles, 
  ShieldAlert,
  Cpu, 
  Activity,
  Heart
} from "lucide-react";
import { ArtifactType, ArtifactAnalysis } from "../utils/falseAlarmFilter";

interface FalseAlarmFilterCardProps {
  patientId: string;
  patientName: string;
  currentAnalysis: ArtifactAnalysis | null;
  activePreset: ArtifactType | "None";
  onSelectPreset: (preset: ArtifactType | "None") => void;
}

export function FalseAlarmFilterCard({
  patientId,
  patientName,
  currentAnalysis,
  activePreset,
  onSelectPreset
}: FalseAlarmFilterCardProps) {
  
  // Safe accessor if currentAnalysis excels or is null
  const analysis: ArtifactAnalysis = currentAnalysis || {
    isArtifact: false,
    confidence: 0,
    rootCause: null,
    signalQualityScore: 100,
    suggestedCorrection: "No technical interference registered. Normal signal locks.",
    displayWarning: "",
    timestamp: new Date().toLocaleTimeString("en-US", { hour12: false })
  };

  const artifactOptions: { label: string; value: ArtifactType }[] = [
    { label: "Motion Artifact", value: "Motion artifact" },
    { label: "Probe Displacement", value: "Probe displacement" },
    { label: "Cable Disconnect", value: "Cable disconnect" },
    { label: "Sensor Noise", value: "Sensor noise" },
    { label: "Poor Signal Quality", value: "Poor signal quality" },
    { label: "Temporary Movement", value: "Temporary patient movement" }
  ];

  return (
    <div key={patientId} className="mt-3 bg-[#0A1118] border border-amber-950/40 rounded-xl p-4.5 select-text text-white animate-fade-in">
      
      {/* Header element */}
      <div className="flex items-center justify-between mb-3.5 pb-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-amber-400 animate-pulse" />
          <h4 className="text-xs uppercase tracking-wider font-bold text-slate-100 font-sans">
            AI False Alarm Filter & Signal Diagnostics
          </h4>
        </div>
        <span className="text-[9px] font-mono font-semibold text-slate-400 uppercase tracking-widest">
          ACTIVE GATEWAY
        </span>
      </div>

      {/* Primary diagnostic dashboard */}
      {analysis.isArtifact ? (
        <div className="bg-amber-950/20 border-l-3 border-amber-500 rounded-r-lg p-3 text-xs mb-4">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-400 font-sans text-xs flex items-center gap-1 uppercase tracking-wide">
                  ARTIFACT LOCK: {analysis.rootCause?.toUpperCase()}
                </span>
                <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.2 bg-amber-950/50 rounded border border-amber-500/20">
                  {analysis.confidence}% Conf
                </span>
              </div>
              
              <p className="mt-2 text-slate-200 font-semibold font-sans">
                &ldquo;{analysis.displayWarning}&rdquo;
              </p>

              {/* Advanced scores */}
              <div className="grid grid-cols-2 gap-3 mt-3 pt-2.5 border-t border-white/5">
                <div>
                  <span className="text-[10px] text-slate-400 font-sans uppercase tracking-wider block">Signal Integrity</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <div className="flex-1 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full ${
                          analysis.signalQualityScore < 20 
                            ? "bg-rose-500" 
                            : analysis.signalQualityScore < 50 
                              ? "bg-amber-500" 
                              : "bg-emerald-500"
                        }`}
                        style={{ width: `${analysis.signalQualityScore}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono font-bold text-slate-300">
                      {analysis.signalQualityScore}%
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-sans uppercase tracking-wider block">Diagnostics timestamp</span>
                  <span className="text-[10px] font-mono font-semibold text-slate-300 block mt-1">
                    {analysis.timestamp}
                  </span>
                </div>
              </div>

              {/* Actionable correction */}
              <div className="mt-3 bg-[#130E0A] p-2.5 rounded-lg border border-amber-500/10 text-[11px] text-slate-300 select-text leading-relaxed font-sans">
                <strong className="text-amber-400 font-medium">Suggested Correction:</strong>{" "}
                {analysis.suggestedCorrection}
              </div>

            </div>
          </div>
        </div>
      ) : (
        <div className="bg-emerald-950/15 border-l-3 border-emerald-500 rounded-r-lg p-3 text-xs mb-4">
          <div className="flex items-start gap-2">
            <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-400 font-sans text-xs flex items-center gap-1 uppercase tracking-wide">
                  SIGNAL HEALTH: INTACT
                </span>
                <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.2 bg-emerald-950/50 rounded border border-emerald-500/15">
                  100% Integrity
                </span>
              </div>
              <p className="mt-1 text-slate-300 text-xs font-sans">
                Telemetry wave stream validated clean. Physiological variations are clinical. No false alarm hazard.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Artifact Injection simulation unit */}
      <div className="bg-[#101922] rounded-xl p-3 border border-white/5">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2.5 flex items-center gap-1">
          <Activity className="h-3 w-3 text-amber-500" />
          Artifact Injection & Stress Simulation
        </span>

        <div className="grid grid-cols-2 gap-1.5">
          {artifactOptions.map((opt) => {
            const isSelected = activePreset === opt.value;
            return (
              <button
                key={opt.value}
                onClick={() => onSelectPreset(opt.value)}
                className={`py-1 px-2 rounded-lg text-[10px] font-sans font-bold text-left border transition-all duration-150 cursor-pointer ${
                  isSelected
                    ? "bg-amber-500/15 text-amber-400 border-amber-500/40 shadow-inner"
                    : "bg-[#0A1118] hover:bg-[#14212D] text-slate-300 border-white/5"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>{opt.label}</span>
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0 ml-1.5" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Clear/restore button */}
        <div className="mt-2.5 pt-2 border-t border-white/5 flex gap-2">
          <button
            onClick={() => onSelectPreset("None")}
            disabled={activePreset === "None"}
            className={`w-full py-1 px-3 rounded-lg text-[10px] font-sans font-bold flex items-center justify-center gap-1 transition-all duration-150 cursor-pointer ${
              activePreset === "None"
                ? "bg-slate-800 text-slate-500 border-transparent opacity-50 cursor-not-allowed"
                : "bg-emerald-600 hover:bg-emerald-500 text-white border-transparent"
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            Restore Clear Telemetry Lock
          </button>
        </div>
      </div>

    </div>
  );
}
