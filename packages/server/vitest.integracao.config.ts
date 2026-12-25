import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.integracao.test.ts"],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
    globalSetup: "src/teste/preparar-integracao.ts",
  },
});
