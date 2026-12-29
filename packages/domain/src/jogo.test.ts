import { expect, test } from "vitest";
import { ultimaRodada } from "./consultas.ts";
import { confirmaApagar, reduzir } from "./jogo.ts";
import { projetar } from "./projecao.ts";
import { proximoPrazo } from "./rodada.ts";
import {
  aceitar,
  aplicar,
  conectou,
  desempatar,
  disputar,
  encerrar,
  escalar,
  jogador,
  jogar,
  jogoCom,
  ORGANIZADOR,
  ok,
  pedir,
  renomearJogo,
  responder,
  SISTEMA,
  t,
  tique,
} from "./teste/util.ts";
import type { EstadoJogo, Rodada, Saida } from "./tipos.ts";

function rodada(estado: EstadoJogo, id: string): Rodada {
  const r = estado.rodadas.find((x) => x.id === id);
  if (r === undefined) throw new Error(`Rodada ${id} não existe.`);
  return r;
}

const ENCERRADO: Saida = { ok: false, recusa: { codigo: "jogoEncerrado" } };

test("CEN-54 · encerrar com uma rodada em andamento: ela fica parada e o jogo encerra", () => {
  const emAndamento = aplicar(jogoCom(["ana", "vo"]), [
    [ORGANIZADOR, escalar(["ana", "vo"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
    [jogador("ana"), responder("r1", t(300)), 3000],
  ]);
  const saida = reduzir(emAndamento, ORGANIZADOR, encerrar(), 4000);
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "rodadaParada", rodadaId: "r1" },
    { tipo: "jogoEncerrado" },
  ]);
  const e = ok(saida);
  expect(e.encerrado).toBe(true);
  expect(rodada(e, "r1")).toMatchObject({
    estado: "parada",
    fechadaEm: 4000,
    resultado: { tipo: "parada", vencedores: [], empate: null },
  });
});

test("encerrar sem rodada em andamento só marca o fim", () => {
  const antes = disputar(jogoCom(["ana", "vo"]), "r1", { ana: t(300), vo: t(400) });
  const saida = reduzir(antes, ORGANIZADOR, encerrar(), 5000);
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "jogoEncerrado" }]);
  const e = ok(saida);
  expect(e.encerrado).toBe(true);
  expect(e.rodadas).toEqual(antes.rodadas);
});

test("encerrar durante um desempate devolve o empate a pendente", () => {
  const empatado = disputar(jogoCom(["ana", "vo", "pedro"]), "r1", {
    ana: t(300),
    vo: t(500),
    pedro: t(300),
  });
  const desempate = aplicar(empatado, [[ORGANIZADOR, desempatar("r2", 0.45), 4000]]);
  expect(rodada(desempate, "r1").resultado?.empate).toBe("desempatado");
  const e = ok(reduzir(desempate, ORGANIZADOR, encerrar(), 5000));
  expect(rodada(e, "r2").estado).toBe("parada");
  expect(rodada(e, "r1").resultado?.empate).toBe("pendente");
});

test("encerrar pelo fluxo real dá o retrato fim com o melhor da noite", () => {
  const antes = disputar(jogoCom(["ana", "vo"]), "r1", { ana: t(300), vo: t(400) });
  const e = ok(reduzir(antes, ORGANIZADOR, encerrar(), 5000));
  expect(projetar(e, { tipo: "organizador" })).toMatchObject({
    tipo: "fim",
    nomeJogo: "Natal 2026",
    melhorDaNoite: { participacaoId: "ana", nome: "Ana", ms: 300 },
  });
  expect(projetar(e, { tipo: "jogador", participacaoId: "vo" }).tipo).toBe("fim");
});

test("depois de encerrado tudo é recusado", () => {
  const emAndamento = aplicar(jogoCom(["ana", "vo"]), [
    [SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 0],
    [ORGANIZADOR, escalar(["ana", "vo"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
  ]);
  expect(proximoPrazo(emAndamento)).not.toBeNull();
  const e = ok(reduzir(emAndamento, ORGANIZADOR, encerrar(), 1000));
  expect(reduzir(e, ORGANIZADOR, aceitar("zeca"), 2000)).toEqual(ENCERRADO);
  expect(reduzir(e, ORGANIZADOR, jogar("r2", 0.45), 2000)).toEqual(ENCERRADO);
  expect(reduzir(e, jogador("ana"), conectou(), 2000)).toEqual(ENCERRADO);
  expect(reduzir(e, SISTEMA, tique(), 99_000)).toEqual(ENCERRADO);
  expect(reduzir(e, ORGANIZADOR, encerrar(), 2000)).toEqual(ENCERRADO);
  expect(proximoPrazo(e)).toBeNull();
});

test("CEN-03 · renomear jogo", () => {
  const antes = jogoCom(["ana"]);
  const saida = reduzir(antes, ORGANIZADOR, renomearJogo("  Natal   2026 "), 10);
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "jogoRenomeado", nome: "Natal 2026" }]);
  expect(ok(saida).nome).toBe("Natal 2026");
  const invalido: Saida = { ok: false, recusa: { codigo: "nomeInvalido" } };
  expect(reduzir(antes, ORGANIZADOR, renomearJogo("   "), 10)).toEqual(invalido);
  expect(reduzir(antes, ORGANIZADOR, renomearJogo("a".repeat(41)), 10)).toEqual(invalido);
  expect(ok(reduzir(antes, ORGANIZADOR, renomearJogo("a".repeat(40)), 10)).nome).toBe(
    "a".repeat(40),
  );
  expect(reduzir(antes, jogador("ana"), renomearJogo("Outro"), 10)).toEqual({
    ok: false,
    recusa: { codigo: "semPermissao" },
  });
  expect(ultimaRodada(ok(saida))).toBeNull();
});

test("CEN-55 · apagar pede o nome ou o código", () => {
  const jogo = { codigo: "K7M4Q", nome: "Natal 2026" };
  expect(confirmaApagar(jogo, "natal 2026")).toBe(true);
  expect(confirmaApagar(jogo, "  NATAL   2026 ")).toBe(true);
  expect(confirmaApagar(jogo, " k7m4q ")).toBe(true);
  expect(confirmaApagar(jogo, "Natal")).toBe(false);
  expect(confirmaApagar(jogo, "")).toBe(false);
  expect(confirmaApagar(jogo, "   ")).toBe(false);
  expect(confirmaApagar(jogo, "K7M4")).toBe(false);
});
