import { expect, test } from "vitest";
import { CONFIG_JOGO_PADRAO, duracaoAmarelo } from "./config.ts";
import { criarJogo } from "./jogo.ts";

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

test("o padrão é congelado e cada jogo guarda a própria cópia", () => {
  expect(Object.isFrozen(CONFIG_JOGO_PADRAO)).toBe(true);
  const a = criarJogo({ codigo: "K7M4Q", nome: "A" });
  const b = criarJogo({ codigo: "K7M4R", nome: "B" });
  expect(a.config).toEqual(CONFIG_JOGO_PADRAO);
  expect(a.config).not.toBe(CONFIG_JOGO_PADRAO);
  a.config.limiteVerdeMs = 1;
  expect(b.config.limiteVerdeMs).toBe(10000);
  expect(CONFIG_JOGO_PADRAO.limiteVerdeMs).toBe(10000);

  const propria = { ...CONFIG_JOGO_PADRAO, folgaRodadaMs: 5000 };
  const c = criarJogo({ codigo: "K7M4S", nome: "C", config: propria });
  expect(c.config).toEqual(propria);
  expect(c.config).not.toBe(propria);
});

test("sorteio fora de [0,1) é erro do servidor", () => {
  for (const sorteio of [-0.1, 1, 1.5, Number.NaN])
    expect(() => duracaoAmarelo(sorteio, CONFIG_JOGO_PADRAO)).toThrow(Error);
});
