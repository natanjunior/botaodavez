import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  // o exclude substitui o padrão, por isso repete o configDefaults
  test: { exclude: [...configDefaults.exclude, "src/**/*.integracao.test.ts"] },
});
