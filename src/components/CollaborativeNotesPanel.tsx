import type { CollabTransport } from "../lib/collab";
import React, { useState, useEffect } from "react";
import { MessageSquare, Send, User, Clock } from "lucide-react";
import { addNote, listNotes, type Note, type NotesMode } from "../lib/notes";

interface CollaborativeNotesPanelProps {
  patientId: string;
  currentUsername: string;
  ws: CollabTransport | null;
}

export function CollaborativeNotesPanel({
  patientId,
  currentUsername,
  ws
}: CollaborativeNotesPanelProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [mode, setMode] = useState<NotesMode | null>(null);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Load notes for this patient (shared store when configured, otherwise this browser).
  useEffect(() => {
    let active = true;
    setLoading(true);
    listNotes(patientId)
      .then(result => {
        if (!active) return;
        setNotes(result.notes);
        setMode(result.mode);
        setErrorText(null);
      })
      .catch(err => {
        if (active) setErrorText(err instanceof Error ? err.message : "Could not load notes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [patientId, refreshTrigger]);

  // Reload when another clinician (or another tab) adds a note for this patient.
  useEffect(() => {
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && detail.patientId === patientId) setRefreshTrigger(prev => prev + 1);
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === `caresync:notes:${patientId}`) setRefreshTrigger(prev => prev + 1);
    };
    window.addEventListener("sync:notes", handleSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("sync:notes", handleSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, [patientId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const textToSend = inputText.trim();
    if (!textToSend || saving) return;

    setSaving(true);
    setErrorText(null);
    try {
      const { note, mode: savedMode } = await addNote(patientId, textToSend, currentUsername || "Staff");
      setNotes(prev => [note, ...prev.filter(n => n.id !== note.id)]);
      setMode(savedMode);
      setInputText(""); // only clear once the note is safely stored

      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "note:sync", payload: { patientId, author: currentUsername } }));
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Could not save the note.");
    } finally {
      setSaving(false);
    }
  };

  const modeLabel =
    mode === "shared" ? "Shared with all clinicians" : mode === "local" ? "Saved in this browser only" : "Loading…";

  return (
    <div className="mt-3 bg-[#080D1A]/95 p-4 rounded-xl border border-teal-500/10 flex flex-col gap-3 font-sans max-w-full">
      <div className="flex items-center justify-between border-b border-white/5 pb-2 gap-2">
        <h4 className="text-xs uppercase font-bold text-teal-400 flex items-center gap-2 font-mono">
          <MessageSquare className="h-4 w-4" />
          Patient Clinical Clipboard &amp; Notes
        </h4>
        <span
          className={`text-[8px] font-mono uppercase ${mode === "shared" ? "text-teal-300" : "text-amber-300"}`}
          title={
            mode === "local"
              ? "No shared notes store is configured on this deployment, so notes stay in this browser."
              : undefined
          }
        >
          {modeLabel}
        </span>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="flex gap-2 items-center">
        <label htmlFor={`note-input-${patientId}`} className="sr-only">
          Add a note for {patientId}
        </label>
        <input
          id={`note-input-${patientId}`}
          type="text"
          value={inputText}
          maxLength={1000}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={`Add a note for ${patientId}… (e.g. Resp shallow)`}
          disabled={saving}
          className="flex-grow bg-slate-950 border border-white/10 rounded-lg px-3 py-2 text-xs placeholder-slate-500 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/25 text-white select-text"
        />
        <button
          type="submit"
          disabled={saving || !inputText.trim()}
          aria-label="Save note"
          title="Save note"
          className="bg-teal-500 hover:bg-teal-400 text-slate-950 p-2 rounded-lg font-bold flex items-center justify-center transition duration-150 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      {errorText && (
        <p role="alert" className="text-[10px] text-red-300 bg-red-950/40 border border-red-800/50 rounded px-2 py-1">
          {errorText}
        </p>
      )}

      {/* Notes Stream */}
      <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-1">
        {loading && notes.length === 0 ? (
          <div className="py-4 text-center text-slate-500 text-[10px] uppercase font-mono tracking-wider">Loading notes…</div>
        ) : notes.length === 0 ? (
          <div className="py-4 text-center text-slate-500 text-[10px] uppercase font-mono tracking-wider">
            No notes logged for this patient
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
              <p className="text-slate-200 select-text font-sans whitespace-pre-wrap break-words">{note.note_text}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
