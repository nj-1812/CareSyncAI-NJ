import React, { useState, useEffect, useRef } from "react";
import { MessageSquare, Send, User, Clock } from "lucide-react";

interface Note {
  id: number;
  patient_id: string;
  note_text: string;
  author: string;
  timestamp: string;
}

interface CollaborativeNotesPanelProps {
  patientId: string;
  currentUsername: string;
  ws: WebSocket | null;
}

export function CollaborativeNotesPanel({
  patientId,
  currentUsername,
  ws
}: CollaborativeNotesPanelProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const isInitialMount = useRef(true);

  // Fetch patient annotations from DB
  useEffect(() => {
    let active = true;
    const fetchNotes = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/patients/${patientId}/notes`);
        if (res.ok && active) {
          const data = await res.json();
          // Sort newest first
          const sorted = data.sort((a: Note, b: Note) => 
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );
          setNotes(sorted);
        }
      } catch (err) {
        console.error("Notes fetch error:", err);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchNotes();
    return () => {
      active = false;
    };
  }, [patientId, refreshTrigger]);

  // Hook into central WebSocket syncing trigger
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    const handleSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.patientId === patientId) {
        setRefreshTrigger(prev => prev + 1);
      }
    };

    window.addEventListener("sync:notes", handleSync);
    return () => {
      window.removeEventListener("sync:notes", handleSync);
    };
  }, [patientId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || loading) return;

    const textToSend = inputText.trim();
    setInputText("");
    setLoading(true);

    try {
      const response = await fetch(`/api/patients/${patientId}/notes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          note_text: textToSend,
          author: currentUsername
        })
      });

      if (response.ok) {
        // Optimistically update local notes
        const rawSaved = await response.json();
        setNotes(prev => [rawSaved, ...prev]);

        // Broadcast to WebSocket collaboration channel
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: "note:sync",
            payload: {
              patientId,
              author: currentUsername
            }
          }));
        }
      }
    } catch (err) {
      console.error("Failed to post note:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-3 bg-[#080D1A]/95 p-4 rounded-xl border border-teal-500/10 flex flex-col gap-3 font-sans max-w-full">
      <div className="flex items-center justify-between border-b border-white/5 pb-2">
        <h4 className="text-xs uppercase font-bold text-teal-400 flex items-center gap-2 font-mono">
          <MessageSquare className="h-4 w-4 animate-pulse" />
          Patient Clinical Clipboard & Interactive Notes
        </h4>
        <span className="text-[8px] font-mono text-slate-500 uppercase">
          Synced across all devices
        </span>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="flex gap-2 items-center">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={`Add annotation for ${patientId}... (e.g. Resp shallow)`}
          disabled={loading}
          className="flex-grow bg-slate-950 border border-white/10 rounded-lg px-3 py-2 text-xs placeholder-slate-650 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/25 text-white"
        />
        <button
          type="submit"
          disabled={loading || !inputText.trim()}
          className="bg-teal-500 hover:bg-teal-400 text-slate-950 p-2 rounded-lg font-bold flex items-center justify-center transition duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      {/* Notes Stream */}
      <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-1">
        {notes.length === 0 ? (
          <div className="py-4 text-center text-slate-500 text-[10px] uppercase font-mono tracking-wider">
            no notes logged for this patient
          </div>
        ) : (
          notes.map((note) => (
            <div 
              key={note.id}
              className="p-2 bg-slate-950/45 rounded-lg border border-white/5 flex flex-col gap-1 text-[11px] leading-relaxed animate-slide-in hover:border-teal-500/20 transition"
            >
              <div className="flex justify-between items-center text-[9px] font-mono font-bold text-slate-400">
                <span className="flex items-center gap-1 text-teal-300">
                  <User className="h-2.5 w-2.5" /> {note.author}
                </span>
                <span className="flex items-center gap-1 text-[8.5px] font-normal text-slate-500">
                  <Clock className="h-2.5 w-2.5" /> 
                  {new Date(note.timestamp).toLocaleTimeString("en-US", { hour12: false })}{" "}
                  {new Date(note.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </div>
              <p className="text-slate-200 select-text font-sans">
                {note.note_text}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
