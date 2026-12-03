import type { CollabTransport } from "../lib/collab";
import React, { useEffect, useRef, useState, useCallback } from "react";
import { 
  Camera, 
  Video, 
  VideoOff, 
  Volume2, 
  VolumeX, 
  Maximize2, 
  Minimize2, 
  Eye, 
  EyeOff, 
  Download, 
  RefreshCw, 
  Sliders, 
  AlertTriangle, 
  Activity, 
  Shield, 
  Clock, 
  Plus, 
  Minus,
  CheckCircle,
  TrendingUp,
  Radio,
  User,
  Heart
} from "lucide-react";

import { CollaborativeCanvas } from "./CollaborativeCanvas";

interface Snapshot {
  id: string;
  url: string;
  timestamp: string;
  patientId: string;
  mode: string;
  size: string;
}

interface AlertLog {
  id: string;
  timestamp: string;
  message: string;
  severity: "low" | "medium" | "critical";
  acknowledged: boolean;
}

interface ICUSurveillanceCameraProps {
  ws?: CollabTransport | null;
  remoteDrawings?: Record<string, any[]>;
}

export default function ICUSurveillanceCamera({ ws, remoteDrawings }: ICUSurveillanceCameraProps = {}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const diffCanvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastFrameDataRef = useRef<Uint8ClampedArray | null>(null);

  // Connection and modes
  const [cameraOn, setCameraOn] = useState<boolean>(false);
  const [webcamAvailable, setWebcamAvailable] = useState<boolean>(true);
  const [permissionState, setPermissionState] = useState<string>("prompt"); // prompt, granted, denied
  const [mode, setMode] = useState<"normal" | "night" | "thermal">("normal");
  const [zoom, setZoom] = useState<number>(1.0);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [hideHUD, setHideHUD] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Overlays / Diagnostics
  const [fps, setFps] = useState<number>(30);
  const [ambientLight, setAmbientLight] = useState<string>("Normal");
  const [currentTime, setCurrentTime] = useState<string>("");
  const [currentDate, setCurrentDate] = useState<string>("");
  const [patientId, setPatientId] = useState<string>("PT-001");
  const patientNameMap: Record<string, string> = {
    "PT-001": "John Doe (ICU Bed 04)",
    "PT-002": "Sarah Jenkins (ICU Bed 07)",
    "PT-003": "Robert Lee (ICU Bed 12)",
  };

  // AI Surveillance Engine
  const [activityLevel, setActivityLevel] = useState<number>(2);
  const [activityHistory, setActivityHistory] = useState<number[]>(Array(40).fill(2));
  const [detectedMovement, setDetectedMovement] = useState<string>("Movement Stable");
  const [riskLevel, setRiskLevel] = useState<"LOW" | "MEDIUM" | "CRITICAL">("LOW");
  const [confidence, setConfidence] = useState<number>(94);

  // Snapshots & Alerts state
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [alerts, setAlerts] = useState<AlertLog[]>([
    {
      id: "1",
      timestamp: new Date(Date.now() - 300000).toLocaleTimeString(),
      message: "Autonomous Surveillance Engine Initialized",
      severity: "low",
      acknowledged: true
    }
  ]);

  // Audio stream ref to toggle mute on tracks
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Dynamic system time clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString());
      setCurrentDate(now.toLocaleDateString(undefined, {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Gracefully stop camera on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Request & Start Camera feed
  const startCamera = async () => {
    try {
      setPermissionState("requesting");
      
      // Try to get video & optionally audio (we control audio tracks directly)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          width: { ideal: 1280 }, 
          height: { ideal: 720 },
          frameRate: { ideal: 30 }
        },
        audio: true
      }).catch(async () => {
        // Fallback to video-only if micro is denied or unavailable
        return await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } }
        });
      });

      mediaStreamRef.current = stream;
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true; // prevent local feedback echo loops
        videoRef.current.play().catch(err => {
          if (err?.name === "AbortError") {
            console.warn("Video play aborted:", err);
          } else {
            console.warn("Video play failed:", err);
          }
        });
      }

      // Configure tracks
      stream.getAudioTracks().forEach(track => {
        track.enabled = !isMuted;
      });

      setCameraOn(true);
      setWebcamAvailable(true);
      setPermissionState("granted");
      addAlertLog("Secure Camera Connection Established", "low");
    } catch (err) {
      console.error("Camera access failed:", err);
      setCameraOn(false);
      setWebcamAvailable(false);
      setPermissionState("denied");
      addAlertLog("Security Permission Cleared: Missing Camera Support. Simulating Digital Telemetry Feed.", "medium");
    }
  };

  const stopCamera = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraOn(false);
    lastFrameDataRef.current = null;
    addAlertLog("Surveillance Camera Terminated by Clinician", "low");
  };

  // Handle Mute
  const toggleMute = () => {
    const newMuteState = !isMuted;
    setIsMuted(newMuteState);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = !newMuteState;
      });
    }
    addAlertLog(newMuteState ? "Microphone Channels Muted" : "Microphone Monitoring Unmuted", "low");
  };

  // Append new alert logs
  const addAlertLog = (message: string, severity: "low" | "medium" | "critical") => {
    const newAlert: AlertLog = {
      id: Date.now().toString(),
      timestamp: new Date().toLocaleTimeString(),
      message,
      severity,
      acknowledged: false
    };
    setAlerts(prev => [newAlert, ...prev].slice(0, 50));
  };

  // Perform AI Frame analysis and rendering loop
  useEffect(() => {
    if (!cameraOn && !webcamAvailable) {
      // Simulate activity noise and graphs when camera is off
      const interval = setInterval(() => {
        const simActivity = Math.max(1, Math.min(100, Math.floor(activityLevel + (Math.random() * 12 - 6))));
        setActivityLevel(simActivity);
        
        let simStatus = "Movement Stable";
        let simRisk: "LOW" | "MEDIUM" | "CRITICAL" = "LOW";
        let simConf = 96;

        if (simActivity > 35) {
          simStatus = "Abnormal Activity / Restlessness";
          simRisk = "MEDIUM";
          simConf = 89;
        } else if (simActivity > 15) {
          simStatus = "Normal Movement / Bed Shift";
          simRisk = "LOW";
          simConf = 92;
        }

        setDetectedMovement(simStatus);
        setRiskLevel(simRisk);
        setConfidence(simConf);

        // Update activity history line
        setActivityHistory(prev => {
          const next = [...prev.slice(1), simActivity];
          return next;
        });
      }, 300);

      return () => clearInterval(interval);
    }
  }, [cameraOn, webcamAvailable, activityLevel]);

  // Main canvas processor loop
  useEffect(() => {
    let lastTime = performance.now();
    let frameCount = 0;

    const renderLoop = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const diffCanvas = diffCanvasRef.current;

      if (!canvas) {
        animationFrameRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        animationFrameRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      const cw = canvas.width;
      const ch = canvas.height;

      // Handle raw canvas frame updates or simulation pattern
      if (cameraOn && video && video.readyState >= 2) {
        // Clear screen and apply default zoom transformations
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, cw, ch);

        ctx.save();
        if (zoom > 1.0) {
          ctx.translate(cw / 2, ch / 2);
          ctx.scale(zoom, zoom);
          ctx.translate(-cw / 2, -ch / 2);
        }

        // Draw video frame onto visible canvas
        ctx.drawImage(video, 0, 0, cw, ch);
        ctx.restore();

        // 1. Calculate FPS
        const now = performance.now();
        frameCount++;
        if (now - lastTime >= 1000) {
          setFps(Math.round((frameCount * 1000) / (now - lastTime)));
          frameCount = 0;
          lastTime = now;
        }

        // 2. Perform motion detection diff operations
        if (diffCanvas) {
          const diffCtx = diffCanvas.getContext("2d", { willReadFrequently: true });
          if (diffCtx) {
            // Draw on tiny 32x24 tracking surface to analyze major shifts
            diffCtx.drawImage(video, 0, 0, 32, 24);
            const currentFrame = diffCtx.getImageData(0, 0, 32, 24);
            const currentPixels = currentFrame.data;

            if (lastFrameDataRef.current) {
              const prevPixels = lastFrameDataRef.current;
              let diffSum = 0;

              for (let i = 0; i < currentPixels.length; i += 4) {
                // Read red, green, blue elements
                const rDiff = Math.abs(currentPixels[i] - prevPixels[i]);
                const gDiff = Math.abs(currentPixels[i + 1] - prevPixels[i + 1]);
                const bDiff = Math.abs(currentPixels[i + 2] - prevPixels[i + 2]);
                diffSum += (rDiff + gDiff + bDiff) / 3;
              }

              const averageDiff = diffSum / (currentPixels.length / 4);
              
              // Scale diff dynamic range (0 - 50 range to 0 - 100 percentage)
              let computedPercent = Math.min(100, Math.round(averageDiff * 3.8));
              if (computedPercent < 1) computedPercent = 1;

              // Apply low pass filter to prevent jitter
              setActivityLevel(prev => {
                const smoothed = Math.round(prev * 0.6 + computedPercent * 0.4);
                
                // Track historical activity
                setActivityHistory(hist => [...hist.slice(1), smoothed]);

                return smoothed;
              });
            }

            // Store current tiny frame as reference
            lastFrameDataRef.current = currentPixels;
          }
        }

        // 3. Ambient lighting calculation (Get middle pixel luminance)
        try {
          const centerData = ctx.getImageData(cw / 2 - 10, ch / 2 - 10, 20, 20).data;
          let totalLuminance = 0;
          for (let i = 0; i < centerData.length; i += 4) {
            totalLuminance += (0.299 * centerData[i] + 0.587 * centerData[i + 1] + 0.114 * centerData[i + 2]);
          }
          const avgLuminance = totalLuminance / (centerData.length / 4);
          if (avgLuminance < 45) {
            setAmbientLight("Dim (Low Lux)");
          } else if (avgLuminance > 185) {
            setAmbientLight("Bright (Overlit)");
          } else {
            setAmbientLight("Optimal Normal");
          }
        } catch (e) {
          // Cross-origin fallback
          setAmbientLight("Calculated Normal");
        }

        // 4. Transform rendering style based on filters directly inside canvas memory buffer
        const viewFrame = ctx.getImageData(0, 0, cw, ch);
        const viewPixels = viewFrame.data;

        if (mode === "night") {
          // Green phosphor night vision rendering
          for (let i = 0; i < viewPixels.length; i += 4) {
            const r = viewPixels[i];
            const g = viewPixels[i + 1];
            const b = viewPixels[i + 2];
            
            // Greyscale average density
            const gray = (r * 0.299 + g * 0.587 + b * 0.114);
            
            // Boost pixels to represent night visibility amplification
            const boostedGray = Math.min(255, gray * 1.35);

            viewPixels[i] = boostedGray * 0.15;      // Minimal red channel
            viewPixels[i + 1] = boostedGray * 0.95;  // Strong green phosphor
            viewPixels[i + 2] = boostedGray * 0.25;  // Slight cyan tint
          }
          ctx.putImageData(viewFrame, 0, 0);

        } else if (mode === "thermal") {
          // Thermocamera simulation using a luxurious rainbow scale
          for (let i = 0; i < viewPixels.length; i += 4) {
            const r = viewPixels[i];
            const g = viewPixels[i + 1];
            const b = viewPixels[i + 2];

            const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b);

            // Interpolate colors: Blue (cold) -> Cyan -> Green -> Yellow -> Orange -> Red -> White (hot)
            let tr = 0, tg = 0, tb = 0;

            if (gray < 45) {
              // Deep Blue to Cyan
              const ratio = gray / 45;
              tr = 0;
              tg = Math.round(ratio * 150);
              tb = Math.round(45 + ratio * 210);
            } else if (gray < 110) {
              // Cyan to vibrant Green
              const ratio = (gray - 45) / 65;
              tr = 0;
              tg = Math.round(150 + ratio * 105);
              tb = Math.round(255 - ratio * 255);
            } else if (gray < 170) {
              // Green to Yellow/Orange
              const ratio = (gray - 110) / 60;
              tr = Math.round(ratio * 240);
              tg = 255;
              tb = 0;
            } else if (gray < 225) {
              // Yellow/Orange to pure Red
              const ratio = (gray - 170) / 55;
              tr = 255;
              tg = Math.round(255 - ratio * 255);
              tb = 0;
            } else {
              // Red to white-hot peak
              const ratio = (gray - 225) / 30;
              tr = 255;
              tg = Math.round(ratio * 255);
              tb = Math.round(ratio * 255);
            }

            viewPixels[i] = tr;
            viewPixels[i + 1] = tg;
            viewPixels[i + 2] = tb;
          }
          ctx.putImageData(viewFrame, 0, 0);
        }

      } else {
        // DRAW STATIC / PRE-RECORDED COLOR BARS + NOISE WHEN DEVICE WEBCAM IS TURNED OFF
        ctx.fillStyle = "#0c1524";
        ctx.fillRect(0, 0, cw, ch);

        // draw high-tech cyber grids
        ctx.strokeStyle = "rgba(6, 182, 212, 0.08)";
        ctx.lineWidth = 1;
        for (let x = 0; x < cw; x += 40) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, ch);
          ctx.stroke();
        }
        for (let y = 0; y < ch; y += 40) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(cw, y);
          ctx.stroke();
        }

        // Color bars style representation of missing terminal signal
        const barWidth = cw / 7;
        const colors = [
          "rgba(255,255,255,0.06)", // white
          "rgba(234,179,8,0.06)",   // yellow
          "rgba(6,182,212,0.06)",   // cyan
          "rgba(34,197,94,0.06)",   // green
          "rgba(168,85,247,0.06)",  // magenta
          "rgba(239,68,68,0.06)",   // red
          "rgba(59,130,246,0.06)",  // blue
        ];
        colors.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.fillRect(i * barWidth, 0, barWidth, ch * 0.72);
        });

        // Simulating patient heartbeat waves on screen
        ctx.strokeStyle = "rgba(6, 182, 212, 0.35)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const drawTime = Date.now() / 150;
        for (let x = 0; x < cw; x++) {
          const modX = (x + drawTime * 8) % cw;
          // compute synthetic ECG beat wave
          let ekgWave = 0;
          const cycle = modX % 180;
          if (cycle > 50 && cycle < 60) {
            ekgWave = Math.sin((cycle - 50) * Math.PI / 10) * 45;
          } else if (cycle >= 60 && cycle < 66) {
            ekgWave = -Math.sin((cycle - 60) * Math.PI / 6) * 15;
          } else if (cycle >= 66 && cycle < 78) {
            ekgWave = Math.sin((cycle - 66) * Math.PI / 12) * 98; // main spike
          } else if (cycle >= 78 && cycle < 84) {
            ekgWave = -Math.sin((cycle - 78) * Math.PI / 6) * 32; // inverse
          } else if (cycle >= 110 && cycle < 135) {
            ekgWave = Math.sin((cycle - 110) * Math.PI / 25) * 16; // T wave
          }
          const y = (ch / 2) + 60 + ekgWave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // High gloss target simulation box
        ctx.strokeStyle = "rgba(239, 68, 68, 0.25)";
        ctx.setLineDash([5, 10]);
        ctx.strokeRect(cw / 2 - 120, ch / 2 - 80, 240, 160);
        ctx.setLineDash([]);

        // Animated noise overlays static bars
        const noiseData = ctx.createImageData(cw, ch);
        const noisePixels = noiseData.data;
        for (let i = 0; i < noisePixels.length; i += 4) {
          const rand = Math.random() * 22;
          noisePixels[i] = rand;
          noisePixels[i+1] = rand;
          noisePixels[i+2] = rand;
          noisePixels[i+3] = 23; // very translucent
        }
        ctx.putImageData(noiseData, 0, 0);

        // Terminal text diagnostics
        ctx.fillStyle = "rgba(224, 242, 254, 0.85)";
        ctx.font = "bold 13px JetBrains Mono, monospace";
        ctx.textAlign = "center";
        ctx.shadowColor = "rgba(6, 182, 212, 0.5)";
        ctx.shadowBlur = 4;
        ctx.fillText("WEBCAM LINK STANDBY / SIMULATING HUD DATA", cw / 2, ch / 2 - 20);
        ctx.font = "10px JetBrains Mono, monospace";
        ctx.fillStyle = "rgba(6, 182, 212, 0.8)";
        ctx.fillText("PRESS 'START CAMERA' BELOW TO CONNECT LIVE ICU SENSING", cw / 2, ch / 2 + 5);
        ctx.shadowBlur = 0;
      }

      animationFrameRef.current = requestAnimationFrame(renderLoop);
    };

    renderLoop();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [cameraOn, mode, zoom, webcamAvailable]);

  // Handle classification of activities & warnings
  useEffect(() => {
    let alertMsg = "";
    let alertSev: "low" | "medium" | "critical" = "low";
    let textState = "Movement Stable";
    let calculatedRisk: "LOW" | "MEDIUM" | "CRITICAL" = "LOW";
    let confScore = 94;

    if (activityLevel > 40) {
      alertMsg = "CRITICAL ALERT: Patient Bed Exit / Possible Fall Detected!";
      alertSev = "critical";
      textState = "POSSIBLE FALL ATTEMPT";
      calculatedRisk = "CRITICAL";
      confScore = 97;
    } else if (activityLevel > 22) {
      alertMsg = "Warning: Patient Hyperactivity Detected";
      alertSev = "medium";
      textState = "HIGH ACTIVITY DETECTED";
      calculatedRisk = "MEDIUM";
      confScore = 90;
    } else if (activityLevel > 8) {
      textState = "Normal Movement / Bed Shift";
      calculatedRisk = "LOW";
      confScore = 93;
    }

    setDetectedMovement(textState);
    setRiskLevel(calculatedRisk);
    setConfidence(confScore);

    // Filter repeated triggers by matching frequency
    if (alertMsg) {
      const lastAlert = alerts[0];
      if (!lastAlert || lastAlert.message !== alertMsg || (Date.now() - Number(lastAlert.id)) > 15000) {
        addAlertLog(alertMsg, alertSev);
      }
    }
  }, [activityLevel]);

  // Snapshot Capture & File Save
  const captureSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Convert pixels to snapshot URL
    const url = canvas.toDataURL("image/png");
    
    // Create download link for saving locally
    const link = document.createElement("a");
    link.download = `ICU_CAM_SNAPSHOT_${patientId}_${Date.now()}.png`;
    link.href = url;
    link.click();

    // Create record logs
    const newSnapshot: Snapshot = {
      id: Date.now().toString(),
      url,
      timestamp: new Date().toLocaleTimeString(),
      patientId,
      mode: mode.toUpperCase(),
      size: `${Math.round((url.length * 3) / 4 / 1024)} KB`
    };

    setSnapshots(prev => [newSnapshot, ...prev]);
    addAlertLog(`Recorded Patient Frame Snapshot (${newSnapshot.size})`, "low");
  }, [patientId, mode, snapshots]);

  // Support Voice Command events (zoom, snapshot)
  useEffect(() => {
    const handleZoomEvent = () => {
      setZoom(prev => {
        const next = prev + 0.5;
        return next > 4.0 ? 1.0 : next;
      });
    };

    const handleSnapshotEvent = () => {
      captureSnapshot();
    };

    window.addEventListener("caresync-zoom", handleZoomEvent);
    window.addEventListener("caresync-snapshot", handleSnapshotEvent);

    return () => {
      window.removeEventListener("caresync-zoom", handleZoomEvent);
      window.removeEventListener("caresync-snapshot", handleSnapshotEvent);
    };
  }, [captureSnapshot]);

  // Fullscreen Container toggles
  const toggleFullscreen = () => {
    const wrapper = document.getElementById("surveillance-system-wrapper");
    if (!wrapper) return;

    if (!document.fullscreenElement) {
      wrapper.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch(err => {
        console.error("Fullscreen failed:", err);
      });
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  // Monitor browser fullscreen toggles directly (e.g. escape key)
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  return (
    <div 
      id="surveillance-system-wrapper" 
      className={`relative w-full overflow-hidden flex flex-col font-sans transition-all duration-300 ${
        isFullscreen ? "h-screen bg-slate-950 p-6" : "min-h-[750px] bg-slate-900/40 rounded-3xl border border-slate-800/80 p-5"
      }`}
    >
      
      {/* Title telemetry display section */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-400">
            <Radio className="h-4 w-4 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono tracking-widest text-[#4DA3FF] uppercase font-bold">Autonomous Sensor Core</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping"></span>
            </div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              ICU Computer Vision Neural Frame Processor
            </h3>
          </div>
        </div>

        {/* Info Grid right header */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {/* Patient switcher */}
          <div className="flex items-center bg-slate-950 px-2 py-1 rounded border border-slate-800 select-none">
            <User className="h-3.5 w-3.5 text-cyan-400 mr-1.5" />
            <span className="text-slate-400 shrink-0 text-[10px] mr-1">MONITORING:</span>
            <select 
              value={patientId} 
              onChange={(e) => {
                setPatientId(e.target.value);
                addAlertLog(`Surveillance Target Changed to Patient ${e.target.value}`, "low");
              }}
              className="bg-transparent text-[#ffffff] font-bold text-[10px] outline-none border-none cursor-pointer p-0"
            >
              <option value="PT-001" className="bg-slate-950 text-white">PT-001 (Bed 04)</option>
              <option value="PT-002" className="bg-slate-950 text-white">PT-002 (Bed 07)</option>
              <option value="PT-003" className="bg-slate-950 text-white">PT-003 (Bed 12)</option>
            </select>
          </div>

          <div className="bg-slate-950 px-2.5 py-1 rounded border border-slate-800 text-cyan-400 text-[10px] flex items-center gap-1.5 font-bold">
            <Clock className="h-3 w-3" />
            <span>UTC {currentTime || "00:00:00"}</span>
          </div>
        </div>
      </div>

      {/* Grid: main viewport left, diagnostics panel right */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 flex-1 items-stretch min-h-[500px]">
        
        {/* Main Viewport panel (occupying 3 cols) */}
        <div className="lg:col-span-3 flex flex-col items-stretch justify-between bg-black rounded-2xl border border-slate-800/80 overflow-hidden relative group">
          
          <CollaborativeCanvas
            keyId={`${patientId}_surveillance`}
            ws={ws || null}
            remoteStrokes={remoteDrawings ? remoteDrawings[`${patientId}_surveillance`] || [] : []}
          />
          
          {/* Hidden Canvas elements */}
          <canvas 
            ref={canvasRef} 
            width={720} 
            height={480} 
            className="w-full h-full object-cover bg-black"
          />
          
          {/* Offscreen movement buffer canvas */}
          <canvas 
            ref={diffCanvasRef} 
            width={32} 
            height={24} 
            className="hidden" 
          />

          {/* Raw Video tag containing standard browser webcam streaming */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="hidden"
          />

          {/* Surveillance HUD Overlay lines */}
          {!hideHUD && (
            <div className="absolute inset-0 p-5 pointer-events-none flex flex-col justify-between select-none z-10 font-mono text-xs">
              
              {/* Top Row telemetry items */}
              <div className="flex justify-between items-start text-[10px]">
                <div className="flex flex-col gap-1 text-left">
                  <div className="flex items-center gap-1.5 bg-rose-950/40 border border-rose-500/30 px-2 py-0.5 rounded text-rose-400 font-bold">
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse inline-block" />
                    <span>🔴 LIVE TELEMETRY</span>
                  </div>
                  <div className="text-slate-400 mt-1 uppercase text-[9px] font-bold">
                    ID: {patientId} • {patientNameMap[patientId]}
                  </div>
                  <div className="text-slate-500 text-[8px]">
                    FPS: <span className="text-cyan-400">{fps}</span> • LIGHTING: <span className="text-[#4DA3FF] font-bold">{ambientLight}</span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 text-right">
                  <div className="bg-slate-950/70 backdrop-blur-sm border border-slate-800 px-2.5 py-1 rounded text-cyan-300 font-bold tracking-wider text-[9px]">
                    SURVEILLANCE MODE: {mode.toUpperCase()}
                  </div>
                  <div className="text-[9px] text-slate-400 font-semibold mt-1">
                    ZOOM SCALE: {zoom.toFixed(1)}x
                  </div>
                  <p className="text-[8px] text-slate-500 uppercase font-semibold">
                    ICU WARD MONITORING GATEWAY (SOUTH-9)
                  </p>
                </div>
              </div>

              {/* Grid center corners indicator boxes */}
              <div className="absolute inset-24 border border-cyan-500/5 pointer-events-none flex items-center justify-center">
                {/* Visual reticle */}
                <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-cyan-400/30" />
                <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-cyan-400/30" />
                <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-cyan-400/30" />
                <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-cyan-400/30" />
                <div className="h-10 w-10 border border-dashed border-cyan-400/10 rounded-full animate-pulse" />
              </div>

              {/* Bottom Row telemetry readout info */}
              <div className="flex justify-between items-end text-[10px] pt-12">
                <div className="flex flex-col gap-1 text-left bg-slate-950/70 p-2.5 rounded border border-slate-800/80 backdrop-blur-sm">
                  <div className="flex items-center gap-1.5 text-[9px] font-bold">
                    <Activity className="h-3 w-3 text-[#4DA3FF]" />
                    <span className="text-slate-400">AI MOTION DIAGNOSIS:</span>
                  </div>
                  <div className={`text-xs font-bold ${
                    riskLevel === "CRITICAL" ? "text-rose-400 animate-pulse text-pulse-critical" : 
                    riskLevel === "MEDIUM" ? "text-amber-400" : "text-emerald-400"
                  }`}>
                    {detectedMovement}
                  </div>
                  <div className="flex items-center gap-2 text-[8px] text-slate-500 font-semibold uppercase mt-0.5">
                    <span>RISK STATUS: {riskLevel}</span>
                    <span>•</span>
                    <span>CONFIDENCE: {confidence}%</span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 text-right">
                  <div className="bg-slate-950/80 px-2 py-1 rounded text-emerald-400 tracking-widest font-bold text-[9px] border border-emerald-500/20">
                    VITALS SYNCHRONIZED
                  </div>
                  <div className="text-[9px] text-white/50 text-right">
                    {currentDate}
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* Horizontal high-tech scanlines overlaying all video */}
          <div className="absolute inset-0 pointer-events-none opacity-[0.22] z-20">
            <div
              className="w-full h-full"
              style={{
                background:
                  "repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(16, 185, 129, 0.08) 3px)",
              }}
            />
          </div>

          {/* Vignette border framing style */}
          <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_80px_rgba(0,0,0,0.85)] z-20" />

          {/* No Signal Indicator box display when permission is pending */}
          {permissionState === "requesting" && (
            <div className="absolute inset-0 bg-slate-950/90 z-40 flex flex-col items-center justify-center p-6 text-center select-none">
              <RefreshCw className="h-10 w-10 text-cyan-400 animate-spin mb-4" />
              <h4 className="font-mono text-cyan-400 text-xs tracking-widest uppercase font-bold mb-1">CONNECTING HARDWARE...</h4>
              <p className="text-xs text-slate-400 font-medium max-w-sm">Please approve the system camera permission request from your browser to capture patient metrics.</p>
            </div>
          )}

        </div>

        {/* Neural AI Surveillance diagnostics right workspace panel */}
        <div className="bg-slate-950/80 border border-slate-900 rounded-2xl p-4 flex flex-col justify-between gap-4 font-mono select-none">
          
          {/* Header */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-900 pb-2">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest flex items-center gap-1">
                <Sliders className="h-3 w-3 text-cyan-400" /> Sensor Analytics
              </span>
              <span className="bg-cyan-900/30 text-cyan-400 text-[8px] px-1.5 py-0.5 rounded border border-cyan-800/30 font-bold">
                ENGINE V3.1
              </span>
            </div>

            {/* Simulated interactive vital dials */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between items-center text-[9px] text-slate-500 font-semibold mb-1">
                  <span>PATIENT ACTIVITY POWER</span>
                  <span className={`${
                    activityLevel > 40 ? "text-rose-400 font-bold text-pulse-critical" : 
                    activityLevel > 20 ? "text-amber-400 font-bold" : "text-emerald-400"
                  }`}>{activityLevel}%</span>
                </div>
                
                {/* Graphic progress bar */}
                <div className="h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800/80 p-[1px]">
                  <div 
                    className={`h-full rounded-full transition-all duration-300 ${
                      activityLevel > 40 ? "bg-rose-500 shadow-[0_0_8px_rgba(239,68,68,1)]" : 
                      activityLevel > 20 ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${activityLevel}%` }}
                  />
                </div>
              </div>

              {/* Dynamic ICU Signal activity historical index */}
              <div>
                <span className="text-[9px] text-slate-500 block mb-1 font-semibold uppercase">Real-Time Movement Chronograph</span>
                <div className="h-14 bg-slate-900/60 rounded border border-slate-900 flex items-end p-1 overflow-hidden relative">
                  <svg className="w-full h-full" viewBox="0 0 160 50" preserveAspectRatio="none">
                    <polyline
                      fill="none"
                      stroke={activityLevel > 40 ? "#f43f5e" : activityLevel > 22 ? "#f59e0b" : "#10b981"}
                      strokeWidth="1.5"
                      points={activityHistory.map((val, idx) => `${(idx / (activityHistory.length - 1)) * 160},${50 - (val / 100) * 44 - 3}`).join(" ")}
                    />
                  </svg>
                  <div className="absolute top-1 right-1.5 text-[8px] font-bold font-mono text-cyan-400/40">
                    40S HISTORY FEED
                  </div>
                </div>
              </div>
            </div>

            {/* Diagnostic system log ticker */}
            <div className="space-y-1.5">
              <span className="text-[9px] text-slate-500 block font-semibold uppercase">Event Frame Notifications</span>
              <div className="h-[210px] overflow-y-auto pr-1 space-y-2 border border-slate-900 bg-slate-900/20 p-2 rounded max-h-[210px] scrollbar-thin scrollbar-thumb-slate-800">
                {alerts.length === 0 ? (
                  <div className="text-[9px] text-slate-500 text-center py-6">No clinical anomaly flagged.</div>
                ) : (
                  alerts.map((alert) => (
                    <div 
                      key={alert.id} 
                      className={`text-[9.5px] p-1.5 rounded border leading-normal ${
                        alert.severity === "critical" 
                          ? "bg-rose-950/20 border-rose-900/40 text-rose-300" 
                          : alert.severity === "medium"
                          ? "bg-amber-950/10 border-amber-900/30 text-amber-300"
                          : "bg-slate-900/50 border-slate-800/40 text-slate-400"
                      }`}
                    >
                      <div className="flex justify-between items-center text-[8px] text-slate-500 font-bold mb-0.5">
                        <span>{alert.timestamp}</span>
                        <span className={`px-1 rounded uppercase ${
                          alert.severity === "critical" ? "bg-rose-500/20 text-rose-400" :
                          alert.severity === "medium" ? "bg-amber-500/20 text-[#f59e0b]" : "bg-slate-800 text-slate-400"
                        }`}>{alert.severity}</span>
                      </div>
                      <p className="font-sans font-medium">{alert.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>

          {/* Quick Snapshot gallery display */}
          <div className="pt-2 border-t border-slate-900 shrink-0">
            <span className="text-[9px] text-slate-500 block font-semibold uppercase mb-1.5">Captured Frame Reel ({snapshots.length})</span>
            {snapshots.length === 0 ? (
              <div className="text-[9px] text-slate-600 text-center py-2 border border-dashed border-slate-900 rounded select-none">
                No snapshots saved yet.
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1.5 max-h-[50px] overflow-x-auto">
                {snapshots.slice(0, 4).map((snap) => (
                  <div 
                    key={snap.id} 
                    className="relative rounded-lg overflow-hidden border border-slate-800 bg-black aspect-video group cursor-pointer"
                    title={`Captured ${snap.timestamp} for Patient ${snap.patientId}`}
                    onClick={() => {
                      const w = window.open();
                      if (w) w.document.write(`<img src="${snap.url}" style="width:100%"/>`);
                    }}
                  >
                    <img src={snap.url} alt="Snap" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all duration-150">
                      <Download className="h-3 w-3 text-white" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>

      {/* Terminal interaction Control area */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 bg-slate-950/50 p-3 rounded-2xl border border-slate-800/80 font-mono text-xs select-none">
        
        {/* Hardware core controls */}
        <div className="flex flex-wrap items-center gap-2">
          {!cameraOn ? (
            <button
              onClick={startCamera}
              className="px-4 py-2 bg-[#0F2D52] hover:bg-[#163f73] border border-[#23589b]/40 text-cyan-300 font-bold rounded-xl flex items-center gap-2.5 transition active:scale-[0.98] cursor-pointer"
            >
              <Video className="h-4 w-4 text-emerald-400 animate-pulse" />
              <span>START LIVE CAMERA</span>
            </button>
          ) : (
            <button
              onClick={stopCamera}
              className="px-4 py-2 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-800/40 text-rose-300 font-bold rounded-xl flex items-center gap-2.5 transition active:scale-[0.98] cursor-pointer"
            >
              <VideoOff className="h-4 w-4" />
              <span>TERMINATE SIGNAL</span>
            </button>
          )}

          {/* Audio stream track mute toggler */}
          <button
            onClick={toggleMute}
            className={`px-3 py-2 border rounded-xl flex items-center gap-2 transition cursor-pointer select-none font-bold ${
              isMuted 
                ? "bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-400" 
                : "bg-emerald-950/30 border-emerald-500/20 text-emerald-400"
            }`}
            title="Audio stream captures bedside sound diagnostic indicators"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 animate-bounce" />}
            <span className="hidden sm:inline">{isMuted ? "MIC FEED UNSET" : "MIC STANDBY LIVE"}</span>
          </button>
        </div>

        {/* Visual filter options selection tabs */}
        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-900">
          <button
            onClick={() => setMode("normal")}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
              mode === "normal"
                ? "bg-slate-800 text-white border border-slate-700/50"
                : "text-slate-500 hover:text-slate-300"
            }`}
          >
            NORMAL COL
          </button>
          <button
            onClick={() => setMode("night")}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer ${
              mode === "night"
                ? "bg-emerald-950/40 text-emerald-400 border border-emerald-500/35"
                : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 inline-block animate-pulse" />
            IR NIGHT-V
          </button>
          <button
            onClick={() => setMode("thermal")}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition flex items-center gap-1 cursor-pointer ${
              mode === "thermal"
                ? "bg-amber-950/30 text-amber-500 border border-amber-500/35"
                : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 inline-block" />
            THERMOGR
          </button>
        </div>

        {/* Digital zoom and snap actions */}
        <div className="flex items-center gap-2">
          {/* Zoom controls */}
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl overflow-hidden p-0.5">
            <button 
              onClick={() => setZoom(z => Math.max(1.0, z - 0.5))}
              disabled={zoom <= 1.0}
              className="p-1 px-2 text-slate-400 hover:text-white disabled:opacity-40 select-none cursor-pointer"
              title="Zoom Out"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="px-1 text-[10px] text-cyan-400 font-bold select-none">{zoom.toFixed(1)}x</span>
            <button 
              onClick={() => setZoom(z => Math.min(4.0, z + 0.5))}
              disabled={zoom >= 4.0}
              className="p-1 px-2 text-slate-400 hover:text-white disabled:opacity-40 select-none cursor-pointer"
              title="Zoom In"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            onClick={captureSnapshot}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-white rounded-xl flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer hover:shadow-md"
            title="Saves a clinical reference image to your station"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden md:inline">SAVE SNAP</span>
          </button>

          <button
            onClick={() => setHideHUD(!hideHUD)}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-white rounded-xl transition cursor-pointer"
            title={hideHUD ? "Show Diagnostic HUD" : "Hide Diagnostic HUD"}
          >
            {hideHUD ? <Eye className="h-4 w-4 text-cyan-400" /> : <EyeOff className="h-4 w-4" />}
          </button>

          <button
            onClick={toggleFullscreen}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-white rounded-xl transition cursor-pointer"
            title="Expand Fullscreen View"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4 text-cyan-400" />}
          </button>
        </div>

      </div>

    </div>
  );
}
