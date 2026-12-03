import type { CollabTransport } from "../lib/collab";
import React, { useRef, useState, useEffect } from "react";
import { Trash2, Edit2, ShieldAlert } from "lucide-react";

export interface Point {
  x: number; // 0 to 100 representing percentage coordinates
  y: number; // 0 to 100 representing percentage coordinates
}

export interface Stroke {
  id: string;
  points: Point[];
  color: string;
  width: number;
}

interface CollaborativeCanvasProps {
  keyId: string; // e.g. "PT-001_bedside"
  ws: CollabTransport | null;
  remoteStrokes: Stroke[];
  onLocalStrokeTrigger?: (stroke: Stroke) => void;
  onClearTrigger?: () => void;
}

export function CollaborativeCanvas({
  keyId,
  ws,
  remoteStrokes,
  onLocalStrokeTrigger,
  onClearTrigger
}: CollaborativeCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentStroke, setCurrentStroke] = useState<Point[]>([]);
  const [drawColor, setDrawColor] = useState("#EF4444"); // default red outline markup
  const [localStrokes, setLocalStrokes] = useState<Stroke[]>([]);
  const [canvasActive, setCanvasActive] = useState(false);

  // Clear local strokes cache when keyId (patient/camera layout) changes
  useEffect(() => {
    setLocalStrokes([]);
  }, [keyId]);

  const getPercentCoordinates = (clientX: number, clientY: number): Point | null => {
    if (!containerRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y))
    };
  };

  const handleStartDraw = (clientX: number, clientY: number) => {
    if (!canvasActive) return;
    const pt = getPercentCoordinates(clientX, clientY);
    if (!pt) return;
    setIsDrawing(true);
    setCurrentStroke([pt]);
  };

  const handleDrawing = (clientX: number, clientY: number) => {
    if (!isDrawing || !canvasActive) return;
    const pt = getPercentCoordinates(clientX, clientY);
    if (!pt) return;
    setCurrentStroke(prev => [...prev, pt]);
  };

  const handleEndDraw = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (currentStroke.length > 1) {
      const newStroke: Stroke = {
        id: `STK-${Math.random().toString(36).substr(2, 5).toUpperCase()}`,
        points: currentStroke,
        color: drawColor,
        width: 2.5
      };

      // Add to local strokes to prevent flicker before roundtrip
      setLocalStrokes(prev => [...prev, newStroke]);
      
      // Callback to root to broadcast
      if (onLocalStrokeTrigger) {
        onLocalStrokeTrigger(newStroke);
      }

      // Stream via websocket manually if callback not attached
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: "draw:stroke",
          payload: {
            key: keyId,
            stroke: newStroke
          }
        }));
      }
    }
    setCurrentStroke([]);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    handleStartDraw(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    handleDrawing(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches && e.touches[0]) {
      handleStartDraw(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches && e.touches[0]) {
      handleDrawing(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleClear = () => {
    setLocalStrokes([]);
    if (onClearTrigger) {
      onClearTrigger();
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: "draw:clear",
        payload: {
          key: keyId
        }
      }));
    }
  };

  const allStrokes = [...(remoteStrokes || []), ...localStrokes];

  return (
    <div 
      className="absolute inset-0 w-full h-full z-20 flex flex-col"
      style={{ pointerEvents: canvasActive ? "auto" : "none" }}
    >
      {/* HUD Active controls in margins */}
      <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-auto z-30">
        <button
          onClick={() => setCanvasActive(!canvasActive)}
          aria-pressed={canvasActive}
          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold font-mono uppercase tracking-wider transition ${
            canvasActive 
              ? "bg-rose-500 text-slate-950 border border-rose-400" 
              : "bg-slate-950/85 text-[#4DA3FF] border border-[#4DA3FF]/20 hover:bg-slate-900"
          }`}
          title="Toggle markup overlay to draw annotations"
        >
          {canvasActive ? "✏️ Markup ON (Drawing)" : "✏️ Collaborate Markup"}
        </button>

        {canvasActive && (
          <>
            <div className="flex bg-slate-950/85 p-1 rounded-lg border border-white/10 gap-1 items-center">
              {[
                { color: "#EF4444", name: "Red" },
                { color: "#10B981", name: "Green" },
                { color: "#3B82F6", name: "Blue" },
                { color: "#F59E0B", name: "Amber" }
              ].map(({ color, name }) => (
                <button
                  key={color}
                  onClick={() => setDrawColor(color)}
                  aria-label={`${name} pen`}
                  aria-pressed={drawColor === color}
                  title={`${name} pen`}
                  className="w-3 h-3 rounded-full border transition cursor-pointer"
                  style={{ 
                    backgroundColor: color, 
                    borderColor: drawColor === color ? "#FFFFFF" : "transparent",
                    transform: drawColor === color ? "scale(1.15)" : "scale(1)"
                  }}
                />
              ))}
            </div>

            <button
              onClick={handleClear}
              className="px-2 py-1 bg-slate-950/85 hover:bg-red-950/50 hover:text-red-300 text-white/70 border border-white/5 rounded-lg text-[10px] font-mono flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
          </>
        )}
      </div>

      {canvasActive && (
        <div className="absolute top-12 left-3 bg-red-950/30 border border-red-500/20 px-2 py-1 rounded-md text-[9px] font-mono text-red-300 pointer-events-none z-30 flex items-center gap-1 uppercase select-none animate-pulse">
          <ShieldAlert className="h-3 w-3" /> Live markup active (Visible to all clinicians)
        </div>
      )}

      {/* Main vector stage drawing receptor */}
      <div
        ref={containerRef}
        className={`w-full h-full relative cursor-crosshair select-none ${
          canvasActive ? "bg-red-500/5 cursor-crosshair pointer-events-auto" : "pointer-events-none"
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleEndDraw}
        onMouseLeave={handleEndDraw}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleEndDraw}
      >
        <svg
          className="w-full h-full absolute inset-0 text-white select-none pointer-events-none"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {allStrokes.map((stroke, index) => (
            <polyline
              key={stroke.id || index}
              fill="none"
              stroke={stroke.color}
              strokeWidth={stroke.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              points={stroke.points.map(p => `${p.x},${p.y}`).join(" ")}
            />
          ))}

          {/* Current dragging feedback */}
          {currentStroke.length > 0 && (
            <polyline
              fill="none"
              stroke={drawColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              points={currentStroke.map(p => `${p.x},${p.y}`).join(" ")}
            />
          )}
        </svg>
      </div>
    </div>
  );
}
