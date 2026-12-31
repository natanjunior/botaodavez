import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  projetar,
  type Resposta,
  reduzir,
} from "@bdv/domain";
import { beforeEach, describe, expect, it } from "vitest";
import { displayDoMomento, type TelaDoCard } from "./displayDoMomento.ts";
import type { RetratoJogo } from "./telaDoJogador.ts";
import {
  E_O_VENCEDOR,
  EMPATE,
  EMPATE_APOIO,
  FORA_DESTA,
  NAO_APERTOU,
  NINGUEM_VENCEU,
  OS_DOIS_GANHAM,
  PROXIMA_RODADA,
  QUEIMOU,
  RODADA_PARADA,
  TODOS_GANHAM,
  VOCE_FOI_ESCALADO,
} from "./textos.ts";

/*
 * Os retratos saem do domínio de verdade (`criarJogo`, `reduzir`, `projetar`), como no
 * `mesaDoOrganizador.test.ts`: o ajudante `domain/src/teste/util.ts` não é exportado pelo pacote.
 */
const SISTEMA: Ator = { tipo: "sistema" };
const ORG: Ator = { tipo: "organizador" };
const quem = (participacaoId: string): Ator => ({ tipo: "jogador", participacaoId });
const t = (ms: number): Resposta => ({ tipo: "tempo", ms });
const Q: Resposta = { tipo: "queimou" };
const N: Resposta = { tipo: "naoApertou" };

let estado: EstadoJogo;

function nomeDe(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}
function avatar(id: string) {
  return { estilo: "fun-emoji", semente: nomeDe(id) };
}

function fazer(ator: Ator, comando: Comando, agora = 0): void {
  const saida = reduzir(estado, ator, comando, agora);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  estado = saida.estado;
}

/** Jogo com essas pessoas ativas; `"ana"` → `"Ana"`. */
function jogoCom(ids: string[]): void {
  estado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  for (const id of ids) {
    fazer(SISTEMA, {
      tipo: "pedirEntrada",
      participacaoId: id,
      identidade: `id-${id}`,
      nome: nomeDe(id),
      avatar: avatar(id),
      organizador: false,
    });
    fazer(ORG, { tipo: "aceitar", participacaoId: id });
  }
}

const escalar = (ids: string[]) => fazer(ORG, { tipo: "escalar", participacaoIds: ids });
const jogar = (rodadaId: string) => fazer(ORG, { tipo: "jogar", rodadaId, sorteio: 0.45 });
const responder = (id: string, rodadaId: string, resposta: Resposta) =>
  fazer(quem(id), { tipo: "responder", rodadaId, resposta }, 3000);

/** Escala quem está em `respostas` (nessa ordem), joga e cada um responde. */
function disputar(rodadaId: string, respostas: Record<string, Resposta>): void {
  escalar(Object.keys(respostas));
  jogar(rodadaId);
  for (const [id, resposta] of Object.entries(respostas)) responder(id, rodadaId, resposta);
}

/** O retrato do jogador `eu`. */
function ver(eu: string): RetratoJogo {
  const r = projetar(estado, { tipo: "jogador", participacaoId: eu });
  if (r.tipo !== "jogo") throw new Error(`retrato ${r.tipo}`);
  return r;
}

function momento(eu: string, tela: TelaDoCard, revelando = false) {
  return displayDoMomento({ tela, retrato: ver(eu), revelando });
}

const resultado = (rodadaId: string, escaladoParaProxima = false): TelaDoCard => ({
  tipo: "resultado",
  rodadaId,
  revelar: true,
  escaladoParaProxima,
});

beforeEach(() => {
  jogoCom(["ana", "pedro", "fer", "bia", "zeca"]);
});

