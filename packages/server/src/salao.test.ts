import {
  type Ator,
  CONFIG_JOGO_PADRAO,
  type Comando,
  criarJogo,
  type EstadoJogo,
  participacaoAtual,
  reduzir,
  rodadaEmAndamento,
} from "@bdv/domain";
import { expect, test, vi } from "vitest";
import type { Cerebro } from "./cerebro/cerebro.ts";
import { clienteFalso, type DepsFalsas, depsFalsas } from "./cerebro/falsos.ts";
import { criarRepositorioMemoria, type RepositorioMemoria } from "./persistencia/memoria.ts";
import { BancoIndisponivel } from "./persistencia/repositorio.ts";
import { criarSalao, type Salao } from "./salao.ts";

const MIN = 60_000;
const AVATAR = { estilo: "fun-emoji", semente: "x" };
/** Verde de 20 min: o timer da rodada fica pendente além dos 10 min de ócio. */
const CONFIG_LONGA = { ...CONFIG_JOGO_PADRAO, limiteVerdeMs: 20 * MIN };

const assentar = () => new Promise<void>((r) => setImmediate(r));

type Montagem = { salao: Salao; repo: RepositorioMemoria; deps: DepsFalsas };

async function montar(estado: EstadoJogo = criarJogo({ codigo: "K7M4Q", nome: "Natal" })) {
  const repo = criarRepositorioMemoria();
  await repo.criarJogo({ estado, organizadorId: "org-1", segredoTelao: "s1", agora: 0 });
  const deps = depsFalsas();
  const salao = criarSalao({ repositorio: repo, deps, ociosoMs: 10 * MIN });
  return { salao, repo, deps } satisfies Montagem;
}

/** `obter` que exige o jogo e já libera a reserva. */
async function obterLiberado(salao: Salao, codigo = "K7M4Q"): Promise<Cerebro> {
  const obtido = await salao.obter(codigo);
  if (obtido === null) throw new Error("jogo não carregou");
  obtido.liberar();
  return obtido.cerebro;
}

function aplicar(estado: EstadoJogo, ator: Ator, comando: Comando): EstadoJogo {
  const saida = reduzir(estado, ator, comando, 0);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  return saida.estado;
}

/** Duas jogadoras com socket, aceitas, escaladas e uma rodada em andamento. */
function comecarRodada(m: Montagem, cerebro: Cerebro) {
  const clientes = ["ana", "bia"].map((nome) => {
    const cliente = clienteFalso(nome, m.deps.relogio);
    cerebro.entrar(cliente, { papel: "jogador", identidade: `id-${nome}`, organizador: false });
    cerebro.receber(cliente, { tipo: "pedirEntrada", nome, avatar: AVATAR });
    return cliente;
  });
  const ids = ["ana", "bia"].map((nome) => {
    const atual = participacaoAtual(cerebro.estado(), `id-${nome}`);
    if (atual === null) throw new Error("sem participação");
    cerebro.daMesa({ tipo: "aceitar", participacaoId: atual.id });
    return atual.id;
  });
  cerebro.daMesa({ tipo: "escalar", participacaoIds: ids });
  cerebro.daMesa({ tipo: "jogar", rodadaId: "r1", sorteio: 0.5 });
  expect(rodadaEmAndamento(cerebro.estado())).not.toBeNull();
  return clientes;
}

test("duas cargas simultâneas criam um cérebro só", async () => {
  const m = await montar();
  const carregar = vi.spyOn(m.repo, "carregarJogo");
  const [a, b] = await Promise.all([m.salao.obter("K7M4Q"), m.salao.obter("K7M4Q")]);
  expect(a?.cerebro).toBeDefined();
  expect(a?.cerebro).toBe(b?.cerebro);
  expect(carregar).toHaveBeenCalledTimes(1);
  expect(a).toMatchObject({ organizadorId: "org-1", segredoTelao: "s1" });
  expect(m.salao.vivo("K7M4Q")).toBe(a?.cerebro);
  // a terceira, depois, também usa o carregado
  expect((await m.salao.obter("K7M4Q"))?.cerebro).toBe(a?.cerebro);
  expect(carregar).toHaveBeenCalledTimes(1);
});

test("apagado devolve null", async () => {
  const m = await montar();
  await m.repo.marcarApagado("K7M4Q", 10);
  expect(await m.salao.obter("K7M4Q")).toBeNull();
  expect(await m.salao.obter("ZZZZZ")).toBeNull();
  expect(m.salao.vivo("K7M4Q")).toBeNull();
});

