/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** WebSocket URL of a collaboration hub, or "same-origin". Leave unset on Vercel. */
  readonly VITE_COLLAB_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
