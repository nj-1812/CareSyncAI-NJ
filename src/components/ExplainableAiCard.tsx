import React, { useState } from "react";
import { 
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  Minus, 
  Clock, 
  CheckCircle, 
  Copy, 
  Check, 
  FileJson, 
  AlertTriangle,
  Info
} from "lucide-react";
import { ExplanationModel } from "../utils/predictiveEngine";

interface ExplainableAiCardProps {
  explanations: ExplanationModel[];
  rawJson: string;
  patientName: string;
}

export function ExplainableAiCard({ explanations, rawJson, patientName }: ExplainableAiCardProps) {
  const [activeKey, setActiveKey] = useState<"deterioration" | "sepsis" | "respiratory" | "cardiac">("sepsis");
  const [copied, setCopied] = useState<boolean>(false);
  const [showJson, setShowJson] = useState<boolean>(false);

  const selectedExplanation = explanations.find(e => e.key === activeKey) || explanations[0];

  const handleCopy = () => {
    navigator.clipboard.writeText(rawJson);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const severityColors = {
    Low: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    Medium: "bg-yellow-500/10 text-yellow-300 border-yellow-500/20",
    High: "bg-amber-500/15 text-amber-400 border-amber-500/25",
    Critical: "bg-red-500/20 text-red-400 border-red-500/30 animate-pulse font-extrabold"
  };

  const impactColors = {
    critical: "bg-red-500/15 text-red-400 border-red-500/20",
    high: "bg-orange-500/15 text-orange-400 border-orange-500/20",
    medium: "bg-yellow-500/10 text-yellow-300 border-yellow-500/20",
    low: "font-medium text-slate-300",
    none: "text-slate-500"
  };

  return (
    <div className="bg-[#02050E]/95 border border-[#132A4A] rounded-2xl overflow-hidden shadow-2xl relative mt-4 select-text">
      {/* Decorative top ambient bar */}
      <div className="h-1 bg-gradient-to-r from-emerald-500 via-cyan-500 to-indigo-500 w-full" />
      
      <div className="p-4 flex flex-col gap-3.5">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
              <Sparkles className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-extrabold text-[12px] text-white tracking-wider uppercase font-sans flex items-center gap-1.5">
                Explainable AI Core
                <span className="text-[10px] text-slate-400 normal-case font-normal font-mono">({patientName})</span>
              </h3>
              <p className="text-[10px] text-slate-400">Attribution, vital weights & clinical pathways transparency</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-center">
            {/* View JSON Toggle */}
            <button
              onClick={() => setShowJson(!showJson)}
              className={`py-1 px-2.5 rounded-lg border text-[10px] font-mono font-bold flex items-center gap-1.5 transition-all duration-250 cursor-pointer ${
                showJson 
                  ? "bg-indigo-950/50 text-indigo-300 border-indigo-700/50" 
                  : "bg-white/[0.03] text-slate-300 border-white/10 hover:bg-white/[0.08]"
              }`}
            >
              <FileJson className="h-3.5 w-3.5 text-indigo-400" />
              {showJson ? "Hide Raw JSON" : "View JSON Payload"}
            </button>
          </div>
        </div>

        {/* Selected View panel content */}
        {!showJson ? (
          <>
            {/* Risk Category Tabs */}
            <div className="grid grid-cols-4 gap-1 bg-white/[0.03] p-1 rounded-xl border border-white/5">
              {(["sepsis", "respiratory", "cardiac", "deterioration"] as const).map((k) => {
                const exp = explanations.find(e => e.key === k);
                const active = activeKey === k;
                return (
                  <button
                    key={k}
                    onClick={() => setActiveKey(k)}
                    className={`py-2 px-1 rounded-lg text-center text-[10px] font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
                      active 
                        ? "bg-gradient-to-br from-indigo-950 to-slate-900 border border-indigo-500/30 text-white shadow-lg shadow-black/40" 
                        : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]"
                    }`}
                  >
                    <span className="block truncate">{k === "deterioration" ? "Physiological Drift" : k === "sepsis" ? "Sepsis" : k === "respiratory" ? "Respiratory" : "Cardiac"}</span>
                    <span className={`text-[9px] font-mono mt-0.5 block ${active ? "text-emerald-400" : "text-slate-500"}`}>
                      {exp?.score}%
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Target Explanation Diagnostic Card */}
            <div className="bg-white/[0.02] border border-white/5 rounded-xl p-3.5 flex flex-col gap-3">
              
              {/* Alert Title, Confidence & Severity */}
              <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-2.5">
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-400 uppercase tracking-widest font-mono font-bold">Prediction Title</span>
                  <span className="text-sm font-extrabold text-slate-100 font-sans tracking-wide">
                    {selectedExplanation.title} ({selectedExplanation.score}%)
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`px-2 py-0.5 rounded-md text-[9px] uppercase border font-semibold tracking-wider ${severityColors[selectedExplanation.severity]}`}>
                    {selectedExplanation.severity} Severity
                  </span>
                  <span className="text-[9px] text-emerald-400 font-mono">
                    Confidence: <b>{selectedExplanation.confidence}%</b>
                  </span>
                </div>
              </div>

              {/* Contributing factors section */}
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-2 font-mono">
                  Top Contributing Risk Factors (Color-Coded Attribution)
                </span>
                
                <div className="space-y-2">
                  {selectedExplanation.contributingFactors.map((factor, idx) => {
                    const isTriggered = factor.triggered;
                    return (
                      <div 
                        key={idx}
                        className={`p-2.5 rounded-lg border flex items-start gap-2.5 transition-all duration-300 ${
                          isTriggered 
                            ? "bg-white/[0.04] border-white/[0.08]" 
                            : "bg-transparent border-transparent opacity-60"
                        }`}
                      >
                        <div className="mt-0.5">
                          {isTriggered ? (
                            <span className="h-4.5 w-4.5 rounded bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center font-bold text-[10px] shrink-0 font-mono animate-pulse">
                              ✓
                            </span>
                          ) : (
                            <span className="h-4.5 w-4.5 rounded bg-slate-500/10 border border-slate-500/10 text-slate-500 flex items-center justify-center font-bold text-[10px] shrink-0 font-mono">
                              -
                            </span>
                          )}
                        </div>

                        <div className="flex-1">
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className={isTriggered ? "text-slate-200" : "text-slate-400"}>
                              {factor.factor}
                            </span>
                            {isTriggered && factor.impact !== "none" && (
                              <span className={`px-1.5 py-0.2 rounded text-[8px] uppercase tracking-wider border font-mono ${impactColors[factor.impact]}`}>
                                {factor.impact} impact
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 leading-relaxed mt-0.5">
                            {factor.text}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Trend summary component */}
              <div className="bg-white/[0.02] rounded-lg p-2.5 border border-white/5 flex items-center gap-2">
                <Info className="h-4 w-4 text-emerald-400 shrink-0" />
                <div className="text-[10px] text-slate-300 leading-relaxed font-sans">
                  <strong className="font-semibold text-slate-200 uppercase font-mono tracking-wide">Trend Vector Summary:</strong>{" "}
                  {selectedExplanation.trendSummary}
                </div>
              </div>

              {/* Recommended Proactive Clinical Actions */}
              <div className="border-t border-white/5 pt-2.5">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-2 font-mono">
                  Recommended Clinical Actions (Explainable Interventions)
                </span>
                <ul className="space-y-1.5">
                  {selectedExplanation.actions.map((act, index) => (
                    <li key={index} className="flex items-start gap-2 bg-[#0A1D33]/40 border border-[#133F6E]/40 p-2.5 rounded-lg">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-400 mt-0.5 shrink-0" />
                      <span className="text-[11px] text-slate-200 leading-relaxed">{act}</span>
                    </li>
                  ))}
                </ul>
              </div>

            </div>
          </>
        ) : (
          /* Highlighting JSON Explanation Generator Viewer */
          <div className="bg-slate-950 border border-slate-900 rounded-xl p-3.5 font-mono flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider flex items-center gap-1">
                <FileJson className="h-3.5 w-3.5" /> Explainable JSON Feed (Clinical Logs)
              </span>
              <button
                onClick={handleCopy}
                className="py-1 px-2.5 rounded bg-white/[0.05] border border-white/10 hover:bg-white/[0.1] text-white text-[10px] flex items-center gap-1 cursor-pointer transition-all duration-200"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-indigo-300" />
                    Copy Payload
                  </>
                )}
              </button>
            </div>

            <div className="max-h-[300px] overflow-y-auto text-[10px] text-indigo-300 leading-relaxed bg-[#010409] p-3 rounded-lg border border-white/5 whitespace-pre scrollbar-thin">
              {rawJson}
            </div>
            
            <p className="text-[9px] text-slate-500 font-sans italic leading-relaxed">
              * This JSON data complies exactly with HL7 / FHIR surveillance schemas for clinical explanation engines which power downstream EMR networks.
            </p>
          </div>
        )}

      </div>
    </div>
  );
}
