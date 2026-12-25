import { expect, test } from "vitest";
import { retomar } from "./retomar.ts";
import {
  aplicar,
  conectou,
  desconectou,
  desempatar,
  disputar,
  escalar,
  jogador,
  jogar,
  jogoCom,
  ORGANIZADOR,
  responder,
  t,
} from "./teste/util.ts";

/** Ana já respondeu `t(250)`; Pedro ainda não. */
function rodadaPelaMetade() {
  return aplicar(jogoCom(["ana", "pedro"]), [
    [ORGANIZADOR, escalar(["ana", "pedro"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
    [jogador("ana"), responder("r1", t(250)), 3000],
  ]);
}

test("retomar põe todos offline sem mexer em vistoPorUltimo", () => {
  const antes = aplicar(jogoCom(["ana", "pedro"]), [
    [jogador("ana"), desconectou(), 100],
    [jogador("ana"), conectou(), 200],
  ]);

  const { estado } = retomar(antes, 5000);

  for (const id of ["ana", "pedro"]) {
    expect(estado.participacoes[id]?.presenca).toBe("offline");
    expect(estado.participacoes[id]?.presencaDesde).toBe(5000);
  }
  expect(estado.participacoes.ana?.vistoPorUltimo).toBe(100);
  expect(estado.participacoes.pedro?.vistoPorUltimo).toBeNull();
});

test("retomar não mexe em quem já estava offline", () => {
  const antes = aplicar(jogoCom(["ana", "pedro"]), [[jogador("ana"), desconectou(), 100]]);

  const { estado } = retomar(antes, 5000);

  expect(estado.participacoes.ana).toEqual(antes.participacoes.ana);
});

test("retomar para a rodada em andamento com a ordem de quem já respondeu", () => {
  const { estado, eventos } = retomar(rodadaPelaMetade(), 9000);

  const rodada = estado.rodadas[0];
  expect(rodada?.estado).toBe("parada");
  expect(rodada?.fechadaEm).toBe(9000);
  expect(rodada?.resultado?.tipo).toBe("parada");
  expect(rodada?.resultado?.ordem).toContainEqual({
    participacaoId: "ana",
    resposta: t(250),
    posicao: 1,
  });
  expect(eventos).toContainEqual({ tipo: "rodadaParada", rodadaId: "r1" });
});

test("retomar com desempate em andamento devolve o empate da original a pendente", () => {
  const empatado = disputar(jogoCom(["ana", "pedro"]), "r1", { ana: t(250), pedro: t(250) });
  const antes = aplicar(empatado, [[ORGANIZADOR, desempatar("r2", 0.45), 4000]]);
  expect(antes.rodadas[0]?.resultado?.empate).toBe("desempatado");

  const { estado } = retomar(antes, 9000);

  expect(estado.rodadas[0]?.resultado?.empate).toBe("pendente");
  expect(estado.rodadas[1]?.estado).toBe("parada");
});

test("retomar sem rodada em andamento só muda a presença", () => {
  const antes = disputar(jogoCom(["ana", "pedro"]), "r1", { ana: t(250), pedro: t(300) });

  const { estado, eventos } = retomar(antes, 9000);

  expect(estado.rodadas).toEqual(antes.rodadas);
  expect(estado.participacoes.ana?.presenca).toBe("offline");
  expect(eventos).toEqual([]);
});

test("retomar não emite presencaMudou", () => {
  const { eventos } = retomar(rodadaPelaMetade(), 9000);

  expect(eventos.map((e) => e.tipo)).toEqual(["rodadaParada"]);
});
