import { expect, test } from "vitest";
import * as api from "./index.ts";

test("index exporta a API pública", () => {
  const funcoes = [
    "criarJogo",
    "reduzir",
    "proximoPrazo",
    "projetar",
    "placar",
    "posicoesDoPlacar",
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
    "retomar",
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
  expect(api.esquemaOla.type).toBe("variant");
  expect(api.esquemaEnvelopeServidor.type).toBe("variant");
  expect(api.FECHAMENTO).toEqual({
    naoExiste: 4404,
    apagado: 4410,
    semOla: 4400,
    limite: 4429,
    bancoIndisponivel: 4503,
    naoAutenticado: 4401,
    interno: 1011,
    reiniciando: 1012,
    olaAtrasado: 4408,
  });
  expect(api.NAO_RECONECTA).toEqual([4404, 4410, 4400]);
  expect(api.BATIDA_MS).toBe(2500);
  expect(api.SILENCIO_CLIENTE_MS).toBe(6000);
  expect(api.PRAZO_OLA_MS).toBe(5000);
  expect(api.PRAZO_PING_IMEDIATO_MS).toBe(2000);
  expect(api.TAMANHO_MAX_QUADRO).toBe(16384);
  expect(api.TOKEN_VALIDO.source).toBe("^[A-Za-z0-9_-]{22}$");
});
