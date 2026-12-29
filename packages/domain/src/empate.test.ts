import { expect, test } from "vitest";
import { ultimaRodada } from "./consultas.ts";
import { reduzir } from "./jogo.ts";
import { placar } from "./placar.ts";
import { type Publico, projetar } from "./projecao.ts";
import { empatePendente } from "./rodada.ts";
import {
  aplicar,
  desconectou,
  desempatar,
  disputar,
  dividirEmpate,
  jogador,
  jogar,
  jogoCom,
  N,
  ORGANIZADOR,
  ok,
  parar,
  Q,
  responder,
  sair,
  t,
} from "./teste/util.ts";
import type { EstadoJogo, Rodada, Saida } from "./tipos.ts";

function rodadaAtual(estado: EstadoJogo): Rodada {
  const rodada = ultimaRodada(estado);
  if (rodada === null) throw new Error("Não há rodada.");
  return rodada;
}

/** `r1` fechada com `ana` e `pedro` empatados e `vo` atrás. */
function empatado(): EstadoJogo {
  return disputar(jogoCom(["ana", "vo", "pedro"]), "r1", {
    ana: t(300),
    vo: t(500),
    pedro: t(300),
  });
}

function vitorias(estado: EstadoJogo): Record<string, number> {
  return Object.fromEntries(placar(estado).map((i) => [i.participacaoId, i.vitorias]));
}

const SEM_EMPATE: Saida = { ok: false, recusa: { codigo: "semEmpate" } };

test("CEN-46 · empate", () => {
  const e = empatado();
  expect(rodadaAtual(e).resultado).toMatchObject({
    tipo: "empate",
    vencedores: ["ana", "pedro"],
    empate: "pendente",
  });
  expect(reduzir(e, ORGANIZADOR, desempatar("r2", 0.45), 4000).ok).toBe(true);
  expect(reduzir(e, ORGANIZADOR, dividirEmpate(), 4000).ok).toBe(true);

  const semRodada = jogoCom(["ana", "pedro"]);
  const comVencedor = disputar(semRodada, "r1", { ana: t(300), pedro: t(400) });
  const emAndamento = aplicar(e, [[ORGANIZADOR, jogar("r2", 0.45), 4000]]);
  const parada = aplicar(emAndamento, [[ORGANIZADOR, parar(), 4100]]);
  for (const estado of [semRodada, comVencedor, emAndamento, parada]) {
    expect(reduzir(estado, ORGANIZADOR, desempatar("r9", 0.45), 5000)).toEqual(SEM_EMPATE);
    expect(reduzir(estado, ORGANIZADOR, dividirEmpate(), 5000)).toEqual(SEM_EMPATE);
  }
});

test("CEN-47 · desempatar", () => {
  const antes = empatado();
  const saida = reduzir(antes, ORGANIZADOR, desempatar("r2", 0.45), 4000);
  const e = ok(saida);
  expect(rodadaAtual(e)).toEqual({
    id: "r2",
    numero: 2,
    escalados: ["ana", "pedro"],
    duracaoAmareloMs: 2400,
    iniciadaEm: 4000,
    respostas: {},
    estado: "emAndamento",
    fechadaEm: null,
    resultado: null,
    desempateDe: "r1",
    entregas: { ana: { primeira: 4000, ultima: 4000 }, pedro: { primeira: 4000, ultima: 4000 } },
  });
  expect(saida.ok && saida.eventos).toEqual([
    {
      tipo: "rodadaComecou",
      rodadaId: "r2",
      numero: 2,
      duracaoAmareloMs: 2400,
      escalados: ["ana", "pedro"],
      desempateDe: "r1",
    },
  ]);
  expect(e.rodadas[0]?.resultado?.empate).toBe("desempatado");
  expect(e.escalacao).toEqual(antes.escalacao);

  const depois = aplicar(e, [
    [jogador("ana"), responder("r2", t(250)), 7000],
    [jogador("pedro"), responder("r2", t(260)), 7000],
  ]);
  expect(vitorias(depois)).toEqual({ ana: 1, pedro: 0, vo: 0 });
  const outraVez = aplicar(depois, [[ORGANIZADOR, jogar("r3", 0.45), 8000]]);
  expect(rodadaAtual(outraVez).escalados).toEqual(["ana", "vo", "pedro"]);
});

