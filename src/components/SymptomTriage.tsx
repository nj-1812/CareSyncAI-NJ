import React, { useState } from "react";
import { 
  Heart, 
  Activity, 
  AlertTriangle, 
  Brain, 
  Stethoscope, 
  User, 
  Plus, 
  X, 
  RotateCcw, 
  Check, 
  Clock, 
  Gauge, 
  ShieldAlert, 
  Cpu, 
  Network 
} from "lucide-react";

import { analyzeTriage, ApiValidationError, SOURCE_LABEL, type ResultSource } from "../lib/api";
import type { TriageResult as SharedTriageResult } from "../shared/clinical";

type TriageResult = SharedTriageResult & { source: ResultSource };

// Preset symptoms tailored to the knowledge base plus some common ones
const PRESET_SYMPTOMS = [
  { label: "Chest Pain", category: "Cardiological" },
  { label: "Left Arm Pain", category: "Cardiological" },
  { label: "Shortness of Breath", category: "Pulmonological" },
  { label: "Sweating", category: "Cardiological" },
  { label: "Nausea", category: "Cardiological" },
  { label: "Wheezing", category: "Pulmonological" },
  { label: "Chest Tightness", category: "Pulmonological" },
  { label: "Coughing", category: "Pulmonological" },
  { label: "Facial Drooping", category: "Neurological" },
  { label: "Arm Weakness", category: "Neurological" },
  { label: "Slurred Speech", category: "Neurological" },
  { label: "Sudden Headache", category: "Neurological" },
  { label: "Vomiting", category: "Gastroenterological" },
  { label: "Diarrhea", category: "Gastroenterological" },
  { label: "Stomach Cramps", category: "Gastroenterological" },
  { label: "Fever", category: "General" }
];

