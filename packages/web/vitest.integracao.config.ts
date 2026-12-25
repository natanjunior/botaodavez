import { defineConfig } from "vitest/config";

/** Testes de integração do web: rodam em Node, contra o Supabase local. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.integracao.test.ts"],
    testTimeout: 20000,
  },
});
