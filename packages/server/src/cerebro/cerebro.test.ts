import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  type MensagemServidor,
  type Retrato,
  reduzir,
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
import type { Credencial, Dependencias } from "./tipos.ts";

const AVATAR = { estilo: "fun-emoji", semente: "x" };

type Montagem = {
  cerebro: Cerebro;
  deps: DepsFalsas;
  gravador: GravadorFalso;
  relogio: RelogioFalso;
  mesa: ClienteFalso;
  telao: ClienteFalso;
  /** Um cliente novo com credencial de jogador. */
  jogador(nome: string, organizador?: boolean): ClienteFalso;
};

function montar(
  p: {
    estado?: EstadoJogo;
    deps?: Partial<Omit<Dependencias, "log">>;
    relogio?: RelogioFalso;
  } = {},
): Montagem {
  const relogio = p.relogio ?? relogioFalso();
  const deps = depsFalsas(p.deps, relogio);
  const gravador = gravadorFalso();
  const cerebro = criarCerebro({
    estado: p.estado ?? criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" }),
    carga: "carga-1",
    deps,
    gravador,
  });
  const mesa = clienteFalso("mesa", relogio);
  const telao = clienteFalso("telao", relogio);
  cerebro.entrar(mesa, { papel: "organizador" });
  cerebro.entrar(telao, { papel: "telao" });
  return {
    cerebro,
    deps,
    gravador,
    relogio,
    mesa,
    telao,
    jogador(nome, organizador = false) {
      const c = clienteFalso(`socket-${nome}`, relogio);
      const credencial: Credencial = {
        papel: "jogador",
        identidade: identidade(nome),
        organizador,
      };
      cerebro.entrar(c, credencial);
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

function retratos(c: ClienteFalso) {
  return c.enviadas.filter(
    (m): m is Extract<MensagemServidor, { tipo: "retrato" }> => m.tipo === "retrato",
  );
}

function ultimoRetrato(c: ClienteFalso): Retrato {
  const r = retratos(c).at(-1);
  if (r === undefined) throw new Error(`${c.id} não recebeu retrato.`);
  return r.retrato;
}

function ultima(c: ClienteFalso): MensagemServidor | undefined {
  return c.enviadas.at(-1);
}

/** Ana (id-1) e Pedro (id-2) ativos e escalados. */
function comAnaEPedro(p: Parameters<typeof montar>[0] = {}) {
  const m = montar(p);
  const ana = m.jogador("Ana");
  const pedro = m.jogador("Pedro");
  pedir(m.cerebro, ana, "Ana");
  pedir(m.cerebro, pedro, "Pedro");
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-1" });
  m.cerebro.receber(m.mesa, { tipo: "aceitar", participacaoId: "id-2" });
  m.cerebro.receber(m.mesa, { tipo: "escalar", participacaoIds: ["id-1", "id-2"] });
  return { ...m, ana, pedro };
}

const SEM_PERMISSAO = { tipo: "recusa", recusa: { codigo: "semPermissao" } };

test("retrato inicial ao entrar, por público", () => {
  const m = montar();
  const visitante = m.jogador("Ana");
  const daMesa = ultimoRetrato(m.mesa);
  const doTelao = ultimoRetrato(m.telao);
  expect(daMesa.tipo === "jogo" && daMesa.publico).toBe("organizador");
  expect(doTelao.tipo === "jogo" && doTelao.publico).toBe("telao");
  expect(ultimoRetrato(visitante).tipo).toBe("entrar");
});

test("pedirEntrada vai com ator sistema e campos do servidor", () => {
  const m = montar();
  const ana = m.jogador("Ana");
  pedir(m.cerebro, ana, "Ana");
  const daMesa = ultimoRetrato(m.mesa);
  expect(daMesa.tipo === "jogo" && daMesa.pedidos.map((p) => p.nome)).toEqual(["Ana"]);
  expect(ultimoRetrato(ana).tipo).toBe("aguardando");
  const gravado = m.gravador.chamadas.at(-1)?.novo.participacoes["id-1"];
  expect(gravado?.id).toBe("id-1");
  expect(gravado?.identidade).toBe(identidade("Ana"));
  expect(gravado?.avatar).toEqual(AVATAR);
});

test("CEN-62 · quem foi recusado pede de novo", () => {
  const m = montar();
  const ana = m.jogador("Ana");
  pedir(m.cerebro, ana, "Ana");
  m.cerebro.receber(m.mesa, { tipo: "recusar", participacaoId: "id-1" });
  expect(ultimoRetrato(ana).tipo).toBe("recusado");
  pedir(m.cerebro, ana, "Ana");
  expect(ultima(ana)?.tipo).toBe("retrato");
  expect(ultimoRetrato(ana).tipo).toBe("aguardando");
  expect(m.cerebro.estado().participacoes["id-2"]?.estado).toBe("pendente");
});

test("CEN-19 · quem saiu pede de novo", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.ana, { tipo: "sair" });
  expect(ultimoRetrato(m.ana)).toMatchObject({ tipo: "fora", motivo: "saiu" });
  pedir(m.cerebro, m.ana, "Ana");
  expect(ultima(m.ana)?.tipo).toBe("retrato");
  expect(ultimoRetrato(m.ana).tipo).toBe("aguardando");
});

test("celular com JWT do dono entra direto", () => {
  const m = montar();
  const dono = m.jogador("Natan", true);
  pedir(m.cerebro, dono, "Natan");
  expect(m.cerebro.estado().participacoes["id-1"]?.estado).toBe("ativo");
  expect(ultimoRetrato(dono)).toMatchObject({ tipo: "jogo", publico: "jogador", eu: "id-1" });
});

test("celular com JWT de outra conta faz pedido", () => {
  const m = montar();
  const outro = m.jogador("Outro", false);
  pedir(m.cerebro, outro, "Outro");
  expect(m.cerebro.estado().participacoes["id-1"]?.estado).toBe("pendente");
});

test("CEN-57 · jogador não manda jogar, parar nem tirarDoJogo", () => {
  const m = comAnaEPedro();
  const chamadas = m.gravador.chamadas.length;
  const antes = m.cerebro.estado();
  for (const mensagem of [
    { tipo: "jogar" },
    { tipo: "parar" },
    { tipo: "tirarDoJogo", participacaoId: "id-2" },
  ] as const) {
    m.cerebro.receber(m.ana, mensagem);
    expect(ultima(m.ana)).toEqual(SEM_PERMISSAO);
  }
  expect(m.gravador.chamadas.length).toBe(chamadas);
  expect(m.cerebro.estado()).toBe(antes);
});

test("jogador sem participação não responde e o reduzir nem é chamado", () => {
  const chamadas: Comando[] = [];
  const m = montar({
    deps: {
      reduzir: (e: EstadoJogo, a: Ator, c: Comando, t: number) => {
        chamadas.push(c);
        return reduzir(e, a, c, t);
      },
    },
  });
  const visitante = m.jogador("Ana");
  m.cerebro.receber(visitante, { tipo: "sair" });
  expect(ultima(visitante)).toEqual(SEM_PERMISSAO);
  expect(chamadas).toEqual([]);
});

test("telão não comanda", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.telao, { tipo: "jogar" });
  expect(ultima(m.telao)).toEqual(SEM_PERMISSAO);
  m.cerebro.receber(m.mesa, { tipo: "pedirEntrada", nome: "Mesa", avatar: AVATAR });
  expect(ultima(m.mesa)).toEqual(SEM_PERMISSAO);
  expect(m.cerebro.estado().rodadas).toEqual([]);
});

