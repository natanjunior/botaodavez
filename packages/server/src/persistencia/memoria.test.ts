import { type Ator, type Comando, criarJogo, type EstadoJogo, reduzir } from "@bdv/domain";
import { expect, test } from "vitest";
import { criarRepositorioMemoria } from "./memoria.ts";
import { BancoIndisponivel } from "./repositorio.ts";

const SISTEMA: Ator = { tipo: "sistema" };
const ORGANIZADOR: Ator = { tipo: "organizador" };

function aplicar(estado: EstadoJogo, ator: Ator, comando: Comando, agora: number) {
  const saida = reduzir(estado, ator, comando, agora);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  return saida;
}

function pedir(participacaoId: string, nome: string): Comando {
  return {
    tipo: "pedirEntrada",
    participacaoId,
    identidade: `id-${participacaoId}`,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    organizador: false,
  };
}

test("criarJogo recusa código em uso, inclusive apagado", async () => {
  const repo = criarRepositorioMemoria();
  const estado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  const novo = { estado, organizadorId: "org-1", segredoTelao: "s1", agora: 1000 };
  expect(await repo.criarJogo(novo)).toBe("ok");
  expect(await repo.criarJogo({ ...novo, organizadorId: "org-2" })).toBe("codigoEmUso");

  await repo.marcarApagado("K7M4Q", 2000);
  expect(await repo.criarJogo(novo)).toBe("codigoEmUso");
  expect(await repo.listarJogos("org-1")).toEqual([]);
  expect((await repo.carregarJogo("K7M4Q", 3000))?.apagado).toBe(true);
  expect(await repo.carregarJogo("ZZZZZ", 3000)).toBeNull();
});

test("carregar devolve o que gravar gravou", async () => {
  const repo = criarRepositorioMemoria();
  const inicial = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  await repo.criarJogo({ estado: inicial, organizadorId: "org-1", segredoTelao: "s1", agora: 0 });

  const p1 = aplicar(inicial, SISTEMA, pedir("ana", "Ana"), 100);
  const p2 = aplicar(p1.estado, SISTEMA, pedir("vo", "Vó"), 100);
  const p3 = aplicar(p2.estado, ORGANIZADOR, { tipo: "aceitar", participacaoId: "ana" }, 200);
  const ana: Ator = { tipo: "jogador", participacaoId: "ana" };
  const caiu = aplicar(p3.estado, ana, { tipo: "desconectou" }, 300);
  const p4 = aplicar(caiu.estado, ana, { tipo: "conectou" }, 350);
  const p5 = aplicar(p4.estado, ORGANIZADOR, { tipo: "renomearJogo", nome: "Ceia" }, 400);
  let anterior = inicial;
  for (const passo of [p1, p2, p3, caiu, p4, p5]) {
    await repo.gravar(anterior, passo.estado, passo.eventos, 500);
    anterior = passo.estado;
  }
  await repo.trocarSegredoTelao("K7M4Q", "s2");

  const registro = await repo.carregarJogo("K7M4Q", 9000);
  expect(registro).toMatchObject({ organizadorId: "org-1", segredoTelao: "s2", apagado: false });
  const estado = registro?.estado;
  expect(estado?.nome).toBe("Ceia");
  expect(Object.keys(estado?.participacoes ?? {})).toEqual(["ana", "vo"]);
  expect(estado?.participacoes.ana).toEqual({
    ...p5.estado.participacoes.ana,
    presenca: "offline",
    presencaDesde: 9000,
    // a última transição foi para online: o processo caiu, vale o instante da carga
    vistoPorUltimo: 9000,
  });
  expect(estado?.participacoes.vo).toEqual({
    ...p5.estado.participacoes.vo,
    presenca: "offline",
    presencaDesde: 9000,
    // nasceu online no pedido e nunca caiu: o processo caiu com ela online
    vistoPorUltimo: 9000,
  });
  // a carga é uma cópia: mexer nela não muda o que está guardado
  if (estado) estado.nome = "Outro";
  expect((await repo.carregarJogo("K7M4Q", 9000))?.estado.nome).toBe("Ceia");
  expect(await repo.listarJogos("org-1")).toEqual([
    { codigo: "K7M4Q", nome: "Ceia", encerrado: false, rodadas: 0, criadoEm: 0 },
  ]);
});

test("participação nova grava online em pedido_em", async () => {
  const repo = criarRepositorioMemoria();
  const inicial = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  await repo.criarJogo({ estado: inicial, organizadorId: "org-1", segredoTelao: "s1", agora: 0 });
  const pediu = aplicar(inicial, SISTEMA, pedir("ana", "Ana"), 100);
  await repo.gravar(inicial, pediu.estado, pediu.eventos, 100);
  const caiu = aplicar(
    pediu.estado,
    { tipo: "jogador", participacaoId: "ana" },
    { tipo: "desconectou" },
    200,
  );
  await repo.gravar(pediu.estado, caiu.estado, caiu.eventos, 200);
  expect((await repo.carregarJogo("K7M4Q", 9000))?.estado.participacoes.ana?.vistoPorUltimo).toBe(
    200,
  );

  const outro = criarJogo({ codigo: "B2C3D", nome: "Outro" });
  const comBia = aplicar(outro, SISTEMA, pedir("bia", "Bia"), 400);
  await repo.criarJogo({
    estado: comBia.estado,
    organizadorId: "org-1",
    segredoTelao: "s",
    agora: 400,
  });
  expect((await repo.carregarJogo("B2C3D", 9000))?.estado.participacoes.bia?.vistoPorUltimo).toBe(
    9000,
  );
});

test("fora do ar, todo método rejeita com BancoIndisponivel", async () => {
  const repo = criarRepositorioMemoria();
  repo.foraDoAr = true;
  const estado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  await expect(
    repo.criarJogo({ estado, organizadorId: "o", segredoTelao: "s", agora: 0 }),
  ).rejects.toBeInstanceOf(BancoIndisponivel);
  await expect(repo.carregarJogo("K7M4Q", 0)).rejects.toBeInstanceOf(BancoIndisponivel);
  await expect(repo.gravar(estado, estado, [], 0)).rejects.toBeInstanceOf(BancoIndisponivel);
  await expect(repo.listarJogos("o")).rejects.toBeInstanceOf(BancoIndisponivel);
});
