import React, { useState, useEffect, useRef } from "react";
import { 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Sparkles, 
  HelpCircle, 
  Play, 
  CheckCircle, 
  AlertCircle,
  X,
  Radio,
  Clock,
  Settings
} from "lucide-react";

interface VoiceControlCenterProps {
  onOpenBed: (bedNum: number) => void;
  onGenerateShiftReport: () => void;
  onShowCriticalPatients: () => void;
  onOpenAiDashboard: () => void;
  onResetFilters?: () => void;
  onNavigateScreen?: (screen: string) => void;
  onRecordPatientSymptoms?: (symptoms: string) => void;
  onTriggerEmergencyAlert?: (reason: string) => void;
}

export function VoiceControlCenter({
  onOpenBed,
  onGenerateShiftReport,
  onShowCriticalPatients,
  onOpenAiDashboard,
  onResetFilters,
  onNavigateScreen,
  onRecordPatientSymptoms,
  onTriggerEmergencyAlert
}: VoiceControlCenterProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isSupported, setIsSupported] = useState<boolean>(true);
  const [transcript, setTranscript] = useState<string>("");
  const [feedback, setFeedback] = useState<string>("");
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [recentCommands, setRecentCommands] = useState<{ time: string; text: string; status: string }[]>([]);

  const recognitionRef = useRef<any>(null);

  // Initialize SpeechRecognition on mount
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        setIsListening(true);
        setPermissionError(null);
        setTranscript("Listening for clinical instructions...");
      };

      recognition.onerror = (event: any) => {
        console.warn("Speech recognition error", event.error);
        setIsListening(false);
        if (event.error === "not-allowed") {
          setPermissionError("Microphone permission denied. Using high-fidelity visual simulator below instead!");
        } else {
          setPermissionError(`Web Speech error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onresult = (event: any) => {
        const resultText = event.results[0][0].transcript;
        setTranscript(resultText);
        parseAndExecuteCommand(resultText, false);
      };

      recognitionRef.current = recognition;
    } catch (e) {
      console.error("Failed to construct SpeechRecognition:", e);
      setIsSupported(false);
    }

    // Cleanup on unmount
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (err) {
          console.warn("Speech recognition cleanup fail:", err);
        }
      }
    };
  }, []);

  // Text to Speech Vocal Feedback
  const speakFeedback = (text: string) => {
    if ("speechSynthesis" in window) {
      // Cancel previous utterances to avoid speech overlap stacking
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  // Main matching engine for voice commands
  const parseAndExecuteCommand = (text: string, isSimulated: boolean = false) => {
    const normalized = text.toLowerCase().trim();
    const cleanTime = new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    
    let commandMatch = "";
    let systemResponse = "";

    if (normalized.includes("open bed 1") || normalized.includes("open bed one")) {
      commandMatch = "Open Bed 1";
      systemResponse = "Opening Bed 1 telemetry monitoring and activating local AI nurse recommendations.";
      onOpenBed(1);
    } else if (normalized.includes("open bed 2") || normalized.includes("open bed two")) {
      commandMatch = "Open Bed 2";
      systemResponse = "Opening Bed 2 critical alerts view and initiating workflow tasks.";
      onOpenBed(2);
    } else if (normalized.includes("zoom camera") || normalized.includes("zoom polaris") || normalized.includes("zoom in")) {
      commandMatch = "Zoom Camera";
      systemResponse = "Adjusting lens zoom level on bedside surveillance camera to enhance visual triage coordinates.";
      // Dispatch custom window event caught by ICUSurveillanceCamera
      window.dispatchEvent(new CustomEvent("caresync-zoom"));
    } else if (normalized.includes("capture snapshot") || normalized.includes("take snapshot") || normalized.includes("camera frame")) {
      commandMatch = "Capture Snapshot";
      systemResponse = "Triggering high-contrast visual computer-vision snapshot. Saving target raw matrix.";
      // Dispatch custom window event caught by BedsideCamera and ICUSurveillanceCamera
      window.dispatchEvent(new CustomEvent("caresync-snapshot"));
    } else if (normalized.includes("generate shift") || normalized.includes("generate report") || normalized.includes("shift summary")) {
      commandMatch = "Generate Shift Report";
      systemResponse = "Aggregating 8 telemetry profiles. Synthesizing senior bedside handover report.";
      onGenerateShiftReport();
    } else if (normalized.includes("show critical") || normalized.includes("critical patients") || normalized.includes("filter critical")) {
      commandMatch = "Show Critical Patients";
      systemResponse = "Filtering active monitor grid to isolate critical early-warning-score patients.";
      onShowCriticalPatients();
    } else if (normalized.includes("navigate to dashboard") || normalized.includes("show dashboard") || normalized.includes("open dashboard") || normalized.match(/\b(dashboard|grid)\b/)) {
      commandMatch = "Navigate to Dashboard";
      systemResponse = "Navigating to the main ward monitoring dashboard.";
      if (onNavigateScreen) onNavigateScreen("dashboard");
    } else if (normalized.includes("navigate to symptoms log") || normalized.includes("navigate to symptoms") || normalized.includes("show symptoms") || normalized.includes("symptoms log") || normalized.includes("symptoms_log") || normalized.includes("open triage")) {
      commandMatch = "Navigate to Symptoms Log";
      systemResponse = "Navigating to the clinical symptoms and AI triage analysis logs.";
      if (onNavigateScreen) onNavigateScreen("symptoms_log");
    } else if (normalized.includes("navigate to prescriptions") || normalized.includes("show prescriptions") || normalized.includes("open prescriptions") || normalized.includes("prescriptions") || normalized.includes("ppg sensor")) {
      commandMatch = "Navigate to Prescriptions";
      systemResponse = "Navigating to prescriptions and real-time PPG sensor streams.";
      if (onNavigateScreen) onNavigateScreen("prescriptions");
    } else if (normalized.includes("navigate to appointments") || normalized.includes("show appointments") || normalized.includes("open appointments") || normalized.includes("appointments") || normalized.includes("digital twin")) {
      commandMatch = "Navigate to Appointments";
      systemResponse = "Navigating to patient bed allocations and ICU digital twin simulation.";
      if (onNavigateScreen) onNavigateScreen("appointments");
    } else if (normalized.includes("open ai") || normalized.includes("dashboard") || normalized.includes("command center")) {
      commandMatch = "Open AI Dashboard";
      systemResponse = "Opening the real-time AI Command Center with diagnostic graphs and predictive analysis models.";
      onOpenAiDashboard();
    } else if (
      normalized.includes("record symptoms") ||
      normalized.includes("record patient symptoms") ||
      normalized.includes("log symptoms") ||
      normalized.includes("log patient symptoms") ||
      normalized.includes("complains of") ||
      normalized.includes("experiencing")
    ) {
      // Extract symptoms description
      let rawTextResult = text;
      let desc = "";
      
      const prefixes = [
        "record patient symptoms",
        "record symptoms",
        "log patient symptoms",
        "log symptoms",
        "patient is experiencing",
        "patient complains of",
        "complaining of",
        "experiencing"
      ];
      
      for (const prefix of prefixes) {
        if (normalized.includes(prefix)) {
          const index = normalized.indexOf(prefix);
          desc = rawTextResult.substring(index + prefix.length).trim();
          break;
        }
      }
      
      // Clean up punctuation leftovers
      desc = desc.replace(/^[:\-\s,]+/, "").trim();
      if (desc.toLowerCase().startsWith("that ")) {
        desc = desc.substring(5).trim();
      }
      
      if (!desc) {
        desc = "Unspecified clinical symptoms / general physical complaints";
      }
      
      commandMatch = "Record Patient Symptoms";
      systemResponse = `Logging symptoms: "${desc}" into patient's clinical file.`;
      if (onRecordPatientSymptoms) {
        onRecordPatientSymptoms(desc);
      }
    } else if (
      normalized.includes("trigger emergency") ||
      normalized.includes("emergency alert") ||
      normalized.includes("sound alarm") ||
      normalized.includes("sound emergency") ||
      normalized.includes("panic button") ||
      normalized.includes("call emergency") ||
      normalized.includes("trigger alert") ||
      normalized.includes("alert buzzer")
    ) {
      commandMatch = "Trigger Emergency Alert";
      let reason = "";
      const prefixes = [
        "trigger emergency alert because",
        "trigger emergency alert due to",
        "trigger emergency alert",
        "emergency alert because",
        "emergency alert due to",
        "emergency alert",
        "sound alarm because",
        "sound alarm",
        "panic button",
        "trigger alert"
      ];
      
      const rawTextResult = text;
      for (const prefix of prefixes) {
        if (normalized.includes(prefix)) {
          const index = normalized.indexOf(prefix);
          reason = rawTextResult.substring(index + prefix.length).trim();
          break;
        }
      }
      
      reason = reason.replace(/^[:\-\s,]+/, "").trim();
      if (!reason) {
        reason = "User expressed severe frustration/helplessness with daily tasks";
      }
      
      systemResponse = `Initiating high-priority clinical emergency alert due to: ${reason}. Buzzing assigned staff stations immediately.`;
      if (onTriggerEmergencyAlert) {
        onTriggerEmergencyAlert(reason);
      }
    } else {
      // Unrecognized fallback matches list of keywords to recommend
      setFeedback("Query understood but matches no clinical command. Try 'Open Bed 1' or 'Navigate to Dashboard'.");
      return;
    }

    // Set UI Feedback & Voice synthesis
    setFeedback(systemResponse);
    speakFeedback(systemResponse);

    // Save logs
    setRecentCommands(prev => [
      { time: cleanTime, text: commandMatch, status: isSimulated ? "Simulated" : "Recognized" },
      ...prev.slice(0, 5)
    ]);
  };

  const toggleMicListening = () => {
    if (!recognitionRef.current) return;
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      setPermissionError(null);
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.warn("Start error:", err);
      }
    }
  };

  const LIST_OF_COMMANDS = [
    { cmd: "Open Bed 1", desc: "Expands Eleanor Vance's bed, activates grid and opens Nurse Copilot card" },
    { cmd: "Open Bed 2", desc: "Expands Marcus Brody's bed, activates grid and opens Nurse Copilot card" },
    { cmd: "Zoom Camera", desc: "Cycles digital camera zoom factors (1.5x, 2.0x, etc.) in Surveillance Cam tab" },
    { cmd: "Capture Snapshot", desc: "Initiates vision-analytics frame acquisition in Bedside Camera" },
    { cmd: "Generate Shift Report", desc: "Launches the full ward-level shift handover summary modal" },
    { cmd: "Show Critical Patients", desc: "Isolates the monitoring grid to show only Critical clinical patients" },
    { cmd: "Trigger Emergency Alert: Patient expressed intense distress and helplessness", desc: "Activates clinical alarms, starts a continuous buzzer loop, and contacts assigned ward nurse" },
    { cmd: "Record Patient Symptoms: Acute chest tightness and left arm discomfort", desc: "Logs chest pain active symptoms under currently active bedside terminal notes" },
    { cmd: "Record Patient Symptoms: Facial drooping and slurred speech", desc: "Logs stroke high-priority telemetry symptoms into patient medical record notes" },
    { cmd: "Navigate to Dashboard", desc: "Goes to main Ward Map and Telemetry Grid" },
    { cmd: "Navigate to Symptoms Log", desc: "Goes to Symptom Triage & Clinical Logger" },
    { cmd: "Navigate to Prescriptions", desc: "Goes to PPG Sensor & Prescriptions dashboard" },
    { cmd: "Navigate to Appointments", desc: "Goes to Digital Twin Ward & clinical schedulers" },
    { cmd: "Open AI Dashboard", desc: "Navigates directly to the central AI Command Center tab view" }
  ];

  return (
    <>
      {/* 1. FLOATING MICROPHONE TRIGGER BUTTON (Bottom-Right, safe overlay) */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3.5 select-none">
        
        {/* Active listening subtitle chip */}
        {isListening && (
          <div className="bg-[#EF4444] text-white border border-red-500/20 px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase shadow-md flex items-center gap-1.5 animate-bounce font-mono">
            <Radio className="h-3 w-3 animate-pulse" />
            Mic Transmitting...
          </div>
        )}

        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`h-14 w-14 rounded-full flex items-center justify-center border transition-all duration-300 shadow-2xl cursor-pointer ${
            isOpen 
              ? "bg-[#0c0b14] border-violet-500/60 text-violet-400 rotate-90 scale-105" 
              : isListening
                ? "bg-red-600 border-red-500 text-white animate-pulse shadow-red-500/25"
                : "bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 border-violet-500/20 text-white hover:scale-105 shadow-violet-500/10"
          }`}
          title="Activate Voice Control Engine"
          id="caresync-voice-mic-trigger"
        >
          {isOpen ? <X className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
        </button>
      </div>

      {/* 2. OVERLAY VOICE CONSOLE PANEL (Interactive Command Board Drawer) */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 z-50 w-85 sm:w-96 bg-[#090810] border border-violet-950/60 rounded-2xl p-5 select-text text-white shadow-2xl animate-fade-in flex flex-col gap-4">
          
          {/* Header row */}
          <div className="flex items-center justify-between pb-2.5 border-b border-white/5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400 animate-pulse" />
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider font-sans text-slate-100">
                  Voice Commands Cockpit
                </h4>
                <span className="text-[9.5px] text-violet-400 font-bold uppercase tracking-widest font-mono">
                  SpeechRecognition Engine v1.8
                </span>
              </div>
            </div>
            
            {onResetFilters && (
              <button
                onClick={onResetFilters}
                className="text-[9.5px] uppercase font-mono font-bold text-slate-400 hover:text-white px-2 py-0.5 border border-white/10 rounded cursor-pointer transition"
              >
                Reset Grid Filters
              </button>
            )}
          </div>

          {/* Primary Speech State Card */}
          <div className="bg-[#12111E] rounded-xl p-4.5 border border-violet-500/5 flex flex-col gap-3">
            
            <div className="flex items-center justify-between">
              <span className="text-[9px] text-slate-400 font-mono font-bold uppercase tracking-widest">
                System Interface
              </span>
              
              <span className={`inline-flex items-center gap-1.5 py-0.5 px-2 rounded-full text-[9px] font-bold border ${
                isListening 
                  ? "bg-red-950/40 text-red-300 border-red-900/30 font-mono tracking-wider" 
                  : "bg-slate-900 text-slate-400 border-white/5"
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isListening ? "bg-red-400 animate-ping" : "bg-slate-500"} inline-block`} />
                {isListening ? "MIC LISTENING" : "MIC STANDBY"}
              </span>
            </div>

            {/* Microphone main control frame */}
            <div className="flex items-center gap-3">
              <button
                onClick={toggleMicListening}
                disabled={!isSupported}
                className={`h-11 w-11 rounded-xl flex items-center justify-center border transition-all cursor-pointer grow-0 shrink-0 ${
                  isListening 
                    ? "bg-red-950/60 hover:bg-red-950 border-red-500/30 text-red-400 animate-pulse" 
                    : !isSupported
                      ? "bg-slate-900 border-white/5 text-slate-600 cursor-not-allowed"
                      : "bg-slate-950 hover:bg-slate-900 border-white/5 hover:border-violet-500/10 text-violet-400 hover:scale-105"
                }`}
                title={!isSupported ? "Web Speech is unsupported on this browser" : "Click to stream voice sensor feed"}
              >
                {isListening ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5 text-slate-500" />}
              </button>

              <div className="flex-1 min-w-0 bg-slate-950 rounded-xl p-2 px-3 border border-white/5 select-text min-h-[44px] flex items-center">
                <p className={`text-[11px] font-medium leading-relaxed font-sans truncate-2-lines select-text ${
                  transcript ? "text-slate-200" : "text-slate-500 italic"
                }`}>
                  {transcript || "Speak standard commands above (e.g. 'Show Critical Patients')"}
                </p>
              </div>
            </div>

            {/* Error notifications */}
            {permissionError && (
              <div className="bg-red-950/30 border border-red-500/20 text-red-200 p-2 px-3 rounded-lg flex items-start gap-1.5 text-[10px] leading-relaxed">
                <AlertCircle className="w-3.5 h-3.5 text-red-400 mt-0.5 shrink-0" />
                <span>{permissionError}</span>
              </div>
            )}

            {/* Voice Feedback Textual display */}
            {feedback && (
              <div className="border-t border-white/5 pt-2.5 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-indigo-200 font-sans">
                <Volume2 className="w-3.5 h-3.5 text-indigo-400 mt-0.5 shrink-0 animate-bounce" />
                <p className="font-medium italic select-text">&ldquo;{feedback}&rdquo;</p>
              </div>
            )}
          </div>

          {/* Fallback Simulator / Command interactive logs list */}
          <div>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono mb-2.5">
              <span>Interactive Simulator Fallback</span>
              <span className="text-violet-400">Click to dispatch command</span>
            </div>

            {/* Grid list of interactive voice simulation buttons */}
            <div className="flex flex-col gap-1.5 max-h-[178px] overflow-y-auto pr-1">
              {LIST_OF_COMMANDS.map((item) => (
                <button
                  key={item.cmd}
                  onClick={() => {
                    setTranscript(`"${item.cmd}"`);
                    parseAndExecuteCommand(item.cmd, true);
                  }}
                  className="w-full text-left p-2 rounded-lg bg-slate-950 border border-white/5 hover:border-violet-500/15 hover:bg-[#121124] transition-all duration-150 cursor-pointer flex items-start gap-2 group"
                >
                  <Play className="w-3 h-3 text-violet-500 mt-0.5 shrink-0 group-hover:text-violet-400 group-hover:scale-110 transition-all" />
                  <div>
                    <span className="text-[11px] font-bold text-slate-100 block transition-colors group-hover:text-violet-300">
                      {item.cmd}
                    </span>
                    <span className="text-[9.5px] text-slate-500 block leading-tight mt-0.5 select-text">
                      {item.desc}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Operations log list */}
          {recentCommands.length > 0 && (
            <div className="border-t border-white/5 pt-3.5">
              <span className="text-[9px] text-slate-400 font-bold font-mono tracking-widest uppercase block mb-2">
                Recent Telemetry Operations
              </span>
              <div className="flex flex-col gap-1 text-[10px] font-mono leading-relaxed max-h-[74px] overflow-y-auto">
                {recentCommands.map((item, index) => (
                  <div key={index} className="flex items-center justify-between text-slate-300 border-b border-white/5 pb-1">
                    <span className="text-slate-500 text-[9px]">{item.time}</span>
                    <span className="text-slate-100 font-semibold">{item.text}</span>
                    <span className={`text-[8px] font-bold uppercase tracking-wider px-1 rounded ${
                      item.status === "Simulated" ? "bg-amber-950/40 text-amber-300" : "bg-emerald-950/40 text-emerald-300"
                    }`}>
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Secure disclaimer label */}
          <div className="pt-1 select-none text-center bg-violet-950/10 border border-violet-500/5 rounded-lg py-1.5 px-2 text-[9px] text-slate-400 font-sans flex items-center justify-center gap-1">
            <VolumeX className="w-3 h-3 text-slate-500" />
            <span>Voice commands map strictly to continuous supportive bedside navigation.</span>
          </div>

        </div>
      )}
    </>
  );
}
