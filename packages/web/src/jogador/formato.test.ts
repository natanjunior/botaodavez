import type { Retrato } from "@bdv/domain";
import { expect, test } from "vitest";
import { emSegundos, motivoDoNome, nomesDosEscalados } from "./formato.ts";
import { NOME_INVALIDO, NOME_LONGO, NOME_VAZIO } from "./textos.ts";

test("emSegundos usa vírgula e 3 casas", () => {
  expect(emSegundos(312)).toBe("0,312");
  expect(emSegundos(0)).toBe("0,000");
  expect(emSegundos(10000)).toBe("10,000");
  expect(emSegundos(null)).toBe("");
});

test("nomesDosEscalados junta com ×", () => {
  const jogador = (participacaoId: string, nome: string) => ({
    participacaoId,
    nome,
    avatar: { estilo: "fun-emoji", semente: participacaoId },
    presenca: "online" as const,
    vistoPorUltimo: null,
  });
  const retrato = {
    jogadores: [jogador("p", "Pedro"), jogador("a", "Ana"), jogador("m", "Vó Maria")],
    rodada: { escalados: ["a", "sumiu", "p", "m"] },
  } as unknown as Extract<Retrato, { tipo: "jogo" }>;
  expect(nomesDosEscalados(retrato)).toBe("Ana × Pedro × Vó Maria");
  expect(nomesDosEscalados({ ...retrato, rodada: null })).toBe("");
});

test("motivoDoNome: vazio, sem caractere visível, longo em grafemas do normalizado", () => {
  expect(motivoDoNome("  ")).toBe(NOME_VAZIO);
  expect(motivoDoNome("!!!")).toBe(NOME_INVALIDO);
  expect(motivoDoNome(`   ${"a".repeat(20)}   `)).toBeNull();
  expect(motivoDoNome("a".repeat(21))).toBe(NOME_LONGO);
});
