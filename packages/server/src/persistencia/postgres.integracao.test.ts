import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  type Participacao,
  type Resposta,
  reduzir,
} from "@bdv/domain";
import type { Sql } from "postgres";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { depsFalsas, relogioFalso } from "../cerebro/falsos.ts";
import { criarOrganizador, envSupabase, limparBanco } from "../teste/supabase.ts";
import { criarFila } from "./fila.ts";
import { conectarBanco, criarRepositorioPostgres } from "./postgres.ts";
import { BancoIndisponivel, type Repositorio } from "./repositorio.ts";

/** Instantes de teste: milissegundos a partir de uma noite de Natal. */
const T0 = Date.UTC(2026, 11, 24, 20, 0, 0);
const t = (ms: number) => T0 + ms;

const SISTEMA: Ator = { tipo: "sistema" };
const ORGANIZADOR: Ator = { tipo: "organizador" };
const jogador = (participacaoId: string): Ator => ({ tipo: "jogador", participacaoId });
const tempo = (ms: number): Resposta => ({ tipo: "tempo", ms });
const QUEIMOU: Resposta = { tipo: "queimou" };

type Passo = [Ator, Comando, number];

function pedir(id: string, nome: string, semente = nome): Comando {
  return {
    tipo: "pedirEntrada",
    participacaoId: id,
    identidade: `hash-${id}`,
    nome,
    avatar: { estilo: "fun-emoji", semente },
    organizador: false,
  };
}
const aceitar = (id: string): Comando => ({ tipo: "aceitar", participacaoId: id });
const escalar = (ids: string[]): Comando => ({ tipo: "escalar", participacaoIds: ids });
const jogar = (rodadaId: string): Comando => ({ tipo: "jogar", rodadaId, sorteio: 0.45 });
const desempatar = (rodadaId: string): Comando => ({ tipo: "desempatar", rodadaId, sorteio: 0.45 });
const responder = (rodadaId: string, resposta: Resposta): Comando => ({
  tipo: "responder",
  rodadaId,
  resposta,
});
const PARAR: Comando = { tipo: "parar" };
const CONECTOU: Comando = { tipo: "conectou" };
const DESCONECTOU: Comando = { tipo: "desconectou" };

/** Pede e aceita cada um, no instante dado. */
function ativos(ids: string[], agora: number): Passo[] {
  return ids.flatMap((id): Passo[] => [
    [SISTEMA, pedir(id, id.charAt(0).toUpperCase() + id.slice(1)), agora],
    [ORGANIZADOR, aceitar(id), agora],
  ]);
}

let sql: Sql;
let repo: Repositorio;
let organizadorId: string;

beforeAll(async () => {
  const env = envSupabase();
  sql = conectarBanco({ urlBanco: env.urlBanco, prepararConsultas: true });
  repo = criarRepositorioPostgres(sql);
  organizadorId = (await criarOrganizador()).id;
});

beforeEach(async () => {
  await limparBanco(sql);
});

afterAll(async () => {
  await sql?.end();
});

async function novoJogo(codigo = "K7M4Q", agora = t(0)): Promise<EstadoJogo> {
  const estado = criarJogo({ codigo, nome: "Natal 2026" });
  expect(await repo.criarJogo({ estado, organizadorId, segredoTelao: "segredo", agora })).toBe(
    "ok",
  );
  return estado;
}

/** Aplica cada passo com o domínio e grava a diferença, como a fila faria. */
async function aplicar(estado: EstadoJogo, passos: Passo[]): Promise<EstadoJogo> {
  let atual = estado;
  for (const [ator, comando, agora] of passos) {
    const saida = reduzir(atual, ator, comando, agora);
    if (!saida.ok) throw new Error(`Recusado ${comando.tipo}: ${JSON.stringify(saida.recusa)}`);
    await repo.gravar(atual, saida.estado, saida.eventos, agora);
    atual = saida.estado;
  }
  return atual;
}

async function carregar(codigo: string, agora: number): Promise<EstadoJogo> {
  const registro = await repo.carregarJogo(codigo, agora);
  if (registro === null) throw new Error(`Jogo ${codigo} não carregou`);
  return registro.estado;
}

/** O estado como a carga deve devolvê-lo: todos offline desde `agora`. */
function comoCarregado(
  estado: EstadoJogo,
  agora: number,
  vistoPorUltimo: Record<string, number | null> = {},
): EstadoJogo {
  const participacoes: Record<string, Participacao> = {};
  for (const p of Object.values(estado.participacoes))
    participacoes[p.id] = {
      ...p,
      presenca: "offline",
      presencaDesde: agora,
      vistoPorUltimo: vistoPorUltimo[p.id] ?? null,
    };
  return { ...estado, participacoes, rodadas: semEntregas(estado.rodadas) };
}

