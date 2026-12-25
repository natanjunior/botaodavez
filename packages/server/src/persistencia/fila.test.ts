import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  reduzir,
  type Saida,
} from "@bdv/domain";
import { expect, test } from "vitest";
import { type DepsFalsas, depsFalsas } from "../cerebro/falsos.ts";

import { criarFila, type Fila } from "./fila.ts";
import { criarRepositorioMemoria, type RepositorioMemoria } from "./memoria.ts";
import { BancoIndisponivel, type Repositorio } from "./repositorio.ts";

const SISTEMA: Ator = { tipo: "sistema" };
const ORGANIZADOR: Ator = { tipo: "organizador" };

function aplicar(
  estado: EstadoJogo,
  ator: Ator,
  comando: Comando,
  agora = 0,
): Saida & { ok: true } {
  const saida = reduzir(estado, ator, comando, agora);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  return saida;
}

function pedir(id: string): Comando {
  return {
    tipo: "pedirEntrada",
    participacaoId: id,
    identidade: `id-${id}`,
    nome: id,
    avatar: { estilo: "fun-emoji", semente: id },
    organizador: false,
  };
}

/** Deixa as gravações do repositório em memória (que resolvem na hora) terminarem. */
const assentar = () => new Promise<void>((r) => setImmediate(r));

type Chamada = { anterior: EstadoJogo; novo: EstadoJogo; ok: boolean };

/**
 * Embrulha o repositório em memória: registra cada `gravar`, lança os erros de `falhas` (um por
 * chamada, enquanto houver) e imita as FKs do Postgres: a resposta só entra se a participação já
 * foi gravada, por esta gravação ou por uma anterior, pela diferença `anterior` → `novo`.
 */
function embrulhar(base: RepositorioMemoria, falhas: (() => unknown)[] = []) {
  const chamadas: Chamada[] = [];
  const gravadas = new Set<string>();
  const repositorio: Repositorio = {
    ...base,
    async gravar(anterior, novo, eventos, agora) {
      const falha = falhas.shift();
      try {
        if (falha !== undefined) throw falha();
        const novas = Object.values(novo.participacoes)
          .filter((p) => anterior.participacoes[p.id] !== p)
          .map((p) => p.id);
        for (const r of novo.rodadas)
          for (const id of Object.keys(r.respostas))
            if (!gravadas.has(id) && !novas.includes(id))
              throw new Error(`FK: participação ${id} não gravada`);
        await base.gravar(anterior, novo, eventos, agora);
        for (const id of novas) gravadas.add(id);
        chamadas.push({ anterior, novo, ok: true });
      } catch (e) {
        chamadas.push({ anterior, novo, ok: false });
        throw e;
      }
    },
  };
  return { repositorio, chamadas, gravadas };
}

type Montagem = {
  fila: Fila;
  deps: DepsFalsas;
  memoria: RepositorioMemoria;
  chamadas: Chamada[];
  inicial: EstadoJogo;
  mudancas: { n: number };
};

async function montar(
  p: { inicial?: EstadoJogo; limite?: number; falhas?: (() => unknown)[] } = {},
): Promise<Montagem> {
  const deps = depsFalsas();
  const memoria = criarRepositorioMemoria();
  const inicial = p.inicial ?? criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  await memoria.criarJogo({ estado: inicial, organizadorId: "org", segredoTelao: "s", agora: 0 });
  const { repositorio, chamadas, gravadas } = embrulhar(memoria, p.falhas);
  for (const id of Object.keys(inicial.participacoes)) gravadas.add(id);
  const mudancas = { n: 0 };
  const fila = criarFila({
    repositorio,
    deps,
    estadoGravado: inicial,
    limite: p.limite ?? 500,
    aoMudar: () => {
      mudancas.n += 1;
    },
  });
  return { fila, deps, memoria, chamadas, inicial, mudancas };
}

