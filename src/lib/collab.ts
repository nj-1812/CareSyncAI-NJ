/**
 * Real-time collaboration transport (presence, shared drawings, alert resolution, note sync).
 *
 * - If VITE_COLLAB_WS_URL is set, connects to that WebSocket hub (the FastAPI backend in
 *   /backend exposes one at /ws/collaboration). Use "same-origin" to connect to the host
 *   serving the app. Reconnects with capped exponential back-off.
 * - Otherwise (e.g. on Vercel, which cannot host WebSockets) it relays the same messages
 *   between tabs of this browser with BroadcastChannel, and reports status "local" so the
 *   UI can say that collaboration is limited to this browser.
 *
 * The object exposes the subset of the WebSocket API that components use (readyState/send).
 */

export type CollabStatus = "connecting" | "live" | "reconnecting" | "local";

export interface CollabTransport {
  readonly readyState: number;
  send(data: string): void;
}

type Listener = (message: any) => void;

/** Copies drawing state so listeners never hold references to internal mutable arrays. */
const copyDrawings = (d: Record<string, any[]>) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, [...v]]));

const OPEN = 1;
const CLOSED = 3;
const PRESENCE_TTL_MS = 15000;
const HEARTBEAT_MS = 5000;

function configuredHubUrl(clientId: string): string | null {
  const raw = (import.meta.env.VITE_COLLAB_WS_URL as string | undefined)?.trim();
  if (!raw) return null;
  let base: string;
  if (raw === "same-origin") {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    base = `${protocol}//${window.location.host}/ws/collaboration`;
  } else {
    base = raw;
  }
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}clientId=${encodeURIComponent(clientId)}`;
}

export class CollabClient implements CollabTransport {
  private socket: WebSocket | null = null;
  private channel: BroadcastChannel | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private attempts = 0;
  private stopped = false;
  private status: CollabStatus = "connecting";

  // Local (BroadcastChannel) mode state, mirroring what the server keeps.
  private presence: Record<string, any> = {};
  private readonly onPageHide = () => this.channel?.postMessage({ type: "presence:leave", clientId: this.clientId });
  private drawings: Record<string, any[]> = {};
  private resolvedAlerts: string[] = [];
  private lastPresencePayload: any = null;

  constructor(
    private readonly clientId: string,
    private readonly onMessage: Listener,
    private readonly onStatus: (s: CollabStatus) => void
  ) {}

  get readyState(): number {
    if (this.stopped) return CLOSED;
    if (this.status === "local") return OPEN;
    return this.socket && this.socket.readyState === OPEN ? OPEN : CLOSED;
  }

  get mode(): "hub" | "local" {
    return this.status === "local" ? "local" : "hub";
  }

  start(): void {
    this.stopped = false;
    const hub = configuredHubUrl(this.clientId);
    if (hub) this.connect(hub);
    else this.startLocal();
  }

  stop(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.socket) {
      this.socket.onclose = null;
      this.socket.close();
      this.socket = null;
    }
    window.removeEventListener("pagehide", this.onPageHide);
    if (this.channel) {
      this.channel.postMessage({ type: "presence:leave", clientId: this.clientId });
      this.channel.close();
      this.channel = null;
    }
  }

  send(data: string): void {
    if (this.stopped) return;
    if (this.status !== "local") {
      if (this.socket && this.socket.readyState === OPEN) this.socket.send(data);
      return;
    }
    let msg: any;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    this.handleLocalSend(msg);
  }

  // --- WebSocket hub mode ---

  private setStatus(s: CollabStatus) {
    if (s !== this.status) {
      this.status = s;
      this.onStatus(s);
    }
  }

  private connect(url: string) {
    if (this.stopped) return;
    this.setStatus(this.attempts === 0 ? "connecting" : "reconnecting");
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.scheduleReconnect(url);
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.attempts = 0;
      this.setStatus("live");
      if (this.lastPresencePayload) socket.send(JSON.stringify({ type: "presence:update", payload: this.lastPresencePayload }));
    };
    socket.onmessage = event => {
      try {
        this.onMessage(JSON.parse(event.data));
      } catch {
        /* ignore malformed frames */
      }
    };
    socket.onerror = () => {
      /* onclose follows and schedules the retry */
    };
    socket.onclose = () => {
      if (this.socket === socket) this.socket = null;
      this.scheduleReconnect(url);
    };
  }

  private scheduleReconnect(url: string) {
    if (this.stopped) return;
    this.attempts += 1;
    if (this.attempts === 1) console.info("[collab] hub unreachable, retrying with back-off");
    this.setStatus("reconnecting");
    const delay = Math.min(30000, 1000 * 2 ** Math.min(this.attempts - 1, 5));
    this.retryTimer = setTimeout(() => this.connect(url), delay);
  }

  // --- Local (same-browser) mode ---

  private startLocal() {
    this.setStatus("local");
    if (typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel("caresync-collab");
      this.channel.onmessage = e => this.handleLocalReceive(e.data);
      this.channel.postMessage({ type: "sync:request", clientId: this.clientId });
      window.addEventListener("pagehide", this.onPageHide);
    }
    this.heartbeatTimer = setInterval(() => {
      if (this.lastPresencePayload) this.broadcastPresence();
      this.prunePresence();
    }, HEARTBEAT_MS);
    // Deliver the initial snapshot like the hub would.
    queueMicrotask(() =>
      this.onMessage({
        type: "sync:initial",
        presence: { ...this.presence },
        drawings: copyDrawings(this.drawings),
        resolvedAlerts: [...this.resolvedAlerts]
      })
    );
  }

  private post(msg: any) {
    this.channel?.postMessage(msg);
  }

  private presenceEntry(clientId: string, payload: any) {
    return {
      userId: clientId,
      username: payload?.username || "Clinician",
      color: payload?.color || "#10B981",
      selectedPatientId: payload?.selectedPatientId ?? null,
      x: Number(payload?.x) || 0,
      y: Number(payload?.y) || 0,
      timestamp: Date.now()
    };
  }

  private broadcastPresence() {
    this.presence[this.clientId] = this.presenceEntry(this.clientId, this.lastPresencePayload);
    this.post({ type: "presence:update", clientId: this.clientId, payload: this.lastPresencePayload });
  }

  private prunePresence() {
    const cutoff = Date.now() - PRESENCE_TTL_MS;
    let changed = false;
    for (const [id, p] of Object.entries(this.presence)) {
      if (id !== this.clientId && p.timestamp < cutoff) {
        delete this.presence[id];
        changed = true;
      }
    }
    if (changed) this.onMessage({ type: "presence:list", presence: { ...this.presence } });
  }

  private handleLocalSend(msg: any) {
    const payload = msg?.payload || {};
    switch (msg?.type) {
      case "presence:update":
        this.lastPresencePayload = payload;
        this.broadcastPresence();
        this.onMessage({ type: "presence:list", presence: { ...this.presence } });
        break;
      case "draw:stroke":
        if (payload.key) {
          (this.drawings[payload.key] ||= []).push(payload.stroke);
          this.post({ type: "draw:stroke", clientId: this.clientId, key: payload.key, stroke: payload.stroke });
        }
        break;
      case "draw:clear":
        if (payload.key) {
          this.drawings[payload.key] = [];
          const out = { type: "draw:clear", clientId: this.clientId, key: payload.key };
          this.post(out);
          this.onMessage(out);
        }
        break;
      case "alert:resolve":
        if (payload.alertId) {
          if (!this.resolvedAlerts.includes(payload.alertId)) this.resolvedAlerts.push(payload.alertId);
          const out = { type: "alert:resolve", alertId: payload.alertId, resolvedBy: payload.resolvedBy || "Clinician" };
          this.post(out);
          this.onMessage(out);
        }
        break;
      case "note:sync":
        this.post({ type: "note:sync", patientId: payload.patientId, author: payload.author });
        break;
      default:
        break;
    }
  }

  private handleLocalReceive(msg: any) {
    if (!msg || msg.clientId === this.clientId) return;
    switch (msg.type) {
      case "presence:update":
        this.presence[msg.clientId] = this.presenceEntry(msg.clientId, msg.payload);
        this.onMessage({ type: "presence:list", presence: { ...this.presence } });
        break;
      case "presence:leave":
        delete this.presence[msg.clientId];
        this.onMessage({ type: "presence:list", presence: { ...this.presence } });
        break;
      case "sync:request":
        if (this.lastPresencePayload) this.broadcastPresence();
        this.post({
          type: "sync:state",
          clientId: this.clientId,
          target: msg.clientId,
          drawings: copyDrawings(this.drawings),
          resolvedAlerts: [...this.resolvedAlerts]
        });
        break;
      case "sync:state":
        if (msg.target !== this.clientId) break;
        for (const [key, strokes] of Object.entries(msg.drawings || {})) {
          if (!this.drawings[key] || this.drawings[key].length < (strokes as any[]).length) {
            this.drawings[key] = [...(strokes as any[])];
          }
        }
        for (const id of msg.resolvedAlerts || []) {
          if (!this.resolvedAlerts.includes(id)) this.resolvedAlerts.push(id);
        }
        this.onMessage({
          type: "sync:initial",
          presence: { ...this.presence },
          drawings: copyDrawings(this.drawings),
          resolvedAlerts: [...this.resolvedAlerts]
        });
        break;
      case "draw:stroke":
        (this.drawings[msg.key] ||= []).push(msg.stroke);
        this.onMessage(msg);
        break;
      case "draw:clear":
        this.drawings[msg.key] = [];
        this.onMessage(msg);
        break;
      case "alert:resolve":
        if (!this.resolvedAlerts.includes(msg.alertId)) this.resolvedAlerts.push(msg.alertId);
        this.onMessage(msg);
        break;
      case "note:sync":
        this.onMessage(msg);
        break;
      default:
        break;
    }
  }
}
