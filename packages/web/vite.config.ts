import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

/**
 * Com light-dark() nativo, um bloco de outro tom (data-corpo) vale em qualquer lugar da página; a
 * versão traduzida para navegador antigo resolve o tom uma vez só, na raiz.
 */
export const ALVO_CSS = ["chrome123", "firefox120", "safari17.5"];

/**
 * O servidor por trás de `/api` e `/ws`, no dev e no preview; o e2e aponta para o servidor em
 * memória (`BDV_PROXY`). Sem `changeOrigin`: o `Origin` do navegador passa como está.
 */
const ALVO = process.env.BDV_PROXY ?? "http://localhost:8787";
/**
 * O Auth do Supabase (local por padrão; `BDV_PROXY_AUTH` troca). O e2e intercepta `/auth/v1` no
 * navegador, antes de chegar a este proxy. A chave é `/auth/v1`, não `/auth`: o Vite casa por
 * prefixo, e `/authk` (o código `AUTHK` em minúsculas, letras do `ALFABETO_CODIGO`) iria para o
 * Supabase.
 */
const ALVO_AUTH = process.env.BDV_PROXY_AUTH ?? "http://127.0.0.1:54321";
const PROXY = { "/api": ALVO, "/ws": { target: ALVO, ws: true }, "/auth/v1": ALVO_AUTH };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { cssTarget: ALVO_CSS },
  server: { proxy: PROXY },
  preview: { proxy: PROXY },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/teste/preparar.ts"],
    // o exclude substitui o padrão, por isso repete o configDefaults
    exclude: [...configDefaults.exclude, "src/**/*.integracao.test.ts"],
  },
});
