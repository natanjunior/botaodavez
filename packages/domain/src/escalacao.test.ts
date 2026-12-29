import { expect, test } from "vitest";
import { ultimaRodada } from "./consultas.ts";
import { criarJogo, reduzir } from "./jogo.ts";
import { bloqueioJogar, indisponiveis } from "./rodada.ts";
import {
  aceitar,
  aplicar,
  base,
  conectou,
  desconectou,
  escalar,
  jogador,
  jogar,
  jogoCom,
  ORGANIZADOR,
  ok,
  pedir,
  SISTEMA,
} from "./teste/util.ts";
import type { EstadoJogo, ResultadoRodada, Rodada } from "./tipos.ts";

/** Jogo com os ids `ativo` e todos eles escalados. */
function jogoEscalado(ids: string[]): EstadoJogo {
  return ok(reduzir(jogoCom(ids), ORGANIZADOR, escalar(ids), 0));
}

function rodadaAtual(estado: EstadoJogo): Rodada {
  const rodada = ultimaRodada(estado);
  if (rodada === null) throw new Error("Não há rodada.");
  return rodada;
}

/** O fechamento é da Task 5: aqui a última rodada é fechada à mão. */
function fecharAMao(estado: EstadoJogo, resultado: ResultadoRodada | null = null): EstadoJogo {
  const rodada: Rodada = { ...rodadaAtual(estado), estado: "fechada", fechadaEm: 50, resultado };
  return { ...estado, rodadas: [...estado.rodadas.slice(0, -1), rodada] };
}

test("CEN-20 · mínimo de 2", () => {
  const e = ok(reduzir(jogoCom(["ana", "bia"]), ORGANIZADOR, escalar(["ana"]), 0));
  expect(reduzir(e, ORGANIZADOR, jogar("r1", 0.45), 10)).toEqual({
    ok: false,
    recusa: { codigo: "minimoDois" },
  });
  expect(bloqueioJogar(e)).toEqual({ codigo: "minimoDois" });
  expect(bloqueioJogar(e, [])).toEqual({ codigo: "minimoDois" });
  expect(bloqueioJogar(e, ["ana", "bia"])).toBeNull();
});

test("CEN-22 · escalado offline antes de jogar", () => {
  const offline = aplicar(jogoEscalado(["ana", "bia", "caio"]), [
    [jogador("ana"), desconectou(), 5],
  ]);
  expect(indisponiveis(offline)).toEqual(["ana"]);
  expect(reduzir(offline, ORGANIZADOR, jogar("r1", 0.45), 10)).toEqual({
    ok: false,
    recusa: { codigo: "escaladoIndisponivel", ids: ["ana"] },
  });

  const voltou = aplicar(offline, [[jogador("ana"), conectou(), 8]]);
  expect(reduzir(voltou, ORGANIZADOR, jogar("r1", 0.45), 10).ok).toBe(true);

  // "JOGAR SEM A ANA"
  const semAna = aplicar(offline, [
    [ORGANIZADOR, escalar(["bia", "caio"]), 9],
    [ORGANIZADOR, jogar("r1", 0.45), 10],
  ]);
  expect(rodadaAtual(semAna).escalados).toEqual(["bia", "caio"]);
});

test("escalar aceita quem está offline e tirar alguém não depende da presença dos outros", () => {
  const e = aplicar(jogoEscalado(["ana", "bia", "caio"]), [[jogador("ana"), desconectou(), 5]]);
  expect(reduzir(e, ORGANIZADOR, escalar(["ana", "bia"]), 10).ok).toBe(true);
});

test("indisponiveis aponta offline, quem não está ativo e id desconhecido", () => {
  const e = aplicar(jogoCom(["ana", "bia"]), [
    [SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 1],
    [jogador("bia"), desconectou(), 5],
  ]);
  expect(indisponiveis(e, ["ana", "bia", "zeca", "nada"])).toEqual(["bia", "zeca", "nada"]);
});

test("CEN-24 · uma rodada por vez", () => {
  const e = ok(reduzir(jogoEscalado(["ana", "bia"]), ORGANIZADOR, jogar("r1", 0.45), 10));
  const recusado = { ok: false, recusa: { codigo: "rodadaEmAndamento" } };
  expect(reduzir(e, ORGANIZADOR, jogar("r2", 0.45), 11)).toEqual(recusado);
  // a mesma mensagem duas vezes (B-06)
  expect(reduzir(e, ORGANIZADOR, jogar("r1", 0.45), 11)).toEqual(recusado);
  expect(bloqueioJogar(e)).toEqual({ codigo: "rodadaEmAndamento" });
  expect(e.rodadas).toHaveLength(1);
});

test("jogar repetido depois da rodada fechada é recusado com rodadaFechada", () => {
  const e = fecharAMao(
    ok(reduzir(jogoEscalado(["ana", "bia"]), ORGANIZADOR, jogar("r1", 0.45), 10)),
  );
  expect(reduzir(e, ORGANIZADOR, jogar("r1", 0.45), 60)).toEqual({
    ok: false,
    recusa: { codigo: "rodadaFechada" },
  });
  const proxima = ok(reduzir(e, ORGANIZADOR, jogar("r2", 0.45), 60));
  expect(rodadaAtual(proxima).numero).toBe(2);
});

