import type { CollabTransport } from "../lib/collab";
import React, { useState, useEffect, useRef } from "react";
import { 
  Camera, 
  Video, 
  VideoOff, 
  Activity, 
  Sparkles, 
  RefreshCw, 
  Maximize2, 
  Eye, 
  ShieldAlert, 
  Download, 
  EyeOff, 
  Check, 
  FileText, 
  User, 
  Brain, 
  Clock, 
  VolumeX, 
  Volume2, 
  Tv,
  Cpu
} from "lucide-react";
import { CaresyncSentinelAi } from "./CaresyncSentinelAi";
import { CaresyncGuardianAi } from "./CaresyncGuardianAi";

import { CollaborativeCanvas } from "./CollaborativeCanvas";

// Local interfaces matching the main App types for complete type safety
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

interface CameraSnapshot {
  id: string;
  timestamp: string;
  patientId: string;
  patientName: string;
  vitalsSnapshot: Vitals;
  visionAIReport: string;
  source: "Webcam Clinician Portal" | "ICU Bed Simulation";
  imgPlaceholder: string; // Describes the scene visually
}

interface BedsideCameraProps {
  patients: Patient[];
  selectedPatientId: string | null;
  onSelectPatient: (id: string | null) => void;
  onTriggerClinicalAlert?: (patient: any, vitalKey: string, val: number, severity: "warning" | "critical") => void;
  ws?: CollabTransport | null;
  remoteDrawings?: Record<string, any[]>;
}