test("CEN-47 · desempate com alguém offline", () => {
  const offline = aplicar(empatado(), [[jogador("pedro"), desconectou(), 3500]]);
  expect(reduzir(offline, ORGANIZADOR, desempatar("r2", 0.45), 4000)).toEqual({
    ok: false,
    recusa: { codigo: "escaladoIndisponivel", ids: ["pedro"] },
  });

  const saiu = aplicar(empatado(), [[jogador("pedro"), sair(), 3500]]);
  expect(reduzir(saiu, ORGANIZADOR, desempatar("r2", 0.45), 4000)).toEqual({
    ok: false,
    recusa: { codigo: "escaladoIndisponivel", ids: ["pedro"] },
  });

  // Quem não empatou não trava o desempate.
  const voFora = aplicar(empatado(), [[jogador("vo"), desconectou(), 3500]]);
  expect(reduzir(voFora, ORGANIZADOR, desempatar("r2", 0.45), 4000).ok).toBe(true);
});

test("desempate com id de rodada repetido é recusado", () => {
  expect(reduzir(empatado(), ORGANIZADOR, desempatar("r1", 0.45), 4000)).toEqual({
    ok: false,
    recusa: { codigo: "rodadaFechada" },
  });
});

test("desempate que empata de novo", () => {
  const e = aplicar(empatado(), [
    [ORGANIZADOR, desempatar("r2", 0.45), 4000],
    [jogador("ana"), responder("r2", t(280)), 7000],
    [jogador("pedro"), responder("r2", t(280)), 7000],
  ]);
  expect(rodadaAtual(e).resultado?.empate).toBe("pendente");
  expect(vitorias(e)).toEqual({ ana: 0, pedro: 0, vo: 0 });

  const terceira = ok(reduzir(e, ORGANIZADOR, desempatar("r3", 0.45), 8000));
  expect(rodadaAtual(terceira)).toMatchObject({ escalados: ["ana", "pedro"], desempateDe: "r2" });
  expect(terceira.rodadas.map((r) => r.resultado?.empate ?? null)).toEqual([
    "desempatado",
    "desempatado",
    null,
  ]);
});

test("CEN-48 · os dois ganham", () => {
  const saida = reduzir(empatado(), ORGANIZADOR, dividirEmpate(), 4000);
  const e = ok(saida);
  expect(saida.ok && saida.eventos).toEqual([{ tipo: "empateDividido", rodadaId: "r1" }]);
  expect(rodadaAtual(e).resultado?.empate).toBe("dividido");
  expect(vitorias(e)).toEqual({ ana: 1, pedro: 1, vo: 0 });
  expect(reduzir(e, ORGANIZADOR, dividirEmpate(), 4100)).toEqual(SEM_EMPATE);
  expect(reduzir(e, ORGANIZADOR, desempatar("r2", 0.45), 4100)).toEqual(SEM_EMPATE);
});

test("empate sem decisão não dá vitória", () => {
  const e = aplicar(empatado(), [[ORGANIZADOR, jogar("r2", 0.45), 4000]]);
  expect(e.rodadas[0]?.resultado?.empate).toBe("ignorado");
  expect(vitorias(e)).toEqual({ ana: 0, pedro: 0, vo: 0 });
});

test("jogar de novo não mexe em empate já decidido", () => {
  const dividido = aplicar(empatado(), [
    [ORGANIZADOR, dividirEmpate(), 4000],
    [ORGANIZADOR, jogar("r2", 0.45), 5000],
  ]);
  expect(dividido.rodadas[0]?.resultado?.empate).toBe("dividido");

  const desempatado = aplicar(empatado(), [
    [ORGANIZADOR, desempatar("r2", 0.45), 4000],
    [jogador("ana"), responder("r2", t(250)), 7000],
    [jogador("pedro"), responder("r2", t(260)), 7000],
    [ORGANIZADOR, jogar("r3", 0.45), 8000],
  ]);
  expect(desempatado.rodadas[0]?.resultado?.empate).toBe("desempatado");
});

test("CEN-49 · jogar outra vez", () => {
  const primeira = disputar(jogoCom(["ana", "vo", "bia"]), "r1", { ana: t(300), vo: t(400) });
  const e = ok(reduzir(primeira, ORGANIZADOR, jogar("r2", 0.45), 4000));
  expect(e.escalacao).toEqual(["ana", "vo"]);
  expect(rodadaAtual(e)).toMatchObject({ numero: 2, escalados: ["ana", "vo"], desempateDe: null });
});

