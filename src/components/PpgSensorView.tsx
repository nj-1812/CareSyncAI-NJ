import React, { useState, useEffect, useRef } from "react";
import { 
  Camera, 
  Fingerprint, 
  Heart, 
  Zap, 
  Activity, 
  Sparkles, 
  RefreshCw, 
  Play, 
  Square, 
  Circle, 
  Sliders, 
  Download, 
  TrendingUp, 
  UserPlus, 
  AlertCircle, 
  Check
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
  disease?: string;
  isNoiseDetected?: boolean;
}

interface PpgSensorViewProps {
  patients: Patient[];
  /** Patient pre-selected as the transmit target (e.g. when opened from a bedside card). */
  initialPatientId?: string | null;
  onUpdatePatientVitals?: (patientId: string, updatedVitals: Partial<Vitals>) => void;
}

export function PpgSensorView({ patients, initialPatientId, onUpdatePatientVitals }: PpgSensorViewProps) {
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isMeasuring, setIsMeasuring] = useState<boolean>(false);
  
  // Settings
  const [sensorSource, setSensorSource] = useState<"webcam" | "simulator">("simulator");
  const [targetHeartRate, setTargetHeartRate] = useState<number>(75);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    initialPatientId && patients.some(p => p.id === initialPatientId) ? initialPatientId : ""
  );
  const [noiseLevel, setNoiseLevel] = useState<number>(10); // Percent noise to inject in simulator
  const [arrhythmia, setArrhythmia] = useState<"none" | "pvc" | "brady" | "tachy">("none");

  // Signal Processing Variables
  const [bpm, setBpm] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    "Place your index finger gently over the webcam lens aperture as close as possible."
  );
  const [confidenceScore, setConfidenceScore] = useState<number>(0);

  // Web camera states
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const [cameraPermissionState, setCameraPermissionState] = useState<"unknown" | "granted" | "denied">("unknown");
  
  // Red channel brightness buffer values
  const [brightnessHistory, setBrightnessHistory] = useState<{ val: number; matchesPeak: boolean; time: number }[]>([]);
  const brightnessHistoryRef = useRef<{ val: number; matchesPeak: boolean; time: number }[]>([]);

  // Simulator wave animation helpers
  const simPhaseRef = useRef<number>(0);

  // Status updates matching state changes
  useEffect(() => {
    // Initial delay simulating IoMT boot sequence
    const bootTimer = setTimeout(() => {
      setIsInitializing(false);
      if (patients.length > 0) {
        setSelectedPatientId(patients[0].id);
      }
    }, 1200);
    return () => clearTimeout(bootTimer);
  }, [patients]);

  // Webcam request stream helper
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30 } },
        audio: false
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(err => console.warn("PPG camera video play fail", err));
        setCameraPermissionState("granted");
        setStatusMessage("Webcam online. Cover your lens entirely with your fingertip.");
      }
    } catch (err) {
      console.warn("PPG camera permission denied", err);
      setCameraPermissionState("denied");
      setSensorSource("simulator");
      setStatusMessage("Webcam capture failed or rejected. Switched to high-fidelity clinical simulation.");
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  };

  // Turn on/off sensor capture processes
  const handleToggleMeasurement = async () => {
    if (isMeasuring) {
      setIsMeasuring(false);
      stopCamera();
      setStatusMessage("Measurement paused. Click start to run scanning algorithm.");
    } else {
      setIsMeasuring(true);
      setBpm(0);
      setConfidenceScore(0);
      brightnessHistoryRef.current = [];
      setBrightnessHistory([]);
      setStatusMessage("Optimizing optical scanner sensor filter... Please remain perfectly still.");
      
      if (sensorSource === "webcam") {
        await startCamera();
      }
    }
  };

  // Change sensor source triggers
  useEffect(() => {
    if (isMeasuring) {
      stopCamera();
      setIsMeasuring(false);
    }
    if (sensorSource === "webcam") {
      setStatusMessage("Ready to initialize webcam optical sensor. Prepare flat lighting.");
    } else {
      setStatusMessage("Ready to run PPG simulation waves. Control heart rate with slider parameters.");
    }
  }, [sensorSource]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Frame processing and simulation render clock
  useEffect(() => {
    if (!isMeasuring) return;

    let lastTickTime = Date.now();
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    const analyzePulseSequence = () => {
      const now = Date.now();
      const elapsed = now - lastTickTime;
      lastTickTime = now;

      let frameBrightnessValue = 120; // baseline middle

      if (sensorSource === "webcam" && video && video.readyState === video.HAVE_CURRENT_DATA && canvas) {
        // Grab video frame and draw to sub-sampled canvas
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imgData.data;

          // Simple red perfusion channel scanner logic
          let totalRed = 0;
          let totalCount = 0;
          
          // Sample every 8th pixel for fast light reflection logic
          for (let i = 0; i < data.length; i += 32) {
            const red = data[i];     // Red intensity
            const green = data[i+1]; // Green
            const blue = data[i+2];  // Blue
            
            // PPG sensors map skin pigment blood flow. Subdermal capillary bed absorbs light, 
            // reflecting red back when the arterial systolic pressure spikes.
            // We can calculate high contrast red dominance metric:
            totalRed += red;
            totalCount++;
          }
          
          const avgRed = totalCount > 0 ? totalRed / totalCount : 128;
          frameBrightnessValue = avgRed;
        }
      } else {
        // SIMULATION MODE
        // We create a sophisticated PPG waveshape representing real photoplethysmogram
        // (systolic rise + dicrotic notch + diastolic decay!)
        
        let hrFreq = targetHeartRate;
        if (arrhythmia === "brady") hrFreq = 42;
        if (arrhythmia === "tachy") hrFreq = 145;

        // Peak and valley calculation corresponding to phase angle
        const bps = hrFreq / 60; // beats per second
        simPhaseRef.current += (elapsed / 1000) * bps * 2 * Math.PI;
        const phase = simPhaseRef.current % (2 * Math.PI);

        // Core wave components:
        // 1. Primary systolic wave (sin phase)
        let mainWave = Math.sin(phase); 
        
        // 2. Dicrotic notch wave (higher frequency secondary peak at about 1.5 phase delay)
        let dicroticNotch = 0.35 * Math.sin(phase * 2 - 1.2);
        
        // 3. Heart wave blending
        let rawWave = mainWave + dicroticNotch;
        
        // Premature Ventricular Contractions (PVC) simulator
        if (arrhythmia === "pvc") {
          // Every ~6 cycles we insert early small heartbeat followed by compensatory pause
          const timeSec = now / 1000;
          const pvcLoop = (timeSec % 8.0);
          if (pvcLoop > 5.0 && pvcLoop < 6.0) {
            // Early high frequency spasm wave
            rawWave = Math.sin(phase * 2.5) * 0.7;
          }
        }

        // Noise inclusion representing fingertip micro-slips
        const movementNoise = (Math.random() - 0.5) * (noiseLevel / 100) * 2;
        
        // Final pixel brightness proxy value
        frameBrightnessValue = 120 + rawWave * 24 + movementNoise * 18;
      }

      // Add frame brightness to buffer
      const newEntry = {
        val: frameBrightnessValue,
        matchesPeak: false,
        time: now
      };

      const currentBuffer = [...brightnessHistoryRef.current, newEntry];
      
      // Keep maximum 150 historical points (5 seconds baseline at 30fps)
      if (currentBuffer.length > 150) {
        currentBuffer.shift();
      }

      // Live Peak Detection processing
      const processedBuffer = runPeakDetection(currentBuffer);
      
      brightnessHistoryRef.current = processedBuffer;
      setBrightnessHistory([...processedBuffer]);

      animationFrameRef.current = requestAnimationFrame(analyzePulseSequence);
    };

    animationFrameRef.current = requestAnimationFrame(analyzePulseSequence);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isMeasuring, sensorSource, targetHeartRate, noiseLevel, arrhythmia]);

  // Peak detection logic
  const runPeakDetection = (buffer: { val: number; matchesPeak: boolean; time: number }[]) => {
    if (buffer.length < 10) return buffer;

    // Reset previous labels so we recompute peaks across the sliding window
    for (let i = 0; i < buffer.length; i++) {
      buffer[i].matchesPeak = false;
    }

    // Peak threshold algorithm based on moving window averages and bounds
    const peakIndices: number[] = [];
    const windowRadius = 4; // Check local radius

    for (let i = windowRadius; i < buffer.length - windowRadius; i++) {
      const currentVal = buffer[i].val;
      let isLocalMaxima = true;

      // Check local neighborhoods
      for (let j = i - windowRadius; j <= i + windowRadius; j++) {
        if (j !== i && buffer[j].val > currentVal) {
          isLocalMaxima = false;
          break;
        }
      }

      if (isLocalMaxima) {
        // Enforce cardiac timing rules: minimum 380ms delay between human heartbeats (155 bpm ceiling)
        if (peakIndices.length === 0 || 
            (buffer[i].time - buffer[peakIndices[peakIndices.length - 1]].time) > 380) {
          
          // Verify contrast threshold (reject ripples/noise by filtering based on sliding variance)
          const leftMin = Math.min(...buffer.slice(Math.max(0, i - 12), i).map(p => p.val));
          const contrast = currentVal - leftMin;
          
          if (contrast > 2.5) { // Vital contrast validation
            peakIndices.push(i);
            buffer[i].matchesPeak = true;
          }
        }
      }
    }

    // BPM translation
    if (peakIndices.length >= 2) {
      const firstPeakTime = buffer[peakIndices[0]].time;
      const lastPeakTime = buffer[peakIndices[peakIndices.length - 1]].time;
      const totalDurationMs = lastPeakTime - firstPeakTime;

      if (totalDurationMs > 0) {
        const peakCount = peakIndices.length;
        // Calculation: (Peaks - 1) / Minutes elapsed
        const computedBpm = ((peakCount - 1) / (totalDurationMs / 60000));
        
        if (computedBpm > 40 && computedBpm < 190) {
          // Moving average filter to stabilize telemetry noise
          setBpm(prev => {
            if (prev === 0) return Math.round(computedBpm);
            return Math.round(prev * 0.8 + computedBpm * 0.2);
          });

          // Match confidence rating based on peak rhythm consistency
          let intervalVariance = 0;
          if (peakIndices.length >= 3) {
            const intervals: number[] = [];
            for (let k = 1; k < peakIndices.length; k++) {
              intervals.push(buffer[peakIndices[k]].time - buffer[peakIndices[k-1]].time);
            }
            const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
            const deviationSum = intervals.reduce((sum, val) => sum + Math.abs(val - avgInterval), 0);
            intervalVariance = deviationSum / intervals.length;
          }

          const calculatedConfidence = Math.max(
            30,
            Math.min(99, Math.round(100 - intervalVariance * 0.4 - noiseLevel * 0.3))
          );
          setConfidenceScore(calculatedConfidence);

          // Give clinician smart suggestions
          if (sensorSource === "webcam" && noiseLevel > 15) {
            setStatusMessage("Reading finger waves. Hold firmer to lock out environmental light noise.");
          } else if (intervalVariance > 45) {
            setStatusMessage("Irregular vascular cycle detected (Rhythm variation). Standard PVC assessment advise.");
          } else {
            setStatusMessage("Rhythm locked. Optical spectrum is cleanly mapping capillaries.");
          }
        }
      }
    }

    return buffer;
  };

  // Sync computed vital to the medical patient dashboard
  const handleAssignToPatient = () => {
    if (!selectedPatientId || bpm === 0) return;
    
    if (onUpdatePatientVitals) {
      onUpdatePatientVitals(selectedPatientId, {
        heartRate: bpm
      });
      
      // Update local storage representation or system notifications
      setStatusMessage(`Successfully transmitted PPG Heart Sync [${bpm} bpm] to Clinical Bed ${selectedPatientId}!`);
    }
  };

  // Export sensor capture log
  const handleExportReading = () => {
    const timeStr = new Date().toLocaleTimeString();
    const headers = "FrameIndex,TimeOffsetMs,PhotoplethysmographIntensity,PeakMarker\n";
    const body = brightnessHistory.map((pt, index) => 
      `${index},${pt.time - (brightnessHistory[0]?.time || 0)},${pt.val.toFixed(2)},${pt.matchesPeak ? 1 : 0}`
    ).join("\n");

    const blob = new Blob([headers + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ppg-optical-telemetry-${bpm || "unlocked"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Generate a beautiful preview coordinate path for our SVG wave chart
  const renderWavePath = () => {
    if (brightnessHistory.length === 0) return "";
    
    // Scale graph coordinates
    const width = 640;
    const height = 150;
    const padding = 10;
    
    const maxVal = Math.max(...brightnessHistory.map(p => p.val), 150);
    const minVal = Math.min(...brightnessHistory.map(p => p.val), 80);
    const range = maxVal - minVal || 1;

    return brightnessHistory.map((pt, i) => {
      const x = (i / (brightnessHistory.length - 1)) * (width - padding * 2) + padding;
      // Invert Y as 0 is topmost
      const y = height - ((pt.val - minVal) / range) * (height - padding * 2) - padding;
      return `${i === 0 ? "M" : "L"} ${x} ${y}`;
    }).join(" ");
  };

  return (
    <div className="w-full flex flex-col xl:flex-row gap-6" id="ppg-io-sensor-workspace">
      
      {/* 1. LEFT CONTENT PANEL: THE PPG SCANNING DEVICE MODULE */}
      <div className="flex-1 bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl p-6 flex flex-col md:flex-row gap-6 relative select-none">
        
        {/* WEBCAM OFFSENSE CONTEXT */}
        <video ref={videoRef} playsInline muted className="hidden" />
        <canvas ref={canvasRef} width="80" height="60" className="hidden" />

        {/* GLOWING AMBIENT DECORATIVE RING & TARGET SENSOR PULSER */}
        <div className="flex flex-col items-center justify-center p-4 min-w-[260px]">
          
          <div className="relative mb-6">
            {/* Pulsing visual halo */}
            <div 
              className={`absolute inset-0 rounded-full blur-xl transition-all duration-300 ${
                isMeasuring 
                  ? "bg-red-500/20 scale-125" 
                  : "bg-neutral-800/20"
              }`} 
            />

            <button
              onClick={handleToggleMeasurement}
              className={`relative w-44 h-44 rounded-full border-4 flex flex-col items-center justify-center transition-all duration-300 shadow-inner group cursor-pointer ${
                isMeasuring 
                  ? "border-red-500 bg-red-950/20 animate-pulse text-red-500" 
                  : "border-neutral-700 bg-neutral-900 text-neutral-400 hover:border-neutral-500 hover:text-neutral-300"
              }`}
              id="ppg-interactive-fingerprint-pulser"
            >
              <div className="absolute top-8 text-[10px] uppercase font-mono tracking-widest font-bold">
                {isMeasuring ? "STREAM ACTIVE" : "PPG IDLE"}
              </div>

              {isMeasuring ? (
                <Heart 
                  className={`h-16 w-16 text-red-500 animate-bounce duration-500 ${
                    bpm > 100 ? "animate-ping" : ""
                  }`} 
                />
              ) : (
                <Fingerprint className="h-20 w-20 text-neutral-400 group-hover:scale-105 transition" />
              )}

              <div className="absolute bottom-8 text-[11px] uppercase font-mono tracking-widest font-extrabold text-center max-w-[120px] leading-tight">
                {isMeasuring ? "SCANNING VASCULAR" : "PRESS SCANNER"}
              </div>
            </button>
          </div>

          {/* Trigger State button */}
          <button
            onClick={handleToggleMeasurement}
            className={`w-full py-3.5 rounded-xl text-sm font-mono font-bold uppercase tracking-widest transition flex items-center justify-center gap-2 cursor-pointer ${
              isMeasuring 
                ? "bg-amber-400 hover:bg-amber-300 text-slate-900" 
                : "bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-700/20"
            }`}
          >
            {isMeasuring ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                <span>STOP SCANNER</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span>START PPG SCAN</span>
              </>
            )}
          </button>
        </div>

        {/* SENSOR ANALYTICAL NUMBERS & DIAGNOSTICS */}
        <div className="flex-1 flex flex-col justify-between gap-5 relative">
          
          <div className="flex flex-col gap-2.5">
            <span className="text-[10px] font-mono uppercase bg-neutral-900 text-[#4DA3FF] px-2.5 py-1 rounded border border-neutral-800 self-start font-bold tracking-wider">
              IoMT Plethysmograph Waveform Analyser
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-7xl font-sans font-bold tracking-tighter text-white">
                {isMeasuring && bpm > 0 ? bpm : "--"}
              </span>
              <span className="text-xs font-mono uppercase text-neutral-400 tracking-widest">
                bpm (BEATS PER MINUTE)
              </span>
            </div>

            {/* Confidence metric indicator */}
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-800">
                <div 
                  className={`h-full transition-all duration-300 ${
                    confidenceScore > 80 
                      ? "bg-emerald-500" 
                      : confidenceScore > 50 
                      ? "bg-yellow-500" 
                      : "bg-red-500"
                  }`}
                  style={{ width: `${isMeasuring ? confidenceScore : 0}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-neutral-400 shrink-0 font-bold">
                SIGNAL CONFIDENCE: {isMeasuring ? confidenceScore : 0}%
              </span>
            </div>
          </div>

          {/* REALTIME SENSOR LOG DRAWER CARD */}
          <div className="bg-neutral-900/80 border border-neutral-800 rounded-xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5 border-b border-neutral-800 pb-1.5">
              <Activity className="h-3.5 w-3.5 text-red-500" />
              <span className="text-[10px] uppercase font-mono text-neutral-300 font-bold tracking-wider">
                Digital Biosignal Status
              </span>
            </div>
            
            <p className="text-xs text-neutral-300 leading-relaxed font-sans italic">
              "{statusMessage}"
            </p>

            {/* Source select toggler */}
            <div className="grid grid-cols-2 gap-2 mt-2">
              <div className="flex flex-col gap-1">
                <span className="text-[8px] font-mono text-neutral-500 uppercase">Input Spectrograph Source</span>
                <select
                  value={sensorSource}
                  onChange={(e) => setSensorSource(e.target.value as "webcam" | "simulator")}
                  className="bg-neutral-950 border border-neutral-800 rounded px-2 py-1 text-[10px] font-mono text-neutral-300 focus:outline-none"
                >
                  <option value="simulator">Ward Bed Simulator</option>
                  <option value="webcam">Webcam Spectrograph</option>
                </select>
              </div>

              <div className="flex flex-col gap-1 text-right">
                <span className="text-[8px] font-mono text-neutral-500 uppercase">Transmit Target</span>
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="bg-neutral-950 border border-neutral-800 rounded px-2 py-1 text-[10px] font-mono text-neutral-300 focus:outline-none text-right"
                >
                  <option value="" disabled>Select patient...</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.id} - {p.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* TRANSMIT & RECORD ACTIONS */}
          <div className="flex flex-wrap gap-2.5 select-none pt-2">
            <button
              onClick={handleAssignToPatient}
              disabled={!selectedPatientId || bpm === 0}
              className="flex-1 min-w-[120px] bg-red-600 hover:bg-red-500 disabled:opacity-30 disabled:hover:bg-red-600 text-white border border-red-500 px-3 py-2 rounded-lg text-xs font-mono font-bold uppercase transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>TRANSMIT HEART RATE</span>
            </button>

            <button
              onClick={handleExportReading}
              disabled={brightnessHistory.length === 0}
              className="bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 disabled:opacity-30 text-neutral-300 px-3 py-2 rounded-lg text-xs font-mono font-bold uppercase transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>EXPORT RAW SIGNAL</span>
            </button>
          </div>

        </div>
      </div>

      {/* 2. RIGHT CONTENT PANEL: BIOSIGNAL SPECTROGRAM GRAPH & SYNERGIC SIM COCKPIT */}
      <div className="w-full xl:w-96 flex flex-col gap-6 select-none font-sans">
        
        {/* BIOSIGNAL SPECTROGRAPH OSCILLOSCOPE */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500 animate-pulse" />
              <h3 className="text-xs uppercase font-extrabold tracking-widest text-neutral-200 font-mono">
                Spectrograph Oscilloscope
              </h3>
            </div>
            <span className="text-[8px] font-mono text-emerald-500 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-900/40 font-bold tracking-wider">
              {isMeasuring ? "TELEMETRY SYNCHRONIZED" : "TELEMETRY STANDBY"}
            </span>
          </div>

          {/* LIVE WAVE CANVAS SVG */}
          <div className="relative bg-black rounded-xl border border-neutral-800/80 p-1.5 aspect-video flex items-center justify-center overflow-hidden">
            {brightnessHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-4 text-neutral-600 gap-1.5">
                <Sparkles className="h-7 w-7 text-neutral-800 animate-pulse" />
                <span className="text-[10px] font-mono uppercase tracking-wider">Oscilloscope Standby</span>
                <span className="text-[8px] text-neutral-600 max-w-[180px]">Run biosensor scanner to draw arterial pulse wave graph.</span>
              </div>
            ) : (
              <>
                {/* SVG Live Waves */}
                <svg className="w-full h-full relative z-5" viewBox="0 0 640 150">
                  {/* Grid Lines */}
                  <line x1="0" y1="37" x2="640" y2="37" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="3 3" />
                  <line x1="0" y1="75" x2="640" y2="75" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="3 3" />
                  <line x1="0" y1="112" x2="640" y2="112" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="3 3" />

                  {/* Laser PPG Arterial Waveform path */}
                  <path
                    d={renderWavePath()}
                    fill="none"
                    stroke="#EF4444"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Draw Systolic Peaks overlay points for visual understanding */}
                  {brightnessHistory.map((pt, i) => {
                    if (!pt.matchesPeak) return null;
                    const maxVal = Math.max(...brightnessHistory.map(p => p.val), 150);
                    const minVal = Math.min(...brightnessHistory.map(p => p.val), 80);
                    const range = maxVal - minVal || 1;

                    const x = (i / (brightnessHistory.length - 1)) * (640 - 20) + 10;
                    const y = 150 - ((pt.val - minVal) / range) * (150 - 20) - 10;

                    return (
                      <g key={i}>
                        <circle cx={x} cy={y} r="6" fill="#FBBF24" className="animate-ping opacity-60" />
                        <circle cx={x} cy={y} r="3" fill="#FBBF24" />
                        <text x={x} y={y - 10} textAnchor="middle" fill="#FBBF24" fontSize="8" fontFamily="monospace" fontWeight="bold">PEAK</text>
                      </g>
                    );
                  })}
                </svg>

                {/* Subdermal glow filter indicator (fuzz in bed) */}
                <div className="absolute inset-x-2 bottom-2 text-neutral-500 font-mono text-[8px] flex justify-between z-10">
                  <span>SWEEP RATE: 30hz</span>
                  <span>SPECTRAL MATRIX FILTER: ACTIVE</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* BIOSENSOR CONTROLS / SIMULATION COCKPIT */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
            <Sliders className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs uppercase font-extrabold tracking-widest text-neutral-200 font-mono">
              PPG Simulation Synthesizer
            </h3>
          </div>

          {/* Arrhythmia state buttons */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-mono text-neutral-400 uppercase">Simulate Heart Rhythms</span>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] uppercase font-mono">
              <button
                onClick={() => setArrhythmia("none")}
                className={`py-1.5 rounded transition ${
                  arrhythmia === "none"
                    ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                    : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800"
                }`}
              >
                Normal Sinus
              </button>
              <button
                onClick={() => setArrhythmia("pvc")}
                className={`py-1.5 rounded transition ${
                  arrhythmia === "pvc"
                    ? "bg-red-950 text-red-400 border border-red-800"
                    : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800"
                }`}
              >
                PVC Arrhythmia
              </button>
              <button
                onClick={() => setArrhythmia("brady")}
                className={`py-1.5 rounded transition ${
                  arrhythmia === "brady"
                    ? "bg-blue-950 text-blue-400 border border-blue-800"
                    : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800"
                }`}
              >
                Bradycardia
              </button>
              <button
                onClick={() => setArrhythmia("tachy")}
                className={`py-1.5 rounded transition ${
                  arrhythmia === "tachy"
                    ? "bg-amber-950 text-amber-400 border border-amber-800"
                    : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800"
                }`}
              >
                Tachycardia
              </button>
            </div>
          </div>

          {/* Heart rate simulator slider */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-baseline">
              <span className="text-[10px] font-mono text-neutral-400 uppercase">Target Heart Rate</span>
              <span className="font-mono text-xs font-bold text-cyan-400">{targetHeartRate} bpm</span>
            </div>
            <input
              type="range"
              min="50"
              max="130"
              value={targetHeartRate}
              onChange={(e) => setTargetHeartRate(Number(e.target.value))}
              disabled={arrhythmia !== "none" && arrhythmia !== "pvc"}
              className="w-full accent-cyan-500 bg-neutral-900 outline-none rounded-lg h-1"
            />
          </div>

          {/* Noise injector slider */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-baseline">
              <span className="text-[10px] font-mono text-neutral-400 uppercase">Movement Artifact Noise</span>
              <span className="font-mono text-xs font-bold text-red-400">{noiseLevel}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="50"
              value={noiseLevel}
              onChange={(e) => setNoiseLevel(Number(e.target.value))}
              className="w-full accent-red-500 bg-neutral-900 outline-none rounded-lg h-1"
            />
          </div>

        </div>

      </div>

    </div>
  );
}