test("carga com rodada em andamento grava a rodada parada", async () => {
  let estado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  for (const id of ["ana", "bia"]) {
    estado = aplicar(
      estado,
      { tipo: "sistema" },
      {
        tipo: "pedirEntrada",
        participacaoId: id,
        identidade: `id-${id}`,
        nome: id,
        avatar: AVATAR,
        organizador: false,
      },
    );
    estado = aplicar(estado, { tipo: "organizador" }, { tipo: "aceitar", participacaoId: id });
  }
  estado = aplicar(
    estado,
    { tipo: "organizador" },
    { tipo: "escalar", participacaoIds: ["ana", "bia"] },
  );
  estado = aplicar(
    estado,
    { tipo: "organizador" },
    { tipo: "jogar", rodadaId: "r1", sorteio: 0.5 },
  );
  const m = await montar(estado);
  m.deps.relogio.avancar(5000);

  const cerebro = await obterLiberado(m.salao);
  expect(cerebro.estado().rodadas[0]?.estado).toBe("parada");
  // retomado: ninguém tem socket depois de recarregar
  expect(Object.values(cerebro.estado().participacoes).map((p) => p.presenca)).toEqual([
    "offline",
    "offline",
  ]);
  await assentar();
  const gravado = await m.repo.carregarJogo("K7M4Q", 9000);
  expect(gravado?.estado.rodadas[0]).toMatchObject({ id: "r1", estado: "parada", fechadaEm: 5000 });
  expect(cerebro.ocioso()).toBe(true);
});

test("não descarrega com cliente", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  cerebro.entrar(clienteFalso("telao", m.deps.relogio), { papel: "telao" });
  m.deps.relogio.avancar(11 * MIN);
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
});

test("não descarrega com rodada em andamento", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  // as duas caem: sem clientes e sem timer (ninguém online), mas a rodada segue em andamento
  for (const c of comecarRodada(m, cerebro)) cerebro.sair(c);
  await assentar();
  m.deps.relogio.avancar(11 * MIN);
  await assentar();
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  expect(rodadaEmAndamento(cerebro.estado())).not.toBeNull();
});

test("não descarrega com timer", async () => {
  const m = await montar(criarJogo({ codigo: "K7M4Q", nome: "Natal", config: CONFIG_LONGA }));
  const cerebro = await obterLiberado(m.salao);
  comecarRodada(m, cerebro);
  // fecha os sockets sem presença: as duas seguem online e o tique segue agendado
  cerebro.fecharTodos(1000);
  await assentar();
  m.deps.relogio.avancar(11 * MIN);
  await assentar();
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  // o tique fecha a rodada aos ~20 min; os 10 min de ócio contam dali
  m.deps.relogio.avancar(11 * MIN);
  await assentar();
  m.deps.relogio.avancar(MIN);
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  m.deps.relogio.avancar(9 * MIN);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
});

test("não descarrega com fila cheia", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  m.repo.foraDoAr = true;
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  await assentar();
  m.deps.relogio.avancar(11 * MIN);
  await assentar();
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  m.repo.foraDoAr = false;
  m.deps.relogio.avancar(8000);
  await assentar();
  // a fila esvaziou: os 10 min de ócio contam dali
  m.deps.relogio.avancar(MIN);
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  m.deps.relogio.avancar(10 * MIN);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
  expect((await m.repo.carregarJogo("K7M4Q", 0))?.estado.nome).toBe("Ceia");
});

test("descarrega depois de 10 min ocioso", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  m.deps.relogio.avancar(9 * MIN);
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  m.deps.relogio.avancar(MIN);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
  // a próxima chamada carrega um cérebro novo, com outra carga
  const outro = await obterLiberado(m.salao);
  expect(outro).not.toBe(cerebro);
});

test("os 10 min de ócio contam de quando o último cliente sai", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  const telao = clienteFalso("telao", m.deps.relogio);
  cerebro.entrar(telao, { papel: "telao" });
  m.deps.relogio.avancar(120 * MIN);
  cerebro.sair(telao);
  m.deps.relogio.avancar(MIN);
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  m.deps.relogio.avancar(8 * MIN);
  expect(m.salao.vivo("K7M4Q")).toBe(cerebro);
  m.deps.relogio.avancar(MIN);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
});

