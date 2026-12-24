import { expect, test } from "vitest";
import { participacaoAtual } from "./consultas.ts";
import { criarJogo, reduzir } from "./jogo.ts";
import {
  aceitar,
  aplicar,
  base,
  jogador,
  jogoCom,
  ORGANIZADOR,
  ok,
  pedir,
  recusar,
  renomear,
  SISTEMA,
  sair,
  t,
  tirarDoJogo,
} from "./teste/util.ts";
import type { EstadoJogo, Participacao } from "./tipos.ts";

function participacao(estado: EstadoJogo, id: string): Participacao {
  const p = estado.participacoes[id];
  if (p === undefined) throw new Error(`Participação ${id} não existe.`);
  return p;
}

test("CEN-06 · pedir para entrar fica pendente", () => {
  const e = ok(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "Ana"), 0));
  expect(e.participacoes.p1?.estado).toBe("pendente");
  expect(e.participacoes.p1?.presenca).toBe("online");
});

test("pedido grava instantes e emite entradaPedida", () => {
  const saida = reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "  Ana  "), 500);
  expect(saida).toEqual({
    ok: true,
    estado: expect.anything(),
    eventos: [{ tipo: "entradaPedida", participacaoId: "p1" }],
  });
  const p = participacao(ok(saida), "p1");
  expect(p).toEqual({
    id: "p1",
    identidade: "id-ana",
    nome: "Ana",
    avatar: { estilo: "fun-emoji", semente: "  Ana  " },
    estado: "pendente",
    presenca: "online",
    presencaDesde: 500,
    vistoPorUltimo: null,
    pedidoEm: 500,
    jaParticipou: false,
  });
});

test("CEN-61 · aceitar pedido", () => {
  const e = ok(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "Ana"), 0));
  const saida = reduzir(e, ORGANIZADOR, aceitar("p1"), 10);
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "entradaAceita", participacaoId: "p1" }]);
  const p = participacao(ok(saida), "p1");
  expect(p.estado).toBe("ativo");
  expect(p.jaParticipou).toBe(true);
});

test("CEN-62 · recusar pedido", () => {
  const e = ok(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "Ana"), 0));
  const saida = reduzir(e, ORGANIZADOR, recusar("p1"), 10);
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "entradaRecusada", participacaoId: "p1" }]);
  const recusado = ok(saida);
  expect(participacao(recusado, "p1").estado).toBe("recusado");
  expect(participacao(recusado, "p1").jaParticipou).toBe(false);
  const denovo = ok(reduzir(recusado, SISTEMA, pedir("p2", "id-ana", "Ana"), 20));
  expect(participacao(denovo, "p2").estado).toBe("pendente");
  expect(participacao(denovo, "p1").estado).toBe("recusado");
});

test("aceitar e recusar só valem para pedido pendente", () => {
  const e = jogoCom(["ana"]);
  for (const c of [aceitar("ana"), recusar("ana"), aceitar("zeca"), recusar("zeca")])
    expect(reduzir(e, ORGANIZADOR, c, 0)).toEqual({
      ok: false,
      recusa: { codigo: "participacaoInexistente" },
    });
});

test("CEN-63 · organizador entra pelo celular", () => {
  const saida = reduzir(
    criarJogo(base),
    SISTEMA,
    pedir("org", "id-org", "Natan", { organizador: true }),
    0,
  );
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "entradaAceita", participacaoId: "org" }]);
  const p = participacao(ok(saida), "org");
  expect(p.estado).toBe("ativo");
  expect(p.jaParticipou).toBe(true);
});

test("CEN-12 · nome repetido", () => {
  const recusaNome = { ok: false, recusa: { codigo: "nomeEmUso" } };
  const ativa = jogoCom(["ana"]);
  expect(reduzir(ativa, SISTEMA, pedir("p2", "id-x", "ana "), 0)).toEqual(recusaNome);
  expect(reduzir(ativa, SISTEMA, pedir("p2", "id-x", "ANA"), 0)).toEqual(recusaNome);

  const pendente = ok(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "Ana"), 0));
  expect(reduzir(pendente, SISTEMA, pedir("p2", "id-x", "ana "), 0)).toEqual(recusaNome);
  expect(reduzir(pendente, SISTEMA, pedir("p2", "id-x", "ANA"), 0)).toEqual(recusaNome);

  const recusada = ok(reduzir(pendente, ORGANIZADOR, recusar("p1"), 0));
  expect(
    participacao(ok(reduzir(recusada, SISTEMA, pedir("p2", "id-x", "ANA"), 0)), "p2").nome,
  ).toBe("ANA");
});

