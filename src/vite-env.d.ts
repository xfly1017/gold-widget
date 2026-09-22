/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOLD_API_BASE?: string;
  readonly VITE_FX_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