test("jogo reservado não é descarregado", async () => {
  const m = await montar();
  const obtido = await m.salao.obter("K7M4Q");
  m.deps.relogio.avancar(11 * MIN);
  expect(m.salao.vivo("K7M4Q")).toBe(obtido?.cerebro);
  obtido?.liberar();
  obtido?.liberar(); // idempotente
  m.deps.relogio.avancar(10 * MIN);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
});

test("banco fora: obter lança BancoIndisponivel e a próxima chamada tenta de novo", async () => {
  const m = await montar();
  m.repo.foraDoAr = true;
  await expect(m.salao.obter("K7M4Q")).rejects.toBeInstanceOf(BancoIndisponivel);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
  m.repo.foraDoAr = false;
  const obtido = await m.salao.obter("K7M4Q");
  expect(obtido?.cerebro.codigo).toBe("K7M4Q");
});

test("esquecer desliga e remove; trocarSegredo vale para o próximo obter", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  m.salao.trocarSegredo("K7M4Q", "s2");
  expect((await m.salao.obter("K7M4Q"))?.segredoTelao).toBe("s2");
  const desligar = vi.spyOn(cerebro, "desligar");
  m.salao.esquecer("K7M4Q");
  expect(desligar).toHaveBeenCalledTimes(1);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
  m.salao.trocarSegredo("ZZZZZ", "x"); // não carregado: nada a fazer
});

test("esquecido durante a carga devolve null e não fica no mapa", async () => {
  const m = await montar();
  const pendente = m.salao.obter("K7M4Q");
  m.salao.esquecer("K7M4Q");
  expect(await pendente).toBeNull();
  expect(m.salao.vivo("K7M4Q")).toBeNull();
});

test("aguardarFilas espera as filas esvaziarem ou o prazo", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  m.repo.foraDoAr = true;
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  await assentar();
  let pronto = false;
  void m.salao.aguardarFilas(5000).then(() => {
    pronto = true;
  });
  m.repo.foraDoAr = false;
  m.deps.relogio.avancar(400);
  await assentar();
  expect(pronto).toBe(false);
  m.deps.relogio.avancar(200); // a nova tentativa (500 ms) grava
  await assentar();
  m.deps.relogio.avancar(100);
  await assentar();
  expect(pronto).toBe(true);

  m.repo.foraDoAr = true;
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Outra" });
  await assentar();
  let venceu = false;
  void m.salao.aguardarFilas(1000).then(() => {
    venceu = true;
  });
  m.deps.relogio.avancar(1000);
  await assentar();
  expect(venceu).toBe(true);
});

test("parar cancela a varredura e as novas tentativas das filas", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  m.repo.foraDoAr = true;
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  await assentar();
  // a varredura e a nova tentativa da fila (BancoIndisponivel)
  expect(m.deps.relogio.pendentes()).toBe(2);
  m.salao.parar();
  expect(m.deps.relogio.pendentes()).toBe(0);
  m.deps.relogio.avancar(10 * MIN);
  await assentar();
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("parar desliga os cérebros: o prazo da rodada passa sem tique nem gravação", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  comecarRodada(m, cerebro);
  await assentar();
  const antes = cerebro.estado();
  const gravar = vi.spyOn(m.repo, "gravar");
  m.salao.parar();
  expect(m.deps.relogio.pendentes()).toBe(0);
  m.deps.relogio.avancar(60 * MIN);
  await assentar();
  expect(cerebro.estado()).toBe(antes);
  expect(rodadaEmAndamento(cerebro.estado())).not.toBeNull();
  expect(gravar).not.toHaveBeenCalled();
});

test("esquecido: entrar fecha com 1012 (o cliente volta e recebe 4404) e comando não grava", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  const gravar = vi.spyOn(m.repo, "gravar");
  m.salao.esquecer("K7M4Q");
  const cliente = clienteFalso("tarde", m.deps.relogio);
  cerebro.entrar(cliente, { papel: "organizador" });
  expect(cliente.fechadoCom).toBe(1012);
  cerebro.receber(cliente, { tipo: "renomearJogo", nome: "Ceia" });
  expect(() => cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" })).toThrow();
  await assentar();
  expect(gravar).not.toHaveBeenCalled();
});

