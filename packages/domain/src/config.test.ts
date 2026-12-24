import { expect, test } from "vitest";
import { CONFIG_JOGO_PADRAO, duracaoAmarelo } from "./config.ts";

test("CEN-26 · amarelo entre 1,5 s e 3,5 s", () => {
  expect(duracaoAmarelo(0, CONFIG_JOGO_PADRAO)).toBe(1500);
  expect(duracaoAmarelo(0.45, CONFIG_JOGO_PADRAO)).toBe(2400);
  expect(duracaoAmarelo(0.999999, CONFIG_JOGO_PADRAO)).toBe(3500);
});

test("configuração padrão", () => {
  expect(CONFIG_JOGO_PADRAO).toEqual({
    amareloMinMs: 1500,
    amareloMaxMs: 3500,
    limiteVerdeMs: 10000,
    folgaRodadaMs: 3000,
  });
});
