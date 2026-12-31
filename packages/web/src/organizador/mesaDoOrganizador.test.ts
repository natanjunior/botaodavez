import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  projetar,
  type Resposta,
  type Retrato,
  reduzir,
} from "@bdv/domain";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chaveDaMesa,
  esquecerMemorias,
  type MemoriaJogo,
  memoriaDe,
  registrarRetrato,
} from "../jogador/memoriaDaPagina.ts";
import { mesaDoOrganizador } from "./mesaDoOrganizador.ts";
import {
  CONSEQUENCIA_EMPATE,
  continuamEmpatados,
  ESCALE_DOIS,
  RECUSA_GENERICA,
  SAIU_ALGUEM,
  SEM_CONEXAO,
} from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const SISTEMA: Ator = { tipo: "sistema" };
const ORG: Ator = { tipo: "organizador" };
const quem = (participacaoId: string): Ator => ({ tipo: "jogador", participacaoId });
const t = (ms: number): Resposta => ({ tipo: "tempo", ms });
const Q: Resposta = { tipo: "queimou" };
const N: Resposta = { tipo: "naoApertou" };

const NOITE = new Date(2026, 11, 24, 22, 0).getTime();

/** A mesa vivida: o estado do domínio, a memória da página e cada retrato registrado na ordem. */
let estado: EstadoJogo;
let memoria: MemoriaJogo;
let retrato: RetratoJogo;

function ver(): void {
  const r = projetar(estado, { tipo: "organizador" });
  if (r.tipo !== "jogo") throw new Error(`retrato ${r.tipo}`);
  retrato = r;
  registrarRetrato(memoria, r, { conexao: 1, chegada: 0 });
}

function fazer(ator: Ator, comando: Comando, agora = NOITE): void {
  const saida = reduzir(estado, ator, comando, agora);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  estado = saida.estado;
  ver();
}

/** Jogo com essas pessoas ativas e online; `"ana"` → `"Ana"`. */
function jogoCom(ids: string[]): void {
  estado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  memoria = memoriaDe(chaveDaMesa("K7M4Q"));
  for (const id of ids) {
    const nome = id.charAt(0).toUpperCase() + id.slice(1);
    fazer(SISTEMA, {
      tipo: "pedirEntrada",
      participacaoId: id,
      identidade: `id-${id}`,
      nome,
      avatar: { estilo: "fun-emoji", semente: nome },
      organizador: false,
    });
    fazer(ORG, { tipo: "aceitar", participacaoId: id });
  }
}

const escalar = (ids: string[]) => fazer(ORG, { tipo: "escalar", participacaoIds: ids });
const jogar = (rodadaId: string) => fazer(ORG, { tipo: "jogar", rodadaId, sorteio: 0.45 });
const responder = (id: string, rodadaId: string, resposta: Resposta) =>
  fazer(quem(id), { tipo: "responder", rodadaId, resposta }, NOITE + 3000);
const cair = (id: string, agora = NOITE) => fazer(quem(id), { tipo: "desconectou" }, agora);
const voltar = (id: string) => fazer(quem(id), { tipo: "conectou" });

/** Escala, joga e cada um responde. */
function disputar(rodadaId: string, respostas: Record<string, Resposta>): void {
  escalar(Object.keys(respostas));
  jogar(rodadaId);
  for (const [id, resposta] of Object.entries(respostas)) responder(id, rodadaId, resposta);
}

function vista(opcoes: { conectada?: boolean; agora?: number } = {}) {
  return mesaDoOrganizador({
    retrato,
    memoria,
    agora: opcoes.agora ?? NOITE + 60_000,
    conectada: opcoes.conectada ?? true,
  });
}

/** Algum número em qualquer lugar do objeto (para provar que não há tempo). */
function temNumero(valor: unknown): boolean {
  if (typeof valor === "number") return true;
  if (valor === null || typeof valor !== "object") return false;
  return Object.values(valor).some(temNumero);
}

