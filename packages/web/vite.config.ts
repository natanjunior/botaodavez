import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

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
const PROXY = { "/api": ALVO, "/ws": { target: ALVO, ws: true } };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { cssTarget: ALVO_CSS },
  server: { proxy: PROXY },
  preview: { proxy: PROXY },
  test: { environment: "jsdom", setupFiles: ["./src/teste/preparar.ts"] },
});