test("CEN-56 · responder usa a participação do socket", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  m.relogio.avancar(3000);
  m.cerebro.receber(m.ana, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 250 },
  });
  const rodada = m.cerebro.estado().rodadas[0];
  expect(rodada?.respostas).toEqual({ "id-1": { tipo: "tempo", ms: 250 } });
  // A mensagem não tem campo de participação: o schema estrito recusaria `participacaoId`.
  const gravada = m.gravador.chamadas.at(-1)?.novo.rodadas[0]?.respostas;
  expect(gravada).toEqual({ "id-1": { tipo: "tempo", ms: 250 } });
});

test("Jogar duplo cria uma rodada só", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  expect(ultima(m.mesa)).toEqual({ tipo: "recusa", recusa: { codigo: "rodadaEmAndamento" } });
  expect(m.cerebro.estado().rodadas.length).toBe(1);
});

test("trava da rodada dispara no prazo", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  expect(m.cerebro.estado().rodadas[0]?.duracaoAmareloMs).toBe(2500);
  m.relogio.avancar(2500 + 10000 + 3000 - 1);
  expect(m.cerebro.estado().rodadas[0]?.estado).toBe("emAndamento");
  m.relogio.avancar(1);
  const rodada = m.cerebro.estado().rodadas[0];
  expect(rodada?.estado).toBe("fechada");
  expect(rodada?.respostas).toEqual({
    "id-1": { tipo: "naoApertou" },
    "id-2": { tipo: "naoApertou" },
  });
});