beforeEach(esquecerMemorias);

describe("mesaDoOrganizador · JOGAR", () => {
  it("livre sem escalados: JOGAR travada com Escale pelo menos 2 jogadores", () => {
    jogoCom(["ana", "pedro"]);
    const v = vista();
    expect(v.fase).toBe("livre");
    expect(v.titulo).toBe("RODADA");
    expect(v.jogar).toMatchObject({
      aparece: true,
      outraVez: false,
      pode: false,
      motivo: ESCALE_DOIS,
      semQuem: null,
      atalho: false,
      consequencia: null,
    });
    expect(v.parar.aparece).toBe(false);
    expect(v.escalados).toEqual([]);
    expect(v.resultado).toBeNull();
    expect(v.empate).toBeNull();
    expect(v.semConexao).toBeNull();
  });

  it("CEN-20 · um escalado trava o JOGAR", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana"]);
    expect(vista().jogar).toMatchObject({ pode: false, motivo: "Escale pelo menos 2 jogadores" });
    escalar(["ana", "pedro"]);
    expect(vista().jogar).toMatchObject({ pode: true, motivo: null, atalho: true });
  });

  it("CEN-22 · escalado offline trava com o nome e oferece JOGAR SEM ANA", () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("ana");
    const v = vista();
    expect(v.jogar).toMatchObject({ pode: false, motivo: "Ana está offline", atalho: false });
    expect(v.jogar.semQuem).toEqual({ ids: ["pedro", "bia"], tecla: "JOGAR SEM ANA" });
    voltar("ana");
    expect(vista().jogar).toMatchObject({ pode: true, semQuem: null });
  });

  it("dois offline: Ana e Pedro estão offline e JOGAR SEM ELES", () => {
    jogoCom(["ana", "pedro", "bia", "caio"]);
    escalar(["ana", "pedro", "bia", "caio"]);
    cair("ana");
    cair("pedro");
    const v = vista();
    expect(v.jogar.motivo).toBe("Ana e Pedro estão offline");
    expect(v.jogar.semQuem).toEqual({ ids: ["bia", "caio"], tecla: "JOGAR SEM ELES" });
  });

  it("sem sobra de 2, não há JOGAR SEM", () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("ana");
    cair("pedro");
    const v = vista();
    expect(v.jogar.motivo).toBe("Ana e Pedro estão offline");
    expect(v.jogar.semQuem).toBeNull();
  });

  it("D-75 · jogar.atalho falso com empate pendente, e a consequência escrita", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    const v = vista();
    expect(v.empate).not.toBeNull();
    expect(v.jogar).toMatchObject({ pode: true, atalho: false, consequencia: CONSEQUENCIA_EMPATE });
    expect(v.jogar.consequencia).toBe("Jogar de novo deixa o empate sem vencedor.");
  });
});

