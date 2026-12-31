import { expect, test } from "vitest";
import { ultimaRodada } from "./consultas.ts";
import { reduzir } from "./jogo.ts";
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
  responder,
  SISTEMA,
  t,
  tique,
} from "./teste/util.ts";
import type { EstadoJogo, Rodada } from "./tipos.ts";

/** Rodada `r1` iniciada em 0 com amarelo de 2400 ms: a trava fica em 0 + 2400 + 10000 + 3000. */
const TRAVA = 15400;

/** Ana e Pedro na rodada; Pedro cai e volta 1 s depois do começo. */
function pedroVoltou(): EstadoJogo {
  return aplicar(jogoCom(["ana", "pedro"]), [
    [ORGANIZADOR, escalar(["ana", "pedro"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
    [jogador("pedro"), desconectou(), 500],
    [jogador("pedro"), conectou(), 1000],
  ]);
}

function rodadaAtual(estado: EstadoJogo): Rodada {
  const rodada = ultimaRodada(estado);
  if (rodada === null) throw new Error("Não há rodada.");
  return rodada;
}

test("quem volta de queda não tem prazo: o tempo chega depois da trava e vale", () => {
  const e = ok(reduzir(pedroVoltou(), SISTEMA, tique(), TRAVA + 60_000));
  expect(rodadaAtual(e).respostas.pedro).toBeUndefined();

  const saida = reduzir(e, jogador("pedro"), responder("r1", t(300)), TRAVA + 61_000);
  expect(saida.ok).toBe(true);
  expect(rodadaAtual(ok(saida)).respostas.pedro).toEqual(t(300));
});

test("quem não caiu continua cortado na trava", () => {
  const voltou = pedroVoltou();
  expect(proximoPrazo(voltou)).toBe(TRAVA);

  const e = ok(reduzir(voltou, SISTEMA, tique(), TRAVA));
  expect(rodadaAtual(e).respostas.ana).toEqual(N);
  expect(rodadaAtual(e).respostas.pedro).toBeUndefined();
  expect(proximoPrazo(e)).toBeNull();
});

test("quem volta e não responde segura a rodada até o fecharSem", () => {
  const e = ok(reduzir(pedroVoltou(), SISTEMA, tique(), TRAVA + 600_000));
  expect(rodadaAtual(e).estado).toBe("emAndamento");

  const fechado = ok(reduzir(e, ORGANIZADOR, fecharSem("pedro"), TRAVA + 600_100));
  expect(rodadaAtual(fechado).respostas.pedro).toEqual(N);
  expect(rodadaAtual(fechado).estado).toBe("fechada");
});
