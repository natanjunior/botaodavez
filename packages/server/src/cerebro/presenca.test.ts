import {
  criarJogo,
  type Evento,
  type MensagemServidor,
  PRAZO_PING_IMEDIATO_MS,
  type Retrato,
} from "@bdv/domain";
import { expect, test } from "vitest";
import { type Cerebro, criarCerebro } from "./cerebro.ts";
import {
  type ClienteFalso,
  clienteFalso,
  type DepsFalsas,
  depsFalsas,
  type GravadorFalso,
  gravadorFalso,
  type RelogioFalso,
  relogioFalso,
} from "./falsos.ts";

const AVATAR = { estilo: "fun-emoji", semente: "x" };

type Montagem = {
  cerebro: Cerebro;
  deps: DepsFalsas;
  gravador: GravadorFalso;
  relogio: RelogioFalso;
  mesa: ClienteFalso;
  /** Abre uma aba (um socket novo) com a identidade do nome. */
  aba(nome: string, n?: number, responderPing?: boolean): ClienteFalso;
};

function montar(): Montagem {
  const relogio = relogioFalso(1000);
  const deps = depsFalsas({}, relogio);
  const gravador = gravadorFalso();
  const cerebro = criarCerebro({
    estado: criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" }),
    carga: "carga-1",
    deps,
    gravador,
  });
  const mesa = clienteFalso("mesa", relogio);
  cerebro.entrar(mesa, { papel: "organizador" });
  return {
    cerebro,
    deps,
    gravador,
    relogio,
    mesa,
    aba(nome, n = 1, responderPing = true) {
      const c = clienteFalso(`socket-${nome}-${n}`, relogio);
      c.responderPing = responderPing;
      cerebro.entrar(c, { papel: "jogador", identidade: identidade(nome), organizador: false });
      return c;
    },
  };
}

function identidade(nome: string): string {
  return `hash-secreto-${nome.toLowerCase()}`;
}

function pedir(cerebro: Cerebro, c: ClienteFalso, nome: string): void {
  cerebro.receber(c, { tipo: "pedirEntrada", nome, avatar: AVATAR });
}

function ultimoRetrato(c: ClienteFalso): Retrato {
  const r = c.enviadas
    .filter((m): m is Extract<MensagemServidor, { tipo: "retrato" }> => m.tipo === "retrato")
    .at(-1);
  if (r === undefined) throw new Error(`${c.id} não recebeu retrato.`);
  return r.retrato;
}

/** A presença do jogador no último retrato da mesa. */
function presencaNaMesa(m: Montagem, participacaoId: string): string | undefined {
  const r = ultimoRetrato(m.mesa);
  if (r.tipo !== "jogo") throw new Error(`A mesa viu ${r.tipo}.`);
  return r.jogadores.find((j) => j.participacaoId === participacaoId)?.presenca;
}

type PresencaMudou = Extract<Evento, { tipo: "presencaMudou" }>;

function mudancas(g: GravadorFalso): PresencaMudou[] {
  return g.chamadas
    .flatMap((c) => c.eventos)
    .filter((e): e is PresencaMudou => e.tipo === "presencaMudou");
}

/** Ana (id-1) ativa, com a primeira aba aberta. */
function comAna(m: Montagem, responderPing = true): ClienteFalso {
  const aba1 = m.aba("Ana", 1, responderPing);
  pedir(m.cerebro, aba1, "Ana");
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-1" });
  return aba1;
}

test("conectou na primeira aba e desconectou na última", () => {
  const m = montar();
  const aba1 = comAna(m);
  const aba2 = m.aba("Ana", 2);
  expect(presencaNaMesa(m, "id-1")).toBe("online");
  m.cerebro.sair(aba1);
  expect(presencaNaMesa(m, "id-1")).toBe("online");
  expect(mudancas(m.gravador)).toEqual([]);
  m.cerebro.sair(aba2);
  expect(presencaNaMesa(m, "id-1")).toBe("offline");
  expect(mudancas(m.gravador).map((e) => [e.de, e.para])).toEqual([["online", "offline"]]);
});

