import { defineConfig, devices } from "@playwright/test";
import { SERVIDOR_E2E } from "./e2e/comum/constantes.ts";

const noCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  forbidOnly: noCI,
  retries: noCI ? 1 : 0,
  // Instável é falha: a retentativa só serve para o relatório mostrar qual teste oscilou.
  failOnFlakyTests: noCI,
  reporter: noCI ? [["github"], ["html", { open: "never" }]] : "list",
  // sem service worker no meio do Auth falso e do routeWebSocket; só o e2e/pwa.spec.ts usa "allow"
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure", serviceWorkers: "block" },
  projects: [
    // a mesa e o telão são de tela grande: o celular só roda os `organizador/celular-*`
    {
      name: "celular-android",
      use: { ...devices["Pixel 7"] },
      testIgnore: /organizador\/(?!celular-)/,
    },
    {
      name: "celular-iphone",
      use: { ...devices["iPhone 14"] },
      testIgnore: /organizador\/(?!celular-)/,
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      // o jogador é de celular: o desktop não roda e2e/jogador/ nem os `organizador/celular-*`
      testIgnore: [/jogador\//, /organizador\/celular-/],
    },
  ],
  webServer: [
    {
      command: "node e2e/servidor-e2e.ts",
      url: `${SERVIDOR_E2E}/saude`,
      reuseExistingServer: false,
    },
    {
      command: "pnpm --filter @bdv/web preview --port 4173 --strictPort",
      url: "http://localhost:4173",
      reuseExistingServer: !noCI,
      env: { BDV_PROXY: SERVIDOR_E2E },
    },
    {
      command: "pnpm --filter @bdv/web preview:vitrine --port 4174 --strictPort",
      url: "http://localhost:4174",
      reuseExistingServer: !noCI,
    },
  ],
});
