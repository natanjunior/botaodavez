import { expect, test } from "vitest";
import { type Publico, projetar, type Retrato, type RodadaVisivel } from "./projecao.ts";
import {
  aceitar,
  aplicar,
  conectou,
  desconectou,
  disputar,
  dividirEmpate,
  escalar,
  jogador,
  jogar,
  jogoCom,
  N,
  ORGANIZADOR,
  parar,
  pedir,
  Q,
  recusar,
  responder,
  SISTEMA,
  sair,
  t,
  tirarDoJogo,
} from "./teste/util.ts";
import type { DadosAvatar, EstadoJogo } from "./tipos.ts";

const ORG: Publico = { tipo: "organizador" };
const TELAO: Publico = { tipo: "telao" };
function eu(participacaoId: string): Publico {
  return { tipo: "jogador", participacaoId };
}
function visitante(identidade: string | null): Publico {
  return { tipo: "visitante", identidade };
}
function avatar(nome: string): DadosAvatar {
  return { estilo: "fun-emoji", semente: nome };
}
/** Id, nome e avatar como o `jogoCom` cria: `"ana"` → `"Ana"`. */
function quem(id: string): { participacaoId: string; nome: string; avatar: DadosAvatar } {
  const nome = id.charAt(0).toUpperCase() + id.slice(1);
  return { participacaoId: id, nome, avatar: avatar(nome) };
}

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;
type RetratoFim = Extract<Retrato, { tipo: "fim" }>;

function retratoJogo(estado: EstadoJogo, publico: Publico): RetratoJogo {
  const retrato = projetar(estado, publico);
  if (retrato.tipo !== "jogo") throw new Error(`Esperava jogo, veio ${retrato.tipo}.`);
  return retrato;
}

function rodadaDe(estado: EstadoJogo, publico: Publico): RodadaVisivel {
  const rodada = retratoJogo(estado, publico).rodada;
  if (rodada === null) throw new Error("Retrato sem rodada.");
  return rodada;
}

function retratoFim(estado: EstadoJogo, publico: Publico): RetratoFim {
  const retrato = projetar(estado, publico);
  if (retrato.tipo !== "fim") throw new Error(`Esperava fim, veio ${retrato.tipo}.`);
  return retrato;
}

/** Os `ms` da ordem, por participação. */
function tempos(rodada: RodadaVisivel): Record<string, number | null> {
  return Object.fromEntries((rodada.resultado?.ordem ?? []).map((i) => [i.participacaoId, i.ms]));
}

function encerrado(estado: EstadoJogo): EstadoJogo {
  return { ...estado, encerrado: true };
}

