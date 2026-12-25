import type { Retrato, RodadaVisivel } from "@bdv/domain";
import { afterEach, describe, expect, it } from "vitest";
import { efeitosDaMudanca } from "./efeitos.ts";
import { esquecerMemorias, memoriaDe, registrarRetrato } from "./memoriaDaPagina.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

function rodada(parcial: Partial<RodadaVisivel> = {}): RodadaVisivel {
  return {
    id: "r1",
    numero: 1,
    estado: "emAndamento",
    duracaoAmareloMs: 3000,
    escalados: ["ana", "pedro"],
    respondeu: [],
    respostas: {},
    resultado: null,
    desempateDe: null,
    ...parcial,
  };
}

function empate(empateDe: "pendente" | "dividido"): RodadaVisivel {
  return rodada({
    estado: "fechada",
    resultado: { tipo: "empate", vencedores: ["ana", "pedro"], ordem: [], empate: empateDe },
  });
}

function retratoJogo(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  return {
    tipo: "jogo",
    codigo: "K7M4Q",
    nomeJogo: "Noite",
    publico: "jogador",
    eu: "zeca",
    jogadores: [],
    pedidos: [],
    escalacao: ["ana", "pedro"],
    bloqueioJogar: null,
    empate: null,
    rodada: null,
    ultimosVencedores: [],
    placar: [],
    ...parcial,
  };
}

const meta = { conexao: 1, chegada: 0 };

afterEach(esquecerMemorias);

describe("efeitosDaMudanca", () => {
  it("CEN-21 · escalado fora da rodada toca escalado", () => {
    const m = memoriaDe("K7M4Q");
    const anterior = retratoJogo();
    const novo = retratoJogo({ escalacao: ["ana", "pedro", "zeca"] });
    expect(efeitosDaMudanca(anterior, novo, m)).toEqual([{ tipo: "som", som: "escalado" }]);
    // Com uma rodada já fechada no retrato, também vale (não está em andamento).
    const comFechada = retratoJogo({ rodada: empate("pendente") });
    const escalado = retratoJogo({ rodada: empate("pendente"), escalacao: ["zeca"] });
    expect(efeitosDaMudanca(comFechada, escalado, m)).toEqual([{ tipo: "som", som: "escalado" }]);
  });

  it("escalado durante a rodada espera o fim dela", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta);
    expect(
      registrarRetrato(
        m,
        retratoJogo({ rodada: rodada(), escalacao: ["ana", "pedro", "zeca"] }),
        meta,
      ),
    ).toEqual([]);
    expect(m.escaladoDurante).toBe("r1");
    expect(
      registrarRetrato(
        m,
        retratoJogo({
          rodada: rodada({ respondeu: ["ana"] }),
          escalacao: ["ana", "pedro", "zeca"],
        }),
        meta,
      ),
    ).toEqual([]);
    expect(
      registrarRetrato(
        m,
        retratoJogo({ rodada: empate("pendente"), escalacao: ["ana", "pedro", "zeca"] }),
        meta,
      ),
    ).toEqual([{ tipo: "som", som: "escalado" }]);
    // Depois do fim, não toca de novo.
    expect(
      registrarRetrato(
        m,
        retratoJogo({ rodada: empate("pendente"), escalacao: ["ana", "pedro", "zeca"] }),
        meta,
      ),
    ).toEqual([]);
  });

  it("E4 N2 · escalado durante a rodada não toca no amarelo da rodada seguinte", () => {
    const m = memoriaDe("K7M4Q");
    const escalacao = ["ana", "pedro", "zeca"];
    m.escaladoDurante = "r1";
    const anterior = retratoJogo({ rodada: rodada(), escalacao });
    // o fim da r1 não chegou (queda): o retrato seguinte já é a r2, com eu nela
    const novo = retratoJogo({
      rodada: rodada({ id: "r2", numero: 2, escalados: escalacao }),
      escalacao,
    });
    expect(efeitosDaMudanca(anterior, novo, m)).toEqual([]);
    expect(m.escaladoDurante).toBeNull();
  });

  it("escalado durante a rodada e tirado antes do fim não toca", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta);
    registrarRetrato(m, retratoJogo({ rodada: rodada(), escalacao: ["zeca"] }), meta);
    registrarRetrato(m, retratoJogo({ rodada: rodada(), escalacao: [] }), meta);
    expect(
      registrarRetrato(m, retratoJogo({ rodada: empate("pendente"), escalacao: [] }), meta),
    ).toEqual([]);
  });

  it("nada toca na carga inicial", () => {
    const m = memoriaDe("K7M4Q");
    const novo = retratoJogo({ escalacao: ["zeca"], rodada: empate("dividido"), eu: "ana" });
    expect(efeitosDaMudanca(null, novo, m)).toEqual([]);
    expect(registrarRetrato(m, novo, meta)).toEqual([]);
  });

  it("virada para dividido vista ao vivo dá confete e ganhou para o empatado", () => {
    const m = memoriaDe("K7M4Q");
    const pendente = retratoJogo({ eu: "ana", rodada: empate("pendente") });
    const dividido = retratoJogo({ eu: "ana", rodada: empate("dividido") });
    expect(efeitosDaMudanca(pendente, dividido, m)).toEqual([
      { tipo: "confete" },
      { tipo: "som", som: "ganhou" },
    ]);
    // Para quem não empatou, só confete.
    const pendenteZeca = retratoJogo({ rodada: empate("pendente") });
    const divididoZeca = retratoJogo({ rodada: empate("dividido") });
    expect(efeitosDaMudanca(pendenteZeca, divididoZeca, m)).toEqual([{ tipo: "confete" }]);
  });

  it("empate pendente não toca nada", () => {
    const m = memoriaDe("K7M4Q");
    const emAndamento = retratoJogo({ eu: "ana", rodada: rodada() });
    const pendente = retratoJogo({ eu: "ana", rodada: empate("pendente") });
    expect(efeitosDaMudanca(emAndamento, pendente, m)).toEqual([]);
    expect(efeitosDaMudanca(pendente, pendente, m)).toEqual([]);
  });

  it("retratos com eu diferente ou de outro tipo não se comparam", () => {
    const m = memoriaDe("K7M4Q");
    const outro = retratoJogo({ eu: "ana", escalacao: [] });
    const novo = retratoJogo({ escalacao: ["zeca"] });
    expect(efeitosDaMudanca(outro, novo, m)).toEqual([]);
    expect(efeitosDaMudanca({ tipo: "naoExiste" }, novo, m)).toEqual([]);
  });
});