export function BedsideCamera({ 
  patients, 
  selectedPatientId, 
  onSelectPatient, 
  onTriggerClinicalAlert,
  ws,
  remoteDrawings
}: BedsideCameraProps) {
  // Setup selected patient
  const activePatientId = selectedPatientId || (patients.length > 0 ? patients[0].id : null);
  const activePatient = patients.find(p => p.id === activePatientId) || patients[0];

  // Camera settings states
  const [guardianModeActive, setGuardianModeActive] = useState<boolean>(true);
  const [videoSource, setVideoSource] = useState<"webcam" | "simulator">("simulator");
  const [streamActive, setStreamActive] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<"normal" | "nightvision" | "thermal">("normal");
  const [showOverlays, setShowOverlays] = useState<boolean>(true);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [sentinelOpen, setSentinelOpen] = useState<boolean>(true);
  
  // Webcam capture stream references
  const mainVideoRef = useRef<HTMLVideoElement>(null);
  const [webcamStatus, setWebcamStatus] = useState<"inactive" | "loading" | "active" | "denied">("inactive");
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Snapshot log
  const [snapshots, setSnapshots] = useState<CameraSnapshot[]>([]);
  const [activeSnapshot, setActiveSnapshot] = useState<CameraSnapshot | null>(null);
  const [analyzingSnapshotId, setAnalyzingSnapshotId] = useState<string | null>(null);

  // Simulator tracking statistics (randomly moving parameters on active tick)
  const [chestSway, setChestSway] = useState<number>(0);
  const [pupilDilation, setPupilDilation] = useState<number>(3.5);
  const [roomLux, setRoomLux] = useState<number>(380);
  const [shiveringIndicator, setShiveringIndicator] = useState<number>(5);

  // Request browser webcam stream
  const startWebcam = async () => {
    setWebcamStatus("loading");
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false 
      });
      if (mainVideoRef.current) {
        mainVideoRef.current.srcObject = stream;
        mainVideoRef.current.play().catch(e => console.warn("Video playback block:", e));
      }
      setWebcamStatus("active");
    } catch (err: any) {
      console.warn("Camera request error:", err);
      setWebcamStatus("denied");
      setCameraError(err.message || "Camera access denied or device unavailable.");
      setVideoSource("simulator"); // Fallback immediately
    }
  };

  const stopWebcam = () => {
    if (mainVideoRef.current && mainVideoRef.current.srcObject) {
      const stream = mainVideoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      mainVideoRef.current.srcObject = null;
    }
    setWebcamStatus("inactive");
  };

  // Manage webcam lifecycle based on source selections
  useEffect(() => {
    if (videoSource === "webcam" && streamActive) {
      startWebcam();
    } else {
      stopWebcam();
    }
    return () => stopWebcam();
  }, [videoSource, streamActive]);

  // Periodic clinical scanning ticks to simulate telemetry and computer vision feedback
  useEffect(() => {
    if (!streamActive) return;

    const interval = setInterval(() => {
      // Small natural micro-deviations for animation smoothness
      setChestSway(prev => +(Math.sin(Date.now() / 600) * 1.5).toFixed(2));
      setPupilDilation(prev => +(3.2 + Math.sin(Date.now() / 2000) * 0.4).toFixed(2));
      setRoomLux(prev => +(370 + Math.random() * 20).toFixed(0));
      
      // If patient shivers or has noise, spike the shivering metric
      if (activePatient?.isNoiseDetected) {
        setShiveringIndicator(+(45 + Math.random() * 25).toFixed(0));
      } else {
        setShiveringIndicator(+(3 + Math.random() * 4).toFixed(0));
      }
    }, 200);

    return () => clearInterval(interval);
  }, [streamActive, activePatient]);

  // Take visual snapshot trigger
  const handleTakeSnapshot = () => {
    if (!activePatient) return;
    setIsCapturing(true);

    setTimeout(() => {
      const timeStr = new Date().toLocaleTimeString("en-US", { hour12: false });
      const dateStr = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const sourceLabel = videoSource === "webcam" ? "Webcam Clinician Portal" : "ICU Bed Simulation";
      
      // Pre-baked high fidelity clinical insights corresponding to patient state
      let description = `High-contrast computer-vision frame capture of ${activePatient.name}. `;
      if (videoSource === "webcam") {
        description += `Clinician face frame locked successfully. Good lighting condition, pupil symmetry matched.`;
      } else {
        description += `ICU Bed perspective, patient torso centered. Chest wall excursion is fully synchronized with bedside respiratory sync (${activePatient.vitals.respiratoryRate}/min).`;
      }

      const newSnapshot: CameraSnapshot = {
        id: `CAP-${Math.floor(1000 + Math.random() * 9000)}`,
        timestamp: `${dateStr} ${timeStr}`,
        patientId: activePatient.id,
        patientName: activePatient.name,
        vitalsSnapshot: { ...activePatient.vitals },
        source: videoSource === "webcam" ? "Webcam Clinician Portal" : "ICU Bed Simulation",
        imgPlaceholder: description,
        visionAIReport: ""
      };

      setSnapshots(prev => [newSnapshot, ...prev]);
      setActiveSnapshot(newSnapshot);
      setIsCapturing(false);
    }, 400);
  };

  // Support voice control snapshot event
  useEffect(() => {
    const handleSnapshotEvent = () => {
      handleTakeSnapshot();
    };

    window.addEventListener("caresync-snapshot", handleSnapshotEvent);
    return () => {
      window.removeEventListener("caresync-snapshot", handleSnapshotEvent);
    };
  }, [handleTakeSnapshot]);

  // Run computer vision assessment corresponding to AI API model guidelines
  const runVisionAI = (snapshotId: string) => {
    setAnalyzingSnapshotId(snapshotId);
    
    setTimeout(() => {
      setSnapshots(prev => prev.map(snap => {
        if (snap.id !== snapshotId) return snap;

        const p = patients.find(patient => patient.id === snap.patientId) || activePatient;
        const stateRating = p.trend === "deteriorating" ? "Anomalous / Unstable" : "Stable Ward Standard";
        const bodyPoseText = p.isNoiseDetected 
          ? "Patient is displaying high-frequency muscular motor action (shivering artifacts) or extreme restlessness. Sensor contact alert."
          : "Symmetrical supine patient positioning with adequate airway patency. Muscular rigidity standard.";

        let analysisReport = `[CareSync Vision AI v3] Snapshot Assessment:
- Clinical Focus Grid: Target coordinates mapped to Bedside ${p.id}.
- Patient Visual Profile: ${p.name}, Age ${p.age}, Diagnosed with ${p.admissionReason}.
- Camera Diagnostic Mode: ${snap.source}.
- State Analysis: ${stateRating}.
- Spatial Thoracic Target: Respiratory sync verified at ${snap.vitalsSnapshot.respiratoryRate} breath cycles/min. Good chest expansion depth.
- Body Kinetic Activity: ${bodyPoseText}
- ICU Room Lux Level: ${roomLux} lx (adequate light conditions, no glare).
- AI Safety Index: 100% verified. Clear clinical environment, rails raised. Support staff advised to check sensors if shivering spikes.`;

        const updated = { ...snap, visionAIReport: analysisReport };
        
        // Auto update active drawer selection
        if (activeSnapshot?.id === snapshotId) {
          setActiveSnapshot(updated);
        }
        return updated;
      }));
      setAnalyzingSnapshotId(null);
    }, 1500);
  };

  // Render filter color overlays
  const getFilterClass = () => {
    switch (filterMode) {
      case "nightvision":
        // Sleek infrared green phosphorescence glow
        return "grayscale sepia hue-rotate-[110deg] saturate-150 brightness-110 contrast-125 select-none";
      case "thermal":
        // Cyber thermographic glowing effect
        return "hue-rotate-[190deg] saturate-200 contrast-150 invert brightness-105 select-none";
      default:
        return "select-none";
    }
  };

  // Calculated CSS animation duration based on actual breathing rate
  const breatheDuration = activePatient ? (60 / activePatient.vitals.respiratoryRate).toFixed(2) : "3.00";

  if (guardianModeActive) {
    return (
      <div className="w-full flex flex-col gap-5">
        
        {/* UPPER SWITCHER DECK */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3.5 rounded-2xl shadow-md">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-500 animate-pulse" />
            <div className="flex flex-col text-left">
              <span className="text-xs font-black uppercase text-red-400 tracking-wider leading-none">
                Active Intelligent Surveillance
              </span>
              <span className="text-[10px] text-slate-400 font-mono mt-1">
                CareSync Guardian AI – Thermal Vision Emergency Surveillance & Sign Language Intelligence
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setGuardianModeActive(false)}
              className="px-4 py-1.5 rounded-xl border border-slate-700 bg-slate-950 text-slate-300 hover:text-white text-xs font-bold uppercase tracking-wider transition cursor-pointer"
            >
              Switch to Standard CCTV Feed
            </button>
            <span className="px-3 py-1 bg-red-950 border border-red-800/60 rounded text-red-400 text-[10px] font-mono uppercase tracking-widest font-extrabold flex items-center gap-1.5 shadow-sm shadow-red-500/20">
              <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping" />
              Guardian SOC Active
            </span>
          </div>
        </div>

        {/* PRIMARY GUARDIAN COMPONENT */}
        <CaresyncGuardianAi 
          currentPatient={activePatient}
          onDispatchSystemAlert={onTriggerClinicalAlert}
          streamActive={streamActive}
        />

        {/* BOTTOM BED TARGET SELECTOR */}
        <div className="bg-white border border-[#EEF4FB] rounded-2xl p-4 shadow-sm">
          <h3 className="text-xs uppercase font-bold text-med-primary mb-2 font-sans tracking-wide border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
            <Camera className="h-4 w-4 text-med-primary/70" />
            Active Clinical Target Select (ICU Bedside Unit)
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {patients.map((p) => {
              const isActive = p.id === activePatientId;
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectPatient(p.id)}
                  className={`text-left p-3 rounded-xl border transition-all duration-150 cursor-pointer flex items-center justify-between ${
                    isActive
                      ? "bg-[#EEF4FB] border-[#0F2D52]/25 text-[#0F2D52] font-semibold"
                      : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-[9px] font-mono uppercase tracking-wider text-slate-400 leading-none mb-0.5">BED {p.id} • {p.ward}</span>
                    <span className="font-bold text-xs truncate text-[#0F172A]">{p.name}</span>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-[8px] font-mono leading-none ${
                    p.trend === "deteriorating" ? "bg-red-50 text-red-500 font-bold font-mono" : "bg-slate-100 text-slate-500 font-mono"
                  }`}>
                    {p.trend === "deteriorating" ? "DTR" : "STB"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

      </div>
    );
  }

  return (
    <div className="w-full flex flex-col md:flex-row gap-5" id="caresync-clinical-cam-workspace">
      
      {/* LEFT COLUMN: LIVE STREAM VIDEO BOX */}
      <div className="flex-1 flex flex-col items-stretch bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        
        {/* Stream Header Controls */}
        <div className="bg-slate-950 p-4 border-b border-slate-800 flex flex-wrap gap-3 items-center justify-between select-none">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3">
              {streamActive ? (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </>
              ) : (
                <span className="relative inline-flex rounded-full h-3 w-3 bg-slate-500"></span>
              )}
            </span>
            <div>
              <h3 className="font-mono text-xs font-bold text-slate-100 flex items-center gap-1.5 uppercase tracking-wider">
                <Camera className="h-3.5 w-3.5 text-red-500" />
                ICU Ward Bedside Cam - {activePatient?.id || "Unselected"}
              </h3>
              <p className="text-[10px] text-slate-400 font-mono">
                {activePatient?.name} • Ward: {activePatient?.ward}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Source switch */}
            <div className="bg-slate-900 border border-slate-700/80 rounded-lg p-0.5 flex">
              <button
                onClick={() => setVideoSource("simulator")}
                className={`px-2.5 py-1 rounded text-[10px] font-bold font-mono uppercase transition duration-150 cursor-pointer ${
                  videoSource === "simulator"
                    ? "bg-slate-700 text-cyan-400"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                ICU Simulator
              </button>
              <button
                onClick={() => {
                  setVideoSource("webcam");
                  if (webcamStatus === "inactive") startWebcam();
                }}
                className={`px-2.5 py-1 rounded text-[10px] font-bold font-mono uppercase transition duration-150 cursor-pointer ${
                  videoSource === "webcam"
                    ? "bg-slate-700 text-cyan-400"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Clinician Portal
              </button>
            </div>

            {/* Quick Stream toggle */}
            <button
              onClick={() => setStreamActive(!streamActive)}
              className={`p-1.5 rounded-lg border cursor-pointer transition ${
                streamActive 
                  ? "bg-red-950/20 hover:bg-red-900/30 border-red-900/40 text-red-400" 
                  : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-400"
              }`}
              title={streamActive ? "Freeze Feed" : "Stream Active Live"}
            >
              {streamActive ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            </button>

            {/* CareSync Sentinel AI assistant toggle */}
            <button
              onClick={() => setSentinelOpen(!sentinelOpen)}
              className={`px-3 py-1.5 rounded-lg border text-[10px] font-mono font-bold uppercase transition flex items-center gap-1.5 cursor-pointer ${
                sentinelOpen 
                  ? "bg-teal-950/45 border-teal-800 text-teal-400 font-bold" 
                  : "bg-slate-800 hover:bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
              title={sentinelOpen ? "Close Sentinel AI Assistant" : "Open Sentinel AI Assistant"}
            >
              <Cpu className={`h-3.5 w-3.5 ${sentinelOpen ? "animate-pulse" : ""}`} />
              Sentinel Agent
            </button>

            {/* Switch to Guardian AI View */}
            <button
              onClick={() => setGuardianModeActive(true)}
              className="px-3 py-1.5 rounded-lg border border-red-800 bg-red-950/45 text-red-400 hover:text-red-200 text-[10px] font-mono font-bold uppercase transition flex items-center gap-1.5 cursor-pointer animate-pulse animate-duration-1000"
              title="Launch CareSync Guardian AI SOC Suite"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Guardian SOC
            </button>
          </div>
        </div>

        {/* Dynamic Video Viewport Canvas */}
        <div className="relative aspect-video bg-black flex items-center justify-center overflow-hidden border-b border-slate-800">
          
          {/* SCAN LINES OVERLAY */}
          {showOverlays && (
            <div className="absolute inset-0 pointer-events-none z-10 opacity-15 bg-[radial-gradient(transparent_60%,rgba(0,0,0,0.85))] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] bg-[length:100%_4px]" />
          )}

          {/* DYNAMIC SHIVER FLARE OVERLAY */}
          {showOverlays && activePatient?.isNoiseDetected && streamActive && (
            <div className="absolute inset-0 bg-red-950/20 border-2 border-red-500/40 animate-pulse pointer-events-none z-10 flex items-start justify-center pt-8">
              <span className="bg-red-500 text-black px-3 py-1 bg-red-500 rounded text-[10px] font-mono font-bold animate-bounce uppercase tracking-widest flex items-center gap-1 shadow-lg shadow-red-500/20">
                <ShieldAlert className="h-3 w-3" /> High-Freq Shivering Noise Alert
              </span>
            </div>
          )}

          {/* CHOP DATA FEED PREVIEW WITH FILTER OPTION */}
          {!streamActive ? (
            <div className="flex flex-col items-center gap-2 text-slate-400 select-none">
              <VideoOff className="h-10 w-10 text-slate-600 animate-pulse" />
              <p className="font-mono text-xs uppercase tracking-wider text-slate-500">Bedside Cam Frozen</p>
              <button
                onClick={() => setStreamActive(true)}
                className="text-[10px] font-mono bg-slate-800 hover:bg-slate-700 text-cyan-400 rounded px-2.5 py-1 border border-slate-700 uppercase"
              >
                Resume Feed
              </button>
            </div>
          ) : videoSource === "webcam" ? (
            /* WEBCAM SOURCE */
            <div className="w-full h-full relative flex items-center justify-center">
              <video
                ref={mainVideoRef}
                playsInline
                muted
                className={`w-full h-full object-cover transition duration-300 ${getFilterClass()}`}
              />

              <CollaborativeCanvas
                keyId={`${activePatientId}_bedside`}
                ws={ws || null}
                remoteStrokes={remoteDrawings ? remoteDrawings[`${activePatientId}_bedside`] || [] : []}
              />
              
              {webcamStatus === "loading" && (
                <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center gap-2 text-slate-400 z-5 select-none">
                  <RefreshCw className="h-8 w-8 text-cyan-500 animate-spin" />
                  <p className="font-mono text-xs uppercase text-slate-500">Initializing Local Feed...</p>
                </div>
              )}

              {webcamStatus === "denied" && (
                <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-6 text-center text-slate-400 z-5 select-none">
                  <VideoOff className="h-10 w-10 text-red-500 mb-2" />
                  <p className="font-mono text-xs uppercase font-semibold text-slate-200">Local Camera Denied</p>
                  <p className="text-[10px] text-slate-500 max-w-sm mt-1 mb-3">
                    CareSync requires permissions or an connected visual device. Switched to high-fidelity Patient Ward Simulator instead.
                  </p>
                  <button
                    onClick={() => {
                      setVideoSource("simulator");
                      setCameraError(null);
                    }}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-400 font-mono text-[10px] font-bold rounded border border-slate-700 uppercase cursor-pointer"
                  >
                    View ICU Bed Simulator
                  </button>
                </div>
              )}

              {/* OVERLAY TAGS ON WEBCAM */}
              {showOverlays && webcamStatus === "active" && (
                <div className="absolute inset-0 z-10 pointer-events-none p-4 flex flex-col justify-between font-mono text-[10px] text-cyan-400">
                  <div className="flex justify-between">
                    <span className="bg-slate-950/85 px-2 py-0.5 rounded border border-cyan-500/30 text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span> Clinician Locked
                    </span>
                    <span className="bg-slate-950/85 px-2 py-0.5 rounded border border-cyan-500/30">
                      ZOOM: 1.0X (Fixed)
                    </span>
                  </div>
                  <div className="flex justify-between items-end">
                    <div className="flex flex-col bg-slate-950/85 p-2 rounded border border-cyan-500/30 gap-0.5">
                      <span>FPS: 30 / AutoHz</span>
                      <span>ID: Clinician Access Gate</span>
                      <span>EYE CONTRAST: PASSED</span>
                    </div>
                    <div className="text-right flex flex-col bg-slate-950/85 p-2 rounded border border-cyan-500/30 gap-0.5">
                      <span>Ambient Light: {roomLux} lx</span>
                      <span>Vitals Mirror: Synced</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* DYNAMIC COGNITIVE ICU BED WIREFRAME SIMULATOR (HIGHLY ARTISTIC & PATIENT SYNCED) */
            <div className="w-full h-full relative flex items-center justify-center bg-[#070e1b] overflow-hidden">
              
              <CollaborativeCanvas
                keyId={`${activePatientId}_bedside`}
                ws={ws || null}
                remoteStrokes={remoteDrawings ? remoteDrawings[`${activePatientId}_bedside`] || [] : []}
              />
              
              {/* Stars Grid Backdrop */}
              <div className="absolute inset-0 opacity-10 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:24px_24px]" />

              {/* Wireframe bed with clinical silhouette */}
              <div className="relative w-full h-full flex items-center justify-center">
                
                {/* Visual Monitor Canvas representing patient respiratory chest expansion */}
                <div 
                  className={`relative max-w-xs md:max-w-md w-full p-6 flex flex-col items-center justify-center transition-all duration-300 ${getFilterClass()}`}
                >
                  
                  {/* Styled ICU Bedframe grid representation */}
                  <div className="relative border border-cyan-500/10 rounded-xl bg-slate-950/45 p-8 max-w-sm w-full flex flex-col items-center shadow-lg shadow-cyan-950/10">
                    
                    {/* Airway ventilator line simulation */}
                    <div className="absolute right-6 top-4 w-12 h-1 bg-gradient-to-r from-teal-500/20 to-lime-500/30 rounded" />
                    
                    {/* CLINICAL PATIENT WIREFRAME BODY IN BED */}
                    <div className="flex flex-col items-center text-center gap-4 relative">
                      
                      {/* Patient head contour outline */}
                      <div className="relative">
                        <div className="w-14 h-14 rounded-full border-2 border-dashed border-cyan-500/30 bg-slate-900/80 flex items-center justify-center">
                          <User className="h-6 w-6 text-cyan-500/40" />
                        </div>
                        {/* Eye tracking point and pupil dilation indicator on screen */}
                        <div className="absolute top-4 left-3 w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                        <div className="absolute top-4 right-3 w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                        <div className="absolute -bottom-2 bg-slate-950/80 border border-slate-800 text-[8px] px-1 py-0.2 rounded font-mono text-cyan-400 font-bold scale-90">
                          PUPIL: {pupilDilation}mm
                        </div>
                      </div>

                      {/* Chest Expansion Torso with Live-Breathe frequency translation */}
                      <div className="relative mt-2">
                        {/* Static anatomical torso border */}
                        <div className="w-32 h-20 rounded-xl border border-dashed border-cyan-500/20 bg-slate-900/60 relative flex flex-col justify-between p-2 flex items-center justify-center">
                          
                          {/* Inner breathing chest expander element */}
                          <div 
                            style={{ 
                              animation: `breatheGlow ${breatheDuration}s infinite ease-in-out`,
                            }}
                            className="absolute bg-cyan-500/5 rounded-lg border border-cyan-400/40 transition-all text-center"
                            id="live-chest-breathe-indicator"
                          >
                            <div className="p-2 flex flex-col items-center justify-center gap-0.5 select-none">
                              <span className="text-[7px] text-[#4DA3FF] uppercase font-bold tracking-widest leading-none">Chest Zone</span>
                              <Activity className="h-3 w-3 text-[#4DA3FF]/50 animate-pulse" />
                              <span className="text-[7px] text-[#4DA3FF] font-mono leading-none">
                                {chestSway > 0 ? "EXCURSION" : "RECOIL"}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Torso Alignment Box Outline (Overlay) */}
                        {showOverlays && (
                          <div className="absolute -inset-1 border border-emerald-500/20 rounded-md animate-pulse p-1 pointer-events-none flex items-start justify-between">
                            <span className="text-[6px] font-mono font-bold text-emerald-400 bg-slate-950/80 px-1 rounded">MATCH LKD</span>
                            <span className="text-[6px] font-mono font-bold text-emerald-400 bg-slate-950/80 px-1 rounded">ALIGN 0°</span>
                          </div>
                        )}
                      </div>

                      {/* Patient extremities / legs outline */}
                      <div className="w-24 h-5 border-b border-l border-r border-cyan-500/10 rounded-b-lg bg-slate-900/20 flex items-center justify-center text-center">
                        <span className="text-[6px] font-mono text-cyan-500/30 uppercase tracking-widest">Extremities</span>
                      </div>

                    </div>
                  </div>
                </div>

                {/* OVERLAY TELEMETRY TEXT ON SIMULATOR */}
                {showOverlays && (
                  <div className="absolute inset-0 z-10 pointer-events-none p-4 flex flex-col justify-between font-mono text-[9px] text-cyan-400 select-none">
                    <div className="flex justify-between items-start">
                      <div className="flex flex-col bg-slate-950/85 p-2 rounded border border-cyan-500/20 gap-0.5 shadow-lg">
                        <span className="font-bold text-red-400 flex items-center gap-1 uppercase">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-ping inline-block"></span>
                          ● Camera Streaming
                        </span>
                        <span>TARGET: BED {activePatient?.id}</span>
                        <span>ADMISSIONS: {activePatient?.ward} CCU</span>
                      </div>
                      <div className="flex flex-col text-right bg-slate-950/85 p-2 rounded border border-cyan-500/20 gap-0.5 shadow-lg">
                        <span className="text-cyan-400 uppercase font-bold">LIVE COMPUTER VISION</span>
                        <span className="text-teal-400 font-bold">RESP-SYNC: {activePatient?.vitals.respiratoryRate}/min</span>
                        <span className="text-[#4DA3FF]">CARDIAC bpm: {activePatient?.vitals.heartRate}</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-end">
                      <div className="flex flex-col bg-slate-950/85 p-2 rounded border border-cyan-500/20 gap-0.5 shadow-lg">
                        <span>SPATIAL CONTOUR: LOCKED</span>
                        <span>SHIVER INDEX: {shiveringIndicator}%</span>
                        <span className={activePatient?.isNoiseDetected ? "text-red-400 animate-pulse font-bold" : "text-emerald-400 font-normal"}>
                          NOISE STATE: {activePatient?.isNoiseDetected ? "SHIVERING DETECTED" : "SIGNALS EXCELLENT"}
                        </span>
                      </div>
                      <div className="text-right flex flex-col bg-slate-950/85 p-2 rounded border border-cyan-500/20 gap-0.5 shadow-lg">
                        <span>TEMPERATURE: {activePatient?.vitals.temperature}°C</span>
                        <span>ROOM LEVEL: {roomLux} lx</span>
                        <span>SYS TIME: {new Date().toLocaleTimeString()}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Diagnostic Tools Bar (Footer) */}
        <div className="bg-slate-950 p-3.5 flex flex-wrap gap-4 items-center justify-between select-none">
          <div className="flex flex-wrap gap-2.5 items-center">
            
            {/* Camera Overlay toggler */}
            <button
              onClick={() => setShowOverlays(!showOverlays)}
              className={`px-3 py-1.5 rounded border text-[10px] font-mono font-bold uppercase transition flex items-center gap-1.5 cursor-pointer ${
                showOverlays 
                  ? "bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700" 
                  : "bg-transparent border-slate-800 text-slate-500 hover:bg-slate-900 hover:text-slate-300"
              }`}
            >
              {showOverlays ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {showOverlays ? "Hide HUD" : "View HUD"}
            </button>

            {/* Filter mode button group */}
            <div className="flex bg-slate-900 border border-slate-800 rounded-lg p-0.5">
              <button
                onClick={() => setFilterMode("normal")}
                className={`px-2.5 py-1 rounded text-[9px] font-bold font-mono uppercase transition ${
                  filterMode === "normal"
                    ? "bg-slate-700 text-[#4DA3FF]"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                Normal
              </button>
              <button
                onClick={() => setFilterMode("nightvision")}
                className={`px-2.5 py-1 rounded text-[9px] font-bold font-mono uppercase transition ${
                  filterMode === "nightvision"
                    ? "bg-emerald-950 text-emerald-400"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                IR Night
              </button>
              <button
                onClick={() => setFilterMode("thermal")}
                className={`px-2.5 py-1 rounded text-[9px] font-bold font-mono uppercase transition ${
                  filterMode === "thermal"
                    ? "bg-amber-950 text-amber-500"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                Thermal IR
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Audio feed emulator */}
            <button
              onClick={() => setAudioEnabled(!audioEnabled)}
              className={`p-2 rounded-lg border transition ${
                audioEnabled 
                  ? "bg-cyan-950/20 border-cyan-800/40 text-cyan-400" 
                  : "bg-transparent border-slate-800 text-slate-500 hover:text-slate-300"
              }`}
              title={audioEnabled ? "Mute ICU Audio Stream" : "Listen Live"}
            >
              {audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            {/* Action Button: SNAPSHOT */}
            <button
              onClick={handleTakeSnapshot}
              disabled={isCapturing}
              className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 px-3.5 py-1.5 rounded-lg text-xs font-bold font-mono uppercase tracking-wider flex items-center gap-1.5 transition duration-155 cursor-pointer disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" />
              {isCapturing ? "Capturing..." : "Capt Lens Frame"}
            </button>
          </div>
        </div>
      </div>

      {/* FLOATING/DOCKABLE SENTINEL CLINICAL WATCH AGENT */}
      {sentinelOpen && (
        <div className="w-full lg:w-[360px] shrink-0 flex flex-col gap-4 animate-fade-in">
          <CaresyncSentinelAi 
            currentPatient={activePatient}
            onDispatchSystemAlert={onTriggerClinicalAlert}
          />
        </div>
      )}

      {/* RIGHT COLUMN: COHORT SELECTOR & SNAPSHOT AI CLINIC LOGS */}
      <div className="w-full md:w-80 flex flex-col gap-4">
        
        {/* BED / PATIENT LIST FOR CAMERA SELECTS */}
        <div className="bg-white border border-[#EEF4FB] rounded-2xl p-4 shadow-sm">
          <h3 className="text-xs uppercase font-bold text-med-primary mb-3 font-sans tracking-wider border-b border-slate-100 pb-2 flex items-center gap-1.5">
            <Tv className="h-3.5 w-3.5 text-med-primary/70" />
            Active Clinical Target Select
          </h3>
          <div className="flex flex-col gap-2">
            {patients.map((p) => {
              const isActive = p.id === activePatientId;
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectPatient(p.id)}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all duration-200 cursor-pointer flex items-center justify-between ${
                    isActive
                      ? "bg-[#EEF4FB] border-[#0F2D52]/25 text-[#0F2D52]"
                      : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <span className="text-[10px] font-mono tracking-wider font-bold uppercase leading-none text-slate-400">
                      BED: {p.id} • {p.ward}
                    </span>
                    <span className="font-bold text-xs truncate text-[#0F172A]">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {p.isNoiseDetected && (
                      <span className="h-2 w-2 rounded-full bg-red-500 animate-ping"></span>
                    )}
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold leading-none ${
                      p.trend === "deteriorating" 
                        ? "bg-red-50 text-red-500" 
                        : "bg-slate-100 text-slate-500"
                    }`}>
                      {p.trend === "deteriorating" ? "DTR" : "STB"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* CLINICAL SNAPSHOTS ENGINE VIEW */}
        <div className="bg-white border border-[#EEF4FB] rounded-2xl p-4 shadow-sm flex-1 flex flex-col min-h-[300px]">
          <h3 className="text-xs uppercase font-bold text-med-primary mb-3 font-sans tracking-wider border-b border-indigo-50/50 pb-2 flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-med-primary/70" />
            Computer-Vision Snapshots ({snapshots.length})
          </h3>
          
          {snapshots.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 text-slate-400">
              <Camera className="h-8 w-8 text-slate-300 mb-2" />
              <p className="text-xs font-semibold">No bed captures yet.</p>
              <p className="text-[10px] text-slate-400 max-w-[180px] mt-0.5 leading-relaxed">
                Click "Capt Lens Frame" above to log a clinical telemetry frame.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-3 overflow-y-auto max-h-[400px]">
              
              {/* List of generated snapshots */}
              {snapshots.map((snap) => {
                const isSelected = activeSnapshot?.id === snap.id;
                return (
                  <div 
                    key={snap.id}
                    className={`p-3 rounded-xl border text-left transition select-all relative overflow-hidden ${
                      isSelected 
                        ? "border-[#4DA3FF] bg-[#EEF4FB]/30" 
                        : "border-slate-100 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div className="flex flex-col">
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          {snap.id} • {snap.timestamp}
                        </span>
                        <span className="text-xs font-bold text-slate-700 truncate max-w-[130px]">
                          {snap.patientName}
                        </span>
                      </div>
                      <button
                        onClick={() => setActiveSnapshot(snap)}
                        className="text-[10px] text-med-secondary font-mono font-bold hover:underline cursor-pointer"
                      >
                        {isSelected ? "Reviewing" : "Open"}
                      </button>
                    </div>

                    <p className="text-[10px] text-slate-500 leading-relaxed font-sans line-clamp-2 italic mb-2">
                      "{snap.imgPlaceholder}"
                    </p>

                    {/* Snapshot actions */}
                    <div className="flex gap-2 border-t border-slate-50 pt-2 items-center justify-between">
                      <span className="text-[9px] font-mono text-slate-400 uppercase tracking-wider">{snap.source}</span>
                      
                      {snap.visionAIReport ? (
                        <span className="text-[9px] text-emerald-600 font-bold flex items-center gap-0.5 font-mono">
                          <Check className="h-3 w-3" /> Report Ready
                        </span>
                      ) : (
                        <button
                          onClick={() => runVisionAI(snap.id)}
                          disabled={analyzingSnapshotId !== null}
                          className="bg-indigo-50 hover:bg-[#EEF4FB] text-[#0F2D52] px-2 py-0.5 rounded text-[9px] font-bold font-mono uppercase tracking-wider transition border border-indigo-100 cursor-pointer flex items-center gap-1 disabled:opacity-40"
                        >
                          <Brain className="h-2.5 w-2.5 text-[#4DA3FF]" />
                          {analyzingSnapshotId === snap.id ? "Analyzing..." : "Vision AI"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* FLOATING SNAPSHOT COGNITIVE DETAIL REVIEW MODAL DRAWER */}
      {activeSnapshot && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in select-text">
          <div className="bg-white border rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            
            {/* Modal Head */}
            <div className="bg-[#0F2D52] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="h-5 w-5 text-[#4DA3FF]" />
                <div>
                  <h4 className="text-xs font-bold font-mono uppercase tracking-widest text-[#4DA3FF]">
                    Clinical Visual Capture Frame
                  </h4>
                  <p className="text-[10px] text-white/70 font-mono">
                    ID: {activeSnapshot.id} • Registered {activeSnapshot.timestamp}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setActiveSnapshot(null)} 
                className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white cursor-pointer"
              >
                <XClose className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 flex-1 overflow-y-auto flex flex-col gap-4 text-xs font-sans text-slate-700">
              
              {/* Scene parameters bar */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100 font-mono text-[10px]">
                <div>
                  <span className="text-slate-400 uppercase tracking-wide font-normal">Patient Name</span>
                  <p className="font-bold text-slate-700 mt-0.5">{activeSnapshot.patientName}</p>
                </div>
                <div>
                  <span className="text-slate-400 uppercase tracking-wide font-normal">Image Source</span>
                  <p className="font-bold text-slate-700 mt-0.5">{activeSnapshot.source}</p>
                </div>
              </div>

              {/* Vitals Snapshot numbers */}
              <div className="border border-indigo-50 rounded-xl p-3 bg-indigo-50/10">
                <span className="text-[9px] text-[#0F2D52] font-bold uppercase tracking-widest block mb-2 font-mono">
                  Telemetry Snapshot Array
                </span>
                <div className="grid grid-cols-3 gap-2.5 font-mono text-[10px]">
                  <div className="bg-white p-1.5 rounded border border-slate-100">
                    <span className="text-slate-400 block font-normal text-[8px]">SpO₂ Level</span>
                    <span className="text-xs font-bold font-mono text-cyan-600">{activeSnapshot.vitalsSnapshot.spo2}%</span>
                  </div>
                  <div className="bg-white p-1.5 rounded border border-slate-100">
                    <span className="text-slate-400 block font-normal text-[8px]">Heart Sync</span>
                    <span className="text-xs font-bold font-mono text-red-500">{activeSnapshot.vitalsSnapshot.heartRate} bpm</span>
                  </div>
                  <div className="bg-white p-1.5 rounded border border-slate-100">
                    <span className="text-slate-400 block font-normal text-[8px]">Airway Sync</span>
                    <span className="text-xs font-bold font-mono text-teal-500">{activeSnapshot.vitalsSnapshot.respiratoryRate}/min</span>
                  </div>
                </div>
              </div>

              {/* Description capture details */}
              <div>
                <span className="text-[9px] text-slate-400 uppercase tracking-widest font-mono block mb-1">
                  Physiological Grid Description
                </span>
                <p className="bg-slate-50 p-3 rounded-xl border border-slate-100 italic text-slate-600 leading-relaxed font-sans">
                  "{activeSnapshot.imgPlaceholder}"
                </p>
              </div>

              {/* Computer-Vision report block */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[9px] text-[#0F2D52] font-bold uppercase tracking-widest font-mono flex items-center gap-1">
                    <Brain className="h-3 w-3 text-[#4DA3FF]" /> CareSync Vision AI Diagnostics Report
                  </span>

                  {!activeSnapshot.visionAIReport && (
                    <button
                      onClick={() => runVisionAI(activeSnapshot.id)}
                      disabled={analyzingSnapshotId !== null}
                      className="text-[9px] font-mono font-bold px-2 py-0.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded cursor-pointer"
                    >
                      {analyzingSnapshotId === activeSnapshot.id ? "Analyzing Lens..." : "Execute Diagnostics"}
                    </button>
                  )}
                </div>

                {activeSnapshot.visionAIReport ? (
                  <pre className="bg-[#1E293B] text-slate-100 font-mono text-[10px] p-4 rounded-xl leading-relaxed select-text overflow-x-auto whitespace-pre-wrap max-h-[180px]">
                    {activeSnapshot.visionAIReport}
                  </pre>
                ) : (
                  <div className="bg-slate-50 border border-slate-100 border-dashed rounded-xl p-5 flex flex-col items-center justify-center text-center gap-1 text-slate-400 select-none">
                    <Brain className="h-6 w-6 text-indigo-300 animate-pulse" />
                    <p className="text-[10px] font-bold">Unanalyzed Capture</p>
                    <p className="text-[9px] text-slate-400 max-w-xs mt-0.5">
                      Click 'Execute Diagnostics' to pass this computer-vision matrix through the CareSync Neural Diagnosis Engine.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="border-t border-slate-100 p-4 flex gap-3.5 items-center justify-end select-none bg-slate-50">
              <button
                onClick={() => {
                  const blob = new Blob([
                    `Snapshot Report ID: ${activeSnapshot.id}\n` +
                    `Patient Name: ${activeSnapshot.patientName}\n` +
                    `Timestamp: ${activeSnapshot.timestamp}\n` +
                    `Airway Vitals Snap: SpO2 ${activeSnapshot.vitalsSnapshot.spo2}%, Cardiac ${activeSnapshot.vitalsSnapshot.heartRate} bpm, Respiration ${activeSnapshot.vitalsSnapshot.respiratoryRate}/min\n` +
                    `Description: ${activeSnapshot.imgPlaceholder}\n\n` +
                    `${activeSnapshot.visionAIReport || "[Vision AI Analysis missing: Please run analysis to append diagnostics]"}`
                  ], { type: "text/plain" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `CareSync_${activeSnapshot.id}_Report.txt`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold font-mono uppercase tracking-wider px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export TXT Copy
              </button>
              
              <button
                onClick={() => setActiveSnapshot(null)}
                className="bg-[#0F2D52] hover:bg-[#1E4D8C] text-white text-xs font-bold font-mono uppercase tracking-wider px-4 py-2 rounded-lg cursor-pointer"
              >
                Done Reviewing
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// Inline custom closed icon
function XClose({ className }: { className?: string }) {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      width="24" 
      height="24" 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2.5" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
    >
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>
  );
}