test("CEN-13 · nome vazio é recusado", () => {
  expect(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "   "), 0)).toEqual({
    ok: false,
    recusa: { codigo: "nomeInvalido" },
  });
});

test("CEN-66 · quem saiu não conta", () => {
  const e = escalados(jogoCom(["ana", "pedro"]), ["ana", "pedro"]);
  const saida = reduzir(e, jogador("pedro"), sair(), 10);
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "jogadorSaiu", participacaoId: "pedro" },
    { tipo: "escalacaoMudou", escalacao: ["ana"], novos: [] },
  ]);
  const saiu = ok(saida);
  expect(saiu.escalacao).toEqual(["ana"]);
  expect(participacao(saiu, "pedro").estado).toBe("saiu");
  const outro = ok(reduzir(saiu, SISTEMA, pedir("p2", "id-outro", "Pedro"), 20));
  expect(participacao(outro, "p2").nome).toBe("Pedro");
});

test("sair fora da escalação não emite escalacaoMudou", () => {
  const saida = reduzir(jogoCom(["ana"]), jogador("ana"), sair(), 0);
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "jogadorSaiu", participacaoId: "ana" }]);
});

test("CEN-15 · trocou de celular", () => {
  const e = aplicar(criarJogo(base), [
    [SISTEMA, pedir("rosa", "id-rosa-1", "Tia Rosa"), 0],
    [ORGANIZADOR, aceitar("rosa"), 0],
  ]);
  expect(reduzir(e, SISTEMA, pedir("rosa2", "id-rosa-2", "Tia Rosa"), 10)).toEqual({
    ok: false,
    recusa: { codigo: "nomeEmUso" },
  });
  const tirada = ok(reduzir(e, ORGANIZADOR, tirarDoJogo("rosa"), 10));
  const nova = ok(reduzir(tirada, SISTEMA, pedir("rosa2", "id-rosa-2", "Tia Rosa"), 20));
  expect(participacao(nova, "rosa2").estado).toBe("pendente");
});

test("CEN-19 · remover jogador", () => {
  const e = escalados(jogoCom(["ana", "pedro"]), ["ana", "pedro"]);
  const saida = reduzir(e, ORGANIZADOR, tirarDoJogo("pedro"), 10);
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "jogadorRemovido", participacaoId: "pedro" },
    { tipo: "escalacaoMudou", escalacao: ["ana"], novos: [] },
  ]);
  const removido = ok(saida);
  expect(participacao(removido, "pedro").estado).toBe("removido");
  expect(removido.escalacao).toEqual(["ana"]);
  const denovo = ok(reduzir(removido, SISTEMA, pedir("pedro2", "id-pedro", "Pedro"), 20));
  expect(participacao(denovo, "pedro2").estado).toBe("pendente");
});

test("tirarDoJogo só vale para quem está ativo", () => {
  const e = ok(reduzir(jogoCom(["ana"]), SISTEMA, pedir("p2", "id-zeca", "Zeca"), 0));
  for (const id of ["p2", "zeca"])
    expect(reduzir(e, ORGANIZADOR, tirarDoJogo(id), 0)).toEqual({
      ok: false,
      recusa: { codigo: "participacaoInexistente" },
    });
});

test("CEN-64 · trocar o próprio nome", () => {
  const e = jogoCom(["ana", "pedro"]);
  const avatar = { estilo: "bottts", semente: "x" };
  const saida = reduzir(e, jogador("ana"), renomear("Aninha", avatar), 10);
  expect(saida.ok && saida.eventos).toEqual([
    { tipo: "jogadorRenomeado", participacaoId: "ana", nome: "Aninha", avatar },
  ]);
  expect(participacao(ok(saida), "ana")).toMatchObject({ nome: "Aninha", avatar });

  expect(participacao(ok(reduzir(e, jogador("ana"), renomear("ANA"), 10)), "ana").nome).toBe("ANA");
  expect(
    participacao(ok(reduzir(e, jogador("ana"), renomear("Ana", avatar), 10)), "ana"),
  ).toMatchObject({ nome: "Ana", avatar });
  expect(reduzir(e, jogador("ana"), renomear("pedro"), 10)).toEqual({
    ok: false,
    recusa: { codigo: "nomeEmUso" },
  });
  expect(reduzir(e, jogador("ana"), renomear("  "), 10)).toEqual({
    ok: false,
    recusa: { codigo: "nomeInvalido" },
  });

  const emRodada: EstadoJogo = {
    ...e,
    escalacao: ["ana", "pedro"],
    rodadas: [
      {
        id: "r1",
        numero: 1,
        escalados: ["ana", "pedro"],
        duracaoAmareloMs: 2500,
        iniciadaEm: 0,
        respostas: { ana: t(300) },
        estado: "emAndamento",
        fechadaEm: null,
        resultado: null,
        desempateDe: null,
      },
    ],
  };
  expect(reduzir(emRodada, jogador("ana"), renomear("Aninha"), 10)).toEqual({
    ok: false,
    recusa: { codigo: "rodadaEmAndamento" },
  });
});