/** Ana e Vó escaladas; a Ana já apertou (312), a Vó ainda não. */
function suspense(): EstadoJogo {
  return aplicar(jogoCom(["ana", "vo", "pedro"]), [
    [ORGANIZADOR, escalar(["ana", "vo"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
    [jogador("ana"), responder("r1", t(312)), 3000],
  ]);
}

/** Ana 312, Vó 540, Pedro queimou, Zeca não apertou. */
function revelacao(): EstadoJogo {
  return disputar(jogoCom(["ana", "vo", "pedro", "zeca"]), "r1", {
    ana: t(312),
    vo: t(540),
    pedro: Q,
    zeca: N,
  });
}

/** Ana vence r1 (312) e r3; a Vó vence r2 com o melhor tempo da noite (280); Pedro 600. */
function noite(): EstadoJogo {
  let e = jogoCom(["ana", "vo", "pedro"]);
  e = disputar(e, "r1", { ana: t(312), vo: t(540), pedro: Q });
  e = disputar(e, "r2", { ana: t(400), vo: t(280), pedro: t(600) });
  e = disputar(e, "r3", { ana: t(350), vo: t(500), pedro: N });
  return encerrado(e);
}

test("CEN-30 · suspense", () => {
  const e = suspense();
  const telao = rodadaDe(e, TELAO);
  expect(telao.respondeu).toEqual(["ana"]);
  expect(telao.respostas).toEqual({});
  expect(telao.resultado).toBeNull();

  const vo = rodadaDe(e, eu("vo"));
  expect(vo.respondeu).toEqual(["ana"]);
  expect(vo.respostas).toEqual({});
  expect(JSON.stringify(projetar(e, eu("vo")))).not.toContain("312");

  expect(rodadaDe(e, eu("ana")).respostas).toEqual({ ana: t(312) });
  expect(rodadaDe(e, ORG).respostas).toEqual({ ana: t(312) });
});

test("CEN-26 · o celular recebe a duração, nunca um horário", () => {
  const e = suspense();
  expect(rodadaDe(e, eu("vo")).duracaoAmareloMs).toBe(2400);
  for (const publico of [ORG, TELAO, eu("vo"), eu("ana")])
    expect(JSON.stringify(projetar(e, publico))).not.toContain("iniciadaEm");
});

test("CEN-43 · cada um vê só o próprio tempo", () => {
  const e = revelacao();
  const vo = rodadaDe(e, eu("vo"));
  expect(tempos(vo)).toEqual({ ana: 312, vo: 540, pedro: null, zeca: null });
  expect(vo.respostas).toEqual({ vo: t(540) });
  expect(retratoJogo(e, eu("vo")).ultimosVencedores).toEqual([
    { participacaoId: "ana", nome: "Ana", avatar: avatar("Ana"), ms: 312 },
  ]);
  expect(retratoJogo(e, eu("vo")).placar).toEqual([]);

  expect(tempos(rodadaDe(e, eu("pedro")))).toEqual({
    ana: 312,
    vo: null,
    pedro: null,
    zeca: null,
  });
});

test("CEN-43 · telão mostra ordem sem tempos", () => {
  const e = revelacao();
  const rodada = rodadaDe(e, TELAO);
  expect(rodada.resultado).toEqual({
    tipo: "vencedor",
    vencedores: ["ana"],
    ordem: [
      { ...quem("ana"), posicao: 1, situacao: "tempo", ms: 312 },
      { ...quem("vo"), posicao: 2, situacao: "tempo", ms: null },
      { ...quem("pedro"), posicao: null, situacao: "queimou", ms: null },
      { ...quem("zeca"), posicao: null, situacao: "naoApertou", ms: null },
    ],
    empate: null,
  });
  expect(rodada.respostas).toEqual({});
  expect(rodada.respondeu).toEqual(["ana", "vo", "pedro", "zeca"]);
});

test("CEN-43 · mesa vê todos os tempos", () => {
  const e = revelacao();
  const rodada = rodadaDe(e, ORG);
  expect(tempos(rodada)).toEqual({ ana: 312, vo: 540, pedro: null, zeca: null });
  expect(rodada.respostas).toEqual({ ana: t(312), vo: t(540), pedro: Q, zeca: N });
  expect(retratoJogo(e, ORG).placar.map((i) => [i.nome, i.vitorias, i.melhorMs])).toEqual([
    ["Ana", 1, 312],
    ["Vo", 0, 540],
    ["Pedro", 0, null],
    ["Zeca", 0, null],
  ]);
});

test("CEN-38 · mesa vê quem a rodada espera", () => {
  const e = aplicar(jogoCom(["ana", "vo", "pedro"]), [
    [ORGANIZADOR, escalar(["ana", "vo", "pedro"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
    [jogador("ana"), responder("r1", t(312)), 3000],
    [jogador("vo"), responder("r1", t(540)), 3000],
    [jogador("pedro"), desconectou(), 3500],
  ]);
  const mesa = retratoJogo(e, ORG);
  expect(mesa.rodada?.estado).toBe("emAndamento");
  expect(mesa.rodada?.respondeu).toEqual(["ana", "vo"]);
  expect(mesa.jogadores).toEqual([
    {
      participacaoId: "ana",
      nome: "Ana",
      avatar: avatar("Ana"),
      presenca: "online",
      vistoPorUltimo: null,
    },
    {
      participacaoId: "vo",
      nome: "Vo",
      avatar: avatar("Vo"),
      presenca: "online",
      vistoPorUltimo: null,
    },
    {
      participacaoId: "pedro",
      nome: "Pedro",
      avatar: avatar("Pedro"),
      presenca: "offline",
      vistoPorUltimo: 3500,
    },
  ]);
  expect(retratoJogo(e, TELAO).jogadores.map((j) => [j.presenca, j.vistoPorUltimo])).toEqual([
    ["online", null],
    ["online", null],
    ["offline", null],
  ]);
  expect(retratoJogo(e, eu("ana")).jogadores.every((j) => j.vistoPorUltimo === null)).toBe(true);
});

test("CEN-20 e CEN-22 · mesa sabe por que Jogar trava", () => {
  const inicio = jogoCom(["ana", "vo"]);
  expect(retratoJogo(inicio, ORG).bloqueioJogar).toEqual({ codigo: "minimoDois" });

  const caiu = aplicar(inicio, [
    [ORGANIZADOR, escalar(["ana", "vo"]), 0],
    [jogador("ana"), desconectou(), 100],
  ]);
  expect(retratoJogo(caiu, ORG).bloqueioJogar).toEqual({
    codigo: "escaladoIndisponivel",
    ids: ["ana"],
  });
  expect(retratoJogo(caiu, TELAO).bloqueioJogar).toBeNull();
  expect(retratoJogo(caiu, eu("vo")).bloqueioJogar).toBeNull();
  expect(retratoJogo(caiu, eu("vo")).escalacao).toEqual(["ana", "vo"]);

  const voltou = aplicar(caiu, [[jogador("ana"), conectou(), 200]]);
  expect(retratoJogo(voltou, ORG).bloqueioJogar).toBeNull();
});

test("CEN-10 · jogo encerrado", () => {
  const e = aplicar(jogoCom(["ana", "vo", "pedro"]), [
    [SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 100],
    [ORGANIZADOR, recusar("zeca"), 100],
    [jogador("pedro"), sair(), 200],
  ]);
  const fim = encerrado(e);
  expect(projetar(fim, visitante("id-estranho"))).toEqual({ tipo: "naoExiste" });
  expect(projetar(fim, visitante(null))).toEqual({ tipo: "naoExiste" });
  expect(projetar(fim, visitante("id-zeca"))).toEqual({ tipo: "naoExiste" });
  expect(projetar(fim, eu("zeca"))).toEqual({ tipo: "naoExiste" });
  expect(projetar(fim, eu("fantasma"))).toEqual({ tipo: "naoExiste" });
  expect(projetar(fim, visitante("id-pedro")).tipo).toBe("fim");
  expect(projetar(fim, eu("pedro")).tipo).toBe("fim");
  expect(projetar(fim, ORG).tipo).toBe("fim");
  expect(projetar(fim, TELAO).tipo).toBe("fim");

  // aberto: o visitante vê a tela de entrar
  expect(projetar(e, visitante(null))).toEqual({
    tipo: "entrar",
    codigo: "K7M4Q",
    nomeJogo: "Natal 2026",
  });
  expect(projetar(e, eu("fantasma"))).toEqual({ tipo: "naoExiste" });
});

test("CEN-51 · telão parado", () => {
  const e = revelacao();
  const telao = retratoJogo(e, TELAO);
  expect(telao.rodada?.estado).toBe("fechada");
  expect(telao.jogadores.map((j) => [j.nome, j.presenca])).toEqual([
    ["Ana", "online"],
    ["Vo", "online"],
    ["Pedro", "online"],
    ["Zeca", "online"],
  ]);
  expect(telao.ultimosVencedores).toEqual([
    { participacaoId: "ana", nome: "Ana", avatar: avatar("Ana"), ms: 312 },
  ]);
  expect(telao.placar).toEqual([]);
  expect(telao.pedidos).toEqual([]);

  // rodada sem vencedor depois: o último vencedor continua
  const semNinguem = disputar(e, "r2", { ana: Q, vo: N });
  expect(retratoJogo(semNinguem, TELAO).ultimosVencedores.map((v) => v.participacaoId)).toEqual([
    "ana",
  ]);

  // empate dividido: os dois, com o tempo
  const dividido = aplicar(disputar(e, "r2", { vo: t(300), pedro: t(300) }), [
    [ORGANIZADOR, dividirEmpate(), 5000],
  ]);
  expect(retratoJogo(dividido, TELAO).ultimosVencedores).toEqual([
    { participacaoId: "vo", nome: "Vo", avatar: avatar("Vo"), ms: 300 },
    { participacaoId: "pedro", nome: "Pedro", avatar: avatar("Pedro"), ms: 300 },
  ]);

  // empate pendente ainda não é vitória
  const pendente = disputar(e, "r2", { vo: t(300), pedro: t(300) });
  expect(retratoJogo(pendente, TELAO).ultimosVencedores.map((v) => v.participacaoId)).toEqual([
    "ana",
  ]);
});

test("CEN-54 · encerrar", () => {
  const e = noite();
  const melhorDaNoite = { participacaoId: "vo", nome: "Vo", avatar: avatar("Vo"), ms: 280 };
  expect(retratoFim(e, ORG)).toEqual({
    tipo: "fim",
    nomeJogo: "Natal 2026",
    placar: [
      { participacaoId: "ana", nome: "Ana", avatar: avatar("Ana"), vitorias: 2, melhorMs: 312 },
      { participacaoId: "vo", nome: "Vo", avatar: avatar("Vo"), vitorias: 1, melhorMs: 280 },
      {
        participacaoId: "pedro",
        nome: "Pedro",
        avatar: avatar("Pedro"),
        vitorias: 0,
        melhorMs: 600,
      },
    ],
    posicoes: [1, 2, 3],
    melhorDaNoite,
    eu: null,
  });
  expect(retratoFim(e, TELAO)).toEqual({
    tipo: "fim",
    nomeJogo: "Natal 2026",
    placar: [
      { participacaoId: "ana", nome: "Ana", avatar: avatar("Ana"), vitorias: 2, melhorMs: null },
      { participacaoId: "vo", nome: "Vo", avatar: avatar("Vo"), vitorias: 1, melhorMs: null },
      {
        participacaoId: "pedro",
        nome: "Pedro",
        avatar: avatar("Pedro"),
        vitorias: 0,
        melhorMs: null,
      },
    ],
    posicoes: [1, 2, 3],
    melhorDaNoite,
    eu: null,
  });
  const ana = retratoFim(e, eu("ana"));
  expect(ana.placar.map((i) => [i.nome, i.vitorias, i.melhorMs])).toEqual([
    ["Ana", 2, 312],
    ["Vo", 1, null],
    ["Pedro", 0, null],
  ]);
  expect(ana.melhorDaNoite).toEqual(melhorDaNoite);
});

test("CEN-54 · fim mostra só o melhor tempo da noite e o próprio", () => {
  const e = noite();
  const pedro = retratoFim(e, eu("pedro"));
  expect(pedro.placar.map((i) => [i.nome, i.melhorMs])).toEqual([
    ["Ana", null],
    ["Vo", null],
    ["Pedro", 600],
  ]);
  expect(pedro.melhorDaNoite?.ms).toBe(280);
  const json = JSON.stringify(pedro);
  for (const outro of ["312", "540", "400", "350", "500"]) expect(json).not.toContain(outro);

  // o visitante pela própria identidade
  expect(retratoFim(e, visitante("id-ana")).placar.map((i) => i.melhorMs)).toEqual([
    312,
    null,
    null,
  ]);

  // empate de tempo: o primeiro na ordem do placar
  const empate = encerrado(
    aplicar(disputar(jogoCom(["vo", "ana"]), "r1", { vo: t(300), ana: t(300) }), [
      [ORGANIZADOR, dividirEmpate(), 5000],
    ]),
  );
  expect(retratoFim(empate, TELAO).melhorDaNoite?.participacaoId).toBe("ana");

  // nenhum tempo
  const semTempo = encerrado(disputar(jogoCom(["ana", "vo"]), "r1", { ana: Q, vo: N }));
  expect(retratoFim(semTempo, TELAO).melhorDaNoite).toBeNull();
});

test("CEN-54 · fim traz eu da identidade", () => {
  const e = noite();
  const pedro = retratoFim(e, eu("pedro"));
  expect(pedro.eu).toBe("pedro");
  expect(pedro.placar.find((i) => i.participacaoId === pedro.eu)?.melhorMs).toBe(600);
  expect(retratoFim(e, visitante("id-pedro")).eu).toBe("pedro");
});

test("fim da mesa e do telão traz eu null", () => {
  const e = noite();
  expect(retratoFim(e, ORG).eu).toBeNull();
  expect(retratoFim(e, TELAO).eu).toBeNull();
});

test("fim de quem saiu e pediu de novo traz a participação que está no placar", () => {
  const voltou = aplicar(disputar(jogoCom(["ana", "vo"]), "r1", { ana: t(312), vo: t(540) }), [
    [jogador("ana"), sair(), 5000],
    [SISTEMA, pedir("ana2", "id-ana", "Ana"), 5100],
  ]);
  // o pedido novo ainda pendente: nenhuma linha do placar é da identidade
  expect(retratoFim(encerrado(voltou), eu("ana2")).eu).toBeNull();

  const aceita = encerrado(aplicar(voltou, [[ORGANIZADOR, aceitar("ana2"), 5200]]));
  for (const publico of [eu("ana"), eu("ana2"), visitante("id-ana")])
    expect(retratoFim(aceita, publico).eu).toBe("ana2");
});

test("CEN-54 · o placar final tem só quem estava no jogo", () => {
  let e = jogoCom(["ana", "vo", "pedro"]);
  e = aplicar(e, [
    [SISTEMA, pedir("rosa", "id-rosa", "Tia Rosa"), 100],
    [ORGANIZADOR, aceitar("rosa"), 100],
  ]);
  e = disputar(e, "r1", { pedro: t(300), ana: t(500) });
  e = disputar(e, "r2", { rosa: t(320), vo: t(600) });
  e = aplicar(e, [
    [jogador("pedro"), sair(), 9000],
    [ORGANIZADOR, tirarDoJogo("rosa"), 9000],
    [SISTEMA, pedir("rosa2", "id-rosa2", "Tia Rosa"), 9100],
    [ORGANIZADOR, aceitar("rosa2"), 9100],
  ]);
  const fim = encerrado(e);
  const telao = retratoFim(fim, TELAO);
  expect(telao.placar.map((i) => [i.nome, i.vitorias])).toEqual([
    ["Ana", 0],
    ["Vo", 0],
    ["Tia Rosa", 0],
  ]);
  expect(telao.placar.filter((i) => i.nome === "Tia Rosa")).toHaveLength(1);
  expect(retratoFim(fim, eu("pedro"))).toEqual(telao);
  expect(retratoFim(fim, visitante("id-pedro"))).toEqual(telao);
});

test("CEN-19 · removido volta para entrar", () => {
  const e = aplicar(jogoCom(["ana", "vo", "pedro"]), [
    [ORGANIZADOR, tirarDoJogo("pedro"), 100],
    [jogador("vo"), sair(), 100],
  ]);
  expect(projetar(e, eu("pedro"))).toEqual({
    tipo: "fora",
    motivo: "removido",
    codigo: "K7M4Q",
    nomeJogo: "Natal 2026",
  });
  expect(projetar(e, eu("vo"))).toEqual({
    tipo: "fora",
    motivo: "saiu",
    codigo: "K7M4Q",
    nomeJogo: "Natal 2026",
  });
});

test("CEN-62 · recusado", () => {
  const e = aplicar(jogoCom(["ana"]), [
    [SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 100],
    [ORGANIZADOR, recusar("zeca"), 100],
  ]);
  expect(projetar(e, eu("zeca"))).toEqual({
    tipo: "recusado",
    codigo: "K7M4Q",
    nomeJogo: "Natal 2026",
  });
});

test("pendente vê só aguardando", () => {
  const e = aplicar(jogoCom(["ana"]), [[SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 100]]);
  expect(projetar(e, eu("zeca"))).toEqual({
    tipo: "aguardando",
    codigo: "K7M4Q",
    nomeJogo: "Natal 2026",
    nome: "Zeca",
    avatar: avatar("Zeca"),
  });
});

test("retrato do organizador lista pedidos pendentes", () => {
  const e = aplicar(jogoCom(["ana"]), [
    [SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 100],
    [SISTEMA, pedir("rosa", "id-rosa", "Tia Rosa"), 200],
  ]);
  const mesa = retratoJogo(e, ORG);
  expect(mesa.publico).toBe("organizador");
  expect(mesa.eu).toBeNull();
  expect(mesa.pedidos).toEqual([
    { participacaoId: "zeca", nome: "Zeca", avatar: avatar("Zeca") },
    { participacaoId: "rosa", nome: "Tia Rosa", avatar: avatar("Tia Rosa") },
  ]);
  expect(mesa.jogadores.map((j) => j.participacaoId)).toEqual(["ana"]);
  expect(retratoJogo(e, TELAO).pedidos).toEqual([]);
  const ana = retratoJogo(e, eu("ana"));
  expect(ana.pedidos).toEqual([]);
  expect(ana.publico).toBe("jogador");
  expect(ana.eu).toBe("ana");
});

test("nenhum retrato traz a identidade", () => {
  const aberto = revelacao();
  const pendente = aplicar(jogoCom(["vo"]), [[SISTEMA, pedir("ana", "id-ana", "Ana"), 100]]);
  for (const estado of [aberto, encerrado(aberto), pendente]) {
    // as identidades são `id-<id>`; nenhum id de participação começa assim
    expect(Object.keys(estado.participacoes).some((id) => id.startsWith("id-"))).toBe(false);
    for (const publico of [ORG, TELAO, eu("ana"), visitante("id-ana")])
      expect(JSON.stringify(projetar(estado, publico))).not.toContain("id-");
  }
});

test("CEN-10 · quem já participou vê o fim mesmo com um pedido novo", () => {
  const voltou = aplicar(disputar(jogoCom(["ana", "vo"]), "r1", { ana: t(312), vo: t(540) }), [
    [jogador("ana"), sair(), 5000],
    [SISTEMA, pedir("ana2", "id-ana", "Ana"), 5100],
    [SISTEMA, pedir("zeca", "id-zeca", "Zeca"), 5100],
  ]);
  const pendente = encerrado(voltou);
  const fim = retratoFim(pendente, eu("ana2"));
  expect(fim.tipo).toBe("fim");
  // a Ana saiu, então não tem linha no placar; o próprio tempo vale pela identidade
  expect(fim.placar.map((i) => [i.nome, i.melhorMs])).toEqual([["Vo", null]]);
  expect(projetar(pendente, eu("zeca"))).toEqual({ tipo: "naoExiste" });

  const recusado = encerrado(
    aplicar(voltou, [
      [ORGANIZADOR, recusar("ana2"), 5200],
      [ORGANIZADOR, recusar("zeca"), 5200],
    ]),
  );
  expect(projetar(recusado, eu("ana2")).tipo).toBe("fim");
  expect(projetar(recusado, eu("zeca"))).toEqual({ tipo: "naoExiste" });

  // aceita de novo: a linha é da participação nova, e o melhorMs é o da identidade
  const aceita = encerrado(aplicar(voltou, [[ORGANIZADOR, aceitar("ana2"), 5200]]));
  expect(retratoFim(aceita, eu("ana2")).placar.map((i) => [i.participacaoId, i.melhorMs])).toEqual([
    ["ana2", 312],
    ["vo", null],
  ]);
});

test("CEN-43 · revelação traz o nome de quem foi tirado no meio da rodada", () => {
  const e = aplicar(jogoCom(["ana", "vo", "pedro"]), [
    [ORGANIZADOR, escalar(["ana", "vo", "pedro"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
    [jogador("ana"), responder("r1", t(312)), 3000],
    [jogador("vo"), responder("r1", t(540)), 3000],
    [ORGANIZADOR, tirarDoJogo("pedro"), 3500],
  ]);
  const telao = retratoJogo(e, TELAO);
  expect(telao.jogadores.map((j) => j.participacaoId)).not.toContain("pedro");
  expect(telao.rodada?.resultado?.ordem.find((i) => i.participacaoId === "pedro")).toEqual({
    ...quem("pedro"),
    posicao: null,
    situacao: "naoApertou",
    ms: null,
  });
});

test("rodada parada: cada um vê só o que pode", () => {
  const e = aplicar(jogoCom(["ana", "vo", "pedro"]), [
    [ORGANIZADOR, escalar(["ana", "vo", "pedro"]), 0],
    [ORGANIZADOR, jogar("r1", 0.45), 0],
    [jogador("ana"), responder("r1", t(312)), 3000],
    [jogador("vo"), responder("r1", t(540)), 3000],
    [ORGANIZADOR, parar(), 3500],
  ]);
  const telao = rodadaDe(e, TELAO);
  expect(telao.estado).toBe("parada");
  expect(telao.respostas).toEqual({});
  expect(Object.values(tempos(telao)).every((ms) => ms === null)).toBe(true);
  expect(JSON.stringify(projetar(e, TELAO))).not.toMatch(/312|540/);

  const vo = rodadaDe(e, eu("vo"));
  expect(vo.respostas).toEqual({ vo: t(540) });
  expect(tempos(vo)).toEqual({ ana: null, vo: 540 });
  expect(JSON.stringify(projetar(e, eu("vo")))).not.toContain("312");

  const mesa = rodadaDe(e, ORG);
  expect(mesa.respostas).toEqual({ ana: t(312), vo: t(540) });
  expect(tempos(mesa)).toEqual({ ana: 312, vo: 540 });
});

test("fim: a posição sai dos tempos verdadeiros, mesmo para quem não os vê (D-91, D-26)", () => {
  // Ana e Vó sem vitória nem empate entre si; Zeca e Pedro empatam em vitórias e em tempo.
  const e = encerrado(
    disputar(jogoCom(["ana", "vo", "pedro", "zeca"]), "r1", {
      ana: t(300),
      vo: t(400),
      pedro: t(500),
      zeca: t(500),
    }),
  );
  for (const publico of [ORG, TELAO, eu("vo")]) {
    expect(retratoFim(e, publico).posicoes).toEqual([1, 2, 3, 3]);
  }
});