test("timer reagendado depois de cada comando aceito", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  expect(m.relogio.pendentes()).toBe(1);
  m.relogio.avancar(3000);
  m.cerebro.receber(m.ana, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 300 },
  });
  expect(m.relogio.pendentes()).toBe(1);
  m.cerebro.receber(m.pedro, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 400 },
  });
  expect(m.cerebro.estado().rodadas[0]?.estado).toBe("fechada");
  expect(m.relogio.pendentes()).toBe(0);
  m.cerebro.sair(m.mesa);
  m.cerebro.sair(m.telao);
  m.cerebro.sair(m.ana);
  expect(m.cerebro.ocioso()).toBe(false);
  m.cerebro.sair(m.pedro);
  expect(m.cerebro.ocioso()).toBe(true);
  m.gravador.estaVazia = false;
  expect(m.cerebro.ocioso()).toBe(false);
});

test("exceção no reduzir não derruba e não muda o estado", () => {
  const m = comAnaEPedro({ deps: { sorteio: () => 2 } });
  const antes = m.cerebro.estado();
  const chamadas = m.gravador.chamadas.length;
  expect(() => m.cerebro.receber(m.mesa, { tipo: "jogar" })).not.toThrow();
  expect(ultima(m.mesa)).toEqual({ tipo: "erro", erro: "interno" });
  expect(m.cerebro.estado()).toBe(antes);
  expect(m.gravador.chamadas.length).toBe(chamadas);
  const erros = m.deps.log.linhas.filter((l) => l.nivel === "erro");
  expect(erros.length).toBe(1);
  const texto = JSON.stringify(m.deps.log.linhas);
  expect(texto).not.toContain("token");
  expect(texto).not.toContain(identidade("Ana"));
  expect(texto).not.toContain("hash-secreto");
});

test("exceção dentro do tique não escapa", () => {
  const m = comAnaEPedro({
    deps: {
      reduzir: (e: EstadoJogo, a: Ator, c: Comando, t: number) => {
        if (c.tipo === "tique") throw new Error("falhou no tique");
        return reduzir(e, a, c, t);
      },
    },
  });
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  const antes = m.cerebro.estado();
  const enviadas = m.mesa.enviadas.length;
  expect(() => m.relogio.avancar(20000)).not.toThrow();
  expect(m.cerebro.estado()).toBe(antes);
  expect(m.mesa.enviadas.length).toBe(enviadas);
  expect(m.deps.log.linhas.some((l) => l.nivel === "erro")).toBe(true);
});

test("resposta duplicada é recusada", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  m.relogio.avancar(3000);
  m.cerebro.receber(m.ana, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 300 },
  });
  m.cerebro.receber(m.ana, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 100 },
  });
  expect(ultima(m.ana)).toEqual({ tipo: "recusa", recusa: { codigo: "respostaDuplicada" } });
  expect(m.cerebro.estado().rodadas[0]?.respostas["id-1"]).toEqual({ tipo: "tempo", ms: 300 });
});

test("resposta depois da rodada fechada é recusada", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  m.relogio.avancar(3000);
  m.cerebro.receber(m.ana, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 300 },
  });
  m.cerebro.receber(m.pedro, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 400 },
  });
  const resultado = m.cerebro.estado().rodadas[0]?.resultado;
  m.cerebro.receber(m.pedro, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 100 },
  });
  expect(ultima(m.pedro)).toEqual({ tipo: "recusa", recusa: { codigo: "rodadaFechada" } });
  expect(m.cerebro.estado().rodadas[0]?.resultado).toBe(resultado);
});

test("retrato do jogador e do telão não vaza tempos nem identidade", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  m.relogio.avancar(3000);
  m.cerebro.receber(m.ana, {
    tipo: "responder",
    rodadaId: "id-3",
    resposta: { tipo: "tempo", ms: 250 },
  });
  const doPedro = JSON.stringify(ultimoRetrato(m.pedro));
  const doTelao = JSON.stringify(ultimoRetrato(m.telao));
  const daMesa = JSON.stringify(ultimoRetrato(m.mesa));
  expect(doPedro).toContain('"respondeu":["id-1"]');
  for (const texto of [doPedro, doTelao]) expect(texto).not.toContain('"ms":250');
  expect(daMesa).toContain('"ms":250');
  for (const texto of [doPedro, doTelao, daMesa]) {
    expect(texto).not.toContain("hash-secreto");
    expect(texto).not.toContain("identidade");
  }
});

test("cérebro nascido com rodada em andamento agenda o tique", () => {
  const antes = comAnaEPedro();
  antes.cerebro.receber(antes.mesa, { tipo: "jogar" });
  const estado = antes.cerebro.estado();
  const relogio = relogioFalso();
  const m = montar({ estado, relogio });
  expect(relogio.pendentes()).toBe(1);
  relogio.avancar(15500);
  expect(m.cerebro.estado().rodadas[0]?.estado).toBe("fechada");
  expect(m.gravador.chamadas.length).toBe(1);
});