test("CEN-50 · toda rodada fica gravada", () => {
  const ninguem = disputar(jogoCom(["ana", "vo"]), "r1", { ana: Q, vo: N });
  const e = aplicar(ninguem, [
    [ORGANIZADOR, jogar("r2", 0.45), 4000],
    [jogador("ana"), responder("r2", t(300)), 7000],
    [ORGANIZADOR, parar(), 7100],
    [ORGANIZADOR, jogar("r3", 0.45), 8000],
  ]);
  expect(e.rodadas.map((r) => [r.id, r.numero, r.estado, r.respostas])).toEqual([
    ["r1", 1, "fechada", { ana: Q, vo: N }],
    ["r2", 2, "parada", { ana: t(300) }],
    ["r3", 3, "emAndamento", {}],
  ]);
  expect(e.rodadas[0]?.resultado?.tipo).toBe("ninguem");
});

/** `r2` é o desempate de `r1`, em andamento. */
function desempatando(): EstadoJogo {
  return aplicar(empatado(), [[ORGANIZADOR, desempatar("r2", 0.45), 4000]]);
}

const SEM_RESULTADO: [string, () => EstadoJogo][] = [
  [
    "parado",
    () =>
      aplicar(desempatando(), [
        [jogador("ana"), responder("r2", t(250)), 7000],
        [ORGANIZADOR, parar(), 7100],
      ]),
  ],
  [
    "em que todos queimam",
    () =>
      aplicar(desempatando(), [
        [jogador("ana"), responder("r2", Q), 5000],
        [jogador("pedro"), responder("r2", Q), 5000],
      ]),
  ],
];

for (const [caso, semResultado] of SEM_RESULTADO) {
  test(`desempate ${caso} devolve o empate`, () => {
    const e = semResultado();
    expect(e.rodadas[0]?.resultado?.empate).toBe("pendente");

    const deNovo = ok(reduzir(e, ORGANIZADOR, desempatar("r3", 0.45), 8000));
    expect(rodadaAtual(deNovo)).toMatchObject({ escalados: ["ana", "pedro"], desempateDe: "r1" });
    expect(deNovo.rodadas[0]?.resultado?.empate).toBe("desempatado");

    // Um segundo desempate sem resultado também devolve.
    const parado = aplicar(deNovo, [[ORGANIZADOR, parar(), 8100]]);
    expect(parado.rodadas[0]?.resultado?.empate).toBe("pendente");

    const saida = reduzir(parado, ORGANIZADOR, dividirEmpate(), 9000);
    const dividido = ok(saida);
    expect(saida.ok && saida.eventos).toEqual([{ tipo: "empateDividido", rodadaId: "r1" }]);
    expect(dividido.rodadas[0]?.resultado?.empate).toBe("dividido");
    expect(vitorias(dividido)).toEqual({ ana: 1, pedro: 1, vo: 0 });
    expect(reduzir(dividido, ORGANIZADOR, desempatar("r4", 0.45), 9100)).toEqual(SEM_EMPATE);
    expect(reduzir(dividido, ORGANIZADOR, dividirEmpate(), 9100)).toEqual(SEM_EMPATE);
  });

  test(`jogar depois de um desempate ${caso} ignora o empate`, () => {
    const e = aplicar(semResultado(), [[ORGANIZADOR, jogar("r3", 0.45), 8000]]);
    expect(e.rodadas[0]?.resultado?.empate).toBe("ignorado");
    expect(vitorias(e)).toEqual({ ana: 0, pedro: 0, vo: 0 });
  });
}

test("desempate com vencedor mantém a original desempatada", () => {
  const e = aplicar(desempatando(), [
    [jogador("ana"), responder("r2", t(250)), 7000],
    [jogador("pedro"), responder("r2", Q), 7000],
  ]);
  expect(e.rodadas[0]?.resultado?.empate).toBe("desempatado");
  expect(vitorias(e)).toEqual({ ana: 1, pedro: 0, vo: 0 });
  expect(reduzir(e, ORGANIZADOR, dividirEmpate(), 8000)).toEqual(SEM_EMPATE);
});