test("jogar de novo com empate pendente marca o empate como ignorado", () => {
  const empate: ResultadoRodada = {
    tipo: "empate",
    vencedores: ["ana", "bia"],
    ordem: [],
    empate: "pendente",
  };
  const e = fecharAMao(
    ok(reduzir(jogoEscalado(["ana", "bia"]), ORGANIZADOR, jogar("r1", 0.45), 10)),
    empate,
  );
  const depois = ok(reduzir(e, ORGANIZADOR, jogar("r2", 0.45), 60));
  expect(depois.rodadas[0]?.resultado).toEqual({ ...empate, empate: "ignorado" });
  expect(depois.rodadas).toHaveLength(2);
  expect(e.rodadas[0]?.resultado?.empate).toBe("pendente");
});

test("CEN-25 · amarelo direto, sem contagem", () => {
  const e = jogoEscalado(["ana", "bia"]);
  const saida = reduzir(e, ORGANIZADOR, jogar("r1", 0.45), 10);
  expect(saida.ok && saida.eventos).toEqual([
    {
      tipo: "rodadaComecou",
      rodadaId: "r1",
      numero: 1,
      duracaoAmareloMs: 2400,
      escalados: ["ana", "bia"],
      desempateDe: null,
    },
  ]);
  expect(rodadaAtual(ok(saida))).toEqual({
    id: "r1",
    numero: 1,
    escalados: ["ana", "bia"],
    duracaoAmareloMs: 2400,
    iniciadaEm: 10,
    respostas: {},
    estado: "emAndamento",
    fechadaEm: null,
    resultado: null,
    desempateDe: null,
    entregas: { ana: { primeira: 10, ultima: 10 }, bia: { primeira: 10, ultima: 10 } },
  });
});

test("CEN-21 · aviso de escalado", () => {
  const e = jogoCom(["ana", "bia", "caio"]);
  const primeira = reduzir(e, ORGANIZADOR, escalar(["bia", "ana", "bia"]), 0);
  expect(primeira.ok && primeira.eventos).toEqual([
    { tipo: "escalacaoMudou", escalacao: ["bia", "ana"], novos: ["bia", "ana"] },
  ]);
  const segunda = reduzir(ok(primeira), ORGANIZADOR, escalar(["ana", "caio"]), 1);
  expect(segunda.ok && segunda.eventos).toEqual([
    { tipo: "escalacaoMudou", escalacao: ["ana", "caio"], novos: ["caio"] },
  ]);
  expect(ok(segunda).escalacao).toEqual(["ana", "caio"]);
});

test("pendente não pode ser escalado", () => {
  const e = aplicar(jogoCom(["ana"]), [[SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 1]]);
  expect(reduzir(e, ORGANIZADOR, escalar(["ana", "zeca", "nada", "zeca"]), 2)).toEqual({
    ok: false,
    recusa: { codigo: "participacaoInexistente", ids: ["zeca", "nada"] },
  });
});

test("escalar no meio da rodada vale para a próxima", () => {
  const e = aplicar(jogoCom(["ana", "bia", "caio"]), [
    [ORGANIZADOR, escalar(["ana", "bia"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 10],
    [ORGANIZADOR, escalar(["bia", "caio"]), 20],
  ]);
  expect(rodadaAtual(e).escalados).toEqual(["ana", "bia"]);
  expect(e.escalacao).toEqual(["bia", "caio"]);
});

test("CEN-17 · chegou no meio da rodada", () => {
  const e = aplicar(jogoEscalado(["ana", "bia"]), [
    [ORGANIZADOR, jogar("r1", 0.45), 10],
    [SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 20],
    [ORGANIZADOR, aceitar("zeca"), 30],
  ]);
  expect(e.participacoes.zeca?.estado).toBe("ativo");
  expect(rodadaAtual(e).escalados).toEqual(["ana", "bia"]);

  const proxima = aplicar(fecharAMao(e), [
    [ORGANIZADOR, escalar(["ana", "bia", "zeca"]), 60],
    [ORGANIZADOR, jogar("r2", 0.45), 70],
  ]);
  expect(rodadaAtual(proxima).escalados).toEqual(["ana", "bia", "zeca"]);
});

test("CEN-23 · o organizador também joga", () => {
  const e = aplicar(criarJogo(base), [
    [SISTEMA, pedir("natan", "id-natan", "Natan", { organizador: true }), 0],
    [SISTEMA, pedir("ana", "id-ana", "Ana"), 1],
    [ORGANIZADOR, aceitar("ana"), 2],
    [ORGANIZADOR, escalar(["natan", "ana"]), 3],
    [ORGANIZADOR, jogar("r1", 0.45), 4],
  ]);
  expect(rodadaAtual(e).escalados).toContain("natan");
});