describe("displayDoMomento", () => {
  it("sala sem escalação: PRÓXIMA RODADA, AGUARDE e ÚLTIMO VENCEDOR", () => {
    expect(momento("zeca", { tipo: "sala" })).toEqual({
      titulo: PROXIMA_RODADA,
      botao: { tipo: "fixo", estado: "aguarde" },
      display: { tipo: "ultimoVencedor" },
      escaladoParaProxima: false,
    });
  });

  it("N9 · sala com escalação: Ana × Pedro vão disputar", () => {
    escalar(["ana", "pedro"]);
    expect(momento("zeca", { tipo: "sala" })).toEqual({
      titulo: PROXIMA_RODADA,
      botao: { tipo: "fixo", estado: "aguarde" },
      display: { tipo: "confronto", destaque: null, texto: "Ana × Pedro vão disputar" },
      escaladoParaProxima: false,
    });
  });

  it("sala com 6 escalados: Ana, Pedro e mais 4 vão disputar", () => {
    jogoCom(["ana", "pedro", "fer", "bia", "caio", "davi", "zeca"]);
    escalar(["ana", "pedro", "fer", "bia", "caio", "davi"]);
    expect(momento("zeca", { tipo: "sala" }).display).toEqual({
      tipo: "confronto",
      destaque: null,
      texto: "Ana, Pedro e mais 4 vão disputar",
    });
  });

  it("escalado: JÁ VAI COMEÇAR, VOCÊ FOI ESCALADO! e Ana × Fer vão disputar", () => {
    escalar(["ana", "fer"]);
    expect(momento("ana", { tipo: "escalado" })).toEqual({
      titulo: PROXIMA_RODADA,
      botao: { tipo: "fixo", estado: "espera" },
      display: { tipo: "confronto", destaque: VOCE_FOI_ESCALADO, texto: "Ana × Fer vão disputar" },
      escaladoParaProxima: false,
    });
  });

  it("escalado com 6: Ana, Pedro e mais 4 vão disputar", () => {
    jogoCom(["ana", "pedro", "fer", "bia", "caio", "davi"]);
    escalar(["ana", "pedro", "fer", "bia", "caio", "davi"]);
    expect(momento("ana", { tipo: "escalado" }).display).toEqual({
      tipo: "confronto",
      destaque: VOCE_FOI_ESCALADO,
      texto: "Ana, Pedro e mais 4 vão disputar",
    });
  });

  it("na rodada: RODADA 3, botão da rodada e o confronto", () => {
    disputar("r1", { ana: t(250), fer: t(300) });
    disputar("r2", { ana: t(250), fer: t(300) });
    escalar(["fer", "ana"]);
    jogar("r3");
    expect(momento("ana", { tipo: "rodada", rodadaId: "r3", foraDesta: false })).toEqual({
      titulo: "RODADA 3",
      botao: { tipo: "rodada" },
      display: { tipo: "confronto", destaque: null, texto: "Fer × Ana vão disputar" },
      escaladoParaProxima: false,
    });
  });

  it("fora desta: NÃO APERTOU e Você ficou fora desta rodada", () => {
    escalar(["ana", "fer"]);
    jogar("r1");
    expect(momento("ana", { tipo: "rodada", rodadaId: "r1", foraDesta: true })).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "naoApertou" },
      display: { tipo: "foraDesta" },
      escaladoParaProxima: false,
    });
    expect(FORA_DESTA).toBe("Você ficou fora desta rodada");
  });

  it("CEN-30 · assistindo: AGUARDE e uma linha por escalado com respondeu, sem tempo", () => {
    escalar(["ana", "pedro"]);
    jogar("r1");
    responder("ana", "r1", t(250));
    expect(momento("zeca", { tipo: "espectador", rodadaId: "r1" })).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "aguarde" },
      display: {
        tipo: "assistindo",
        linhas: [
          { id: "ana", nome: "Ana", respondeu: true },
          { id: "pedro", nome: "Pedro", respondeu: false },
        ],
      },
      escaladoParaProxima: false,
    });
  });

  it("revelação: E O VENCEDOR É… com vencedor, sem vencedor e no empate", () => {
    disputar("r1", { ana: t(250), fer: Q });
    expect(momento("ana", resultado("r1"), true)).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "apertou" },
      display: { tipo: "revelacao", texto: E_O_VENCEDOR },
      escaladoParaProxima: false,
    });
    expect(momento("fer", resultado("r1"), true).botao).toEqual({
      tipo: "fixo",
      estado: "queimou",
    });

    disputar("r2", { ana: Q, fer: N });
    expect(momento("fer", resultado("r2"), true)).toEqual({
      titulo: "RODADA 2",
      botao: { tipo: "fixo", estado: "naoApertou" },
      display: { tipo: "revelacao", texto: E_O_VENCEDOR },
      escaladoParaProxima: false,
    });

    disputar("r3", { ana: t(300), fer: t(300) });
    expect(momento("ana", resultado("r3"), true).display).toEqual({
      tipo: "revelacao",
      texto: E_O_VENCEDOR,
    });
  });

  it("N14 · ganhou: VOCÊ GANHOU!, sem painel repetido nem MEU TEMPO, a minha linha destacada com o meu tempo", () => {
    disputar("r1", { ana: t(250), fer: t(300), bia: Q });
    expect(momento("ana", resultado("r1"))).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "venceu" },
      display: {
        tipo: "resultado",
        painel: null,
        meuTempo: null,
        ordem: [
          {
            id: "ana",
            nome: "Ana",
            avatar: avatar("ana"),
            posicao: "1º",
            valor: "0,250",
            destaque: true,
          },
          { id: "fer", nome: "Fer", avatar: avatar("fer"), posicao: "2º", destaque: false },
          { id: "bia", nome: "Bia", avatar: avatar("bia"), detalhe: QUEIMOU, destaque: false },
        ],
      },
      escaladoParaProxima: false,
    });
  });

  it("perdeu: PERDEU · 2º e o painel FER VENCEU!, o meu tempo e só o meu tempo e o do vencedor na ordem", () => {
    disputar("r1", { fer: t(254), ana: t(300), pedro: t(400), bia: N });
    expect(momento("ana", resultado("r1"))).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "perdeu", rotulo: "PERDEU · 2º" },
      display: {
        tipo: "resultado",
        painel: {
          tom: "vitoria",
          titulo: "FER VENCEU!",
          avatar: avatar("fer"),
          valor: "0,254",
        },
        meuTempo: "0,300",
        ordem: [
          {
            id: "fer",
            nome: "Fer",
            avatar: avatar("fer"),
            posicao: "1º",
            valor: "0,254",
            destaque: false,
          },
          {
            id: "ana",
            nome: "Ana",
            avatar: avatar("ana"),
            posicao: "2º",
            valor: "0,300",
            destaque: true,
          },
          { id: "pedro", nome: "Pedro", avatar: avatar("pedro"), posicao: "3º", destaque: false },
          { id: "bia", nome: "Bia", avatar: avatar("bia"), detalhe: NAO_APERTOU, destaque: false },
        ],
      },
      escaladoParaProxima: false,
    });
    // quem queimou ou não apertou também vê o painel do vencedor
    expect(momento("bia", resultado("r1"))).toMatchObject({
      botao: { tipo: "fixo", estado: "naoApertou" },
      display: { painel: { titulo: "FER VENCEU!" }, meuTempo: "" },
    });
  });

  it("empate pendente: APERTOU neutro e EMPATE!", () => {
    disputar("r1", { ana: t(300), pedro: t(300), fer: t(400) });
    expect(momento("ana", resultado("r1"))).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "apertou" },
      display: {
        tipo: "resultado",
        painel: { tom: "empate", titulo: EMPATE, apoio: `Ana × Pedro · ${EMPATE_APOIO}` },
        meuTempo: "0,300",
        ordem: [
          {
            id: "ana",
            nome: "Ana",
            avatar: avatar("ana"),
            posicao: "1º",
            valor: "0,300",
            destaque: true,
          },
          {
            id: "pedro",
            nome: "Pedro",
            avatar: avatar("pedro"),
            posicao: "1º",
            valor: "0,300",
            destaque: false,
          },
          { id: "fer", nome: "Fer", avatar: avatar("fer"), posicao: "3º", destaque: false },
        ],
      },
      escaladoParaProxima: false,
    });
    // quem não empatou perdeu de qualquer jeito
    expect(momento("fer", resultado("r1"))).toMatchObject({
      botao: { tipo: "fixo", estado: "perdeu", rotulo: "PERDEU · 3º" },
      display: { painel: { titulo: EMPATE } },
    });
  });

  it("empate dividido: VOCÊ GANHOU! para os empatados e OS DOIS GANHAM! para os outros", () => {
    disputar("r1", { ana: t(300), pedro: t(300), fer: t(400) });
    fazer(ORG, { tipo: "dividirEmpate" });
    expect(momento("ana", resultado("r1"))).toMatchObject({
      botao: { tipo: "fixo", estado: "venceu" },
      display: { tipo: "resultado", painel: null, meuTempo: null },
    });
    expect(momento("pedro", resultado("r1")).botao).toEqual({ tipo: "fixo", estado: "venceu" });
    expect(momento("fer", resultado("r1"))).toMatchObject({
      botao: { tipo: "fixo", estado: "perdeu", rotulo: "PERDEU · 3º" },
      display: {
        tipo: "resultado",
        painel: { tom: "vitoria", titulo: OS_DOIS_GANHAM, apoio: "Ana × Pedro" },
        meuTempo: "0,400",
      },
    });
  });

  it("ninguém venceu: NINGUÉM VENCEU", () => {
    disputar("r1", { ana: Q, fer: N });
    expect(momento("ana", resultado("r1"))).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "queimou" },
      display: {
        tipo: "resultado",
        painel: { tom: "semVencedor", titulo: NINGUEM_VENCEU },
        meuTempo: "",
        ordem: [
          { id: "ana", nome: "Ana", avatar: avatar("ana"), detalhe: QUEIMOU, destaque: true },
          { id: "fer", nome: "Fer", avatar: avatar("fer"), detalhe: NAO_APERTOU, destaque: false },
        ],
      },
      escaladoParaProxima: false,
    });
  });

  it("J-09 · parada: NÃO APERTOU para quem não respondeu, APERTOU e QUEIMOU! para quem respondeu, AGUARDE para quem não jogava, lista com as posições", () => {
    escalar(["ana", "pedro", "fer"]);
    jogar("r1");
    responder("pedro", "r1", Q);
    responder("ana", "r1", t(300));
    fazer(ORG, { tipo: "parar" });
    const parada: TelaDoCard = { tipo: "parada", rodadaId: "r1" };
    expect(momento("ana", parada)).toEqual({
      titulo: "RODADA 1",
      botao: { tipo: "fixo", estado: "apertou" },
      display: {
        tipo: "resultado",
        painel: { tom: "parada", titulo: RODADA_PARADA },
        meuTempo: "0,300",
        ordem: [
          {
            id: "ana",
            nome: "Ana",
            avatar: avatar("ana"),
            posicao: "1º",
            valor: "0,300",
            destaque: true,
          },
          {
            id: "pedro",
            nome: "Pedro",
            avatar: avatar("pedro"),
            detalhe: QUEIMOU,
            destaque: false,
          },
        ],
      },
      escaladoParaProxima: false,
    });
    expect(momento("pedro", parada).botao).toEqual({ tipo: "fixo", estado: "queimou" });
    expect(momento("fer", parada).botao).toEqual({ tipo: "fixo", estado: "naoApertou" });
    expect(momento("zeca", parada).botao).toEqual({ tipo: "fixo", estado: "aguarde" });
    // nem a lista de quem só via mostra o tempo de ninguém
    const ordemDoZeca = momento("zeca", parada).display;
    expect(ordemDoZeca).toMatchObject({
      tipo: "resultado",
      painel: { titulo: RODADA_PARADA },
      meuTempo: null,
    });
    if (ordemDoZeca.tipo !== "resultado") throw new Error("sem ordem");
    expect(ordemDoZeca.ordem.map((i) => [i.posicao, i.valor])).toEqual([
      ["1º", undefined],
      [undefined, undefined],
    ]);
  });

  it("escaladoParaProxima só no resultado, como na main", () => {
    escalar(["ana", "fer"]);
    jogar("r1");
    responder("ana", "r1", t(250));
    responder("fer", "r1", t(300));
    expect(momento("zeca", resultado("r1", true)).escaladoParaProxima).toBe(true);
    expect(momento("zeca", resultado("r1", false)).escaladoParaProxima).toBe(false);

    escalar(["ana", "fer"]);
    jogar("r2");
    fazer(ORG, { tipo: "parar" });
    expect(momento("zeca", { tipo: "parada", rodadaId: "r2" }).escaladoParaProxima).toBe(false);
  });

  it("empate pendente: o botão diz só APERTOU, como na main", () => {
    disputar("r1", { ana: t(312), pedro: t(312) });
    expect(momento("pedro", resultado("r1")).botao).toEqual({ tipo: "fixo", estado: "apertou" });
  });

  // como na main: quem marcou tempo e não venceu vê PERDEU com a posição em qualquer empate
  it.each(["pendente", "dividido", "ignorado", "desempatado"] as const)(
    "empate %s: quem marcou tempo e não venceu vê PERDEU · 3º",
    (empate) => {
      disputar("r1", { ana: t(300), pedro: t(300), fer: t(400) });
      const retrato = ver("fer");
      // o estado do empate é posto à mão: ignorado e desempatado já vêm com outra rodada
      const fim = retrato.rodada?.resultado;
      if (!fim) throw new Error("sem resultado");
      fim.empate = empate;
      const tela = resultado("r1");
      expect(displayDoMomento({ tela, retrato, revelando: false }).botao).toEqual({
        tipo: "fixo",
        estado: "perdeu",
        rotulo: "PERDEU · 3º",
      });
    },
  );

  const meuTempo = (eu: string, rodadaId = "r1") => {
    const d = momento(eu, resultado(rodadaId)).display;
    if (d.tipo !== "resultado") throw new Error(d.tipo);
    return d.meuTempo;
  };

  it("MEU TEMPO aparece no resultado de quem não ganhou", () => {
    disputar("r1", { ana: t(250), fer: t(300), bia: Q });
    expect(meuTempo("fer")).toBe("0,300"); // perdeu
    expect(meuTempo("bia")).toBe(""); // queimou: a janela vazia
    disputar("r2", { ana: t(312), pedro: t(312) });
    expect(meuTempo("pedro", "r2")).toBe("0,312"); // empatou
  });

  it("MEU TEMPO não aparece na tela de quem ganhou (N14)", () => {
    disputar("r1", { ana: t(250), fer: t(300) });
    expect(meuTempo("ana")).toBeNull();
    disputar("r2", { ana: t(312), pedro: t(312) });
    fazer(ORG, { tipo: "dividirEmpate" });
    expect(meuTempo("pedro", "r2")).toBeNull();
  });

  it("os títulos do resultado são os da main", () => {
    expect([E_O_VENCEDOR, OS_DOIS_GANHAM, TODOS_GANHAM]).toEqual([
      "E O VENCEDOR É…",
      "OS DOIS GANHAM!",
      "TODOS GANHAM!",
    ]);
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(300), fer: t(400) });
    fazer(ORG, { tipo: "dividirEmpate" });
    expect(momento("fer", resultado("r1")).display).toMatchObject({
      painel: { titulo: TODOS_GANHAM, apoio: "Ana × Pedro × Bia" },
    });
  });

  it("com um só escalado não há frase: no escalado fica o VOCÊ FOI ESCALADO!", () => {
    escalar(["ana"]);
    expect(momento("ana", { tipo: "escalado" }).display).toEqual({
      tipo: "confronto",
      destaque: VOCE_FOI_ESCALADO,
      texto: null,
    });
    expect(momento("zeca", { tipo: "sala" }).display).toEqual({ tipo: "ultimoVencedor" });
  });

  it("na rodada, se o adversário saiu, não há frase", () => {
    escalar(["ana", "fer"]);
    jogar("r1");
    const retrato = ver("ana");
    const semFer = { ...retrato, jogadores: retrato.jogadores.filter((j) => j.nome !== "Fer") };
    const tela: TelaDoCard = { tipo: "rodada", rodadaId: "r1", foraDesta: false };
    expect(displayDoMomento({ tela, retrato: semFer, revelando: false }).display).toEqual({
      tipo: "confronto",
      destaque: null,
      texto: null,
    });
  });
});