test("versão cresce a cada retrato e a carga vem no envelope", () => {
  const m = comAnaEPedro();
  const daMesa = retratos(m.mesa);
  expect(daMesa.length).toBeGreaterThan(3);
  expect(daMesa.every((r) => r.carga === "carga-1")).toBe(true);
  const versoes = daMesa.map((r) => r.versao);
  for (let i = 1; i < versoes.length; i += 1)
    expect(versoes[i]).toBeGreaterThan(versoes[i - 1] ?? Number.POSITIVE_INFINITY);
  const doPedro = retratos(m.pedro).map((r) => r.versao);
  for (let i = 1; i < doPedro.length; i += 1)
    expect(doPedro[i]).toBeGreaterThan(doPedro[i - 1] ?? Number.POSITIVE_INFINITY);
});

test("gravacao só para a mesa", () => {
  const m = comAnaEPedro();
  m.gravador.estadoSituacao = "atrasada";
  m.cerebro.difundir();
  expect(retratos(m.mesa).at(-1)?.gravacao).toBe("atrasada");
  expect(retratos(m.ana).at(-1)?.gravacao).toBeNull();
  expect(retratos(m.telao).at(-1)?.gravacao).toBeNull();
});

test("retrato naoExiste fecha com 4404", () => {
  const m = montar();
  const ana = m.jogador("Ana");
  pedir(m.cerebro, ana, "Ana");
  const enviadas = ana.enviadas.length;
  const saida = m.cerebro.daMesa({ tipo: "encerrar" });
  expect(saida.ok).toBe(true);
  expect(ana.fechadoCom).toBe(4404);
  expect(ana.enviadas.length).toBe(enviadas);
  expect(ultimoRetrato(m.mesa).tipo).toBe("fim");
  // Removido: não recebe mais nada.
  m.cerebro.difundir();
  expect(ana.enviadas.length).toBe(enviadas);
});

test("daMesa devolve a Saida e difunde", () => {
  const m = comAnaEPedro();
  const saida = m.cerebro.daMesa({ tipo: "renomearJogo", nome: "Réveillon" });
  expect(saida.ok).toBe(true);
  for (const c of [m.mesa, m.telao, m.ana, m.pedro])
    expect(ultimoRetrato(c)).toMatchObject({ nomeJogo: "Réveillon" });
  const recusada = m.cerebro.daMesa({ tipo: "renomearJogo", nome: "   " });
  expect(recusada).toEqual({ ok: false, recusa: { codigo: "nomeInvalido" } });
});

test("fecharTelao fecha só os telões e fecharTodos fecha todos", () => {
  const m = comAnaEPedro();
  m.cerebro.fecharTelao(4410);
  expect(m.telao.fechadoCom).toBe(4410);
  expect(m.mesa.fechadoCom).toBeNull();
  m.cerebro.fecharTodos(4503);
  for (const c of [m.mesa, m.ana, m.pedro]) expect(c.fechadoCom).toBe(4503);
  expect(m.cerebro.ocioso()).toBe(true);
});

test("desligar cancela o timer", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  expect(m.relogio.pendentes()).toBe(1);
  m.cerebro.desligar();
  expect(m.relogio.pendentes()).toBe(0);
});

test("cérebro desligado é terminal: entrar fecha com 4410 e comando não grava", () => {
  const m = comAnaEPedro();
  m.cerebro.receber(m.mesa, { tipo: "jogar" });
  const gravacoes = m.gravador.chamadas.length;
  const estado = m.cerebro.estado();
  m.cerebro.desligar();

  const novo = clienteFalso("depois", m.relogio);
  m.cerebro.entrar(novo, { papel: "organizador" });
  expect(novo.fechadoCom).toBe(4410);
  expect(novo.enviadas).toEqual([]);

  const enviadas = m.mesa.enviadas.length;
  m.cerebro.receber(m.mesa, { tipo: "parar" });
  m.cerebro.receber(novo, { tipo: "parar" });
  expect(() => m.cerebro.daMesa({ tipo: "renomearJogo", nome: "Outro" })).toThrow(/desligado/);
  m.cerebro.sair(m.ana);
  m.relogio.avancar(60_000);
  expect(m.gravador.chamadas.length).toBe(gravacoes);
  expect(m.cerebro.estado()).toBe(estado);
  expect(m.mesa.enviadas.length).toBe(enviadas);
  expect(novo.enviadas).toEqual([]);
  expect(m.relogio.pendentes()).toBe(0);
});
