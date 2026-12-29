/** A volta de queda pela RN-20 (N15) e o anti-trapaça barato (S-05), com o relógio no `agora`. */
import { expect, test } from "vitest";
import { ultimaRodada } from "./consultas.ts";
import { reduzir } from "./jogo.ts";
import { MARGEM_ANTITRAPACA_MS, proximoPrazo } from "./rodada.ts";
import {
  aplicar,
  conectou,
  desconectou,
  escalar,
  jogador,
  jogar,
  jogoCom,
  N,
  ORGANIZADOR,
  ok,
  Q,
  responder,
  SISTEMA,
  t,
  tique,
} from "./teste/util.ts";
import type { EstadoJogo, Rodada } from "./tipos.ts";

/** Sorteio 0.45: amarelo de 2400 ms; verde de 10 s; folga de 3 s. */
const AMARELO = 2400;
const VERDE = 10_000;
const FOLGA = 3000;
const JANELA = AMARELO + VERDE + FOLGA;

function rodadaAtual(estado: EstadoJogo): Rodada {
  const r = ultimaRodada(estado);
  if (r === null) throw new Error("sem rodada");
  return r;
}

/**
 * Ana e Pedro escalados e a rodada começa em 0. O JOGAR exige os dois online, então "offline no
 * início" é montado à mão: quem está em `offline` fica sem entrega e offline desde 0 (o estado de
 * quem o servidor já via caído quando a rodada saiu).
 */
function emRodada(offline: string[] = []): EstadoJogo {
  const e = aplicar(jogoCom(["ana", "pedro"], -1000), [
    [ORGANIZADOR, escalar(["ana", "pedro"]), -100],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
  ]);
  const rodada = rodadaAtual(e);
  const entregas = { ...rodada.entregas };
  const participacoes = { ...e.participacoes };
  for (const id of offline) {
    delete entregas[id];
    const p = participacoes[id];
    if (p !== undefined) participacoes[id] = { ...p, presenca: "offline", presencaDesde: 0 };
  }
  return { ...e, participacoes, rodadas: [{ ...rodada, entregas }] };
}

/** O tique não registra nada de Pedro. */
function naoCorta(estado: EstadoJogo, agora: number): void {
  const depois = ok(reduzir(estado, SISTEMA, tique(), agora));
  expect(rodadaAtual(depois).respostas.pedro).toBeUndefined();
}

function corta(estado: EstadoJogo, agora: number): void {
  const depois = ok(reduzir(estado, SISTEMA, tique(), agora));
  expect(rodadaAtual(depois).respostas.pedro).toEqual(N);
}

test("N15 · offline no início e volta em 5 s: prazo = volta + amarelo + verde + folga", () => {
  const e = aplicar(emRodada(["pedro"]), [
    [jogador("ana"), responder("r1", t(300)), AMARELO + 400],
    [jogador("pedro"), conectou(), 5000],
  ]);
  expect(rodadaAtual(e).entregas?.pedro).toEqual({ primeira: 5000, ultima: 5000 });
  expect(proximoPrazo(e)).toBe(5000 + JANELA);
  naoCorta(e, 5000 + JANELA - 1);
  corta(e, 5000 + JANELA);
});

test("N15 · online no início para o servidor, rodada não entregue, volta em 5 s: nenhum corte antes de volta + amarelo + verde", () => {
  // o servidor só percebe a queda depois do JOGAR (o socket estava morto sem ele saber)
  const e = aplicar(emRodada(), [
    [jogador("ana"), responder("r1", t(300)), AMARELO + 400],
    [jogador("pedro"), desconectou(), 3000],
    [jogador("pedro"), conectou(), 5000],
  ]);
  naoCorta(e, 5000 + AMARELO + VERDE - 1);
  expect(proximoPrazo(e)).toBe(5000 + JANELA);
  // e ele joga com o tempo medido da página, contado do JOGAR (a primeira entrega)
  const jogou = ok(reduzir(e, jogador("pedro"), responder("r1", t(800)), 5000 + AMARELO + 800));
  expect(rodadaAtual(jogou).respostas.pedro).toEqual(t(800));
});