test("RN-61 · mesma identidade já ativa não pede de novo", () => {
  expect(reduzir(jogoCom(["ana"]), SISTEMA, pedir("p2", "id-ana", "Outra"), 0)).toEqual({
    ok: false,
    recusa: { codigo: "jaAtivo" },
  });
  const pendente = ok(reduzir(criarJogo(base), SISTEMA, pedir("p1", "id-ana", "Ana"), 0));
  expect(reduzir(pendente, SISTEMA, pedir("p2", "id-ana", "Outra"), 0)).toEqual({
    ok: false,
    recusa: { codigo: "jaPendente" },
  });
});

test("participacaoId repetido é erro do servidor", () => {
  expect(() => reduzir(jogoCom(["ana"]), SISTEMA, pedir("ana", "id-x", "Zeca"), 0)).toThrow();
});

test("participacaoAtual acha a participação mais recente", () => {
  const e = aplicar(criarJogo(base), [
    [SISTEMA, pedir("p1", "id-ana", "Ana"), 0],
    [ORGANIZADOR, aceitar("p1"), 0],
    [ORGANIZADOR, tirarDoJogo("p1"), 10],
    [SISTEMA, pedir("p2", "id-ana", "Ana"), 20],
  ]);
  expect(participacaoAtual(e, "id-ana")?.id).toBe("p2");
  expect(participacaoAtual(e, "id-ninguem")).toBeNull();
  // Empate de pedidoEm: vale a inserida por último.
  const empate = aplicar(criarJogo(base), [
    [SISTEMA, pedir("p1", "id-ana", "Ana"), 0],
    [ORGANIZADOR, recusar("p1"), 0],
    [SISTEMA, pedir("p2", "id-ana", "Ana"), 0],
  ]);
  expect(participacaoAtual(empate, "id-ana")?.id).toBe("p2");
});

test("reduzir não altera o estado recebido", () => {
  const e = escalados(jogoCom(["ana", "pedro"]), ["ana", "pedro"]);
  const copia: unknown = JSON.parse(JSON.stringify(e));
  ok(reduzir(e, ORGANIZADOR, tirarDoJogo("pedro"), 10));
  ok(reduzir(e, jogador("ana"), renomear("Aninha"), 10));
  expect(e).toEqual(copia);
});

// A escalação é da Task 4: aqui ela é montada à mão, fora do reduzir.
function escalados(estado: EstadoJogo, ids: string[]): EstadoJogo {
  return { ...estado, escalacao: ids };
}

test("avatar com campo a mais grava só estilo e semente", () => {
  const comExtra = { estilo: "bottts", semente: "x", segredo: "vaza" };
  const limpo = { estilo: "bottts", semente: "x" };
  const pedido = reduzir(
    criarJogo(base),
    SISTEMA,
    pedir("p1", "id-ana", "Ana", { avatar: comExtra }),
    0,
  );
  expect(participacao(ok(pedido), "p1").avatar).toStrictEqual(limpo);

  const renomeado = reduzir(jogoCom(["ana"]), jogador("ana"), renomear("Aninha", comExtra), 10);
  expect(saidaEventos(renomeado)).toStrictEqual([
    { tipo: "jogadorRenomeado", participacaoId: "ana", nome: "Aninha", avatar: limpo },
  ]);
  expect(participacao(ok(renomeado), "ana").avatar).toStrictEqual(limpo);
});

function saidaEventos(saida: ReturnType<typeof reduzir>): unknown {
  return saida.ok ? saida.eventos : saida.recusa;
}
