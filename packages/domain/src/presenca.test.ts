import { expect, test } from "vitest";
import { criarJogo, reduzir } from "./jogo.ts";
import {
  aplicar,
  base,
  conectou,
  desconectou,
  jogador,
  jogoCom,
  ok,
  pedir,
  SISTEMA,
} from "./teste/util.ts";

/** 21:40, em milissegundos desde o começo do dia. */
const AS_21_40 = (21 * 60 + 40) * 60_000;

test("CEN-18 · online e offline na mesa", () => {
  const caiu = ok(reduzir(jogoCom(["ana"]), jogador("ana"), desconectou(), 1000));
  expect(caiu.participacoes.ana?.presenca).toBe("offline");
  const voltou = ok(reduzir(caiu, jogador("ana"), conectou(), 7000));
  expect(voltou.participacoes.ana?.presenca).toBe("online");
});

test("CEN-65 · visto por último", () => {
  const saida = reduzir(jogoCom(["pedro"]), jogador("pedro"), desconectou(), AS_21_40);
  const e = ok(saida);
  expect(e.participacoes.pedro?.presenca).toBe("offline");
  expect(e.participacoes.pedro?.vistoPorUltimo).toBe(AS_21_40);
  expect(saida.ok && saida.eventos).toEqual([
    {
      tipo: "presencaMudou",
      participacaoId: "pedro",
      de: "online",
      para: "offline",
      em: AS_21_40,
    },
  ]);
});

test("presencaDesde marca a última mudança", () => {
  const caiu = ok(reduzir(jogoCom(["ana"]), jogador("ana"), desconectou(), 1000));
  expect(caiu.participacoes.ana?.presencaDesde).toBe(1000);
  const saida = reduzir(caiu, jogador("ana"), conectou(), 7000);
  const voltou = ok(saida);
  expect(voltou.participacoes.ana?.presencaDesde).toBe(7000);
  expect(voltou.participacoes.ana?.vistoPorUltimo).toBe(1000);
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "presencaMudou", participacaoId: "ana", de: "offline", para: "online", em: 7000 },
  ]);
});

test("mesmo estado não gera evento", () => {
  const online = jogoCom(["ana"]);
  expect(reduzir(online, jogador("ana"), conectou(), 500)).toEqual({
    ok: true,
    estado: online,
    eventos: [],
  });
  const offline = aplicar(online, [[jogador("ana"), desconectou(), 1000]]);
  expect(reduzir(offline, jogador("ana"), desconectou(), 2000)).toEqual({
    ok: true,
    estado: offline,
    eventos: [],
  });
});

test("pendente também tem presença", () => {
  const pendente = ok(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "Ana"), 0));
  const e = ok(reduzir(pendente, jogador("p1"), desconectou(), 1000));
  expect(e.participacoes.p1?.presenca).toBe("offline");
  expect(e.participacoes.p1?.estado).toBe("pendente");
});