/** As `entregas` vivem só na memória do cérebro (N15): o banco nunca as grava. */
function semEntregas(rodadas: EstadoJogo["rodadas"]): EstadoJogo["rodadas"] {
  return rodadas.map(({ entregas: _, ...r }) => r);
}

async function sessoes(participacao: string) {
  const linhas = await sql<{ inicio: Date; fim: Date | null }[]>`
    select inicio, fim from sessoes where participacao = ${participacao} order by id`;
  return linhas.map((l) => [l.inicio.getTime(), l.fim?.getTime() ?? null]);
}

async function presencas(participacao: string) {
  const linhas = await sql<{ para: string; em: Date }[]>`
    select para, em from presenca where participacao = ${participacao} order by id`;
  return linhas.map((l) => [l.para, l.em.getTime()]);
}

test("CEN-05 · código de jogo apagado não volta", async () => {
  await novoJogo("AAAAA", t(1000));
  await novoJogo("BBBBB", t(2000));
  expect(await repo.listarJogos(organizadorId)).toEqual([
    { codigo: "BBBBB", nome: "Natal 2026", encerrado: false, rodadas: 0, criadoEm: t(2000) },
    { codigo: "AAAAA", nome: "Natal 2026", encerrado: false, rodadas: 0, criadoEm: t(1000) },
  ]);

  await repo.marcarApagado("AAAAA", t(3000));
  const estado = criarJogo({ codigo: "AAAAA", nome: "Outro" });
  expect(await repo.criarJogo({ estado, organizadorId, segredoTelao: "x", agora: t(4000) })).toBe(
    "codigoEmUso",
  );
  expect((await repo.listarJogos(organizadorId)).map((j) => j.codigo)).toEqual(["BBBBB"]);
  expect(await repo.carregarJogo("AAAAA", t(5000))).toMatchObject({
    apagado: true,
    organizadorId,
    estado: { codigo: "AAAAA", nome: "Natal 2026" },
  });
  expect(await repo.carregarJogo("ZZZZZ", t(5000))).toBeNull();

  await repo.trocarSegredoTelao("BBBBB", "novo");
  expect((await repo.carregarJogo("BBBBB", t(5000)))?.segredoTelao).toBe("novo");
});

test("ida e volta preserva participações, avatar, ordem e escalação", async () => {
  // Três pedidos no mesmo instante, em ordem que não é a alfabética dos ids.
  const estado = await aplicar(await novoJogo(), [
    [SISTEMA, pedir("c-id", "Carla", "s-carla"), t(100)],
    [SISTEMA, pedir("a-id", "Ana", "s-ana"), t(100)],
    [SISTEMA, pedir("b-id", "Bia", "s-bia"), t(100)],
    [ORGANIZADOR, aceitar("b-id"), t(200)],
    [ORGANIZADOR, aceitar("c-id"), t(200)],
    [ORGANIZADOR, { tipo: "recusar", participacaoId: "a-id" }, t(300)],
    [ORGANIZADOR, escalar(["b-id", "c-id"]), t(400)],
    [ORGANIZADOR, { tipo: "renomearJogo", nome: "Ceia" }, t(500)],
  ]);

  const carregado = await carregar("K7M4Q", t(9000));
  expect(Object.keys(carregado.participacoes)).toEqual(["c-id", "a-id", "b-id"]);
  expect(carregado.participacoes["a-id"]?.avatar).toEqual({
    estilo: "fun-emoji",
    semente: "s-ana",
  });
  expect(carregado.escalacao).toEqual(["b-id", "c-id"]);
  // os três nasceram online no pedido e nunca caíram: vistos no instante da carga
  expect(carregado).toEqual(
    comoCarregado(estado, t(9000), { "c-id": t(9000), "a-id": t(9000), "b-id": t(9000) }),
  );
});

test("CEN-50 · toda rodada fica gravada", async () => {
  const estado = await aplicar(await novoJogo(), [
    ...ativos(["ana", "vo"], t(0)),
    [ORGANIZADOR, escalar(["vo", "ana"]), t(100)],
    [ORGANIZADOR, jogar("r1"), t(1000)],
    [jogador("ana"), responder("r1", tempo(300)), t(4000)],
    [jogador("vo"), responder("r1", tempo(420)), t(4000)],
    [ORGANIZADOR, jogar("r2"), t(5000)],
    [jogador("ana"), responder("r2", QUEIMOU), t(6000)],
    [jogador("vo"), responder("r2", tempo(500)), t(8000)],
    [ORGANIZADOR, jogar("r3"), t(9000)],
    [jogador("vo"), responder("r3", tempo(310)), t(12000)],
    [ORGANIZADOR, PARAR, t(12100)],
  ]);
  expect(estado.rodadas.map((r) => r.estado)).toEqual(["fechada", "fechada", "parada"]);

  const carregado = await carregar("K7M4Q", t(20000));
  expect(carregado.rodadas).toEqual(semEntregas(estado.rodadas));
  expect(carregado.rodadas[2]?.respostas).toEqual({ vo: tempo(310) });
  expect((await repo.listarJogos(organizadorId))[0]?.rodadas).toBe(3);
});