test("pedido aceito com duas abas fica online enquanto uma estiver aberta", () => {
  const m = montar();
  const aba1 = m.aba("Ana", 1);
  const aba2 = m.aba("Ana", 2);
  pedir(m.cerebro, aba1, "Ana");
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-1" });
  expect(ultimoRetrato(aba2).tipo).toBe("jogo");
  m.cerebro.sair(aba1);
  expect(presencaNaMesa(m, "id-1")).toBe("online");
  m.cerebro.sair(aba2);
  expect(presencaNaMesa(m, "id-1")).toBe("offline");
});

test("quem sai e pede de novo é contado na participação nova com todas as abas", () => {
  const m = montar();
  const aba1 = comAna(m);
  const aba2 = m.aba("Ana", 2);
  m.cerebro.receber(aba1, { tipo: "sair" });
  pedir(m.cerebro, aba2, "Ana");
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-2" });
  expect(m.cerebro.estado().participacoes["id-2"]?.presenca).toBe("online");
  expect(ultimoRetrato(aba1).tipo).toBe("jogo");
  m.cerebro.sair(aba2);
  expect(presencaNaMesa(m, "id-2")).toBe("online");
  m.cerebro.sair(aba1);
  expect(presencaNaMesa(m, "id-2")).toBe("offline");
});

test("socket antigo zumbi: desconectou antes de conectou", () => {
  const m = montar();
  const aba1 = comAna(m, false);
  const aba2 = m.aba("Ana", 2);
  expect(ultimoRetrato(aba2).tipo).toBe("jogo");
  expect(mudancas(m.gravador)).toEqual([]);
  m.relogio.avancar(PRAZO_PING_IMEDIATO_MS - 1);
  expect(aba1.encerrado).toBe(false);
  m.relogio.avancar(1);
  expect(aba1.encerrado).toBe(true);
  expect(mudancas(m.gravador).map((e) => [e.de, e.para])).toEqual([
    ["online", "offline"],
    ["offline", "online"],
  ]);
  expect(presencaNaMesa(m, "id-1")).toBe("online");
  // O close real chega depois do terminate e não muda nada.
  m.cerebro.sair(aba1);
  expect(mudancas(m.gravador).length).toBe(2);
  m.cerebro.sair(aba2);
  expect(presencaNaMesa(m, "id-1")).toBe("offline");
});

test("socket antigo zumbi: a folga de quem volta conta do conectou", () => {
  const m = montar();
  const ana = comAna(m, false);
  const pedro = m.aba("Pedro", 1);
  pedir(m.cerebro, pedro, "Pedro");
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-2" });
  m.cerebro.receber(m.mesa, { tipo: "escalar", participacaoIds: ["id-1", "id-2"] });
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  m.relogio.avancar(3000);
  m.aba("Ana", 2);
  m.relogio.avancar(PRAZO_PING_IMEDIATO_MS);
  expect(ana.encerrado).toBe(true);
  const conectou = mudancas(m.gravador).at(-1);
  expect(conectou?.para).toBe("online");
  const participacao = m.cerebro.estado().participacoes["id-1"];
  expect(participacao?.presencaDesde).toBe(conectou?.em);
  expect(participacao?.presencaDesde).toBe(m.relogio.agora());
  expect(m.cerebro.estado().rodadas[0]?.estado).toBe("emAndamento");
});

test("socket antigo zumbi que fecha sozinho antes do prazo: desconectou e conectou", () => {
  const m = montar();
  const aba1 = comAna(m, false);
  m.aba("Ana", 2);
  m.cerebro.sair(aba1);
  expect(mudancas(m.gravador).map((e) => e.para)).toEqual(["offline", "online"]);
  m.relogio.avancar(PRAZO_PING_IMEDIATO_MS);
  expect(aba1.encerrado).toBe(false);
  expect(mudancas(m.gravador).length).toBe(2);
});

test("aba nova que fecha antes do prazo: o zumbi é encerrado e a presença cai", () => {
  const m = montar();
  const aba1 = comAna(m, false);
  const aba2 = m.aba("Ana", 2);
  m.cerebro.sair(aba2);
  expect(mudancas(m.gravador)).toEqual([]);
  m.relogio.avancar(PRAZO_PING_IMEDIATO_MS);
  expect(aba1.encerrado).toBe(true);
  expect(mudancas(m.gravador).map((e) => e.para)).toEqual(["offline"]);
  expect(m.cerebro.ocioso()).toBe(false);
  m.cerebro.sair(m.mesa);
  expect(m.cerebro.ocioso()).toBe(true);
});

