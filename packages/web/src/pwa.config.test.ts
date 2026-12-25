import { expect, test } from "vitest";
import { MANIFESTO, OPCOES_PWA } from "../pwa.config.ts";

test("o fallback de navegação não pega /api, /ws nem /auth/v1", () => {
  const negados = OPCOES_PWA.workbox?.navigateFallbackDenylist ?? [];
  expect(negados).toHaveLength(3);
  expect(OPCOES_PWA.workbox?.navigateFallback).toBe("/index.html");
  // cada caminho do servidor cai em alguma regra; nenhuma tela do app cai em nenhuma
  for (const caminho of ["/api/jogos", "/ws/K7M4Q", "/auth/v1/token"])
    expect(
      negados.some((regra) => regra.test(caminho)),
      caminho,
    ).toBe(true);
  for (const caminho of ["/", "/K7M4Q", "/mesa/K7M4Q", "/t/K7M4Q"])
    expect(
      negados.filter((regra) => regra.test(caminho)),
      caminho,
    ).toEqual([]);
  // e cada regra pega o seu: as três não são cópias uma da outra
  const [api, ws, auth] = negados;
  expect(api?.test("/api/jogos")).toBe(true);
  expect(ws?.test("/ws/K7M4Q")).toBe(true);
  expect(auth?.test("/auth/v1/token")).toBe(true);
});

test("sem cache de runtime, prompt e skipWaiting só pela página", () => {
  expect(OPCOES_PWA.workbox?.runtimeCaching).toEqual([]);
  expect(OPCOES_PWA.registerType).toBe("prompt");
  expect(OPCOES_PWA.workbox?.skipWaiting).toBe(false);
  expect(OPCOES_PWA.workbox?.clientsClaim).toBe(true);
  expect(OPCOES_PWA.injectRegister).toBe(false);
  expect(OPCOES_PWA.workbox?.cleanupOutdatedCaches).toBe(true);
  expect(OPCOES_PWA.devOptions?.enabled).toBe(false);
  expect(OPCOES_PWA.manifest).toBe(MANIFESTO);
});

test("o manifesto tem o que a spec pede", () => {
  expect(MANIFESTO.name).toBe("Botão da Vez");
  expect(MANIFESTO.short_name).toBe("Botão da Vez");
  expect(MANIFESTO.lang).toBe("pt-BR");
  expect(MANIFESTO.description).toBe("Jogo de reflexo para decidir de quem é a vez.");
  expect(MANIFESTO.start_url).toBe("/");
  expect(MANIFESTO.scope).toBe("/");
  expect(MANIFESTO.display).toBe("standalone");
  expect(MANIFESTO).not.toHaveProperty("orientation");
  expect(MANIFESTO.background_color).toBe("#2c2e32");
  expect(MANIFESTO.theme_color).toBe("#2c2e32");
  const icones = MANIFESTO.icons ?? [];
  expect(icones.some((i) => i.sizes === "192x192" && i.purpose === undefined)).toBe(true);
  expect(icones.some((i) => i.sizes === "512x512" && i.purpose === undefined)).toBe(true);
  expect(icones.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
});