test("desempate que quem ficou abandona devolve o empate", () => {
  const e = aplicar(desempatando(), [
    [jogador("ana"), sair(), 5000],
    [jogador("pedro"), sair(), 5100],
  ]);
  expect(rodadaAtual(e).resultado?.tipo).toBe("ninguem");
  expect(e.rodadas[0]?.resultado?.empate).toBe("pendente");
});

test("três empatados: o desempate espera todos ficarem online", () => {
  const tres = disputar(jogoCom(["ana", "vo", "pedro"]), "r1", {
    ana: t(300),
    vo: t(300),
    pedro: t(300),
  });
  const doisFora = aplicar(tres, [
    [jogador("vo"), desconectou(), 3500],
    [jogador("pedro"), desconectou(), 3500],
  ]);
  expect(reduzir(doisFora, ORGANIZADOR, desempatar("r2", 0.45), 4000)).toEqual({
    ok: false,
    recusa: { codigo: "escaladoIndisponivel", ids: ["vo", "pedro"] },
  });
  const todos = ok(reduzir(tres, ORGANIZADOR, desempatar("r2", 0.45), 4000));
  expect(rodadaAtual(todos).escalados).toEqual(["ana", "vo", "pedro"]);
});

// O empate que a mesa pode decidir aparece no retrato do organizador (Ruling 4 chega à tela).
const ORG: Publico = { tipo: "organizador" };
const OUTROS: Publico[] = [
  { tipo: "telao" },
  { tipo: "jogador", participacaoId: "ana" },
  { tipo: "jogador", participacaoId: "vo" },
];

function empateNoRetrato(estado: EstadoJogo, publico: Publico): unknown {
  const retrato = projetar(estado, publico);
  if (retrato.tipo !== "jogo") throw new Error(`Esperava jogo, veio ${retrato.tipo}.`);
  return retrato.empate;
}

test("CEN-46 · mesa vê o empate e pode desempatar", () => {
  const e = empatado();
  expect(empatePendente(e)).toEqual({ rodadaId: "r1", vencedores: ["ana", "pedro"] });
  expect(empateNoRetrato(e, ORG)).toEqual({
    rodadaId: "r1",
    vencedores: ["ana", "pedro"],
    bloqueio: null,
  });
  for (const publico of OUTROS) expect(empateNoRetrato(e, publico)).toBeNull();
});

test("CEN-47 · mesa vê por que o desempate trava", () => {
  const offline = aplicar(empatado(), [[jogador("pedro"), desconectou(), 3500]]);
  expect(empateNoRetrato(offline, ORG)).toEqual({
    rodadaId: "r1",
    vencedores: ["ana", "pedro"],
    bloqueio: { codigo: "escaladoIndisponivel", ids: ["pedro"] },
  });
  for (const publico of OUTROS) expect(empateNoRetrato(offline, publico)).toBeNull();
});

for (const [caso, semResultado] of SEM_RESULTADO) {
  test(`mesa vê de novo o empate depois de um desempate ${caso}`, () => {
    const e = semResultado();
    expect(empatePendente(e)).toEqual({ rodadaId: "r1", vencedores: ["ana", "pedro"] });
    expect(empateNoRetrato(e, ORG)).toEqual({
      rodadaId: "r1",
      vencedores: ["ana", "pedro"],
      bloqueio: null,
    });
    for (const publico of OUTROS) expect(empateNoRetrato(e, publico)).toBeNull();
  });
}

test("empate decidido, ignorado ou em desempate some do retrato", () => {
  const decididos: [string, EstadoJogo][] = [
    ["dividido", aplicar(empatado(), [[ORGANIZADOR, dividirEmpate(), 4000]])],
    ["em desempate", desempatando()],
    [
      "desempatado",
      aplicar(desempatando(), [
        [jogador("ana"), responder("r2", t(250)), 7000],
        [jogador("pedro"), responder("r2", Q), 7000],
      ]),
    ],
    ["ignorado", aplicar(empatado(), [[ORGANIZADOR, jogar("r2", 0.45), 4000]])],
    ["sem rodada", jogoCom(["ana", "pedro"])],
  ];
  for (const [caso, estado] of decididos) {
    expect(empatePendente(estado), caso).toBeNull();
    expect(empateNoRetrato(estado, ORG), caso).toBeNull();
  }
});