export function SymptomTriage() {
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>(["Chest Pain"]);
  const [customSymptomInput, setCustomSymptomInput] = useState<string>("");
  
  // Clinical Profile states
  const [age, setAge] = useState<number>(68);
  const [hypertension, setHypertension] = useState<boolean>(true);
  const [diabetes, setDiabetes] = useState<boolean>(false);
  const [asthmaOrCopd, setAsthmaOrCopd] = useState<boolean>(false);
  const [heartDisease, setHeartDisease] = useState<boolean>(true);
  const [smoker, setSmoker] = useState<boolean>(false);

  // States for analysis results & load triggers
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleToggleSymptom = (symptom: string) => {
    setSelectedSymptoms(prev => {
      if (prev.includes(symptom)) {
        return prev.filter(s => s !== symptom);
      } else {
        return [...prev, symptom];
      }
    });
  };

  const handleAddCustomSymptom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSym = customSymptomInput.trim();
    if (cleanSym && !selectedSymptoms.some(s => s.toLowerCase() === cleanSym.toLowerCase())) {
      setSelectedSymptoms(prev => [...prev, cleanSym]);
      setCustomSymptomInput("");
    }
  };

  const handleRemoveSymptom = (symptomName: string) => {
    setSelectedSymptoms(prev => prev.filter(s => s !== symptomName));
  };

  const handleResetParameters = () => {
    setSelectedSymptoms(["Chest Pain"]);
    setCustomSymptomInput("");
    setAge(68);
    setHypertension(true);
    setDiabetes(false);
    setAsthmaOrCopd(false);
    setHeartDisease(true);
    setSmoker(false);
    setTriageResult(null);
    setErrorMessage(null);
  };

  const handleRunAnalysis = async () => {
    if (selectedSymptoms.length === 0) {
      setErrorMessage("Please select or type at least one symptom before running triage.");
      setTriageResult(null);
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);

    const conditions: string[] = [];
    if (hypertension) conditions.push("Hypertension");
    if (diabetes) conditions.push("Diabetes");
    if (asthmaOrCopd) conditions.push("Asthma or COPD");
    if (heartDisease) conditions.push("Heart Disease");
    if (smoker) conditions.push("Smoker");

    try {
      const result = await analyzeTriage({ symptoms: selectedSymptoms, age, existing_conditions: conditions });
      setTriageResult(result);
    } catch (err) {
      setTriageResult(null);
      setErrorMessage(err instanceof ApiValidationError ? err.message : "Triage could not be completed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Modern UI theme colors mapped elegantly to design specs
  const getRiskColors = (riskColor: string) => {
    const cleanColor = riskColor.toLowerCase();
    if (cleanColor === "red") {
      return {
        bg: "bg-red-950/40 border-red-800/60",
        text: "text-red-400",
        badge: "bg-red-500 text-white",
        accent: "border-red-500",
        progress: "bg-red-500",
        glow: "shadow-red-900/40"
      };
    }
    if (cleanColor === "orange") {
      return {
        bg: "bg-orange-950/40 border-orange-800/60",
        text: "text-orange-400",
        badge: "bg-orange-500 text-slate-900",
        accent: "border-orange-500",
        progress: "bg-orange-500",
        glow: "shadow-orange-900/40"
      };
    }
    if (cleanColor === "yellow") {
      return {
        bg: "bg-yellow-950/30 border-yellow-800/40",
        text: "text-yellow-400",
        badge: "bg-yellow-400 text-slate-900",
        accent: "border-yellow-400",
        progress: "bg-yellow-400",
        glow: "shadow-yellow-900/20"
      };
    }
    // green/stable
    return {
      bg: "bg-emerald-950/30 border-emerald-800/40",
      text: "text-emerald-400",
      badge: "bg-emerald-500 text-slate-900",
      accent: "border-emerald-500",
      progress: "bg-emerald-500",
      glow: "shadow-emerald-900/20"
    };
  };

  return (
    <div className="w-full flex flex-col xl:flex-row gap-6 font-sans text-white" id="symptom-triage-interactive-dashboard">
      
      {/* LEFT COLUMN: SYMPTOMS & CLINICAL HISTORY INPUT FORM */}
      <div className="flex-1 bg-neutral-950 border border-neutral-800 rounded-2xl p-6 flex flex-col gap-6 font-sans select-none">
        
        <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
          <div className="flex items-center gap-2">
            <Stethoscope className="h-4.5 w-4.5 text-[#4DA3FF]" />
            <h3 className="text-sm font-bold uppercase tracking-widest text-neutral-200 font-mono">
              Patient Clinical Telemetry Profiler
            </h3>
          </div>
          <button 
            type="button" 
            onClick={handleResetParameters}
            className="flex items-center gap-1.5 text-[10px] uppercase font-mono text-neutral-400 hover:text-white transition cursor-pointer bg-transparent border-none outline-none"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Profile</span>
          </button>
        </div>

        {/* SECTION 1: ACTIVE SYMPTOM TRIGGERS */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-neutral-300">Active Patient Symptom Inputs</span>
            <span className="text-[10px] text-neutral-500 font-mono uppercase">Select bedside triggers from below or type custom elements.</span>
          </div>

          {/* PRESET SYMPTOMS SELECTOR */}
          <div className="flex flex-wrap gap-2 pt-1">
            {PRESET_SYMPTOMS.map((preset) => {
              const isActive = selectedSymptoms.some(s => s.toLowerCase() === preset.label.toLowerCase());
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleToggleSymptom(preset.label)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all duration-150 flex items-center gap-1.5 border ${
                    isActive 
                      ? "bg-red-500/15 border-red-500/40 text-red-400 font-bold" 
                      : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200"
                  }`}
                >
                  {isActive && <Check className="h-3 w-3 text-red-500" />}
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* CUSTOM SYMPTOMS INPUT BAR */}
          <form onSubmit={handleAddCustomSymptom} className="flex gap-2 mt-2">
            <input
              type="text"
              value={customSymptomInput}
              onChange={(e) => setCustomSymptomInput(e.target.value)}
              placeholder="Type secondary symptom descriptor & press add..."
              className="flex-1 bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-2 text-sm text-neutral-200 outline-none focus:border-red-500 transition duration-150"
            />
            <button
              type="submit"
              className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-4 py-2 rounded-xl text-xs font-mono font-bold uppercase transition flex items-center gap-1.5 cursor-pointer text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>

          {/* CURRENT TAGS DISPLAY */}
          {selectedSymptoms.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2 p-3 bg-neutral-900/50 border border-neutral-800/80 rounded-xl">
              <span className="text-[9px] font-mono text-neutral-500 uppercase tracking-wider block w-full mb-1">Active Input Vector Buffer:</span>
              {selectedSymptoms.map(sym => (
                <span 
                  key={sym} 
                  className="inline-flex items-center gap-1 bg-neutral-800 text-neutral-300 py-1 pl-2.5 pr-1.5 rounded-md text-[11px] font-medium border border-neutral-700/60"
                >
                  <span>{sym}</span>
                  <button 
                    type="button" 
                    onClick={() => handleRemoveSymptom(sym)}
                    aria-label={`Remove ${sym}`}
                    title={`Remove ${sym}`}
                    className="text-neutral-500 hover:text-white transition p-0.5 rounded cursor-pointer bg-transparent border-none outline-none"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* SECTION 2: CLINICAL RISK PROFILE (DEMOGRAPHICS & HISTORY) */}
        <div className="flex flex-col gap-4">
          <span className="text-xs font-semibold text-neutral-300">Co-morbidity & Demographics Profile</span>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Age selector */}
            <div className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-4 flex flex-col gap-2">
              <div className="flex justify-between items-baseline">
                <span className="text-xs font-mono text-neutral-400 uppercase">Age Vulnerability Factor</span>
                <span className="text-sm font-extrabold text-[#4DA3FF] font-mono">{age} Years</span>
              </div>
              <input
                type="range"
                min="1"
                max="100"
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full accent-[#4DA3FF] bg-neutral-950 outline-none rounded h-1"
              />
              <div className="flex justify-between text-[8px] text-neutral-600 font-mono tracking-wider">
                <span>PEDIATRIC (0-12)</span>
                <span>ADULT</span>
                <span>GERIATRIC (65+)</span>
              </div>
            </div>

            {/* Smoking habits switcher */}
            <div className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-4 flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-neutral-200">History of Smoking</span>
                <span className="text-[10px] text-neutral-500">Compounds pulmonological danger</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={smoker}
                  onChange={(e) => setSmoker(e.target.checked)}
                  className="sr-only peer" 
                />
                <div className="w-11 h-6 bg-neutral-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-neutral-400 after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-700 peer-checked:after:bg-white" />
              </label>
            </div>

          </div>

          {/* CHRONIC CONDITIONS MATRIX CHECKBOXES */}
          <div className="flex flex-col gap-2">
            <span className="text-[10px] uppercase font-mono text-neutral-500 tracking-wider">Pre-existing Medical History</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              
              <button
                type="button"
                onClick={() => setHypertension(p => !p)}
                className={`py-2 px-3 rounded-lg border text-left flex items-center justify-between transition cursor-pointer ${
                  hypertension 
                    ? "bg-amber-500/10 border-amber-500/40 text-amber-400 font-bold text-xs" 
                    : "bg-neutral-900 border-neutral-800 text-neutral-400 text-xs"
                }`}
              >
                <span>Hypertension</span>
                {hypertension && <Check className="h-3 w-3 shrink-0 ml-1.5" />}
              </button>

              <button
                type="button"
                onClick={() => setDiabetes(p => !p)}
                className={`py-2 px-3 rounded-lg border text-left flex items-center justify-between transition cursor-pointer ${
                  diabetes 
                    ? "bg-amber-500/10 border-amber-500/40 text-amber-400 font-bold text-xs" 
                    : "bg-neutral-900 border-neutral-800 text-neutral-400 text-xs"
                }`}
              >
                <span>Diabetes (I/II)</span>
                {diabetes && <Check className="h-3 w-3 shrink-0 ml-1.5" />}
              </button>

              <button
                type="button"
                onClick={() => setAsthmaOrCopd(p => !p)}
                className={`py-2 px-3 rounded-lg border text-left flex items-center justify-between transition cursor-pointer ${
                  asthmaOrCopd 
                    ? "bg-blue-500/10 border-blue-500/40 text-blue-400 font-bold text-xs" 
                    : "bg-neutral-900 border-neutral-800 text-neutral-400 text-xs"
                }`}
              >
                <span>Asthma / COPD</span>
                {asthmaOrCopd && <Check className="h-3 w-3 shrink-0 ml-1.5" />}
              </button>

              <button
                type="button"
                onClick={() => setHeartDisease(p => !p)}
                className={`py-2 px-3 rounded-lg border text-left flex items-center justify-between transition cursor-pointer ${
                  heartDisease 
                    ? "bg-red-500/10 border-red-500/40 text-red-500 font-bold text-xs" 
                    : "bg-neutral-900 border-neutral-800 text-neutral-400 text-xs"
                }`}
              >
                <span>IHD / Heart Disease</span>
                {heartDisease && <Check className="h-3 w-3 shrink-0 ml-1.5" />}
              </button>

            </div>
          </div>

        </div>

        {/* TRIGGER RUN SUBMIT FOOTBAR */}
        <div className="border-t border-neutral-800 pt-4 flex items-center justify-between">
          {errorMessage ? (
            <span className="text-xs text-red-400 flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" />
              {errorMessage}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-neutral-500 uppercase">HEURISTICS PROTOCOL ENGINE READY</span>
          )}
          <button
            type="button"
            onClick={handleRunAnalysis}
            disabled={isLoading}
            className={`px-6 py-3 rounded-xl text-xs font-mono font-bold uppercase tracking-widest transition flex items-center gap-2 select-none cursor-pointer ${
              isLoading 
                ? "bg-neutral-800 text-neutral-500 cursor-not-allowed" 
                : "bg-red-700 hover:bg-red-600 text-white shadow-lg shadow-red-700/20 border-none"
            }`}
          >
            {isLoading ? (
              <>
                <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-t-transparent border-neutral-400 mr-1" />
                <span>TRIAGING VECTORS...</span>
              </>
            ) : (
              <>
                <Brain className="h-4 w-4 text-white fill-current" />
                <span>RUN SYMPTOM TRIAGE</span>
              </>
            )}
          </button>
        </div>

      </div>

      {/* RIGHT COLUMN: INTERACTIVE CLINICAL TRIAGE RESULT CARD */}
      <div className="w-full xl:w-[480px] bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col min-h-[480px]">
        
        {!triageResult ? (
          
          /* PLACEHOLDER STATE IN REPOSE */
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-neutral-400 gap-4 select-none">
            <div className="w-16 h-16 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-[#4DA3FF]">
              <Brain className="h-8 w-8" />
            </div>
            <div className="flex flex-col gap-1.5 max-w-xs">
              <span className="text-xs font-mono uppercase tracking-widest text-neutral-300">Awaiting Triage Input</span>
              <p className="text-xs text-neutral-500 leading-relaxed">
                Configure patient symptoms and history profile on the left, then click <strong className="text-red-500">RUN SYMPTOM TRIAGE</strong> to calculate telemetry risk score.
              </p>
            </div>
          </div>

        ) : (
          
          /* ACTIVE INTERACTIVE RESPONSE CARD */
          <div className="flex-1 flex flex-col">
            
            {/* GLOWING RISK LEVEL CARD HEADER */}
            {(() => {
              const colors = getRiskColors(triageResult.risk_color);
              return (
                <div className={`p-5 border-b flex flex-col gap-1.5 transition duration-300 relative ${colors.bg} ${colors.accent}`}>
                  
                  {/* Glowing halo indicator */}
                  <div className={`absolute top-0 right-0 h-2 w-2 rounded-full m-4 ${colors.progress} animate-ping`} />

                  <div className="flex items-center justify-between select-none">
                    <span className="text-[10px] font-mono uppercase text-neutral-300 tracking-wider">
                      DECISION REPORT: CLINICAL RISK LEVEL
                    </span>
                    <span className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-widest ${colors.badge}`}>
                      {triageResult.risk_level}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-5xl font-sans font-bold tracking-tighter text-white">
                      {triageResult.confidence_score}%
                    </span>
                    <span className="text-xs font-mono text-neutral-400 uppercase tracking-widest">
                      MATCH CONFIDENCE
                    </span>
                  </div>

                  {triageResult.risk_modifiers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[9px] font-mono uppercase text-neutral-400">
                      <span>Risk modifiers:</span>
                      {triageResult.risk_modifiers.map(m => (
                        <span key={m} className="px-1.5 py-0.5 rounded bg-neutral-900/70 border border-neutral-700 text-neutral-300">
                          {m}
                        </span>
                      ))}
                    </div>
                  )}

                </div>
              );
            })()}

            {/* CARD CORE BODY */}
            <div className="p-5 flex flex-col gap-5 flex-1 justify-between select-none">
              
              {/* Likeliest MATCHED PREDICTED CONDITIONS list */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-1.5 border-b border-neutral-800 pb-1.5">
                  <Activity className="h-3.5 w-3.5 text-[#4DA3FF]" />
                  <span className="text-[10px] uppercase font-mono text-neutral-300 font-bold tracking-wider">
                    Predicted Clinical Conditions
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {triageResult.predicted_conditions.length === 0 ? (
                    <span className="text-xs text-neutral-500 italic">No acute disease models matched.</span>
                  ) : (
                    triageResult.predicted_conditions.map((ptName) => {
                      const colors = getRiskColors(triageResult.risk_color);
                      return (
                        <div key={ptName} className="flex flex-col gap-1 bg-neutral-900/40 p-2.5 rounded-xl border border-neutral-800/80">
                          <div className="flex justify-between items-baseline">
                            <span className="text-xs font-semibold text-neutral-200 truncate pr-2" title={ptName}>{ptName}</span>
                            <span className="text-xs font-mono font-bold text-red-400 shrink-0">{triageResult.confidence_score}% Match</span>
                          </div>
                          
                          {/* Progress bar mapping probability */}
                          <div className="w-full h-1.5 bg-neutral-950 rounded-full overflow-hidden mt-1">
                            <div 
                              className={`h-full ${colors.progress}`} 
                              style={{ width: `${triageResult.confidence_score}%` }}
                            />
                          </div>
                          
                          <div className="flex justify-between gap-2 text-[8px] text-neutral-500 font-mono uppercase">
                            <span>
                              Matched {triageResult.matched_symptoms.length} of {triageResult.profile_symptom_count} profile symptoms
                            </span>
                            {triageResult.matched_symptoms.length > 0 && (
                              <span className="truncate normal-case text-neutral-400" title={triageResult.matched_symptoms.join(", ")}>
                                {triageResult.matched_symptoms.join(", ")}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* FIRST AID / INTERIM STABILIZATION PROTOCOL */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-1.5 border-b border-neutral-800 pb-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  <span className="text-[10px] uppercase font-mono text-neutral-300 font-bold tracking-wider">
                    Immediate First Aid & Stabilization Protocol
                  </span>
                </div>

                <ul className="flex flex-col gap-1.5 pl-1">
                  {triageResult.first_aid.split(". ").filter(Boolean).map((sug, idx) => {
                    const cleanSug = sug.trim();
                    if (!cleanSug) return null;
                    return (
                      <li key={idx} className="text-xs text-neutral-300 flex items-start gap-2 leading-relaxed">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0 mt-1.5" />
                        <span>{cleanSug.endsWith('.') ? cleanSug : cleanSug + '.'}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* SPECIALTY RECOMMENDATION CARD FOOTER */}
              <div className="bg-neutral-900 rounded-xl p-3 border border-neutral-800 flex items-center justify-between mt-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-lg bg-red-950/40 border border-red-800/60 flex items-center justify-center text-red-400">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[9px] font-mono text-neutral-500 uppercase">Recommended Specialty</span>
                    <span className="text-xs font-extrabold text-neutral-200">{triageResult.recommended_specialist}</span>
                  </div>
                </div>

                {/* Badge showing whether result was API served */}
                <div className="text-right flex flex-col items-end shrink-0 pl-1.5">
                  <span className="text-[8px] font-mono text-neutral-500 uppercase">Engine Node</span>
                  <span className="text-[9px] font-mono font-bold text-emerald-400 flex items-center gap-1 mt-0.5">
                    {triageResult.source === "browser" ? (
                      <>
                        <Cpu className="h-3 w-3 text-cyan-400" />
                        <span className="text-cyan-400">{SOURCE_LABEL[triageResult.source]}</span>
                      </>
                    ) : (
                      <>
                        <Network className="h-3 w-3 text-emerald-400" />
                        <span>{SOURCE_LABEL[triageResult.source]}</span>
                      </>
                    )}
                  </span>
                </div>
              </div>

            </div>

          </div>
        )}

      </div>

    </div>
  );
}