describe("mesaDoOrganizador · rodada em andamento", () => {
  it("CEN-24 · em andamento: JOGAR não aparece e PARAR aparece", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    const v = vista();
    expect(v.fase).toBe("emAndamento");
    expect(v.titulo).toBe("RODADA 1");
    expect(v.jogar.aparece).toBe(false);
    expect(v.jogar.atalho).toBe(false);
    expect(v.parar).toEqual({ aparece: true, pode: true, motivo: null });
  });

  it("sinais dos escalados na rodada, sem tempos", () => {
    jogoCom(["ana", "pedro", "bia", "caio", "duda"]);
    escalar(["ana", "pedro", "bia", "caio", "duda"]);
    jogar("r1");
    responder("ana", "r1", t(312));
    responder("pedro", "r1", Q);
    fazer(ORG, { tipo: "fecharSem", participacaoId: "bia" });
    cair("caio");
    const v = vista();
    expect(v.escalados.map((e) => [e.id, e.sinal])).toEqual([
      ["ana", "apertou"],
      ["pedro", "queimou"],
      ["bia", "naoApertou"],
      ["caio", "offline"],
      ["duda", "aguardando"],
    ]);
    expect(v.escalados[0]).toMatchObject({ nome: "Ana", avatar: { semente: "Ana" } });
    expect(temNumero(v.escalados)).toBe(false);
    expect(v.resultado).toBeNull();
  });

  it("livre: escalados com o sinal de presença", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    cair("pedro");
    expect(vista().escalados.map((e) => [e.id, e.sinal])).toEqual([
      ["ana", "online"],
      ["pedro", "offline"],
    ]);
  });

  it("CEN-38 · aguardando quem caiu, com FECHAR SEM PEDRO", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    responder("ana", "r1", t(300));
    expect(vista().aguardando).toEqual([]);
    cair("pedro");
    expect(vista().aguardando).toEqual([{ id: "pedro", nome: "Pedro", tecla: "FECHAR SEM PEDRO" }]);
  });

  it("id da rodada sem jogador é omitido dos escalados", () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    jogar("r1");
    fazer(ORG, { tipo: "tirarDoJogo", participacaoId: "bia" });
    const v = vista();
    expect(retrato.rodada?.escalados).toContain("bia");
    expect(v.escalados.map((e) => e.id)).toEqual(["ana", "pedro"]);
    expect(v.aguardando).toEqual([]);
  });
});

describe("mesaDoOrganizador · quem voltou e não respondeu", () => {
  /** Amarelo de 2400 ms (sorteio 0,45), 10 s de verde e 3 s de folga, de quando a mesa viu. */
  const TRAVA = NOITE + 15_400;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOITE);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function pedroVoltou(): void {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    responder("ana", "r1", t(300));
    cair("pedro");
    voltar("pedro");
  }

  it("FECHAR SEM aparece para quem voltou e não respondeu depois da trava", () => {
    pedroVoltou();
    const antes = vista({ agora: TRAVA - 1 });
    expect(antes.aguardando).toEqual([]);
    expect(antes.travaEm).toBe(TRAVA);
    expect(antes.apoio).toBeNull();

    const depois = vista({ agora: TRAVA });
    expect(depois.aguardando).toEqual([{ id: "pedro", nome: "Pedro", tecla: "FECHAR SEM PEDRO" }]);
    expect(depois.fileira.casa1).toMatchObject({ acao: "fecharSem", ids: ["pedro"] });
    expect(depois.apoio).toBe("Aguardando Pedro");
    expect(depois.travaEm).toBeNull();
  });

  it("o offline continua igual, antes e depois da trava", () => {
    pedroVoltou();
    cair("pedro");
    for (const agora of [TRAVA - 1, TRAVA]) {
      const v = vista({ agora });
      expect(v.aguardando.map((a) => a.id)).toEqual(["pedro"]);
      expect(v.apoio).toBe("Aguardando Pedro (offline)");
    }
  });

  it("um retrato novo da mesma rodada não reinicia a contagem", () => {
    pedroVoltou();
    vi.setSystemTime(NOITE + 10_000);
    cair("pedro");
    voltar("pedro");
    expect(vista({ agora: TRAVA }).aguardando.map((a) => a.id)).toEqual(["pedro"]);
  });

  it("fora da rodada não há trava", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    expect(vista().travaEm).toBeNull();
  });
});

