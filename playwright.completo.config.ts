/**
 * A fumaça com a pilha de verdade (spec E6, D-93): o servidor de `packages/server` com o Postgres
 * e o Auth do Supabase local, e o app num build próprio com a chave anon de verdade. Porta 4175 e
 * `dist-completo/`, para nunca reaproveitar o `preview` nem o `dist` do e2e (chave falsa).
 *
 * Não lança ao carregar sem o env do Supabase: o `pnpm cenarios` roda o `--list` deste config. Sem
 * as `BDV_TESTE_*`, não sobe servidor nenhum, e o `globalSetup` falha com a mensagem do
 * `envSupabase()`.
 */
import { defineConfig, devices } from "@playwright/test";

const noCI = Boolean(process.env.CI);

const ORIGEM_COMPLETO = "http://localhost:4175";
const PORTA_SERVIDOR = "8787";
const SERVIDOR = `http://localhost:${PORTA_SERVIDOR}`;

const urlBanco = process.env.BDV_TESTE_URL_BANCO?.trim();
const urlSupabase = process.env.BDV_TESTE_URL_SUPABASE?.trim();
const chaveAnon = process.env.BDV_TESTE_CHAVE_ANON?.trim();

const servidores =
  urlBanco && urlSupabase && chaveAnon
    ? [
        {
          command: "node packages/server/src/principal.ts",
          url: `${SERVIDOR}/saude`,
          reuseExistingServer: false,
          env: {
            PORTA: PORTA_SERVIDOR,
            URL_BANCO: urlBanco,
            URL_SUPABASE: urlSupabase,
            ORIGENS: ORIGEM_COMPLETO,
            URL_WEB: ORIGEM_COMPLETO,
          },
        },
        {
          command:
            "pnpm --filter @bdv/web exec vite build --outDir dist-completo && " +
            "pnpm --filter @bdv/web exec vite preview --outDir dist-completo --port 4175 --strictPort",
          url: ORIGEM_COMPLETO,
          timeout: 180_000,
          reuseExistingServer: false,
          env: {
            VITE_CHAVE_PUBLICA_SUPABASE: chaveAnon,
            BDV_PROXY: SERVIDOR,
            // o `/auth/v1` do preview vai para o Auth que o env aponta, não para o padrão do Vite
            BDV_PROXY_AUTH: urlSupabase,
          },
        },
      ]
    : [];

export default defineConfig({
  testDir: "e2e-completo",
  forbidOnly: noCI,
  retries: noCI ? 1 : 0,
  // Instável é falha: a retentativa só serve para o relatório mostrar qual teste oscilou.
  failOnFlakyTests: noCI,
  reporter: noCI ? [["github"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e-completo/preparar.ts",
  globalTeardown: "./e2e-completo/desmontar.ts",
  // sem trace: o relatório vai como artefato do CI, e o trace levaria a senha digitada e o JWT
  use: { baseURL: ORIGEM_COMPLETO, trace: "off", serviceWorkers: "block" },
  projects: [{ name: "completo", use: { ...devices["Desktop Chrome"] } }],
  webServer: servidores,
});
