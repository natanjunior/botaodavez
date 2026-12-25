import { expect, test } from "vitest";
import { placar, posicoesDoPlacar } from "./placar.ts";
import {
  aceitar,
  aplicar,
  disputar,
  jogador,
  jogar,
  jogoCom,
  N,
  ORGANIZADOR,
  parar,
  pedir,
  Q,
  renomear,
  responder,
  SISTEMA,
  sair,
  t,
  tirarDoJogo,
} from "./teste/util.ts";
import type { EstadoJogo } from "./tipos.ts";

/** Pede entrada e é aceito. */
function entrar(
  estado: EstadoJogo,
  participacaoId: string,
  identidade: string,
  nome: string,
): EstadoJogo {
  return aplicar(estado, [
    [SISTEMA, pedir(participacaoId, identidade, nome), 100],
    [ORGANIZADOR, aceitar(participacaoId), 100],
  ]);
}

/** `vencedor` ganha uma rodada de `ana` por rodada id. */
function vencer(estado: EstadoJogo, vencedor: string, rodadaIds: string[]): EstadoJogo {
  return rodadaIds.reduce(
    (atual, id) => disputar(atual, id, { [vencedor]: t(300), ana: t(900) }),
    estado,
  );
}

function linhas(estado: EstadoJogo): [string, number][] {
  return placar(estado).map((i) => [i.nome, i.vitorias]);
}

test("placar conta o melhor tempo das rodadas fechadas", () => {
  const fechadas = disputar(
    disputar(jogoCom(["caio", "bia", "ana", "alvaro", "duda"]), "r1", {
      ana: t(400),
      bia: t(500),
      caio: N,
    }),
    "r2",
    { ana: t(600), bia: t(350), caio: Q },
  );
  const e = aplicar(fechadas, [
    [ORGANIZADOR, jogar("r3", 0.45), 4000],
    [jogador("ana"), responder("r3", t(90)), 7000],
    [ORGANIZADOR, parar(), 7100],
  ]);
  const avatar = (semente: string) => ({ estilo: "fun-emoji", semente });
  expect(placar(e)).toEqual([
    { participacaoId: "bia", nome: "Bia", avatar: avatar("Bia"), vitorias: 1, melhorMs: 350 },
    { participacaoId: "ana", nome: "Ana", avatar: avatar("Ana"), vitorias: 1, melhorMs: 400 },
    {
      participacaoId: "alvaro",
      nome: "Alvaro",
      avatar: avatar("Alvaro"),
      vitorias: 0,
      melhorMs: null,
    },
    { participacaoId: "caio", nome: "Caio", avatar: avatar("Caio"), vitorias: 0, melhorMs: null },
    { participacaoId: "duda", nome: "Duda", avatar: avatar("Duda"), vitorias: 0, melhorMs: null },
  ]);
});

test("placar: tempo vem antes de sem tempo e o nome desempata em pt-BR", () => {
  const e = entrar(
    entrar(
      disputar(jogoCom(["zeca", "bia"]), "r1", { zeca: t(300), bia: t(400) }),
      "x",
      "i1",
      "Caio",
    ),
    "y",
    "i2",
    "Álvaro",
  );
  expect(linhas(e)).toEqual([
    ["Zeca", 1],
    ["Bia", 0],
    ["Álvaro", 0],
    ["Caio", 0],
  ]);
});

test("RN-66 · voltar pelo mesmo celular recupera vitórias", () => {
  const tres = vencer(jogoCom(["ana", "zeca"]), "zeca", ["r1", "r2", "r3"]);
  const fora = aplicar(tres, [[ORGANIZADOR, tirarDoJogo("zeca"), 50]]);
  expect(linhas(fora)).toEqual([["Ana", 0]]);

  const pendente = aplicar(fora, [[SISTEMA, pedir("zeca2", "id-zeca", "Zeca"), 100]]);
  expect(linhas(pendente)).toEqual([["Ana", 0]]);

  const voltou = aplicar(pendente, [[ORGANIZADOR, aceitar("zeca2"), 100]]);
  expect(placar(voltou)[0]).toMatchObject({
    participacaoId: "zeca2",
    nome: "Zeca",
    vitorias: 3,
    melhorMs: 300,
  });
  expect(placar(voltou)).toHaveLength(2);

  // Vitórias de antes e de depois da volta somam na mesma linha.
  expect(linhas(vencer(voltou, "zeca2", ["r4"]))[0]).toEqual(["Zeca", 4]);
});

test("CEN-15 · identidade nova começa com zero", () => {
  const antiga = entrar(jogoCom(["ana"]), "rosa1", "id-rosa1", "Tia Rosa");
  const duas = vencer(antiga, "rosa1", ["r1", "r2"]);
  const fora = aplicar(duas, [[ORGANIZADOR, tirarDoJogo("rosa1"), 50]]);
  const nova = entrar(fora, "rosa2", "id-rosa2", "Tia Rosa");
  expect(linhas(nova)).toEqual([
    ["Ana", 0],
    ["Tia Rosa", 0],
  ]);
});

test("quem saiu não aparece no placar", () => {
  const uma = vencer(jogoCom(["ana", "pedro"]), "pedro", ["r1"]);
  const saiu = aplicar(uma, [[jogador("pedro"), sair(), 50]]);
  expect(linhas(saiu)).toEqual([["Ana", 0]]);
  expect(linhas(entrar(saiu, "pedro2", "id-pedro", "Pedro"))).toEqual([
    ["Pedro", 1],
    ["Ana", 0],
  ]);
});

test("CEN-64 · trocar o nome mantém as vitórias", () => {
  const uma = disputar(jogoCom(["ana", "vo"]), "r1", { ana: t(300), vo: t(400) });
  const e = aplicar(uma, [[jogador("ana"), renomear("Aninha"), 4000]]);
  expect(placar(e)[0]).toMatchObject({
    participacaoId: "ana",
    nome: "Aninha",
    avatar: { estilo: "fun-emoji", semente: "Aninha" },
    vitorias: 1,
  });
});

const linhaDe = (vitorias: number, melhorMs: number | null) => ({ vitorias, melhorMs });

test("posições 1º, 1º, 3º com empate de vitórias e melhor tempo", () => {
  expect(posicoesDoPlacar([linhaDe(2, 300), linhaDe(2, 300), linhaDe(1, 250)])).toEqual([1, 1, 3]);
});

test("mesmas vitórias e tempos diferentes não empatam", () => {
  expect(posicoesDoPlacar([linhaDe(2, 300), linhaDe(2, 310)])).toEqual([1, 2]);
});

test("sem tempo dos dois empata", () => {
  expect(posicoesDoPlacar([linhaDe(0, null), linhaDe(0, null), linhaDe(0, null)])).toEqual([
    1, 1, 1,
  ]);
});

test("lista vazia", () => {
  expect(posicoesDoPlacar([])).toEqual([]);
});