describe("mesaDoOrganizador · resultado", () => {
  it("CEN-43 · resultado com a ordem completa e os tempos de todos", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(312), pedro: t(450), bia: Q });
    const v = vista();
    expect(v.fase).toBe("resultado");
    expect(v.titulo).toBe("RODADA 1");
    expect(v.resultado).toMatchObject({
      tipo: "vencedor",
      tom: "vitoria",
      titulo: "ANA VENCEU!",
      apoio: null,
      avatar: { semente: "Ana" },
      valor: "0,312",
    });
    expect(v.resultado?.ordem.map((i) => [i.participacaoId, i.situacao, i.ms])).toEqual([
      ["ana", "tempo", 312],
      ["pedro", "tempo", 450],
      ["bia", "queimou", null],
    ]);
    expect(v.jogar).toMatchObject({ aparece: true, outraVez: true, pode: true, atalho: true });
    expect(v.parar.aparece).toBe(false);
  });

  it("CEN-46 · empate pendente: DESEMPATAR e OS DOIS GANHAM, com e sem bloqueio", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(500) });
    let v = vista();
    expect(v.resultado).toMatchObject({
      tipo: "empate",
      tom: "empate",
      titulo: "EMPATE!",
      apoio: "Ana e Pedro",
      avatar: null,
      valor: null,
    });
    expect(v.empate).toEqual({
      nomes: ["Ana", "Pedro"],
      dividir: "OS DOIS GANHAM",
      desempatar: { pode: true, motivo: null },
      voltouAPendente: null,
    });
    cair("pedro");
    v = vista();
    expect(v.empate?.desempatar).toEqual({ pode: false, motivo: "Pedro está offline" });
    expect(v.empate?.dividir).toBe("OS DOIS GANHAM");
  });

  it("empate de três: OS 3 GANHAM", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(300) });
    const v = vista();
    expect(v.empate?.dividir).toBe("OS 3 GANHAM");
    expect(v.resultado?.apoio).toBe("Ana, Pedro e Bia");
  });

  it("dividido: ANA E PEDRO VENCERAM! com o tom de vitória", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    expect(vista().resultado?.tom).toBe("empate");
    fazer(ORG, { tipo: "dividirEmpate" });
    const v = vista();
    expect(v.resultado).toMatchObject({
      tipo: "empate",
      tom: "vitoria",
      titulo: "ANA E PEDRO VENCERAM!",
      avatar: null,
      valor: null,
    });
    expect(v.empate).toBeNull();
    expect(v.jogar.atalho).toBe(true);
  });

  it("CEN-36 · parada: RODADA PARADA, Sem vencedor, JOGAR OUTRA VEZ", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    responder("ana", "r1", t(300));
    fazer(ORG, { tipo: "parar" });
    const v = vista();
    expect(v.fase).toBe("parada");
    expect(v.resultado).toMatchObject({
      tipo: "parada",
      tom: "parada",
      titulo: "RODADA PARADA",
      apoio: "Sem vencedor",
      avatar: null,
      valor: null,
    });
    expect(v.jogar).toMatchObject({ aparece: true, outraVez: true, pode: true });
    expect(v.parar.aparece).toBe(false);
  });

  it("NINGUÉM VENCEU quando ninguém tem tempo", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: Q, pedro: N });
    expect(vista().resultado).toMatchObject({
      tipo: "ninguem",
      tom: "semVencedor",
      titulo: "NINGUÉM VENCEU",
      apoio: null,
    });
  });

  it("CEN-44 · o resultado vence quando a escalação muda depois dele, e não volta", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(312), pedro: t(450) });
    expect(vista().fase).toBe("resultado");
    escalar(["ana", "pedro", "bia"]);
    let v = vista();
    expect(v.fase).toBe("livre");
    expect(v.resultado).toBeNull();
    expect(v.jogar.outraVez).toBe(false);
    expect(v.titulo).toBe("RODADA");
    escalar(["ana", "pedro"]);
    v = vista();
    expect(v.fase).toBe("livre");
    expect(v.resultado).toBeNull();
  });

  it("CEN-47 · o resultado do desempate aparece", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(500) });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    expect(retrato.escalacao).toEqual(["ana", "pedro", "bia"]);
    let v = vista();
    expect(v.fase).toBe("emAndamento");
    expect(v.titulo).toBe("DESEMPATE");
    expect(v.escalados.map((e) => e.id)).toEqual(["ana", "pedro"]);
    responder("ana", "r2", t(280));
    responder("pedro", "r2", t(350));
    v = vista();
    expect(v.fase).toBe("resultado");
    expect(v.titulo).toBe("DESEMPATE");
    expect(v.resultado).toMatchObject({ titulo: "ANA VENCEU!", valor: "0,280" });
    expect(v.empate).toBeNull();
  });

  it("escalar durante a rodada não esconde o resultado quando ela fecha", () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    escalar(["ana", "pedro", "bia"]);
    responder("ana", "r1", t(312));
    responder("pedro", "r1", t(450));
    const v = vista();
    expect(v.fase).toBe("resultado");
    expect(v.resultado?.titulo).toBe("ANA VENCEU!");
  });

  it("teclas do empate presentes com o resultado vencido", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    escalar(["ana", "pedro", "bia"]);
    const v = vista();
    expect(v.fase).toBe("livre");
    expect(v.resultado).toBeNull();
    expect(v.empate).toMatchObject({ nomes: ["Ana", "Pedro"], dividir: "OS DOIS GANHAM" });
    expect(v.jogar).toMatchObject({ atalho: false, consequencia: CONSEQUENCIA_EMPATE });
  });

  it("D-79 · desempate parado: RODADA PARADA e Ana e Pedro continuam empatados", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    expect(vista().empate).toBeNull();
    fazer(ORG, { tipo: "parar" });
    const v = vista();
    expect(v.fase).toBe("parada");
    expect(v.resultado?.titulo).toBe("RODADA PARADA");
    expect(v.empate).toMatchObject({
      nomes: ["Ana", "Pedro"],
      voltouAPendente: "Ana e Pedro continuam empatados.",
    });
    expect(v.empate?.voltouAPendente).toBe(continuamEmpatados(["Ana", "Pedro"]));
  });

  it("D-79 · desempate sem ninguém com tempo: NINGUÉM VENCEU e continuam empatados", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    responder("ana", "r2", Q);
    responder("pedro", "r2", N);
    const v = vista();
    expect(v.resultado?.titulo).toBe("NINGUÉM VENCEU");
    expect(v.empate?.voltouAPendente).toBe("Ana e Pedro continuam empatados.");
  });

  it("empatado tirado do jogo: nome vem da ordem e DESEMPATAR diz que ele saiu", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(500) });
    fazer(ORG, { tipo: "tirarDoJogo", participacaoId: "pedro" });
    expect(retrato.jogadores.map((j) => j.participacaoId)).not.toContain("pedro");
    const v = vista();
    expect(v.empate).toEqual({
      nomes: ["Ana", "Pedro"],
      dividir: "OS DOIS GANHAM",
      desempatar: { pode: false, motivo: "Pedro saiu do jogo" },
      voltouAPendente: null,
    });
    // Tirar muda a escalação: o resultado vence (CEN-44), o empate continua decidível.
    expect(v.fase).toBe("livre");
  });

  it("empatado que sai depois do desempate parado sem responder: sem frase pela metade", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    responder("ana", "r2", t(280));
    fazer(ORG, { tipo: "parar" });
    expect(vista().empate?.voltouAPendente).toBe("Ana e Pedro continuam empatados.");
    fazer(quem("pedro"), { tipo: "sair" });
    const v = vista();
    expect(v.empate).toEqual({
      nomes: ["Ana"],
      dividir: "OS DOIS GANHAM",
      desempatar: { pode: false, motivo: SAIU_ALGUEM },
      voltouAPendente: null,
    });
  });

  it("empatado que sai depois de responder no desempate parado: nome vem da ordem", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    responder("pedro", "r2", t(280));
    fazer(ORG, { tipo: "parar" });
    fazer(quem("pedro"), { tipo: "sair" });
    const v = vista();
    expect(v.empate).toEqual({
      nomes: ["Ana", "Pedro"],
      dividir: "OS DOIS GANHAM",
      desempatar: { pode: false, motivo: "Pedro saiu do jogo" },
      voltouAPendente: "Ana e Pedro continuam empatados.",
    });
  });

  it("recarregar (memória nova) mostra o último resultado", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(312), pedro: t(450) });
    esquecerMemorias();
    memoria = memoriaDe(chaveDaMesa("K7M4Q"));
    ver();
    const v = vista();
    expect(v.fase).toBe("resultado");
    expect(v.resultado?.titulo).toBe("ANA VENCEU!");
  });
});

