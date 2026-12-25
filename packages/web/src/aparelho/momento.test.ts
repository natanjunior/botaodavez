import type { Retrato, RodadaVisivel } from "@bdv/domain";
import { expect, test } from "vitest";
import { livreNaMesa, livreNoCelular, livreNoTelao, semRodada } from "./momento.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const CAB = { codigo: "K7M4Q", nomeJogo: "Natal 2026" };

function jogo(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  return {
    tipo: "jogo",
    ...CAB,
    publico: "jogador",
    eu: "ana",
    jogadores: [],
    pedidos: [],
    escalacao: [],
    bloqueioJogar: null,
    empate: null,
    rodada: null,
    ultimosVencedores: [],
    placar: [],
    ...parcial,
  };
}

function rodada(estado: RodadaVisivel["estado"], escalados = ["ana", "pedro"]): RodadaVisivel {
  return {
    id: "r1",
    numero: 1,
    estado,
    duracaoAmareloMs: 1500,
    escalados,
    respondeu: [],
    respostas: {},
    resultado: null,
    desempateDe: null,
  };
}

const FIM: Retrato = {
  tipo: "fim",
  nomeJogo: "Natal 2026",
  placar: [],
  posicoes: [],
  melhorDaNoite: null,
  eu: "ana",
};

test("celular: livre na entrada, na sala e no resultado de quem não está escalado", () => {
  expect(livreNoCelular(null)).toBe(true);
  expect(livreNoCelular({ tipo: "entrar", ...CAB })).toBe(true);
  expect(
    livreNoCelular({
      tipo: "aguardando",
      ...CAB,
      nome: "Ana",
      avatar: { estilo: "fun-emoji", semente: "Ana" },
    }),
  ).toBe(true);
  expect(livreNoCelular({ tipo: "recusado", ...CAB })).toBe(true);
  expect(livreNoCelular({ tipo: "fora", motivo: "saiu", ...CAB })).toBe(true);
  expect(livreNoCelular({ tipo: "naoExiste" })).toBe(true);
  // sala: a escalação é de outros
  expect(livreNoCelular(jogo({ escalacao: ["pedro"] }))).toBe(true);
  // resultado de uma rodada em que eu joguei, mas não estou escalado para a próxima
  expect(livreNoCelular(jogo({ rodada: rodada("fechada"), escalacao: ["pedro"] }))).toBe(true);
});

test("celular: escalado nunca está livre, nem no resultado", () => {
  expect(livreNoCelular(jogo({ escalacao: ["ana"] }))).toBe(false);
  expect(livreNoCelular(jogo({ rodada: rodada("fechada"), escalacao: ["ana", "pedro"] }))).toBe(
    false,
  );
  expect(livreNoCelular(jogo({ rodada: rodada("parada"), escalacao: ["ana"] }))).toBe(false);
});

test("celular: ninguém está livre com rodada em andamento", () => {
  // nem o espectador (fora da rodada), nem quem não está escalado
  expect(livreNoCelular(jogo({ rodada: rodada("emAndamento", ["pedro"]) }))).toBe(false);
  expect(livreNoCelular(jogo({ rodada: rodada("emAndamento") }))).toBe(false);
  expect(livreNoCelular(jogo({ eu: null, rodada: rodada("emAndamento") }))).toBe(false);
});

test("celular: livre no FIM", () => {
  expect(livreNoCelular(FIM)).toBe(true);
});

test("mesa: só a rodada em andamento ocupa", () => {
  const mesa = { publico: "organizador" as const, eu: null };
  expect(livreNaMesa(null)).toBe(true);
  expect(livreNaMesa(jogo({ ...mesa, escalacao: ["ana", "pedro"] }))).toBe(true);
  expect(livreNaMesa(jogo({ ...mesa, rodada: rodada("fechada") }))).toBe(true);
  expect(livreNaMesa(jogo({ ...mesa, rodada: rodada("parada") }))).toBe(true);
  expect(livreNaMesa(FIM)).toBe(true);
  expect(livreNaMesa(jogo({ ...mesa, rodada: rodada("emAndamento") }))).toBe(false);
  expect(semRodada(jogo({ ...mesa, rodada: rodada("emAndamento") }))).toBe(false);
  expect(semRodada(jogo({ ...mesa, rodada: rodada("fechada") }))).toBe(true);
  expect(semRodada(null)).toBe(true);
  expect(semRodada(FIM)).toBe(true);
});

test("telão: rodada e revelação ocupam", () => {
  const telao = { publico: "telao" as const, eu: null };
  expect(livreNoTelao(null, false)).toBe(true);
  expect(livreNoTelao(jogo(telao), false)).toBe(true);
  expect(livreNoTelao(jogo({ ...telao, rodada: rodada("fechada") }), false)).toBe(true);
  expect(livreNoTelao(jogo({ ...telao, rodada: rodada("fechada") }), true)).toBe(false);
  expect(livreNoTelao(jogo({ ...telao, rodada: rodada("emAndamento") }), false)).toBe(false);
  expect(livreNoTelao(FIM, false)).toBe(true);
});