test("empate ignorado, desempatado e de volta a pendente são gravados", async () => {
  let estado = await aplicar(await novoJogo(), [
    ...ativos(["ana", "vo", "pedro"], t(0)),
    [ORGANIZADOR, escalar(["ana", "vo", "pedro"]), t(100)],
    [ORGANIZADOR, jogar("r1"), t(1000)],
    [jogador("ana"), responder("r1", tempo(300)), t(4000)],
    [jogador("vo"), responder("r1", tempo(500)), t(4000)],
    [jogador("pedro"), responder("r1", tempo(300)), t(4000)],
  ]);
  const empateDaR1 = async () => (await carregar("K7M4Q", t(90000))).rodadas[0]?.resultado?.empate;
  expect(await empateDaR1()).toBe("pendente");

  estado = await aplicar(estado, [[ORGANIZADOR, desempatar("r2"), t(5000)]]);
  expect(await empateDaR1()).toBe("desempatado");

  // Desempate parado devolve o empate (D-50), sem evento próprio.
  estado = await aplicar(estado, [[ORGANIZADOR, PARAR, t(6000)]]);
  expect(await empateDaR1()).toBe("pendente");

  estado = await aplicar(estado, [[ORGANIZADOR, jogar("r3"), t(7000)]]);
  expect(await empateDaR1()).toBe("ignorado");
  expect((await carregar("K7M4Q", t(90000))).rodadas).toEqual(semEntregas(estado.rodadas));
});

test("sessão abre ao aceitar e fecha ao sair, tirar e encerrar", async () => {
  await aplicar(await novoJogo(), [
    ...ativos(["ana", "vo", "bia"], t(100)),
    [SISTEMA, pedir("lu", "Lu"), t(150)],
    [jogador("vo"), { tipo: "sair" }, t(200)],
    [ORGANIZADOR, { tipo: "tirarDoJogo", participacaoId: "bia" }, t(300)],
    [ORGANIZADOR, { tipo: "encerrar" }, t(400)],
  ]);
  expect(await sessoes("ana")).toEqual([[t(100), t(400)]]);
  expect(await sessoes("vo")).toEqual([[t(100), t(200)]]);
  expect(await sessoes("bia")).toEqual([[t(100), t(300)]]);
  expect(await sessoes("lu")).toEqual([]);

  const carregado = await carregar("K7M4Q", t(9000));
  expect(carregado.encerrado).toBe(true);
  expect((await repo.listarJogos(organizadorId))[0]?.encerrado).toBe(true);
  // a carga de um jogo encerrado não reabre sessão
  expect(await sessoes("ana")).toEqual([[t(100), t(400)]]);
});

test("eventos acumulados na queda gravam cada um no próprio instante", async () => {
  const pedido = await aplicar(await novoJogo(), [[SISTEMA, pedir("ana", "Ana"), t(50)]]);
  let foraDoAr = true;
  const comQueda: Repositorio = {
    ...repo,
    gravar: (...args) =>
      foraDoAr ? Promise.reject(new BancoIndisponivel()) : repo.gravar(...args),
  };
  const deps = depsFalsas({}, relogioFalso(t(100)));
  const fila = criarFila({
    repositorio: comQueda,
    deps,
    estadoGravado: pedido,
    limite: 500,
    aoMudar: () => {},
  });
  // aceita em t(100) e sai em t(300), os dois com o banco fora
  const aceito = reduzir(pedido, ORGANIZADOR, aceitar("ana"), t(100));
  if (!aceito.ok) throw new Error("aceitar recusado");
  fila.enfileirar(pedido, aceito.estado, aceito.eventos, t(100));
  await new Promise((ok) => setImmediate(ok));
  deps.relogio.avancar(200);
  const saiu = reduzir(aceito.estado, jogador("ana"), { tipo: "sair" }, t(300));
  if (!saiu.ok) throw new Error("sair recusado");
  fila.enfileirar(aceito.estado, saiu.estado, saiu.eventos, t(300));
  foraDoAr = false;
  deps.relogio.avancar(1000);
  await expect.poll(() => fila.vazia()).toBe(true);
  expect(await sessoes("ana")).toEqual([[t(100), t(300)]]);
  fila.parar();
});

