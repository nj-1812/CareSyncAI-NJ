// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimal localStorage for the node test environment.
class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("localStorage", new MemoryStorage());
});

describe("notes client", () => {
  it("keeps notes in this browser when the server has no notes store", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/health") return new Response(JSON.stringify({ services: { notesStore: false } }), { status: 200 });
      throw new Error(`unexpected request to ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const { addNote, listNotes } = await import("../src/lib/notes");
    const saved = await addNote("PT-001", "  Patient comfortable ", "Nurse A");
    expect(saved.mode).toBe("local");
    expect(saved.note.note_text).toBe("Patient comfortable");
    const listed = await listNotes("PT-001");
    expect(listed.mode).toBe("local");
    expect(listed.notes.map(n => n.note_text)).toEqual(["Patient comfortable"]);
    // Only the one-off capability check hit the network.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses the shared API when a store is configured", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/health") return new Response(JSON.stringify({ services: { notesStore: true } }), { status: 200 });
        if (init?.method === "POST") {
          return new Response(
            JSON.stringify({ id: "n1", patient_id: "PT-002", note_text: "Shared", author: "B", timestamp: new Date().toISOString() }),
            { status: 201 }
          );
        }
        return new Response("[]", { status: 200 });
      })
    );
    const { addNote, listNotes } = await import("../src/lib/notes");
    expect((await addNote("PT-002", "Shared", "B")).mode).toBe("shared");
    expect((await listNotes("PT-002")).mode).toBe("shared");
  });

  it("surfaces server validation errors instead of silently dropping the note", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/health") return new Response(JSON.stringify({ services: { notesStore: true } }), { status: 200 });
        return new Response(JSON.stringify({ message: "Store write failed" }), { status: 502 });
      })
    );
    const { addNote } = await import("../src/lib/notes");
    await expect(addNote("PT-003", "x", "C")).rejects.toThrow("Store write failed");
  });

  it("rejects empty and over-long notes", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const { addNote } = await import("../src/lib/notes");
    await expect(addNote("PT-001", "   ", "A")).rejects.toThrow("empty");
    await expect(addNote("PT-001", "x".repeat(1001), "A")).rejects.toThrow("1000");
  });
});