describe("mesaDoOrganizador · jogadores, placar e conexão", () => {
  it("CEN-65 · offline com visto por último no detalhe da linha", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana"]);
    cair("pedro", new Date(2026, 11, 24, 21, 40).getTime());
    const v = vista({ agora: new Date(2026, 11, 24, 23, 0).getTime() });
    expect(v.linhas).toEqual([
      {
        id: "ana",
        nome: "Ana",
        avatar: { estilo: "fun-emoji", semente: "Ana" },
        presenca: "online",
        detalhe: null,
        escalado: true,
      },
      {
        id: "pedro",
        nome: "Pedro",
        avatar: { estilo: "fun-emoji", semente: "Pedro" },
        presenca: "offline",
        detalhe: "visto por último às 21:40",
        escalado: false,
      },
    ]);
  });

  it("pedidos para entrar vêm do retrato", () => {
    jogoCom(["ana"]);
    fazer(SISTEMA, {
      tipo: "pedirEntrada",
      participacaoId: "bia",
      identidade: "id-bia",
      nome: "Bia",
      avatar: { estilo: "fun-emoji", semente: "Bia" },
      organizador: false,
    });
    expect(vista().pedidos).toEqual([
      { participacaoId: "bia", nome: "Bia", avatar: { estilo: "fun-emoji", semente: "Bia" } },
    ]);
  });

  it("placar com 0 vitórias e 1 vitória", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(312), pedro: t(450) });
    expect(vista().placar.map((p) => [p.participacaoId, p.vitorias])).toEqual([
      ["ana", 1],
      ["pedro", 0],
    ]);
  });

  it("sem conexão, toda tecla de comando trava com o motivo", () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("bia");
    let v = vista({ conectada: false });
    expect(v.semConexao).toBe(SEM_CONEXAO);
    expect(v.semConexao).toBe("Sem conexão com o servidor");
    expect(v.jogar).toMatchObject({ pode: false, motivo: SEM_CONEXAO, atalho: false });
    expect(v.jogar.semQuem?.tecla).toBe("JOGAR SEM BIA");

    voltar("bia");
    jogar("r1");
    v = vista({ conectada: false });
    expect(v.parar).toEqual({ aparece: true, pode: false, motivo: SEM_CONEXAO });

    responder("ana", "r1", t(300));
    responder("pedro", "r1", t(300));
    responder("bia", "r1", t(500));
    v = vista({ conectada: false });
    expect(v.empate?.desempatar).toEqual({ pode: false, motivo: SEM_CONEXAO });
    expect(v.jogar).toMatchObject({ outraVez: true, pode: false, motivo: SEM_CONEXAO });
    expect(vista().semConexao).toBeNull();
  });

  it("recusa inesperada na trava vira o texto genérico", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    const v = mesaDoOrganizador({
      retrato: { ...retrato, bloqueioJogar: { codigo: "semPermissao" } },
      memoria,
      agora: NOITE,
      conectada: true,
    });
    expect(v.jogar).toMatchObject({ pode: false, motivo: RECUSA_GENERICA });
  });
});

