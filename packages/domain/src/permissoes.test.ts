import { expect, test } from "vitest";
import { criarJogo, reduzir } from "./jogo.ts";
import { podeExecutar } from "./permissoes.ts";
import {
  aceitar,
  base,
  conectou,
  desconectou,
  desempatar,
  dividirEmpate,
  encerrar,
  escalar,
  fecharSem,
  jogador,
  jogar,
  jogoCom,
  ORGANIZADOR,
  ok,
  parar,
  pedir,
  recusar,
  renomear,
  renomearJogo,
  responder,
  SISTEMA,
  sair,
  t,
  tique,
  tirarDoJogo,
} from "./teste/util.ts";
import type { Comando } from "./tipos.ts";

const semPermissao = { ok: false, recusa: { codigo: "semPermissao" } };

const DA_MESA: Comando[] = [
  aceitar("zeca"),
  recusar("zeca"),
  tirarDoJogo("pedro"),
  escalar(["ana", "pedro"]),
  jogar("r1", 0.5),
  parar(),
  fecharSem("pedro"),
  desempatar("r2", 0.5),
  dividirEmpate(),
  encerrar(),
  renomearJogo("Ceia"),
];
const DO_JOGADOR: Comando[] = [responder("r1", t(300)), sair(), renomear("Aninha")];
const DE_PRESENCA: Comando[] = [conectou(), desconectou()];
const DO_SISTEMA: Comando[] = [pedir("p9", "id-p9", "Zeca"), tique()];
const TODOS = [...DA_MESA, ...DO_JOGADOR, ...DE_PRESENCA, ...DO_SISTEMA];

test("CEN-57 · só o organizador comanda", () => {
  const jogoPronto = jogoCom(["ana", "pedro"]);
  for (const c of [
    escalar(["ana", "pedro"]),
    jogar("r1", 0.5),
    parar(),
    tirarDoJogo("pedro"),
    aceitar("zeca"),
  ])
    expect(reduzir(jogoPronto, jogador("ana"), c, 0)).toEqual(semPermissao);
});

test("organizador não responde pela mesa nem pede entrada", () => {
  const e = jogoCom(["ana"]);
  expect(reduzir(e, ORGANIZADOR, responder("r1", t(300)), 0)).toEqual(semPermissao);
  expect(reduzir(e, ORGANIZADOR, pedir("p2", "id-org", "Natan", { organizador: true }), 0)).toEqual(
    semPermissao,
  );
});

test("pendente não responde nem renomeia", () => {
  const e = ok(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "Ana"), 0));
  for (const c of [responder("r1", t(300)), renomear("Aninha"), sair()])
    expect(reduzir(e, jogador("p1"), c, 0)).toEqual(semPermissao);
  // A presença em si é da Task 3; aqui só a permissão.
  for (const c of DE_PRESENCA) expect(podeExecutar(e, jogador("p1"), c)).toBe(true);
});

test("quem saiu não manda mais nada", () => {
  const e = ok(reduzir(jogoCom(["ana"]), jogador("ana"), sair(), 0));
  expect(reduzir(e, jogador("ana"), conectou(), 10)).toEqual(semPermissao);
  for (const c of TODOS) expect(podeExecutar(e, jogador("ana"), c)).toBe(false);
});

test("recusado, removido e inexistente não mandam nada", () => {
  const e = ok(
    reduzir(
      ok(reduzir(jogoCom(["ana", "pedro"]), SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 0)),
      ORGANIZADOR,
      recusar("zeca"),
      0,
    ),
  );
  const removido = ok(reduzir(e, ORGANIZADOR, tirarDoJogo("pedro"), 0));
  for (const c of TODOS) {
    expect(podeExecutar(removido, jogador("zeca"), c)).toBe(false);
    expect(podeExecutar(removido, jogador("pedro"), c)).toBe(false);
    expect(podeExecutar(removido, jogador("ninguem"), c)).toBe(false);
  }
});

test("matriz de permissões por ator", () => {
  const e = ok(reduzir(jogoCom(["ana"]), SISTEMA, pedir("p1", "id-p1", "Zeca"), 0));
  const permitidos = (ator: Parameters<typeof podeExecutar>[1]) =>
    TODOS.filter((c) => podeExecutar(e, ator, c)).map((c) => c.tipo);
  expect(permitidos(SISTEMA)).toEqual(["pedirEntrada", "tique"]);
  expect(permitidos(ORGANIZADOR)).toEqual(DA_MESA.map((c) => c.tipo));
  expect(permitidos(jogador("ana"))).toEqual([...DO_JOGADOR, ...DE_PRESENCA].map((c) => c.tipo));
  expect(permitidos(jogador("p1"))).toEqual(["conectou", "desconectou"]);
});

test("jogo encerrado recusa qualquer comando antes da permissão", () => {
  const encerrado = { ...jogoCom(["ana"]), encerrado: true };
  for (const ator of [SISTEMA, ORGANIZADOR, jogador("ana"), jogador("ninguem")])
    for (const c of TODOS)
      expect(reduzir(encerrado, ator, c, 0)).toEqual({
        ok: false,
        recusa: { codigo: "jogoEncerrado" },
      });
});

test("comando permitido de task futura ainda não está implementado", () => {
  const e = jogoCom(["ana"]);
  expect(() => reduzir(e, ORGANIZADOR, escalar(["ana"]), 0)).toThrow("não implementado");
  expect(() => reduzir(e, jogador("ana"), conectou(), 0)).toThrow("não implementado");
  expect(() => reduzir(e, SISTEMA, tique(), 0)).toThrow("não implementado");
});