/** Passa o comando pela fila como o cérebro passaria. */
function passar(m: { fila: Fila; deps: DepsFalsas }, estado: EstadoJogo, ator: Ator, c: Comando) {
  const agora = m.deps.agora();
  const saida = aplicar(estado, ator, c, agora);
  m.fila.enfileirar(estado, saida.estado, saida.eventos, agora);
  return saida.estado;
}

const renomear = (nome: string): Comando => ({ tipo: "renomearJogo", nome });

test("grava contra o último gravado", async () => {
  const m = await montar({ falhas: [() => new BancoIndisponivel()] });
  const s1 = passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  await assentar();
  // a primeira falhou; a segunda mudança chega com o cérebro dizendo "anterior = s1"
  const s2 = passar(m, s1, ORGANIZADOR, renomear("Dois"));
  m.deps.relogio.avancar(500);
  await assentar();
  expect(m.chamadas.map((c) => [c.anterior, c.novo, c.ok])).toEqual([
    [m.inicial, s1, false],
    // contra o último gravado (o inicial), e não contra o s1 que nunca chegou ao banco
    [m.inicial, s2, true],
  ]);
  const s3 = passar(m, s2, ORGANIZADOR, renomear("Três"));
  await assentar();
  expect(m.chamadas[2]).toEqual({ anterior: s2, novo: s3, ok: true });
  expect((await m.memoria.carregarJogo("K7M4Q", 0))?.estado.nome).toBe("Três");
});

test("duas mudanças durante a queda viram uma gravação com as duas", async () => {
  // Ana já está gravada; a Bia entra e responde com o banco fora.
  const comAna = aplicar(
    aplicar(criarJogo({ codigo: "K7M4Q", nome: "Natal" }), SISTEMA, pedir("ana")).estado,
    ORGANIZADOR,
    { tipo: "aceitar", participacaoId: "ana" },
  ).estado;
  const m = await montar({ inicial: comAna });
  m.memoria.foraDoAr = true;
  let estado = passar(m, comAna, SISTEMA, pedir("bia"));
  await assentar();
  estado = passar(m, estado, ORGANIZADOR, { tipo: "aceitar", participacaoId: "bia" });
  estado = passar(m, estado, ORGANIZADOR, { tipo: "escalar", participacaoIds: ["ana", "bia"] });
  estado = passar(m, estado, ORGANIZADOR, { tipo: "jogar", rodadaId: "r1", sorteio: 0.45 });
  m.deps.relogio.avancar(400);
  await assentar();
  m.memoria.foraDoAr = false;
  estado = passar(
    m,
    estado,
    { tipo: "jogador", participacaoId: "bia" },
    {
      tipo: "responder",
      rodadaId: "r1",
      resposta: { tipo: "queimou" },
    },
  );
  m.deps.relogio.avancar(1000);
  await assentar();

  const certas = m.chamadas.filter((c) => c.ok);
  expect(certas).toHaveLength(1);
  expect(certas[0]?.anterior).toBe(comAna);
  expect(certas[0]?.novo).toBe(estado);
  const carregado = (await m.memoria.carregarJogo("K7M4Q", 9000))?.estado;
  expect(Object.keys(carregado?.participacoes ?? {})).toEqual(["ana", "bia"]);
  expect(carregado?.rodadas[0]?.respostas.bia).toEqual({ tipo: "queimou" });
  expect(m.fila.vazia()).toBe(true);
});

test("BancoIndisponivel vira atrasada e repete com espera crescente", async () => {
  const m = await montar();
  m.memoria.foraDoAr = true;
  passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  await assentar();
  expect(m.fila.situacao()).toBe("atrasada");
  const tentativas = () => m.chamadas.length;
  expect(tentativas()).toBe(1);
  for (const espera of [500, 1000, 2000, 4000, 8000, 8000, 8000]) {
    m.deps.relogio.avancar(espera - 1);
    await assentar();
    const antes = tentativas();
    m.deps.relogio.avancar(1);
    await assentar();
    expect(tentativas()).toBe(antes + 1);
  }
  expect(m.fila.situacao()).toBe("atrasada");
  expect(m.fila.vazia()).toBe(false);
});

