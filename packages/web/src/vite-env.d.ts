/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** Endereço do servidor (`http(s)://host:porta`), de `packages/web/.env.local`. */
  readonly VITE_URL_SERVIDOR?: string;
  /** Base do projeto Supabase (`https://x.supabase.co`); sem ela, o Auth vai pela origem da página (proxy `/auth/v1`). */
  readonly VITE_URL_SUPABASE?: string;
  /** A chave anônima (pública) do Supabase; sem ela o cliente do Auth não é criado e ENTRAR dá "indisponível". */
  readonly VITE_CHAVE_PUBLICA_SUPABASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
