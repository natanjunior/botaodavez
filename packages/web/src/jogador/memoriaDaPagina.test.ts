import type { Retrato, RodadaVisivel } from "@bdv/domain";
import { afterEach, describe, expect, it } from "vitest";
import {
  chaveDaMesa,
  chaveDoTelao,
  dispensarResultado,
  esquecerMemorias,
  memoriaDe,
  registrarRetrato,
  resultadoValendo,
} from "./memoriaDaPagina.ts";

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

function fechada(parcial: Partial<RodadaVisivel> = {}): RodadaVisivel {
  return rodada({
    estado: "fechada",
    resultado: { tipo: "ninguem", vencedores: [], ordem: [], empate: null },
    ...parcial,
  });
}

function retratoJogo(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  return {
    tipo: "jogo",
    codigo: "K7M4Q",
    nomeJogo: "Noite",
    publico: "jogador",
    eu: "ana",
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

const AGUARDANDO: Retrato = {
  tipo: "aguardando",
  codigo: "K7M4Q",
  nomeJogo: "Noite",
  nome: "Ana",
  avatar: { estilo: "x", semente: "y" },
};

const meta = (conexao: number, chegada = 0) => ({ conexao, chegada });

afterEach(esquecerMemorias);

describe("memoriaDaPagina", () => {
  it("a memória sobrevive a pedir de novo o mesmo código e separa os códigos", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo(), meta(1));
    expect(memoriaDe("K7M4Q")).toBe(m);
    expect(memoriaDe("K7M4Q").viuJogo).toBe(true);
    expect(memoriaDe("ABCDE")).not.toBe(m);
    expect(memoriaDe("ABCDE").viuJogo).toBe(false);
  });

  it("recém-aberta só antes do primeiro retrato jogo; aguardando e entrar não contam", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, AGUARDANDO, meta(1));
    registrarRetrato(m, { tipo: "entrar", codigo: "K7M4Q", nomeJogo: "Noite" }, meta(1));
    expect(m.viuJogo).toBe(false);
    expect(m.ultimoRetrato?.tipo).toBe("entrar");
    registrarRetrato(m, retratoJogo(), meta(1));
    expect(m.viuJogo).toBe(true);
    // Uma rodada que começa depois do primeiro retrato jogo não é "fora desta".
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta(1));
    expect(m.foraDesta.has("r1")).toBe(false);
  });

  it("rodada já em andamento no primeiro retrato jogo vai para foraDesta", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, AGUARDANDO, meta(1));
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta(1));
    expect(m.foraDesta.has("r1")).toBe(true);
    registrarRetrato(m, retratoJogo({ rodada: rodada({ id: "r2", numero: 2 }) }), meta(1));
    expect(m.foraDesta.has("r2")).toBe(false);
  });

  it("rodada vista em andamento nesta conexão revela; vista em outra conexão não", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo(), meta(1));
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta(1));
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(1));
    expect(m.revelar.get("r1")).toBe(true);

    registrarRetrato(m, retratoJogo({ rodada: rodada({ id: "r2" }) }), meta(1));
    // Caiu e a rodada fechou durante a queda: o primeiro retrato da conexão 2 já é o fechado.
    registrarRetrato(m, retratoJogo({ rodada: fechada({ id: "r2" }) }), meta(2));
    expect(m.revelar.get("r2")).toBe(false);
  });

  it("vista em andamento na conexão 1 e de novo na 2, fechada na 2: revela", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo(), meta(1));
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta(1));
    registrarRetrato(m, retratoJogo({ rodada: rodada({ respondeu: ["pedro"] }) }), meta(2));
    expect(m.vistasEmAndamento.get("r1")).toBe(2);
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(2));
    expect(m.revelar.get("r1")).toBe(true);
  });

  it("a chegada da rodada é a do primeiro retrato em andamento; retratos seguintes não a mudam", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo(), meta(1, 100));
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta(1, 200));
    registrarRetrato(m, retratoJogo({ rodada: rodada({ respondeu: ["pedro"] }) }), meta(1, 900));
    registrarRetrato(m, retratoJogo({ rodada: rodada({ respondeu: ["pedro"] }) }), meta(2, 1500));
    expect(m.chegadaDaRodada.get("r1")).toBe(200);
  });

  it("escalação muda depois do resultado: resultadoVencido, mesmo se voltar a ser a mesma", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta(1));
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(1));
    expect(m.escalacaoDoResultado.get("r1")).toEqual(["ana", "pedro"]);
    expect(m.resultadoVencido.has("r1")).toBe(false);
    registrarRetrato(m, retratoJogo({ rodada: fechada(), escalacao: ["ana", "zeca"] }), meta(1));
    expect(m.resultadoVencido.has("r1")).toBe(true);
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(1));
    expect(m.resultadoVencido.has("r1")).toBe(true);
    expect(m.escalacaoDoResultado.get("r1")).toEqual(["ana", "pedro"]);
  });

  it("registrar o mesmo retrato duas vezes não muda nada e não repete efeito", () => {
    const m = memoriaDe("K7M4Q");
    registrarRetrato(m, retratoJogo({ escalacao: [] }), meta(1));
    const escalado = retratoJogo({ escalacao: ["ana"] });
    expect(registrarRetrato(m, escalado, meta(1))).toEqual([{ tipo: "som", som: "escalado" }]);
    const antes = structuredClone({ ...m, ultimoRetrato: null });
    expect(registrarRetrato(m, escalado, meta(2, 999))).toEqual([]);
    expect({ ...m, ultimoRetrato: null }).toEqual(antes);
    expect(m.ultimoRetrato).toBe(escalado);
  });

  it("resultadoValendo sem ter visto a rodada em andamento (recarregar)", () => {
    const m = memoriaDe(chaveDaMesa("K7M4Q"));
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(1));
    expect(resultadoValendo(m, "r1", ["ana", "pedro"])).toBe(true);
    expect(resultadoValendo(m, "r2", ["ana", "pedro"])).toBe(false);
  });

  it("resultadoValendo falso depois de a escalação mudar, mesmo se voltar", () => {
    const m = memoriaDe(chaveDaMesa("K7M4Q"));
    registrarRetrato(m, retratoJogo({ rodada: rodada() }), meta(1));
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(1));
    expect(resultadoValendo(m, "r1", ["ana", "pedro"])).toBe(true);
    expect(resultadoValendo(m, "r1", ["ana"])).toBe(false);
    registrarRetrato(m, retratoJogo({ rodada: fechada(), escalacao: ["ana"] }), meta(1));
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(1));
    expect(resultadoValendo(m, "r1", ["ana", "pedro"])).toBe(false);
  });

  it("dispensarResultado marca a rodada como vencida de vez", () => {
    const m = memoriaDe(chaveDaMesa("K7M4Q"));
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(1));
    expect(resultadoValendo(m, "r1", ["ana", "pedro"])).toBe(true);
    dispensarResultado(m, "r1");
    expect(resultadoValendo(m, "r1", ["ana", "pedro"])).toBe(false);
    registrarRetrato(m, retratoJogo({ rodada: fechada() }), meta(2));
    expect(resultadoValendo(m, "r1", ["ana", "pedro"])).toBe(false);
  });

  it("as chaves da mesa e do telão não se misturam com a do jogador", () => {
    expect(chaveDaMesa("K7M4Q")).toBe("mesa:K7M4Q");
    expect(chaveDoTelao("K7M4Q")).toBe("telao:K7M4Q");
    const jogador = memoriaDe("K7M4Q");
    const mesa = memoriaDe(chaveDaMesa("K7M4Q"));
    const telao = memoriaDe(chaveDoTelao("K7M4Q"));
    expect(new Set([jogador, mesa, telao]).size).toBe(3);
    registrarRetrato(mesa, retratoJogo({ rodada: fechada() }), meta(1));
    expect(jogador.viuJogo).toBe(false);
    expect(telao.viuJogo).toBe(false);
  });
});