test("parar alcança a fila de um jogo vivo depois da varredura", async () => {
  const m = await montar();
  const obtido = await m.salao.obter("K7M4Q"); // reservado: a varredura não descarrega
  m.deps.relogio.avancar(MIN); // a varredura roda com a fila vazia
  await assentar();
  m.repo.foraDoAr = true;
  obtido?.cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  await assentar();
  expect(m.deps.relogio.pendentes()).toBe(2);
  m.salao.parar();
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("parar alcança a fila de um jogo esquecido com gravação pendente", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  m.repo.foraDoAr = true;
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  await assentar();
  m.salao.esquecer("K7M4Q");
  m.deps.relogio.avancar(MIN); // a varredura não solta a fila que ainda tenta
  await assentar();
  m.salao.parar();
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("fila de jogo esquecido que desistiu sai do salão e não para mais nada", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  const gravar = vi.spyOn(m.repo, "gravar").mockRejectedValue(new Error("violação"));
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  m.salao.esquecer("K7M4Q");
  for (const espera of [0, 500, 1000, 2000, 4000]) {
    m.deps.relogio.avancar(espera);
    await assentar();
  }
  expect(gravar).toHaveBeenCalledTimes(5);
  expect(m.salao.filasSoltas()).toBe(1);
  m.deps.relogio.avancar(MIN);
  expect(m.salao.filasSoltas()).toBe(0);
});

test("fila que voltou a tentar depois de desistir segue ao alcance do parar", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  const gravar = vi.spyOn(m.repo, "gravar");
  for (let i = 0; i < 5; i += 1) gravar.mockRejectedValueOnce(new Error("violação"));
  gravar.mockRejectedValue(new BancoIndisponivel());
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  for (const espera of [0, 500, 1000, 2000, 4000]) {
    m.deps.relogio.avancar(espera);
    await assentar();
  }
  expect(gravar).toHaveBeenCalledTimes(5);
  // desistiu; o banco cai, e um comando novo faz a fila voltar a tentar
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia 2" });
  await assentar();
  expect(gravar).toHaveBeenCalledTimes(6);
  m.salao.esquecer("K7M4Q");
  expect(m.salao.filasSoltas()).toBe(1);
  m.salao.parar();
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("parar durante a carga: o jogo não fica vivo e a fila nasce parada", async () => {
  const m = await montar();
  const pendente = m.salao.obter("K7M4Q");
  m.salao.parar();
  await expect(pendente).rejects.toBeInstanceOf(BancoIndisponivel);
  expect(m.salao.vivo("K7M4Q")).toBeNull();
  await assentar();
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("prazo das filas estourado registra filasPendentes por jogo", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  m.repo.foraDoAr = true;
  cerebro.daMesa({ tipo: "renomearJogo", nome: "Ceia" });
  await assentar();
  let pronto = false;
  void m.salao.aguardarFilas(1000).then(() => {
    pronto = true;
  });
  m.deps.relogio.avancar(1000);
  await assentar();
  expect(pronto).toBe(true);
  const linha = m.deps.log.linhas.find((l) => l.msg === "filasPendentes");
  expect(linha).toMatchObject({ nivel: "erro", dados: { codigo: "K7M4Q" } });
  expect((linha?.dados as { eventos?: number } | undefined)?.eventos).toBeGreaterThan(0);
});

test("filas vazias no prazo não registram nada", async () => {
  const m = await montar();
  await obterLiberado(m.salao);
  await m.salao.aguardarFilas(1000);
  expect(m.deps.log.linhas.some((l) => l.msg === "filasPendentes")).toBe(false);
});

test("pararRodada para a rodada em andamento e não faz nada sem rodada", async () => {
  const m = await montar();
  const cerebro = await obterLiberado(m.salao);
  const gravar = vi.spyOn(m.repo, "gravar");
  await m.salao.pararRodada("K7M4Q");
  expect(gravar).not.toHaveBeenCalled();
  // jogo não carregado: nada
  await m.salao.pararRodada("ZZZZZ");

  comecarRodada(m, cerebro);
  await assentar();
  let parou = false;
  void m.salao.pararRodada("K7M4Q").then(() => {
    parou = true;
  });
  await assentar();
  m.deps.relogio.avancar(100);
  await assentar();
  expect(parou).toBe(true);
  expect(rodadaEmAndamento(cerebro.estado())).toBeNull();
  expect(cerebro.estado().rodadas.at(-1)?.estado).toBe("parada");
  const gravado = await m.repo.carregarJogo("K7M4Q", 0);
  expect(gravado?.estado.rodadas.at(-1)?.estado).toBe("parada");
});
