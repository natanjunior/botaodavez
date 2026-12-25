/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Endereço do servidor (`http(s)://host:porta`), de `packages/web/.env.local`. */
  readonly VITE_URL_SERVIDOR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
