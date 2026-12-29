import { defineConfig, devices } from "@playwright/test";
import {
  ORIGEM_E2E,
  PORTA_VITRINE_E2E,
  PORTA_WEB_E2E,
  SERVIDOR_E2E,
  VITRINE_E2E,
} from "./e2e/comum/constantes.ts";

const noCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  forbidOnly: noCI,
  retries: noCI ? 1 : 0,
  // Instável é falha: a retentativa só serve para o relatório mostrar qual teste oscilou.
  failOnFlakyTests: noCI,
  reporter: noCI ? [["github"], ["html", { open: "never" }]] : "list",
  // sem service worker no meio do Auth falso e do routeWebSocket; só o e2e/pwa.spec.ts usa "allow"
  use: { baseURL: ORIGEM_E2E, trace: "retain-on-failure", serviceWorkers: "block" },
  projects: [
    // a mesa e o telão são de tela grande: o celular só roda os `organizador/celular-*`
    {
      name: "celular-android",
      use: { ...devices["Pixel 7"] },
      testIgnore: [/organizador\/(?!celular-)/, /festa\//],
    },
    {
      name: "celular-iphone",
      use: { ...devices["iPhone 14"] },
      testIgnore: [/organizador\/(?!celular-)/, /festa\//],
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      // o jogador é de celular: o desktop não roda e2e/jogador/ nem os `organizador/celular-*`
      testIgnore: [/jogador\//, /organizador\/celular-/, /festa\//],
    },
    // a festa (spec E6 §6.2): a mesa e o telão em tela grande; os celulares abrem contextos com o
    // aparelho do motor (`e2e/festa/apoio-festa.ts`). Um projeto por motor: um projeto tem um
    // navegador só. O `testMatch` troca o padrão `*.spec.ts`: só `/festa\//` faria do
    // `apoio-festa.ts` um arquivo de teste
    {
      name: "festa-android",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      testMatch: /festa\/.*\.spec\.ts$/,
    },
    {
      name: "festa-iphone",
      use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 } },
      testMatch: /festa\/.*\.spec\.ts$/,
      // uma jornada do WebKit por vez: cada uma abre de 4 a 6 contextos, e duas juntas deixam
      // cada ação tão lenta que o verde (10 s) acaba antes do toque e o amarelo (1,5 s) passa
      // sem ser visto
      workers: 1,
    },
  ],
  webServer: [
    {
      command: "node e2e/servidor-e2e.ts",
      url: `${SERVIDOR_E2E}/saude`,
      reuseExistingServer: false,
    },
    {
      command: `pnpm --filter @bdv/web preview --port ${PORTA_WEB_E2E} --strictPort`,
      url: ORIGEM_E2E,
      reuseExistingServer: !noCI,
      env: { BDV_PROXY: SERVIDOR_E2E },
    },
    {
      command: `pnpm --filter @bdv/web preview:vitrine --port ${PORTA_VITRINE_E2E} --strictPort`,
      url: VITRINE_E2E,
      reuseExistingServer: !noCI,
    },
  ],
});