test("caiu depois de receber: prazo contado do último conectou, com folga", () => {
  const e = aplicar(emRodada(), [
    [jogador("ana"), responder("r1", t(300)), AMARELO + 400],
    [jogador("pedro"), desconectou(), 3000],
    [jogador("pedro"), conectou(), 4000],
    [jogador("pedro"), desconectou(), 6000],
    [jogador("pedro"), conectou(), 9000],
  ]);
  expect(rodadaAtual(e).entregas?.pedro).toEqual({ primeira: 0, ultima: 9000 });
  expect(proximoPrazo(e)).toBe(9000 + JANELA);
});

test("nunca corta quem ainda está no amarelo ou no verde local", () => {
  // a página recebeu a rodada no conectou: amarelo e verde dela contam dali
  const e = aplicar(emRodada(["pedro"]), [[jogador("pedro"), conectou(), 8000]]);
  for (let agora = 8000; agora < 8000 + AMARELO + VERDE; agora += 500) naoCorta(e, agora);
  // e quem nunca caiu tem a trava da rodada de sempre
  const semQueda = emRodada();
  expect(proximoPrazo(semQueda)).toBe(JANELA);
  naoCorta(semQueda, AMARELO + VERDE);
});

test("a conta não usa mais presencaDesde", () => {
  const e = emRodada();
  const absurdo: EstadoJogo = {
    ...e,
    participacoes: {
      ...e.participacoes,
      pedro: {
        ...(e.participacoes.pedro as EstadoJogo["participacoes"][string]),
        presencaDesde: 9e12,
      },
    },
  };
  expect(proximoPrazo(absurdo)).toBe(proximoPrazo(e));
});

test("S-05 · ms 0 logo depois do JOGAR é recusado", () => {
  const e = emRodada();
  expect(reduzir(e, jogador("ana"), responder("r1", t(0)), 10)).toEqual({
    ok: false,
    recusa: { codigo: "respostaInvalida" },
  });
  // nem um tempo grande cedo demais
  expect(reduzir(e, jogador("ana"), responder("r1", t(5000)), AMARELO + 1000)).toEqual({
    ok: false,
    recusa: { codigo: "respostaInvalida" },
  });
});

test("o honesto passa, com e sem volta atrasada", () => {
  const e = emRodada();
  // na conta exata, com a margem
  const exato = AMARELO + 300 - MARGEM_ANTITRAPACA_MS;
  expect(
    rodadaAtual(ok(reduzir(e, jogador("ana"), responder("r1", t(300)), exato))).respostas.ana,
  ).toEqual(t(300));
  expect(reduzir(e, jogador("ana"), responder("r1", t(300)), exato - 1).ok).toBe(false);
  // quem recebeu a rodada só no conectou conta dali
  const atrasado = aplicar(emRodada(["pedro"]), [[jogador("pedro"), conectou(), 6000]]);
  expect(reduzir(atrasado, jogador("pedro"), responder("r1", t(200)), 6000 + 500).ok).toBe(false);
  const passou = ok(
    reduzir(atrasado, jogador("pedro"), responder("r1", t(200)), 6000 + AMARELO + 250),
  );
  expect(rodadaAtual(passou).respostas.pedro).toEqual(t(200));
});

test("apertou, caiu e reenvia depois de reconectar: passa (conta pela primeira entrega)", () => {
  const e = aplicar(emRodada(), [
    [jogador("pedro"), desconectou(), AMARELO + 500],
    [jogador("pedro"), conectou(), AMARELO + 4000],
  ]);
  // mediu 400 ms antes de cair; o reenvio sai logo depois da volta
  const reenvio = ok(reduzir(e, jogador("pedro"), responder("r1", t(400)), AMARELO + 4010));
  expect(rodadaAtual(reenvio).respostas.pedro).toEqual(t(400));
});

test("queimou e naoApertou não passam pela conta", () => {
  const e = emRodada();
  const queimou = ok(reduzir(e, jogador("ana"), responder("r1", Q), 5));
  expect(rodadaAtual(queimou).respostas.ana).toEqual(Q);
  const naoApertou = ok(reduzir(e, jogador("pedro"), responder("r1", N), 5));
  expect(rodadaAtual(naoApertou).respostas.pedro).toEqual(N);
});

test("sem entrega (nunca recebeu a rodada), o tempo é recusado", () => {
  const e = emRodada(["pedro"]);
  expect(rodadaAtual(e).entregas?.pedro).toBeUndefined();
  expect(reduzir(e, jogador("pedro"), responder("r1", t(200)), 60_000)).toEqual({
    ok: false,
    recusa: { codigo: "respostaInvalida" },
  });
});
