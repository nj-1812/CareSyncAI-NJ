/**
 * Bedside notes storage.
 *
 * Uses the shared notes API (/api/patients/:id/notes) when the deployment has a notes
 * store configured. Otherwise notes are kept in this browser's localStorage, and the UI
 * says so rather than claiming they are synced across devices.
 */

export interface Note {
  id: string;
  patient_id: string;
  note_text: string;
  author: string;
  timestamp: string;
}

export type NotesMode = "shared" | "local";

export class NoteSaveError extends Error {}

const localKey = (patientId: string) => `caresync:notes:${patientId}`;
const MAX_LOCAL_NOTES = 200;

function readLocal(patientId: string): Note[] {
  try {
    const raw = localStorage.getItem(localKey(patientId));
    const parsed = raw ? (JSON.parse(raw) as Note[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(patientId: string, notes: Note[]): boolean {
  try {
    localStorage.setItem(localKey(patientId), JSON.stringify(notes.slice(0, MAX_LOCAL_NOTES)));
    return true;
  } catch {
    return false;
  }
}

// Ask the server once whether a shared notes store exists, so we don't hit an endpoint
// that can only answer 503 (which browsers log as a console error).
let sharedStoreCheck: Promise<boolean> | null = null;
function sharedStoreAvailable(): Promise<boolean> {
  if (!sharedStoreCheck) {
    sharedStoreCheck = fetch("/api/health", { cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => Boolean(d && d.services && d.services.notesStore))
      .catch(() => false);
  }
  return sharedStoreCheck;
}

const newestFirst = (a: Note, b: Note) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();

/** Shared-store responses that mean "no shared store here": fall back to this browser. */
const isUnavailable = (status: number) => status === 404 || status === 405 || status === 501 || status === 503;

export async function listNotes(patientId: string): Promise<{ notes: Note[]; mode: NotesMode }> {
  if (!(await sharedStoreAvailable())) return { notes: readLocal(patientId).sort(newestFirst), mode: "local" };
  let res: Response | null = null;
  try {
    res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/notes`, { cache: "no-store" });
  } catch {
    res = null; // offline or API unreachable
  }
  if (res && res.ok) {
    const data = (await res.json().catch(() => [])) as Note[];
    return { notes: (Array.isArray(data) ? data : []).sort(newestFirst), mode: "shared" };
  }
  if (res && !isUnavailable(res.status)) {
    throw new NoteSaveError(`Could not load shared notes (HTTP ${res.status}).`);
  }
  return { notes: readLocal(patientId).sort(newestFirst), mode: "local" };
}

export async function addNote(patientId: string, text: string, author: string): Promise<{ note: Note; mode: NotesMode }> {
  const clean = text.trim();
  if (!clean) throw new NoteSaveError("Note is empty.");
  if (clean.length > 1000) throw new NoteSaveError("Notes are limited to 1000 characters.");

  let res: Response | null = null;
  try {
    if (!(await sharedStoreAvailable())) throw new Error("no shared store");
    res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note_text: clean, author })
    });
  } catch {
    res = null; // offline or API unreachable: keep the note locally
  }

  if (res && res.ok) return { note: (await res.json()) as Note, mode: "shared" };
  if (res && !isUnavailable(res.status)) {
    let message = `Could not save note (HTTP ${res.status}).`;
    try {
      const data = (await res.json()) as { message?: string };
      if (data.message) message = data.message;
    } catch {
      /* keep default message */
    }
    throw new NoteSaveError(message);
  }

  const note: Note = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    patient_id: patientId,
    note_text: clean,
    author: author.trim() || "Staff",
    timestamp: new Date().toISOString()
  };
  if (!writeLocal(patientId, [note, ...readLocal(patientId)])) {
    throw new NoteSaveError("Could not save the note in this browser (storage is full or blocked).");
  }
  return { note, mode: "local" };
}
