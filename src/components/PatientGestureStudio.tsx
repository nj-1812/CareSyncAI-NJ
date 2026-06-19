import React, { useState, useEffect, useRef } from "react";
import { 
  Camera, 
  Video, 
  VideoOff, 
  Sparkles, 
  Cpu, 
  Clock, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle, 
  RefreshCw, 
  Layers, 
  Volume2, 
  VolumeX, 
  Check, 
  Brain,
  Sliders,
  HelpCircle,
  ThumbsUp,
  Activity
} from "lucide-react";
import { 
  ClinicalGestureType, 
  CLINICAL_GESTURES_MAP, 
  getSimulatedGestureLandmarks,
  HandLandmark 
} from "../utils/gestureEngine";

interface PatientGestureStudioProps {
  patientId: string;
  patientName: string;
  onDispatchSystemAlert?: (patientName: string, gestureName: string, confidence: number, recommendedAction: string, severity: string) => void;
}

export function PatientGestureStudio({ 
  patientId, 
  patientName,
  onDispatchSystemAlert 
}: PatientGestureStudioProps) {
  
  // Streaming modes: 'webcam' or 'simulator'
  const [videoSource, setVideoSource] = useState<"webcam" | "simulator">("simulator");
  const [streamActive, setStreamActive] = useState<boolean>(true);
  const [selectedGesture, setSelectedGesture] = useState<ClinicalGestureType>("Help");
  
  // Audio chime
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  
  // Webcam media tracks
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [webcamStatus, setWebcamStatus] = useState<"inactive" | "loading" | "active" | "denied">("inactive");
  const [webcamError, setWebcamError] = useState<string | null>(null);

  // Live detection statistics
  const [detectedGesture, setDetectedGesture] = useState<ClinicalGestureType>("Help");
  const [confidence, setConfidence] = useState<number>(96.4);
  const [lastDetectedTimestamp, setLastDetectedTimestamp] = useState<string>("");
  const [dispatchLogged, setDispatchLogged] = useState<boolean>(false);
  const [detectionLogs, setDetectionLogs] = useState<{ id: string; time: string; label: string; action: string; conf: number; severity: string }[]>([]);

  // Initialize timestamp
  useEffect(() => {
    updateTimestamp();
  }, []);

  const updateTimestamp = () => {
    const now = new Date();
    setLastDetectedTimestamp(now.toLocaleTimeString("en-US", { hour12: false }) + `.${String(now.getMilliseconds()).padStart(3, "0")}`);
  };

  // Sound generator
  const playTactileBeep = (freq = 880, duration = 0.15) => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
      console.warn("Audio Context blocked:", e);
    }
  };

  // Manage webcam lifecycle
  const startWebcamInput = async () => {
    setWebcamStatus("loading");
    setWebcamError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(e => console.warn("Video play error:", e));
      }
      setWebcamStatus("active");
      playTactileBeep(988, 0.12);
    } catch (err: any) {
      console.warn("Camera request error:", err);
      setWebcamStatus("denied");
      setWebcamError(err.message || "Webcam access denied or no camera device found.");
      setVideoSource("simulator"); // Fallback to simulation automatically
    }
  };

  const stopWebcamInput = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setWebcamStatus("inactive");
  };

  useEffect(() => {
    if (videoSource === "webcam" && streamActive) {
      startWebcamInput();
    } else {
      stopWebcamInput();
    }
    return () => stopWebcamInput();
  }, [videoSource, streamActive]);

  // High stability Canvas frame loop for rendering 21 ML nodes
  useEffect(() => {
    let animationId: number;
    
    // Smooth frame render loop
    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animationId = requestAnimationFrame(renderFrame);
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        animationId = requestAnimationFrame(renderFrame);
        return;
      }

      // Clear layout
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!streamActive) {
        animationId = requestAnimationFrame(renderFrame);
        return;
      }

      // Query mock MediaPipe coordinate maps representing selected pose
      const landmarks = getSimulatedGestureLandmarks(selectedGesture);
      const strokeColor = CLINICAL_GESTURES_MAP[selectedGesture].severity === "RED" 
        ? "#EF4444" 
        : CLINICAL_GESTURES_MAP[selectedGesture].severity === "ORANGE" 
          ? "#F97316" 
          : CLINICAL_GESTURES_MAP[selectedGesture].severity === "YELLOW" 
            ? "#EAB308" 
            : "#10B981";

      const scaleX = canvas.width / 100;
      const scaleY = canvas.height / 100;

      // Draw standard 21 joints skeletal lines
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowBlur = 4;
      ctx.shadowColor = strokeColor;

      const drawLink = (i1: number, i2: number) => {
        const p1 = landmarks[i1];
        const p2 = landmarks[i2];
        if (p1 && p2) {
          ctx.beginPath();
          ctx.moveTo(p1.x * scaleX, p1.y * scaleY);
          ctx.lineTo(p2.x * scaleX, p2.y * scaleY);
          ctx.stroke();
        }
      };

      // Metacarpals & wrist links
      drawLink(0, 1);
      drawLink(0, 5);
      drawLink(0, 17);
      drawLink(5, 9);
      drawLink(9, 13);
      drawLink(13, 17);

      // Thumb joint chain
      drawLink(1, 2);
      drawLink(2, 3);
      drawLink(3, 4);

      // Index finger joint chain
      drawLink(5, 6);
      drawLink(6, 7);
      drawLink(7, 8);

      // Middle joint chain
      drawLink(9, 10);
      drawLink(10, 11);
      drawLink(11, 12);

      // Ring joint chain
      drawLink(13, 14);
      drawLink(14, 15);
      drawLink(15, 16);

      // Pinky joint chain
      drawLink(17, 18);
      drawLink(18, 19);
      drawLink(19, 20);

      // Revert shadow for node joint circles
      ctx.shadowBlur = 0;

      // Draw normalized joint landmarks
      landmarks.forEach((p, idx) => {
        const isTip = [4, 8, 12, 16, 20].includes(idx);
        ctx.fillStyle = isTip ? "#FFFFFF" : strokeColor;
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 1;
        
        ctx.beginPath();
        ctx.arc(p.x * scaleX, p.y * scaleY, isTip ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Draw coordinate label indicators (wrist & tip index)
      ctx.fillStyle = "#A5F3FC";
      ctx.font = "bold 8px monospace";
      const wrist = landmarks[0];
      const indexTip = landmarks[8];
      
      if (wrist) {
        ctx.fillText(`MP_WRIST[0]`, wrist.x * scaleX + 8, wrist.y * scaleY);
      }
      if (indexTip) {
        ctx.fillText(`INDEX_TIP[8]`, indexTip.x * scaleX + 8, indexTip.y * scaleY);
      }

      animationId = requestAnimationFrame(renderFrame);
    };

    animationId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animationId);
  }, [selectedGesture, streamActive]);

  // Handle updates to simulated predictions
  const triggerGestureSimulation = (gst: ClinicalGestureType) => {
    setSelectedGesture(gst);
    setDetectedGesture(gst);
    
    // Add tiny fluctuation to telemetry confidence score
    const profile = CLINICAL_GESTURES_MAP[gst];
    const randomizedConfidence = +(profile.baseConfidence - (Math.random() * 2)).toFixed(1);
    setConfidence(randomizedConfidence);
    updateTimestamp();
    setDispatchLogged(false);

    // Audio chime
    if (profile.severity === "RED") {
      playTactileBeep(1100, 0.25);
    } else if (profile.severity === "ORANGE") {
      playTactileBeep(784, 0.2);
    } else {
      playTactileBeep(523, 0.15);
    }
  };

  // Dispatch Action alert upstairs to clinic dashboard
  const handleDispatchAlert = () => {
    if (dispatchLogged) return;
    setDispatchLogged(true);

    const profile = CLINICAL_GESTURES_MAP[detectedGesture];
    const timeStr = new Date().toLocaleTimeString();

    // Log internally
    const newLogItem = {
      id: `TRG-${Date.now()}`,
      time: timeStr,
      label: detectedGesture,
      action: profile.action,
      conf: confidence,
      severity: profile.severity
    };
    setDetectionLogs(prev => [newLogItem, ...prev].slice(0, 15));

    // Sound beep sequence
    playTactileBeep(1320, 0.08);
    setTimeout(() => playTactileBeep(1567, 0.1), 90);

    // Bubble up to clinical parent component if active
    if (onDispatchSystemAlert) {
      onDispatchSystemAlert(
        patientName,
        detectedGesture,
        confidence,
        profile.action,
        profile.severity
      );
    }
  };

  // Helper styles
  const getSeverityBadge = (s: string) => {
    switch (s) {
      case "RED":
        return "bg-red-500/20 text-red-400 border-red-500/30 animate-pulse font-extrabold";
      case "ORANGE":
        return "bg-orange-500/20 text-orange-400 border-orange-500/30 font-extrabold";
      case "YELLOW":
        return "bg-yellow-500/15 text-yellow-300 border-yellow-500/25";
      default:
        return "bg-emerald-500/15 text-emerald-400 border-emerald-500/25";
    }
  };

  const getSeverityText = (s: string) => {
    switch (s) {
      case "RED": return "text-red-400";
      case "ORANGE": return "text-orange-400";
      case "YELLOW": return "text-yellow-300";
      default: return "text-emerald-400";
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-teal-500/20 bg-[#02050E]/95 text-slate-100 p-4 shadow-xl select-text" id="patient-gesture-tracking-studio">
      
      {/* CARD HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3 mb-3.5">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-gradient-to-br from-teal-500/10 to-emerald-500/10 border border-teal-500/30 rounded-xl">
            <Cpu className="h-5 w-5 text-teal-400" />
          </div>
          <div className="text-left">
            <h4 className="font-extrabold text-sm uppercase tracking-wider text-slate-100 font-sans flex items-center gap-1.5">
              Patient Gesture Recognition Suite
              <span className="text-[10px] text-teal-400 bg-teal-950/40 border border-teal-500/20 px-2 py-0.5 rounded font-mono font-normal">Active Camera</span>
            </h4>
            <p className="text-[10px] text-slate-400">MediaPipe Multi-Landmark interpretation & clinical nurse dispatch</p>
          </div>
        </div>

        {/* FEED MODE SWITCH */}
        <div className="flex bg-[#071329] border border-white/10 rounded-lg p-0.5 self-start sm:self-auto font-mono text-[10px]">
          <button
            onClick={() => setVideoSource("simulator")}
            className={`px-3 py-1 rounded font-bold uppercase transition cursor-pointer ${
              videoSource === "simulator"
                ? "bg-teal-500 text-slate-950 shadow-sm"
                : "text-slate-400 hover:text-white"
            }`}
          >
            ICU Simulator
          </button>
          <button
            onClick={() => setVideoSource("webcam")}
            className={`px-3 py-1 rounded font-bold uppercase transition cursor-pointer ${
              videoSource === "webcam"
                ? "bg-teal-500 text-slate-950 shadow-sm"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Webcam Port
          </button>
          
          <button 
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="ml-1 p-1 hover:text-slate-200 text-slate-500 border-l border-white/5"
            title={soundEnabled ? "Mute chimes" : "Enable chimes"}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-teal-400" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* TWO COLUMN GRID */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        
        {/* LEFT COLUMN - CAMERA VIEWPORT WITH LIGHTWEIGHT SKELETAL CANVAS OVERLAYS */}
        <div className="md:col-span-6 flex flex-col gap-2">
          <div className="relative aspect-video bg-black rounded-xl border border-white/10 overflow-hidden flex items-center justify-center">
            
            {/* SCAN LINES EFFECT */}
            <div className="absolute inset-0 pointer-events-none z-10 opacity-15 bg-[radial-gradient(transparent_60%,rgba(0,0,0,0.85))] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] bg-[length:100%_4px]" />

            {/* LIVE DATA WATERMARK */}
            <div className="absolute top-2 left-2 z-10 bg-slate-950/80 border border-white/10 p-1.5 rounded text-[8px] font-mono text-teal-400 flex flex-col gap-0.5">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>
                VIDEO SOURCE: {videoSource.toUpperCase()}
              </span>
              <span>MED_PIPE_HANDS_FPS: 30.0</span>
            </div>

            {/* LIVE SKELETAL OVERLAY LAYER (Optimized, doesn't reload layout) */}
            <canvas
              ref={canvasRef}
              width={640}
              height={480}
              className="absolute inset-0 w-full h-full object-cover z-10 pointer-events-none"
            />

            {!streamActive ? (
              <div className="flex flex-col items-center gap-2 text-slate-500">
                <VideoOff className="h-10 w-10 animate-pulse" />
                <span className="font-mono text-xs uppercase">Feed Paused</span>
              </div>
            ) : videoSource === "webcam" ? (
              <div className="w-full h-full relative">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover transform -scale-x-100"
                />

                {webcamStatus === "loading" && (
                  <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center text-center p-3 gap-2">
                    <RefreshCw className="h-6 w-6 text-teal-400 animate-spin" />
                    <span className="font-mono text-xs text-slate-400 uppercase">Starting Webcam Portal...</span>
                  </div>
                )}

                {webcamStatus === "denied" && (
                  <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center text-center p-4">
                    <VideoOff className="h-8 w-8 text-rose-500 mb-1" />
                    <span className="font-bold text-xs uppercase text-slate-200">Device Handshake Failed</span>
                    <p className="text-[10px] text-slate-400 mt-1 max-w-[220px]">
                      Webcam blocked or unavailable. CareSync redirected feed safely to ICU Simulator pipeline.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* COGNITIVE ICU PATIENT WIREFRAME SIMULATOR BACKGROUND */
              <div className="w-full h-full bg-[#050C1B] relative flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#14b8a6_1px,transparent_1px)] [background-size:16px_16px]" />
                
                <div className="flex flex-col items-center text-center gap-2 relative p-4 bg-[#09152B]/80 border border-teal-500/10 rounded-xl z-5 shadow-lg max-w-[240px]">
                  <Activity className="h-5 w-5 text-teal-400 animate-bounce" />
                  <div>
                    <span className="text-[10px] font-mono text-teal-300 font-bold uppercase tracking-widest">PATIENT BED {patientId}</span>
                    <p className="text-[11px] text-slate-200 font-sans mt-0.5 font-bold">{patientName}</p>
                  </div>
                  <span className="text-[8px] font-mono text-slate-500">Continuous skeletal bounding coordinates track locked</span>
                </div>
              </div>
            )}
          </div>

          <p className="text-[9px] text-slate-500 italic mt-0.5 leading-relaxed font-mono">
            ℹ️ Coordinates mapped to 5 metacarpal chains (nodes 0-20). The pipeline analyzes fingertip slope vectors to diagnose non-verbal feedback loops.
          </p>
        </div>

        {/* RIGHT COLUMN - LIVE DETECTION STATUS & ACTION PANEL */}
        <div className="md:col-span-6 flex flex-col justify-between gap-3 bg-white/[0.01] border border-white/5 p-3 rounded-xl">
          
          {/* DETECTED METADATA */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center gap-1">
                <Brain className="h-3.5 w-3.5 text-teal-400" /> Real-time Interpretation
              </span>
              <span className="text-[9px] font-mono text-[#14B8A6] flex items-center gap-1 bg-teal-950/20 border border-teal-500/20 px-1.5 py-0.2 rounded">
                ● ML Inference Ready
              </span>
            </div>

            {/* GESTURE CHOSEN DISPLAY */}
            <div className="grid grid-cols-2 gap-3.5 bg-slate-950/60 border border-white/5 p-3 rounded-xl relative">
              <div>
                <span className="text-[9px] font-mono uppercase text-slate-400 block">Gesture Label</span>
                <span className="text-xl font-black text-slate-100 font-sans tracking-wide mt-1 flex items-center gap-1.5">
                  <span className="text-2xl">{CLINICAL_GESTURES_MAP[detectedGesture].icon}</span>
                  {detectedGesture}
                </span>
              </div>

              <div>
                <span className="text-[9px] font-mono uppercase text-slate-400 block">System Confidence</span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className={`text-xl font-extrabold font-mono ${getSeverityText(CLINICAL_GESTURES_MAP[detectedGesture].severity)}`}>
                    {confidence}%
                  </span>
                  <span className="text-[8px] text-slate-500 font-mono">MATCH</span>
                </div>
              </div>

              {/* Timestamp of lock */}
              <div className="col-span-2 flex items-center justify-between border-t border-white/5 pt-2 mt-0.5 text-[9px] font-mono text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3 text-slate-500" /> 
                  Lock Timestamp: <strong className="text-slate-300 font-bold">{lastDetectedTimestamp}</strong>
                </span>
                
                <span className={`px-2 py-0.5 rounded border ${getSeverityBadge(CLINICAL_GESTURES_MAP[detectedGesture].severity)}`}>
                  {CLINICAL_GESTURES_MAP[detectedGesture].severity} PRIORITY
                </span>
              </div>
            </div>

            {/* RECOMMENDED INTERVENTION CARD */}
            <div className="bg-slate-950/40 border border-[#0F3666]/30 p-3 rounded-xl">
              <span className="text-[9px] font-mono text-[#4DA3FF] uppercase tracking-wider font-bold block mb-1">
                Clinical Recommended Action
              </span>
              <p className="text-xs text-slate-200 leading-relaxed font-sans font-semibold">
                🔔 {CLINICAL_GESTURES_MAP[detectedGesture].action}
              </p>
              <p className="text-[9.5px] text-slate-400 leading-normal mt-1.5">
                {CLINICAL_GESTURES_MAP[detectedGesture].description}
              </p>
            </div>
          </div>

          {/* ACTIVE DISPATCH PANEL BUTTONS */}
          <div className="flex gap-2">
            <button
              onClick={handleDispatchAlert}
              disabled={dispatchLogged}
              className={`flex-1 font-bold font-mono py-2.5 px-3 rounded-xl border text-xs uppercase tracking-wider transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer ${
                dispatchLogged
                  ? "bg-emerald-950/20 text-emerald-400 border-emerald-500/20 opacity-80"
                  : "bg-teal-500 text-slate-950 hover:bg-teal-400 border-teal-500 shadow-lg shadow-teal-500/10 cursor-pointer active:scale-[98%]"
              }`}
            >
              {dispatchLogged ? (
                <>
                  <Check className="h-4 w-4 stroke-[3]" />
                  Alert Dispatched
                </>
              ) : (
                <>
                  <ShieldAlert className="h-4 w-4" />
                  Dispatch Nurse Alert
                </>
              )}
            </button>
          </div>

        </div>

      </div>

      {/* INTERACTIVE MANUAL TEST-DECK OVERRIDES */}
      <div className="mt-3.5 border-t border-white/10 pt-3">
        <label className="text-[10px] text-slate-400 uppercase tracking-wider font-bold block mb-2 font-mono">
          Interactive Gesture override (Select need to simulate MediaPipe Coordinate Lock)
        </label>
        
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
          {(Object.keys(CLINICAL_GESTURES_MAP) as ClinicalGestureType[]).map((gst) => {
            const isActive = selectedGesture === gst;
            const profile = CLINICAL_GESTURES_MAP[gst];
            
            let btnColor = "bg-slate-950 hover:bg-slate-900 border-white/5 text-slate-400 font-bold";
            if (isActive) {
              if (profile.severity === "RED") {
                btnColor = "bg-red-500 text-slate-950 border-red-500 font-bold";
              } else if (profile.severity === "ORANGE") {
                btnColor = "bg-orange-500 text-slate-950 border-orange-500 font-bold";
              } else if (profile.severity === "YELLOW") {
                btnColor = "bg-yellow-500 text-slate-950 border-yellow-500 font-bold";
              } else {
                btnColor = "bg-emerald-500 text-slate-950 border-emerald-500 font-bold";
              }
            }

            return (
              <button
                key={gst}
                onClick={() => triggerGestureSimulation(gst)}
                className={`py-1.5 px-2 text-[11px] rounded-lg border font-mono transition-all duration-150 flex flex-col items-center justify-center gap-1 cursor-pointer leading-tight ${btnColor}`}
                title={profile.description}
              >
                <span className="text-base">{profile.icon}</span>
                <span className="truncate max-w-full font-bold uppercase tracking-tight text-[8px]">{gst}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* DISPATCHED INCIDENTS LOG */}
      {detectionLogs.length > 0 && (
        <div className="mt-3.5 bg-slate-950/50 rounded-xl border border-white/5 p-3">
          <span className="text-[8.5px] font-mono text-slate-500 uppercase tracking-widest block border-b border-white/5 pb-1 mb-2">
            Dispatched Clinical Gesture Incident History
          </span>
          <div className="flex flex-col gap-1.5 max-h-[100px] overflow-y-auto pr-1">
            {detectionLogs.map((log) => {
              const borderCol = log.severity === "RED" 
                ? "border-red-500/20 text-red-300" 
                : log.severity === "ORANGE" 
                  ? "border-orange-500/20 text-orange-300" 
                  : log.severity === "YELLOW" 
                    ? "border-yellow-500/20 text-yellow-300" 
                    : "border-emerald-500/20 text-emerald-300";

              return (
                <div key={log.id} className={`p-2 rounded border bg-white/[0.01] flex items-center justify-between text-[10px] font-mono gap-3 ${borderCol}`}>
                  <div className="truncate flex items-center gap-1.5">
                    <span className="text-slate-500">[{log.time}]</span>
                    <strong className="uppercase">{log.label}</strong>
                    <span className="text-slate-400 shrink-0">({log.conf}%)</span>
                    <span className="text-slate-500 truncate mt-0.5">→ Recommended: {log.action}</span>
                  </div>
                  <span className="text-[8px] bg-white/5 px-1.5 py-0.2 border border-white/10 rounded font-normal select-none shrink-0 font-sans tracking-wide">
                    DISPATCHED
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FUTURE MODEL TRAINING CODE GATES */}
      <div className="mt-3.5 bg-slate-900/30 rounded-xl border border-white/5 p-2.5">
        <details className="cursor-pointer group">
          <summary className="text-[9px] font-mono uppercase tracking-wider text-slate-400 font-bold list-none flex items-center gap-1 select-none">
            <span className="transition-transform group-open:rotate-90">▶</span>
            🛠️ TensorFlow.js & MediaPipe Integration Blueprint Reference
          </summary>
          <div className="mt-2.5 border-t border-white/5 pt-2 text-[9px] font-mono text-zinc-400 select-all leading-relaxed whitespace-pre-wrap">
{`// To load real MediaPipe & TensorFlow classification model, paste this code inside your React component:
import { Hands } from '@mediapipe/hands';
import { Camera } from '@mediapipe/camera_utils';

function initializeMediaPipeModel(videoElement: HTMLVideoElement) {
  const hands = new Hands({
    locateFile: (file) => \`https://cdn.jsdelivr.net/npm/@mediapipe/hands/\${file}\`
  });
  
  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.8,
    minTrackingConfidence: 0.8
  });

  hands.onResults((results) => {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const landmarks = results.multiHandLandmarks[0]; // 21 hand joints coords
      // Run custom TensorFlow classification or cosine similarities mapping
      const mappedGesture = classifyHandAngles(landmarks); 
      console.log("Recognized Action:", mappedGesture);
    }
  });

  const camera = new Camera(videoElement, {
    onFrame: async () => {
      await hands.send({ image: videoElement });
    },
    width: 640,
    height: 480
  });
  camera.start();
}`}
          </div>
        </details>
      </div>

    </div>
  );
}
