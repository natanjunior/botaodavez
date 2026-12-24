import { defineConfig, devices } from "@playwright/test";

const noCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  forbidOnly: noCI,
  retries: noCI ? 1 : 0,
  reporter: noCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure" },
  projects: [
    { name: "celular-android", use: { ...devices["Pixel 7"] } },
    { name: "celular-iphone", use: { ...devices["iPhone 14"] } },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @bdv/web preview --port 4173 --strictPort",
      url: "http://localhost:4173",
      reuseExistingServer: !noCI,
    },
    {
      command: "pnpm --filter @bdv/web preview:vitrine --port 4174 --strictPort",
      url: "http://localhost:4174",
      reuseExistingServer: !noCI,
    },
  ],
});
