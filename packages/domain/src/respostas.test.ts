import { expect, test } from "vitest";
import { ultimaRodada } from "./consultas.ts";
import { reduzir } from "./jogo.ts";
import { calcularResultado } from "./resultado.ts";
import { proximoPrazo } from "./rodada.ts";
import {
  aplicar,
  conectou,
  desconectou,
  escalar,
  fecharSem,
  jogador,
  jogar,
  jogoCom,
  N,
  ORGANIZADOR,
  ok,
  parar,
  Q,
  responder,
  SISTEMA,
  sair,
  t,
  tique,
  tirarDoJogo,
} from "./teste/util.ts";
import type { EstadoJogo, Rodada } from "./tipos.ts";

/** Rodada `r1` iniciada em 0 com amarelo de 2400 ms: a trava fica em 0 + 2400 + 10000 + 3000. */
const PRAZO = 15400;

/** `bia` está no jogo, mas fora da escalação. */
function emRodada(ids: string[] = ["ana", "vo", "pedro"]): EstadoJogo {
  return aplicar(jogoCom([...ids, "bia"]), [
    [ORGANIZADOR, escalar(ids), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
  ]);
}

function rodadaAtual(estado: EstadoJogo): Rodada {
  const rodada = ultimaRodada(estado);
  if (rodada === null) throw new Error("Não há rodada.");
  return rodada;
}

test("CEN-28 · medir o tempo", () => {
  const e = emRodada();
  const saida = reduzir(e, jogador("ana"), responder("r1", t(312)), 3000);
  expect(saida).toEqual({
    ok: true,
    estado: expect.anything(),
    eventos: [
      { tipo: "respostaRecebida", rodadaId: "r1", participacaoId: "ana", resposta: t(312) },
    ],
  });
  const rodada = rodadaAtual(ok(saida));
  expect(rodada.respostas.ana).toEqual({ tipo: "tempo", ms: 312 });
  expect(rodada.estado).toBe("emAndamento");
});

test("CEN-29 · queimou", () => {
  const e = ok(reduzir(emRodada(), jogador("pedro"), responder("r1", Q), 1000));
  expect(rodadaAtual(e).respostas.pedro).toEqual({ tipo: "queimou" });
});

test("CEN-31 · chute rápido vale", () => {
  const e = ok(reduzir(emRodada(), jogador("ana"), responder("r1", t(80)), 2480));
  expect(rodadaAtual(e).respostas.ana).toEqual(t(80));
});

test("CEN-32 · não apertou", () => {
  const e = ok(reduzir(emRodada(), jogador("vo"), responder("r1", N), 12400));
  expect(rodadaAtual(e).respostas.vo).toEqual({ tipo: "naoApertou" });
});

test("CEN-33 · o último também precisa apertar", () => {
  const e = aplicar(emRodada(), [
    [jogador("pedro"), responder("r1", Q), 1000],
    [jogador("ana"), responder("r1", Q), 1500],
  ]);
  expect(rodadaAtual(e).estado).toBe("emAndamento");
  expect(rodadaAtual(e).resultado).toBeNull();

  const saida = reduzir(e, jogador("vo"), responder("r1", t(400)), 2800);
  const fechada = rodadaAtual(ok(saida));
  expect(fechada.estado).toBe("fechada");
  expect(fechada.fechadaEm).toBe(2800);
  expect(fechada.resultado).toMatchObject({ tipo: "vencedor", vencedores: ["vo"] });
  expect(saida.ok && saida.eventos.map((ev) => ev.tipo)).toEqual([
    "respostaRecebida",
    "rodadaFechada",
  ]);
});

test("CEN-35 · toque duplo", () => {
  const e = ok(reduzir(emRodada(), jogador("ana"), responder("r1", t(312)), 2800));
  expect(reduzir(e, jogador("ana"), responder("r1", t(290)), 2810)).toEqual({
    ok: false,
    recusa: { codigo: "respostaDuplicada" },
  });
  expect(reduzir(e, jogador("ana"), responder("r1", Q), 2810)).toEqual({
    ok: false,
    recusa: { codigo: "respostaDuplicada" },
  });
  expect(rodadaAtual(e).respostas.ana).toEqual(t(312));
});

test("CEN-56 · ninguém joga por outro", () => {
  const e = ok(reduzir(emRodada(), jogador("vo"), responder("r1", t(250)), 2700));
  const respostas = rodadaAtual(e).respostas;
  expect(Object.keys(respostas)).toEqual(["vo"]);
  expect(respostas.vo).toEqual(t(250));
  expect(reduzir(e, jogador("bia"), responder("r1", t(200)), 2700)).toEqual({
    ok: false,
    recusa: { codigo: "naoEscalado" },
  });
});

test("CEN-36 · parar a rodada", () => {
  const e = ok(reduzir(emRodada(), jogador("ana"), responder("r1", t(300)), 2800));
  const saida = reduzir(e, ORGANIZADOR, parar(), 5000);
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "rodadaParada", rodadaId: "r1" }]);
  const parada = rodadaAtual(ok(saida));
  expect(parada.estado).toBe("parada");
  expect(parada.fechadaEm).toBe(5000);
  expect(parada.resultado).toEqual({
    tipo: "parada",
    vencedores: [],
    ordem: [{ participacaoId: "ana", resposta: t(300), posicao: 1 }],
    empate: null,
  });

  expect(reduzir(ok(saida), ORGANIZADOR, parar(), 5100)).toEqual({
    ok: false,
    recusa: { codigo: "semRodada" },
  });
  expect(reduzir(ok(saida), jogador("vo"), responder("r1", t(400)), 5100)).toEqual({
    ok: false,
    recusa: { codigo: "rodadaFechada" },
  });
  expect(reduzir(jogoCom(["ana"]), ORGANIZADOR, parar(), 0)).toEqual({
    ok: false,
    recusa: { codigo: "semRodada" },
  });
});