test("presença grava só transições e vistoPorUltimo volta", async () => {
  const estado = await aplicar(await novoJogo(), [
    ...ativos(["ana", "vo", "bia"], t(0)),
    [jogador("ana"), DESCONECTOU, t(1000)],
    [jogador("ana"), CONECTOU, t(2000)],
    [jogador("ana"), DESCONECTOU, t(3000)],
    [jogador("vo"), DESCONECTOU, t(1500)],
    [jogador("vo"), CONECTOU, t(2500)],
    // repetido: o domínio não muda nada e não há transição a gravar
    [jogador("vo"), CONECTOU, t(2600)],
  ]);
  expect(await presencas("ana")).toEqual([
    ["online", t(0)],
    ["offline", t(1000)],
    ["online", t(2000)],
    ["offline", t(3000)],
  ]);
  expect(await presencas("vo")).toEqual([
    ["online", t(0)],
    ["offline", t(1500)],
    ["online", t(2500)],
  ]);
  expect(await presencas("bia")).toEqual([["online", t(0)]]);

  const carregado = await carregar("K7M4Q", t(9000));
  // vo e bia estavam online quando o processo caiu: vistos no instante da carga
  expect(carregado).toEqual(
    comoCarregado(estado, t(9000), { ana: t(3000), vo: t(9000), bia: t(9000) }),
  );
});

test("carregar fecha sessões abertas, reabre a dos ativos e põe todos offline", async () => {
  await aplicar(await novoJogo(), [
    ...ativos(["ana", "vo"], t(100)),
    [SISTEMA, pedir("bia", "Bia"), t(150)],
    [jogador("ana"), DESCONECTOU, t(200)],
    [jogador("ana"), CONECTOU, t(300)],
    [jogador("vo"), DESCONECTOU, t(400)],
  ]);

  const carregado = await carregar("K7M4Q", t(5000));
  expect(Object.values(carregado.participacoes).map((p) => p.presenca)).toEqual([
    "offline",
    "offline",
    "offline",
  ]);
  expect(await sessoes("ana")).toEqual([
    [t(100), t(5000)],
    [t(5000), null],
  ]);
  expect(await sessoes("vo")).toEqual([
    [t(100), t(5000)],
    [t(5000), null],
  ]);
  expect(await sessoes("bia")).toEqual([]);
  expect(await presencas("ana")).toEqual([
    ["online", t(100)],
    ["offline", t(200)],
    ["online", t(300)],
    ["offline", t(5000)],
  ]);
  expect(await presencas("vo")).toEqual([
    ["online", t(100)],
    ["offline", t(400)],
  ]);
  expect(await presencas("bia")).toEqual([
    ["online", t(150)],
    ["offline", t(5000)],
  ]);
});

test("carregar jogo apagado não grava nada", async () => {
  await aplicar(await novoJogo(), [
    ...ativos(["ana"], t(100)),
    [jogador("ana"), DESCONECTOU, t(200)],
    [jogador("ana"), CONECTOU, t(300)],
  ]);
  await repo.marcarApagado("K7M4Q", t(400));

  expect((await repo.carregarJogo("K7M4Q", t(5000)))?.apagado).toBe(true);
  expect(await sessoes("ana")).toEqual([[t(100), null]]);
  expect(await presencas("ana")).toEqual([
    ["online", t(100)],
    ["offline", t(200)],
    ["online", t(300)],
  ]);
});

test("participação nova grava online em pedido_em", async () => {
  const inicial = await novoJogo();
  const pediu = reduzir(inicial, SISTEMA, pedir("ana", "Ana"), t(100));
  if (!pediu.ok) throw new Error("pedido recusado");
  await repo.gravar(inicial, pediu.estado, pediu.eventos, t(100));
  // a fila tentando de novo a mesma gravação não duplica a linha
  await repo.gravar(inicial, pediu.estado, pediu.eventos, t(100));
  await aplicar(pediu.estado, [[ORGANIZADOR, aceitar("ana"), t(200)]]);
  expect(await presencas("ana")).toEqual([["online", t(100)]]);

  const carregado = await carregar("K7M4Q", t(9000));
  expect(carregado.participacoes.ana?.vistoPorUltimo).toBe(t(9000));
  expect(await presencas("ana")).toEqual([
    ["online", t(100)],
    ["offline", t(9000)],
  ]);
});

test("banco fora vira BancoIndisponivel", async () => {
  const fora = conectarBanco({
    urlBanco: "postgres://postgres:postgres@127.0.0.1:1/postgres",
    prepararConsultas: true,
  });
  const repoFora = criarRepositorioPostgres(fora);
  const estado = criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" });
  try {
    await expect(repoFora.carregarJogo("K7M4Q", t(0))).rejects.toBeInstanceOf(BancoIndisponivel);
    await expect(
      repoFora.criarJogo({ estado, organizadorId, segredoTelao: "s", agora: t(0) }),
    ).rejects.toBeInstanceOf(BancoIndisponivel);
    await expect(repoFora.gravar(estado, estado, [], t(0))).rejects.toBeInstanceOf(
      BancoIndisponivel,
    );
  } finally {
    await fora.end();
  }
});
