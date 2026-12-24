import { expect, test } from "vitest";
import * as api from "./index.ts";

test("index exporta a API pública", () => {
  const funcoes = [
    "criarJogo",
    "reduzir",
    "proximoPrazo",
    "projetar",
    "placar",
    "calcularResultado",
    "indisponiveis",
    "bloqueioJogar",
    "empatePendente",
    "ultimaRodada",
    "rodadaEmAndamento",
    "participacaoAtual",
    "gerarCodigo",
    "normalizarCodigo",
    "normalizarNome",
    "chaveNome",
    "contarGrafemas",
    "nomePadraoJogo",
    "confirmaApagar",
    "duracaoAmarelo",
  ];
  for (const nome of funcoes) expect(typeof Reflect.get(api, nome), nome).toBe("function");
  expect(api.VERSAO_PRODUTO).toMatch(/^2\.\d+\.\d+$/);
  expect(api.ALFABETO_CODIGO).toBe("23456789ABCDEFGHJKMNPQRSTUVWXYZ");
  expect(api.LIMITE_NOME_JOGADOR).toBe(20);
  expect(api.LIMITE_NOME_JOGO).toBe(40);
  expect(api.LIMITE_BRUTO_NOME).toBe(400);
  expect(api.CONFIG_JOGO_PADRAO).toEqual({
    amareloMinMs: 1500,
    amareloMaxMs: 3500,
    limiteVerdeMs: 10000,
    folgaRodadaMs: 3000,
  });
  expect(typeof api.esquemaMensagemCliente).toBe("object");
  expect(api.esquemaMensagemCliente.type).toBe("variant");
});