test("CEN-37 · apertou e a internet caiu", () => {
  const e = aplicar(emRodada(), [
    [jogador("pedro"), desconectou(), 2650],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
    [jogador("pedro"), conectou(), 5650],
  ]);
  expect(rodadaAtual(e).estado).toBe("emAndamento");
  const fechado = ok(reduzir(e, jogador("pedro"), responder("r1", t(250)), 5700));
  const rodada = rodadaAtual(fechado);
  expect(rodada.respostas.pedro).toEqual(t(250));
  expect(rodada.estado).toBe("fechada");
  expect(rodada.resultado).toMatchObject({ tipo: "vencedor", vencedores: ["pedro"] });
});

test("CEN-38 · rodada espera quem caiu", () => {
  const e = aplicar(emRodada(), [
    [jogador("pedro"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
  ]);
  expect(rodadaAtual(e).estado).toBe("emAndamento");
  for (const agora of [PRAZO, PRAZO + 60000]) {
    const saida = reduzir(e, SISTEMA, tique(), agora);
    expect(saida).toEqual({ ok: true, estado: e, eventos: [] });
  }
});

test("CEN-39 · quem caiu volta", () => {
  const e = aplicar(emRodada(), [
    [jogador("pedro"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
    [SISTEMA, tique(), PRAZO],
    [jogador("pedro"), conectou(), 20000],
    [jogador("pedro"), responder("r1", N), 20100],
  ]);
  const rodada = rodadaAtual(e);
  expect(rodada.estado).toBe("fechada");
  expect(rodada.respostas.pedro).toEqual(N);
  expect(rodada.resultado).toMatchObject({ tipo: "vencedor", vencedores: ["ana"] });
});

test("CEN-39 · quem volta depois do prazo ganha a janela inteira (N15)", () => {
  const voltou = aplicar(emRodada(), [
    [jogador("pedro"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
    [jogador("pedro"), conectou(), PRAZO + 2000],
  ]);
  // a volta + amarelo + verde + folga (RN-20), e não mais a volta + folga
  const prazoDele = PRAZO + 2000 + PRAZO;
  expect(proximoPrazo(voltou)).toBe(prazoDele);

  const depoisDoTique = ok(reduzir(voltou, SISTEMA, tique(), PRAZO + 2000));
  expect(depoisDoTique).toEqual(voltou);
  const comTempo = ok(
    reduzir(depoisDoTique, jogador("pedro"), responder("r1", t(250)), PRAZO + 2500),
  );
  expect(rodadaAtual(comTempo).respostas.pedro).toEqual(t(250));
  expect(rodadaAtual(comTempo).resultado).toMatchObject({ vencedores: ["pedro"] });

  expect(ok(reduzir(voltou, SISTEMA, tique(), prazoDele - 1))).toEqual(voltou);
  const cortado = ok(reduzir(voltou, SISTEMA, tique(), prazoDele));
  expect(rodadaAtual(cortado).respostas.pedro).toEqual(N);
  expect(rodadaAtual(cortado).estado).toBe("fechada");
  expect(rodadaAtual(cortado).fechadaEm).toBe(prazoDele);
});

test("CEN-40 · fechar sem quem caiu", () => {
  const e = aplicar(emRodada(), [
    [jogador("pedro"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
  ]);
  const saida = reduzir(e, ORGANIZADOR, fecharSem("pedro"), 8000);
  const fechado = ok(saida);
  const rodada = rodadaAtual(fechado);
  expect(rodada.respostas.pedro).toEqual(N);
  expect(rodada.estado).toBe("fechada");
  expect(rodada.fechadaEm).toBe(8000);
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "respostaRecebida", rodadaId: "r1", participacaoId: "pedro", resposta: N },
    { tipo: "rodadaFechada", rodadaId: "r1", resultado: rodada.resultado },
  ]);

  const voltou = ok(reduzir(fechado, jogador("pedro"), conectou(), 9000));
  expect(reduzir(voltou, jogador("pedro"), responder("r1", t(250)), 9100)).toEqual({
    ok: false,
    recusa: { codigo: "rodadaFechada" },
  });
  expect(rodadaAtual(voltou).resultado).toEqual(rodada.resultado);

  expect(reduzir(fechado, ORGANIZADOR, fecharSem("pedro"), 8100)).toEqual({
    ok: false,
    recusa: { codigo: "semRodada" },
  });
  expect(reduzir(e, ORGANIZADOR, fecharSem("bia"), 8000)).toEqual({
    ok: false,
    recusa: { codigo: "naoEscalado" },
  });
  expect(reduzir(e, ORGANIZADOR, fecharSem("ana"), 8000)).toEqual({
    ok: false,
    recusa: { codigo: "respostaDuplicada" },
  });
});

test("trava de segurança só vale para quem está online", () => {
  const e = aplicar(emRodada(["ana", "vo", "pedro", "caio"]), [
    [jogador("vo"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
  ]);
  expect(reduzir(e, SISTEMA, tique(), PRAZO - 1)).toEqual({ ok: true, estado: e, eventos: [] });

  const saida = reduzir(e, SISTEMA, tique(), PRAZO);
  const rodada = rodadaAtual(ok(saida));
  expect(rodada.respostas.pedro).toEqual(N);
  expect(rodada.respostas.caio).toEqual(N);
  expect(rodada.respostas.vo).toBeUndefined();
  expect(rodada.estado).toBe("emAndamento");
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "respostaRecebida", rodadaId: "r1", participacaoId: "pedro", resposta: N },
    { tipo: "respostaRecebida", rodadaId: "r1", participacaoId: "caio", resposta: N },
  ]);
});

test("proximoPrazo aponta a trava", () => {
  const e = emRodada();
  expect(proximoPrazo(e)).toBe(PRAZO);
  expect(proximoPrazo(jogoCom(["ana", "vo"]))).toBeNull();

  const soOffline = aplicar(e, [
    [jogador("pedro"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
  ]);
  expect(proximoPrazo(soOffline)).toBeNull();

  const todos = ok(reduzir(soOffline, ORGANIZADOR, fecharSem("pedro"), 3000));
  expect(proximoPrazo(todos)).toBeNull();

  expect(proximoPrazo({ ...e, encerrado: true })).toBeNull();
});

test("proximoPrazo é o menor prazo entre os escalados online", () => {
  // Pedro (antes de Caio na escalação) volta 1 s antes da trava e ganha a janela inteira dali.
  const e = aplicar(emRodada(["ana", "pedro", "caio"]), [
    [jogador("pedro"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("pedro"), conectou(), PRAZO - 1000],
  ]);
  expect(proximoPrazo(e)).toBe(PRAZO);

  const saida = reduzir(e, SISTEMA, tique(), PRAZO);
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "respostaRecebida", rodadaId: "r1", participacaoId: "caio", resposta: N },
  ]);
  const depois = ok(saida);
  expect(rodadaAtual(depois).respostas.pedro).toBeUndefined();
  expect(proximoPrazo(depois)).toBe(PRAZO - 1000 + PRAZO);
});

test("resposta depois da rodada fechada é recusada", () => {
  const fechado = aplicar(emRodada(["ana", "vo"]), [
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
  ]);
  const resultado = rodadaAtual(fechado).resultado;
  expect(reduzir(fechado, jogador("vo"), responder("r1", t(100)), 3000)).toEqual({
    ok: false,
    recusa: { codigo: "rodadaFechada" },
  });
  expect(reduzir(fechado, jogador("vo"), responder("r9", t(100)), 3000)).toEqual({
    ok: false,
    recusa: { codigo: "semRodada" },
  });
  expect(rodadaAtual(fechado).resultado).toEqual(resultado);
});

test("resposta com tempo inválido", () => {
  const e = emRodada();
  for (const ms of [-1, 10001, 312.5, Number.NaN, Number.POSITIVE_INFINITY])
    expect(reduzir(e, jogador("ana"), responder("r1", t(ms)), 3000)).toEqual({
      ok: false,
      recusa: { codigo: "respostaInvalida" },
    });
  // o limite só é possível depois do amarelo e dos 10 s (S-05)
  const limite = ok(reduzir(e, jogador("ana"), responder("r1", t(10000)), 12400));
  expect(rodadaAtual(limite).respostas.ana).toEqual(t(10000));
  const zero = ok(reduzir(e, jogador("ana"), responder("r1", t(0)), 3000));
  expect(rodadaAtual(zero).respostas.ana).toEqual(t(0));
});

test("fecha uma vez só", () => {
  const e = aplicar(emRodada(["ana", "vo"]), [[jogador("ana"), responder("r1", t(312)), 2700]]);
  const saida = reduzir(e, jogador("vo"), responder("r1", t(540)), PRAZO);
  const fechado = ok(saida);
  expect(saida.ok && saida.eventos.filter((ev) => ev.tipo === "rodadaFechada")).toHaveLength(1);
  expect(reduzir(fechado, SISTEMA, tique(), PRAZO)).toEqual({
    ok: true,
    estado: fechado,
    eventos: [],
  });
  expect(reduzir(fechado, ORGANIZADOR, parar(), PRAZO)).toEqual({
    ok: false,
    recusa: { codigo: "semRodada" },
  });
  expect(rodadaAtual(fechado).resultado).toEqual(
    calcularResultado(["ana", "vo"], { ana: t(312), vo: t(540) }),
  );
});

test("removido no meio da rodada conta como não apertou", () => {
  const e = aplicar(emRodada(), [
    [jogador("pedro"), desconectou(), 1000],
    [jogador("ana"), responder("r1", t(312)), 2700],
    [jogador("vo"), responder("r1", t(540)), 2900],
  ]);
  const saida = reduzir(e, ORGANIZADOR, tirarDoJogo("pedro"), 6000);
  const fechado = ok(saida);
  const rodada = rodadaAtual(fechado);
  expect(rodada.respostas.pedro).toEqual(N);
  expect(rodada.estado).toBe("fechada");
  expect(rodada.fechadaEm).toBe(6000);
  expect(fechado.participacoes.pedro?.estado).toBe("removido");
  expect(saida.ok && saida.eventos.map((ev) => ev.tipo)).toEqual([
    "jogadorRemovido",
    "escalacaoMudou",
    "respostaRecebida",
    "rodadaFechada",
  ]);

  // Quem já respondeu mantém a resposta.
  const anaFora = ok(reduzir(e, ORGANIZADOR, tirarDoJogo("ana"), 6000));
  expect(rodadaAtual(anaFora).respostas.ana).toEqual(t(312));
  expect(rodadaAtual(anaFora).estado).toBe("emAndamento");
});

test("quem sai no meio da rodada conta como não apertou", () => {
  const e = ok(reduzir(emRodada(), jogador("ana"), responder("r1", t(312)), 2700));
  const saiu = ok(reduzir(e, jogador("pedro"), sair(), 3000));
  expect(rodadaAtual(saiu).respostas.pedro).toEqual(N);
  expect(rodadaAtual(saiu).estado).toBe("emAndamento");

  const fechado = ok(reduzir(saiu, jogador("vo"), responder("r1", t(540)), 3100));
  expect(rodadaAtual(fechado).estado).toBe("fechada");
  expect(rodadaAtual(fechado).resultado).toMatchObject({
    tipo: "vencedor",
    vencedores: ["ana"],
    ordem: [
      { participacaoId: "ana", posicao: 1 },
      { participacaoId: "vo", posicao: 2 },
      { participacaoId: "pedro", posicao: null },
    ],
  });

  // Fora da escalação, sair não mexe na rodada.
  const biaSaiu = ok(reduzir(e, jogador("bia"), sair(), 3000));
  expect(rodadaAtual(biaSaiu)).toEqual(rodadaAtual(e));
});