test("volta a ok quando esvazia", async () => {
  const m = await montar();
  m.memoria.foraDoAr = true;
  passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  await assentar();
  expect(m.fila.situacao()).toBe("atrasada");
  m.memoria.foraDoAr = false;
  m.deps.relogio.avancar(500);
  await assentar();
  expect(m.fila.situacao()).toBe("ok");
  expect(m.fila.vazia()).toBe(true);
  expect((await m.memoria.carregarJogo("K7M4Q", 0))?.estado.nome).toBe("Um");
});

test("acima do limite de eventos vira falhou sem perder o estado", async () => {
  const m = await montar({ limite: 3 });
  m.memoria.foraDoAr = true;
  let estado = m.inicial;
  for (const nome of ["A", "B", "C"]) estado = passar(m, estado, ORGANIZADOR, renomear(nome));
  await assentar();
  expect(m.fila.situacao()).toBe("atrasada");
  estado = passar(m, estado, ORGANIZADOR, renomear("D"));
  expect(m.fila.situacao()).toBe("falhou");
  m.memoria.foraDoAr = false;
  m.deps.relogio.avancar(500);
  await assentar();
  expect(m.fila.situacao()).toBe("ok");
  expect(m.fila.vazia()).toBe(true);
  expect((await m.memoria.carregarJogo("K7M4Q", 0))?.estado.nome).toBe("D");
});