describe("mesaDoOrganizador · fileira de duas casas (R1 §7.5)", () => {
  const resumo = (tecla: { acao: string; cor: string; trava: { pode: boolean } } | null) =>
    tecla === null ? null : { acao: tecla.acao, cor: tecla.cor, pode: tecla.trava.pode };

  it("livre: JOGAR laranja na casa 1", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    const { fileira, apoio } = vista();
    expect(resumo(fileira.casa1)).toEqual({ acao: "jogar", cor: "laranja", pode: true });
    expect(fileira.casa1?.atalho).toBe("espaco");
    expect(fileira.casa2).toBeNull();
    expect(fileira.segunda).toEqual([]);
    expect(apoio).toBeNull();
  });

  it("CEN-22 · escalado offline com 2 sobrando: JOGAR SEM ANA na casa 1 e JOGAR travada na 2", () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("ana");
    const { fileira, apoio } = vista();
    expect(resumo(fileira.casa1)).toEqual({ acao: "jogarSem", cor: "laranja", pode: true });
    expect(fileira.casa1?.texto).toBe("JOGAR SEM ANA");
    expect(fileira.casa1?.ids).toEqual(["pedro", "bia"]);
    expect(resumo(fileira.casa2)).toEqual({ acao: "jogar", cor: "preta", pode: false });
    expect(fileira.casa2?.atalho).toBeNull();
    expect(apoio).toBe("Ana está offline");
  });

  it("em andamento: casa 1 vazia e PARAR na 2", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    const { fileira, apoio } = vista();
    expect(fileira.casa1).toBeNull();
    expect(resumo(fileira.casa2)).toEqual({ acao: "parar", cor: "preta", pode: true });
    expect(fileira.casa2?.atalho).toBe("esc");
    expect(apoio).toBeNull();
  });

  it("CEN-38 · aguardando: FECHAR SEM PEDRO na 1 e PARAR na 2", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    responder("ana", "r1", t(300));
    cair("pedro");
    const { fileira, apoio } = vista();
    expect(fileira.casa1).toMatchObject({
      acao: "fecharSem",
      texto: "FECHAR SEM PEDRO",
      ids: ["pedro"],
    });
    expect(fileira.casa2?.acao).toBe("parar");
    expect(apoio).toBe("Aguardando Pedro (offline)");
  });

  it("resultado e parada: JOGAR OUTRA VEZ e TROCAR JOGADORES", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(400) });
    let { fileira } = vista();
    expect(resumo(fileira.casa1)).toEqual({ acao: "jogarOutraVez", cor: "laranja", pode: true });
    expect(fileira.casa1?.atalho).toBe("espaco");
    expect(resumo(fileira.casa2)).toEqual({
      acao: "trocarJogadores",
      cor: "cinzaClara",
      pode: true,
    });
    jogar("r2");
    fazer(ORG, { tipo: "parar" });
    ({ fileira } = vista());
    expect(fileira.casa1?.acao).toBe("jogarOutraVez");
    expect(fileira.casa2?.acao).toBe("trocarJogadores");
  });

  it("N12 · empate pendente: DESEMPATAR laranja, OS DOIS GANHAM, e JOGAR OUTRA VEZ preta na segunda linha", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    const { fileira } = vista();
    expect(resumo(fileira.casa1)).toEqual({ acao: "desempatar", cor: "laranja", pode: true });
    expect(fileira.casa2).toMatchObject({ acao: "dividir", texto: "OS DOIS GANHAM", cor: "preta" });
    expect(fileira.segunda.map((t) => [t.acao, t.cor, t.atalho])).toEqual([
      ["jogarOutraVez", "preta", null],
      ["trocarJogadores", "cinzaClara", null],
    ]);
  });

  it("O-01 · menos de 2 online: apoio com os nomes offline", () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("ana");
    cair("pedro");
    const { fileira, apoio } = vista();
    expect(resumo(fileira.casa1)).toEqual({ acao: "jogar", cor: "laranja", pode: false });
    expect(apoio).toBe("Ana e Pedro estão offline. Espere eles voltarem ou troque os jogadores.");
  });

  it("sem conexão: o apoio diz o motivo de todas", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    expect(vista({ conectada: false }).apoio).toBe(SEM_CONEXAO);
  });
});