test("socket antigo vivo: nenhuma transição e as duas abas contam", () => {
  const m = montar();
  const aba1 = comAna(m, true);
  const aba2 = m.aba("Ana", 2);
  m.relogio.avancar(PRAZO_PING_IMEDIATO_MS * 2);
  expect(aba1.encerrado).toBe(false);
  expect(mudancas(m.gravador)).toEqual([]);
  m.cerebro.sair(aba1);
  expect(presencaNaMesa(m, "id-1")).toBe("online");
  expect(mudancas(m.gravador)).toEqual([]);
  m.cerebro.sair(aba2);
  expect(presencaNaMesa(m, "id-1")).toBe("offline");
});

test("sair duas vezes do mesmo cliente não manda dois desconectou", () => {
  const m = montar();
  const aba1 = comAna(m);
  m.cerebro.sair(aba1);
  m.cerebro.sair(aba1);
  expect(mudancas(m.gravador).length).toBe(1);
  const aba2 = m.aba("Ana", 2);
  expect(presencaNaMesa(m, "id-1")).toBe("online");
  m.cerebro.sair(aba1);
  expect(presencaNaMesa(m, "id-1")).toBe("online");
  m.cerebro.sair(aba2);
  expect(mudancas(m.gravador).map((e) => e.para)).toEqual(["offline", "online", "offline"]);
});

test("participação recusada ou removida não manda presença", () => {
  const m = montar();
  const ana = m.aba("Ana", 1);
  pedir(m.cerebro, ana, "Ana");
  m.cerebro.receber(m.mesa, { tipo: "recusar", participacaoId: "id-1" });
  const pedro = m.aba("Pedro", 1);
  pedir(m.cerebro, pedro, "Pedro");
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-2" });
  m.cerebro.receber(m.mesa, { tipo: "tirarDoJogo", participacaoId: "id-2" });
  const chamadas = m.gravador.chamadas.length;
  const ana2 = m.aba("Ana", 2);
  const pedro2 = m.aba("Pedro", 2);
  for (const c of [ana, ana2, pedro, pedro2]) m.cerebro.sair(c);
  m.aba("Ana", 3);
  m.aba("Pedro", 3);
  expect(m.gravador.chamadas.length).toBe(chamadas);
  expect(mudancas(m.gravador)).toEqual([]);
  expect(m.deps.log.linhas.filter((l) => l.nivel === "erro")).toEqual([]);
});

test("jogo encerrado ignora a presença sem erro", () => {
  const m = montar();
  const aba1 = comAna(m);
  m.cerebro.daMesa({ tipo: "encerrar" });
  const chamadas = m.gravador.chamadas.length;
  const aba2 = m.aba("Ana", 2);
  m.cerebro.sair(aba1);
  m.cerebro.sair(aba2);
  m.aba("Ana", 3);
  expect(m.gravador.chamadas.length).toBe(chamadas);
  expect(mudancas(m.gravador)).toEqual([]);
  expect(m.deps.log.linhas.filter((l) => l.nivel === "erro")).toEqual([]);
});

test("RN-11 · offline trava o Jogar", () => {
  const m = montar();
  const ana = comAna(m);
  const pedro = m.aba("Pedro", 1);
  pedir(m.cerebro, pedro, "Pedro");
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-2" });
  m.cerebro.receber(m.mesa, { tipo: "escalar", participacaoIds: ["id-1", "id-2"] });
  const antes = ultimoRetrato(m.mesa);
  expect(antes.tipo === "jogo" && antes.bloqueioJogar).toBeNull();
  m.cerebro.sair(ana);
  const depois = ultimoRetrato(m.mesa);
  expect(depois.tipo === "jogo" && depois.bloqueioJogar).toEqual({
    codigo: "escaladoIndisponivel",
    ids: ["id-1"],
  });
});