test("erro que não é de conexão para depois de 5 tentativas", async () => {
  const sempre = Array.from({ length: 50 }, () => () => new Error("violação de chave"));
  const m = await montar({ falhas: sempre });
  passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  await assentar();
  expect(m.fila.situacao()).toBe("atrasada");
  for (const espera of [500, 1000, 2000, 4000]) {
    m.deps.relogio.avancar(espera);
    await assentar();
  }
  expect(m.chamadas).toHaveLength(5);
  expect(m.fila.situacao()).toBe("falhou");
  expect(m.deps.log.linhas.filter((l) => l.nivel === "erro")).toEqual([
    {
      nivel: "erro",
      msg: "gravação desistiu",
      dados: { codigo: "K7M4Q", erro: "violação de chave" },
    },
  ]);
  // sem laço: o tempo sozinho não faz tentar de novo, e nada se perde
  m.deps.relogio.avancar(60_000);
  await assentar();
  expect(m.chamadas).toHaveLength(5);
  expect(m.fila.situacao()).toBe("falhou");
  expect(m.fila.vazia()).toBe(false);
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("enfileirar depois de desistir tenta de novo", async () => {
  const falhas = Array.from({ length: 6 }, () => () => new Error("violação de chave"));
  const m = await montar({ falhas });
  const s1 = passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  await assentar();
  for (const espera of [500, 1000, 2000, 4000]) {
    m.deps.relogio.avancar(espera);
    await assentar();
  }
  expect(m.chamadas).toHaveLength(5);
  expect(m.fila.situacao()).toBe("falhou");
  // a mudança nova recomeça: a 6ª falha não desiste (contagem zerada) e segue "falhou"
  const s2 = passar(m, s1, ORGANIZADOR, renomear("Dois"));
  await assentar();
  expect(m.chamadas).toHaveLength(6);
  expect(m.fila.situacao()).toBe("falhou");
  m.deps.relogio.avancar(8000);
  await assentar();
  expect(m.chamadas.at(-1)).toEqual({ anterior: m.inicial, novo: s2, ok: true });
  expect(m.fila.situacao()).toBe("ok");
  expect(m.fila.vazia()).toBe(true);
  expect((await m.memoria.carregarJogo("K7M4Q", 0))?.estado.nome).toBe("Dois");
});

test("BancoIndisponivel no meio zera a contagem dos outros erros", async () => {
  const outro = () => new Error("violação de chave");
  const queda = () => new BancoIndisponivel();
  // 4 outros, uma queda, mais 4 outros: nunca 5 seguidos, então não desiste
  const m = await montar({
    falhas: [outro, outro, outro, outro, queda, outro, outro, outro, outro],
  });
  passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  for (let i = 0; i < 10; i += 1) {
    await assentar();
    m.deps.relogio.avancar(8000);
  }
  await assentar();
  expect(m.chamadas.map((c) => c.ok)).toEqual([...Array(9).fill(false), true]);
  expect(m.deps.log.linhas.filter((l) => l.nivel === "erro")).toEqual([]);
  expect(m.fila.situacao()).toBe("ok");
});

test("parar cancela a próxima tentativa e não agenda mais nada", async () => {
  const m = await montar();
  m.memoria.foraDoAr = true;
  const s1 = passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  await assentar();
  expect(m.deps.relogio.pendentes()).toBe(1);
  m.fila.parar();
  expect(m.deps.relogio.pendentes()).toBe(0);
  passar(m, s1, ORGANIZADOR, renomear("Dois"));
  m.memoria.foraDoAr = false;
  m.deps.relogio.avancar(60_000);
  await assentar();
  expect(m.chamadas).toHaveLength(1);
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("aoMudar só quando a situação muda", async () => {
  const m = await montar();
  let estado = passar(m, m.inicial, ORGANIZADOR, renomear("Um"));
  await assentar();
  expect(m.mudancas.n).toBe(0);
  m.memoria.foraDoAr = true;
  estado = passar(m, estado, ORGANIZADOR, renomear("Dois"));
  await assentar();
  expect(m.mudancas.n).toBe(1); // ok → atrasada
  m.deps.relogio.avancar(500 + 1000);
  passar(m, estado, ORGANIZADOR, renomear("Três"));
  await assentar();
  expect(m.mudancas.n).toBe(1); // segue atrasada
  m.memoria.foraDoAr = false;
  m.deps.relogio.avancar(2000);
  await assentar();
  expect(m.fila.situacao()).toBe("ok");
  expect(m.mudancas.n).toBe(2); // atrasada → ok
});

test("fila parada fica em silêncio quando a gravação em curso falha", async () => {
  const m = await montar();
  m.memoria.foraDoAr = true;
  passar(m, m.inicial, ORGANIZADOR, renomear("Um")); // a gravação está em curso
  m.fila.parar();
  await assentar();
  expect(m.deps.log.linhas).toEqual([]);
  expect(m.mudancas.n).toBe(0);
  expect(m.deps.relogio.pendentes()).toBe(0);
});

test("eventos acumulados na queda levam cada um o instante do próprio enfileirar", async () => {
  const deps = depsFalsas();
  const memoria = criarRepositorioMemoria();
  const criado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  const pedido = aplicar(criado, SISTEMA, pedir("ana")).estado;
  await memoria.criarJogo({ estado: pedido, organizadorId: "org", segredoTelao: "s", agora: 0 });
  const recebidos: { eventos: string[]; instantes: readonly number[] | undefined }[] = [];
  let falhas = 1;
  const repositorio: Repositorio = {
    ...memoria,
    async gravar(anterior, novo, eventos, agora, instantes) {
      if (falhas > 0) {
        falhas -= 1;
        throw new BancoIndisponivel();
      }
      recebidos.push({ eventos: eventos.map((e) => e.tipo), instantes });
      await memoria.gravar(anterior, novo, eventos, agora, instantes);
    },
  };
  const fila = criarFila({ repositorio, deps, estadoGravado: pedido, limite: 500, aoMudar() {} });
  const m = { fila, deps };
  deps.relogio.avancar(100);
  const aceito = passar(m, pedido, ORGANIZADOR, { tipo: "aceitar", participacaoId: "ana" });
  await assentar(); // a primeira tentativa falha: espera de 500 ms
  deps.relogio.avancar(200);
  passar(m, aceito, { tipo: "jogador", participacaoId: "ana" }, { tipo: "sair" });
  deps.relogio.avancar(300);
  await assentar();
  expect(fila.vazia()).toBe(true);
  // uma gravação só, cada evento no instante em que aconteceu, não no da última mudança
  expect(recebidos).toEqual([{ eventos: ["entradaAceita", "jogadorSaiu"], instantes: [100, 300] }]);
});
